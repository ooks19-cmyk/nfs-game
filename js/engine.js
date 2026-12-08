(function () {
  window.NFS = window.NFS || {};

  const SAVE_KEY = 'nfs_game_save_v2';

  function createInitialState() {
    const rushDefaults = window.NFS.tycoon ? window.NFS.tycoon.createRushDefaults() : {};
    return {
      ...rushDefaults,
      mapId: 'office',
      budget: window.NFS.data.INITIAL_BUDGET,
      owned: [],
      preparedVials: [],
      analysisReports: [],
      unlockedCodex: [],
      gcmsContaminated: false,
      tutorialElapsedSec: 0,
      tvMode: 'soccer',
      evidenceDelivered: false,
      flags: {
        openingDone: false,
        askedAI: false,
        tutPrepBrief1: false,
        quest1Done: false,
        tutPrepBrief2: false,
        gastricAnalyzed: false,
        quest2Done: false,
        tutPrepBrief3: false,
        bloodAnalyzed: false,
        rebuttalDone: false,
        quest3Done: false
      },
      player: {
        x: 2,
        y: 2,
        px: 2,
        py: 2,
        dir: 'up',
        moving: false,
        moveProgress: 0,
        fromX: 2,
        fromY: 2,
        toX: 2,
        toY: 2,
        stepFrame: 0
      },
      police: {
        visible: false,
        x: 5,
        y: 10,
        px: 5,
        py: 10,
        dir: 'up',
        stepFrame: 0
      }
    };
  }

  class GameEngine {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      this.state = createInitialState();
      this.keys = {};
      this.codes = {};
      this.tick = 0;
      this.cutsceneLock = false;
      this.newsFlashTimer = 0;
      this.autoPath = [];
      this.pendingInteract = null;
      this.started = false;
      this.lastFrameTime = 0;
      this.uiSyncTimer = 0;
      this.gameOverHandled = false;
      this.paused = false;
      this.allowExitNavigation = false;

      this.bindInputs();
      this.bindBackNavigation();
      this.initTitleScreen();
      requestAnimationFrame((ts) => this.loop(ts));
    }

    armBackGuard() {
      if (this.allowExitNavigation || typeof window === 'undefined' || !window.history || !window.history.pushState) {
        return;
      }
      try {
        const st = window.history.state;
        if (st && st.nfsGuard === true) return;
        if (!st || !st.nfsBase) {
          window.history.replaceState({ ...(st && typeof st === 'object' ? st : {}), nfsBase: true }, '');
        }
        window.history.pushState({ nfsGuard: true }, '');
      } catch (e) {}
    }

    bindBackNavigation() {
      if (typeof window === 'undefined' || !window.history || !window.history.pushState) return;
      this.armBackGuard();
      const onGesture = () => this.armBackGuard();
      window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
      window.addEventListener('keydown', onGesture, { capture: true, passive: true });
      window.addEventListener('popstate', () => this.handleBackNavigation());
    }

    handleBackNavigation() {
      if (this.allowExitNavigation) return;
      const ui = window.NFS.ui;
      this.armBackGuard();
      if (!ui) return;

      // 1. 일시 정지 오버레이(z-index 최상단)가 열려 있으면 우선 닫기
      if (this.paused) {
        window.NFS.audio.confirm();
        this.togglePause(false);
        return;
      }

      // 2. 종료 확인 창이 이미 열려 있으면 취소로 닫기
      if (ui.exitConfirmOpen) {
        window.NFS.audio.confirm();
        ui.closeModal(true);
        return;
      }

      // 3. 게임 내 활성 모달창이 있으면 닫기 (게임오버 중 랭킹 보기는 결과창으로 복귀)
      if (ui.modalOpen) {
        const backBtn = document.getElementById('btn-lb-back');
        if (backBtn) {
          window.NFS.audio.confirm();
          backBtn.click();
          return;
        }
        if (!ui.modalLocked) {
          window.NFS.audio.confirm();
          ui.closeModal();
          return;
        }
        return;
      }

      // 4. 콜백/선택지/컷신이 아닌 단순 안내 대화창이 열려 있으면 닫기
      if (
        ui.isDialogueActive &&
        ui.isDialogueActive() &&
        !this.cutsceneLock &&
        !ui.onDialogueComplete &&
        !(ui.currentLine && ui.currentLine.choices && ui.currentLine.choices.length > 0)
      ) {
        window.NFS.audio.confirm();
        ui.closeDialogue();
        return;
      }

      // 5. 활성창이 없으면 종료 전 확인 창 표시
      window.NFS.audio.confirm();
      ui.openExitConfirmModal({
        inGame: this.started && !this.state.gameOver,
        onCancel: () => this.armBackGuard(),
        onReturnTitle: () => {
          this.returnToTitleScreen();
          this.armBackGuard();
        },
        onConfirmExit: () => this.confirmAppExit()
      });
    }

    confirmAppExit() {
      this.allowExitNavigation = true;
      window.NFS.audio.stopBGM();
      try {
        window.close();
      } catch (e) {}
      if (window.history && typeof window.history.go === 'function') {
        try {
          const stepsBack = window.history.length > 2 ? -2 : -1;
          window.history.go(stepsBack);
        } catch (e) {}
      }
      if (window.NFS.ui && window.NFS.ui.toast) {
        window.NFS.ui.toast('👋 브라우저 또는 앱 창을 닫거나 뒤로가기를 한 번 더 누르면 종료됩니다.');
      }
    }

    returnToTitleScreen() {
      this.started = false;
      this.cutsceneLock = false;
      this.newsFlashTimer = 0;
      this.autoPath = [];
      this.pendingInteract = null;
      this.keys = {};
      this.codes = {};
      this.togglePause(false);
      if (window.NFS.ui) {
        if (window.NFS.ui.closeDialogue) window.NFS.ui.closeDialogue();
        if (window.NFS.ui.modalOpen) window.NFS.ui.closeModal(true);
      }
      window.NFS.audio.stopBGM();
      this.updateContinueButtonVisibility();
      document.getElementById('hud-bar').classList.add('hidden');
      document.getElementById('tactical-dock').classList.add('hidden');
      document.getElementById('title-screen').classList.remove('hidden');
    }

    clearSavedGame() {
      try {
        localStorage.removeItem(SAVE_KEY);
      } catch (e) {}
      this.updateContinueButtonVisibility();
    }

    updateContinueButtonVisibility() {
      let hasSave = false;
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !parsed.gameOver) {
            hasSave = true;
          } else {
            localStorage.removeItem(SAVE_KEY);
          }
        }
      } catch (e) {
        hasSave = false;
      }
      const contBtn = document.getElementById('btn-continue-game');
      if (contBtn) contBtn.classList.toggle('hidden', !hasSave);
    }

    initTitleScreen() {
      const contBtn = document.getElementById('btn-continue-game');
      this.updateContinueButtonVisibility();

      const subtitleEl = document.getElementById('title-subtitle');
      const titleNickInput = document.getElementById('title-nickname-input');
      const saveNickBtn = document.getElementById('btn-save-nickname');
      const dialogueSpeakerEl = document.getElementById('dialogue-speaker');

      const syncAnalystNameUI = () => {
        const data = window.NFS.data;
        const name = data && data.getAnalystName ? data.getAnalystName() : '김동훈';
        const topTitle = data && data.getHighestUnlockedTitle ? data.getHighestUnlockedTitle() : null;
        document.title = `국과수 타이쿤 : 약독물 감정관 ${name}`;
        if (subtitleEl) {
          subtitleEl.textContent = topTitle
            ? `${topTitle.icon} ${topTitle.name} ${name} · 모바일 피지컬 전략 RPG`
            : `약독물 감정관 ${name} · 모바일 피지컬 전략 RPG`;
        }
        if (dialogueSpeakerEl && (!window.NFS.ui || !window.NFS.ui.isDialogueActive())) {
          dialogueSpeakerEl.textContent = name;
        }
        if (titleNickInput && document.activeElement !== titleNickInput) {
          try {
            const saved = localStorage.getItem((data && data.PLAYER_NICKNAME_KEY) || 'nfs_player_nickname') || '';
            titleNickInput.value = saved;
          } catch (e) {}
        }
        if (window.NFS.ui && !this.started) {
          window.NFS.ui.resetAIHistory();
        }
      };

      const commitTitleNickname = (silent = false) => {
        if (!titleNickInput) return;
        const val = titleNickInput.value.trim();
        if (!val) {
          if (!silent) {
            window.NFS.audio.error();
            window.NFS.ui.toast('⚠️ 닉네임을 1자 이상 입력해 주세요.');
          }
          return;
        }
        let prevSaved = '';
        try {
          prevSaved = (localStorage.getItem((window.NFS.data && window.NFS.data.PLAYER_NICKNAME_KEY) || 'nfs_player_nickname') || '').trim();
        } catch (e) {}
        const changed = val !== prevSaved;
        if (silent && !changed) return;

        const saved = window.NFS.data && window.NFS.data.setAnalystNameLocal
          ? window.NFS.data.setAnalystNameLocal(val)
          : val;
        if (window.NFS.cloud && window.NFS.cloud.setNickname) {
          window.NFS.cloud.setNickname(saved);
        }
        syncAnalystNameUI();
        if (!silent) {
          window.NFS.audio.confirm();
          window.NFS.ui.toast(`🪪 감정관 이름이 [${saved}]으로 설정되었습니다!`);
        }
      };

      syncAnalystNameUI();
      window.addEventListener('nfs-analyst-name-changed', syncAnalystNameUI);
      window.addEventListener('nfs-title-unlocked', syncAnalystNameUI);

      if (saveNickBtn) {
        saveNickBtn.addEventListener('click', () => commitTitleNickname(false));
      }
      if (titleNickInput) {
        titleNickInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitTitleNickname(false);
          }
        });
      }

      document.getElementById('btn-new-game').addEventListener('click', () => {
        commitTitleNickname(true);
        window.NFS.audio.confirm();
        this.startNewGame();
      });

      const rushBtn = document.getElementById('btn-rush-start');
      if (rushBtn) {
        rushBtn.addEventListener('click', () => {
          commitTitleNickname(true);
          window.NFS.audio.confirm();
          this.startRushMode(true);
        });
      }

      if (contBtn) {
        contBtn.addEventListener('click', () => {
          commitTitleNickname(true);
          window.NFS.audio.confirm();
          this.loadGame();
        });
      }

      const lbBtn = document.getElementById('btn-leaderboard');
      if (lbBtn) {
        lbBtn.addEventListener('click', () => {
          window.NFS.audio.confirm();
          window.NFS.ui.openLeaderboardModal();
        });
      }

      const hudLbBtn = document.getElementById('btn-hud-leaderboard');
      if (hudLbBtn) {
        hudLbBtn.addEventListener('click', () => {
          if (!this.canOpenMenu()) return;
          window.NFS.audio.confirm();
          window.NFS.ui.openLeaderboardModal();
        });
      }

      const authStatusEl = document.getElementById('title-auth-status');
      const authBtn = document.getElementById('btn-google-auth');
      const nickBtn = document.getElementById('btn-edit-nickname');
      const updateTitleAuthUI = (user) => {
        if (!authStatusEl || !authBtn) return;
        if (user && !user.isAnonymous) {
          authStatusEl.textContent = `🟢 ${user.displayName} (Google 연동)`;
          authBtn.textContent = '로그아웃';
          authBtn.classList.remove('primary');
          authBtn.classList.add('danger');
        } else if (user && user.isAnonymous) {
          authStatusEl.textContent = `☁️ 자동 기록 활성 · ${user.displayName}`;
          authBtn.textContent = '🔑 Google 연동';
          authBtn.classList.remove('danger');
          authBtn.classList.add('primary');
        } else {
          authStatusEl.textContent = '☁️ 게임오버 시 자동 온라인 기록';
          authBtn.textContent = '🔑 Google 연동';
          authBtn.classList.remove('danger');
          authBtn.classList.add('primary');
        }
      };

      const bindCloudAuthUI = () => {
        const cloud = window.NFS.cloud;
        if (!cloud || this._cloudAuthBound) return;
        this._cloudAuthBound = true;
        cloud.onAuthChange((user) => updateTitleAuthUI(user));
      };

      bindCloudAuthUI();
      window.addEventListener('nfs-cloud-ready', bindCloudAuthUI);

      if (nickBtn) {
        nickBtn.addEventListener('click', async () => {
          const cloud = window.NFS.cloud;
          if (!cloud || !cloud.setNickname) {
            window.NFS.audio.error();
            window.NFS.ui.toast('⚠️ Firebase 연결 모듈을 불러오는 중입니다.');
            return;
          }
          const curName = (cloud.getUser() && cloud.getUser().displayName) || '';
          const nextName = window.prompt('랭킹에 표시할 감정관 닉네임을 입력하세요 (1~40자):', curName);
          if (nextName === null) return;
          const res = await cloud.setNickname(nextName);
          if (res.ok) {
            window.NFS.audio.confirm();
            window.NFS.ui.toast(`✏️ 닉네임이 [${res.displayName}]으로 변경되었습니다.`);
          } else {
            window.NFS.audio.error();
            window.NFS.ui.toast(`❌ ${res.message}`);
          }
        });
      }

      if (authBtn) {
        authBtn.addEventListener('click', async () => {
          const cloud = window.NFS.cloud;
          if (!cloud || !cloud.isReady()) {
            window.NFS.audio.error();
            window.NFS.ui.toast('⚠️ Firebase 연결 모듈을 불러오는 중입니다. 잠시 후 다시 시도하세요.');
            return;
          }
          const cur = cloud.getUser();
          if (cur && !cur.isAnonymous) {
            await cloud.signOut();
            window.NFS.audio.confirm();
            window.NFS.ui.toast('👋 Google 연동이 해제되었습니다. (이후에도 게스트 자동 기록은 유지됩니다)');
          } else {
            authBtn.disabled = true;
            const res = await cloud.signInWithGoogle();
            authBtn.disabled = false;
            if (res.ok) {
              window.NFS.audio.confirm();
              window.NFS.ui.toast(`✅ ${res.user.displayName}님 Google 연동 완료!`);
            } else {
              window.NFS.audio.error();
              window.NFS.ui.toast(`❌ ${res.message}`, 4500);
            }
          }
        });
      }

      document.getElementById('btn-inventory').addEventListener('click', () => {
        if (!this.canOpenMenu()) return;
        window.NFS.audio.confirm();
        window.NFS.ui.openInventoryModal(this.state);
      });

      document.getElementById('btn-questlog').addEventListener('click', () => {
        if (!this.canOpenMenu()) return;
        window.NFS.audio.confirm();
        window.NFS.ui.openQuestCodexModal(this.state);
      });

      document.getElementById('btn-sound').addEventListener('click', (e) => {
        const muted = window.NFS.audio.toggleMute();
        e.target.textContent = muted ? '🔇' : '🔊';
        if (!muted && this.started) {
          this.syncSceneBGM();
        }
      });

      document.getElementById('btn-pause').addEventListener('click', () => {
        this.togglePause();
      });

      document.getElementById('btn-resume-game').addEventListener('click', () => {
        this.togglePause(false);
        window.NFS.audio.confirm();
        window.NFS.ui.toast('▶ 게임을 재개합니다.');
      });

      document.getElementById('btn-save').addEventListener('click', () => {
        if (!this.started || this.cutsceneLock || window.NFS.ui.isDialogueActive()) {
          window.NFS.audio.error();
          window.NFS.ui.toast('⚠ 오프닝 또는 대화 진행 중에는 저장할 수 없습니다.');
          return;
        }
        this.saveGame();
      });

      window.NFS.ui.onStateChange = () => {
        this.refreshHUDAndDock();
      };
    }

    refreshHUDAndDock() {
      window.NFS.ui.updateHUD(this.state);
      window.NFS.ui.updateTacticalDock(
        this.state,
        (room) => this.switchRoom(room),
        () => this.startRushMode(false)
      );
    }

    canOpenMenu() {
      return this.started && !this.paused && !this.cutsceneLock && !window.NFS.ui.isDialogueActive() && !window.NFS.ui.modalOpen && !this.state.gameOver;
    }

    togglePause(forceState) {
      if (!this.started && forceState !== false) return;
      if (this.state.gameOver && forceState !== false) return;
      if (forceState === undefined && this.cutsceneLock) return;
      const next = typeof forceState === 'boolean' ? forceState : !this.paused;
      this.paused = next;
      this.keys = {};
      this.codes = {};
      const btn = document.getElementById('btn-pause');
      const overlay = document.getElementById('pause-overlay');
      if (btn) {
        btn.textContent = next ? '▶' : '⏸';
        btn.title = next ? '재개 (P)' : '일시 정지 (P)';
        btn.classList.toggle('paused-active', next);
      }
      if (overlay) {
        overlay.classList.toggle('hidden', !next);
      }
      if (forceState === undefined) {
        window.NFS.audio.confirm();
        window.NFS.ui.toast(next ? '⏸ 게임이 일시 정지되었습니다.' : '▶ 게임을 재개합니다.');
      }
    }

    syncSceneBGM() {
      if (!this.started) return;
      if (this.state.mapId === 'lab' || this.state.mapId === 'lab2' || this.state.mapId === 'utility') {
        window.NFS.audio.playBGM('lab');
      } else if (this.state.tvMode === 'news') {
        window.NFS.audio.playBGM('investigation');
      } else {
        window.NFS.audio.playBGM('calm');
      }
    }

    switchRoom(roomId) {
      if (!this.started || this.paused || this.cutsceneLock || window.NFS.ui.isDialogueActive() || window.NFS.ui.modalOpen || this.state.gameOver) {
        return;
      }
      const unlocked = this.state.roomsUnlocked || ['office', 'lab'];
      if (!unlocked.includes(roomId)) {
        window.NFS.audio.error();
        const hint =
          roomId === 'lab2'
            ? '제2실험실(5억 원)은 사무실 PC [시약·설비몰]에서 증축할 수 있습니다.'
            : '설비·보관동(3억 원)은 사무실 PC [시약·설비몰]에서 증축할 수 있습니다.';
        window.NFS.ui.toast(`🔒 ${hint}`);
        return;
      }
      if (this.state.mapId === roomId) return;

      const { ROOM_SPAWNS } = window.NFS.maps;
      const sp = ROOM_SPAWNS[roomId] || { x: 2, y: 2, dir: 'down' };
      const p = this.state.player;
      this.autoPath = [];
      this.pendingInteract = null;
      p.moving = false;
      p.moveProgress = 0;
      p.x = sp.x;
      p.y = sp.y;
      p.px = sp.x;
      p.py = sp.y;
      p.fromX = sp.x;
      p.fromY = sp.y;
      p.toX = sp.x;
      p.toY = sp.y;
      p.dir = sp.dir;
      this.state.mapId = roomId;
      window.NFS.audio.door();
      this.syncSceneBGM();
      this.refreshHUDAndDock();
    }

    startNewGame() {
      this.state = createInitialState();
      this.started = true;
      this.newsFlashTimer = 0;
      this.autoPath = [];
      this.pendingInteract = null;
      this.keys = {};
      this.codes = {};
      this.gameOverHandled = false;
      this.togglePause(false);
      if (window.NFS.ui.closeDialogue) window.NFS.ui.closeDialogue();
      window.NFS.ui.resetAIHistory();
      document.getElementById('title-screen').classList.add('hidden');
      document.getElementById('hud-bar').classList.remove('hidden');
      document.getElementById('tactical-dock').classList.remove('hidden');
      this.refreshHUDAndDock();
      window.NFS.audio.playBGM('calm');
      this.runOpeningCutscene();
    }

    startRushMode(quickStart = false) {
      if (quickStart) {
        this.state = createInitialState();
        window.NFS.ui.resetAIHistory();
      }
      window.NFS.tycoon.enterRushMode(this.state, { quickStart });
      this.state.police.visible = true;
      this.state.police.x = 7;
      this.state.police.y = 7;
      this.state.police.px = 7;
      this.state.police.py = 7;
      this.state.police.dir = 'left';

      // 전환 시 이동 상태 초기화 및 경찰/충돌체 겹침 방지 보정
      const p = this.state.player;
      p.moving = false;
      p.moveProgress = 0;
      p.stepFrame = 0;
      if (window.NFS.maps && window.NFS.maps.isBlocked(this.state.mapId, p.x, p.y, this.state)) {
        const sp = (window.NFS.maps.ROOM_SPAWNS && window.NFS.maps.ROOM_SPAWNS[this.state.mapId]) || { x: 5, y: 4 };
        p.x = sp.x;
        p.y = sp.y;
      }
      p.px = p.x;
      p.py = p.y;
      p.fromX = p.x;
      p.fromY = p.y;
      p.toX = p.x;
      p.toY = p.y;

      this.started = true;
      this.cutsceneLock = false;
      this.newsFlashTimer = 0;
      this.autoPath = [];
      this.pendingInteract = null;
      this.keys = {};
      this.codes = {};
      this.gameOverHandled = false;
      this.togglePause(false);
      if (window.NFS.ui.closeDialogue) window.NFS.ui.closeDialogue();

      document.getElementById('title-screen').classList.add('hidden');
      document.getElementById('hud-bar').classList.remove('hidden');
      document.getElementById('tactical-dock').classList.remove('hidden');
      this.syncSceneBGM();
      this.refreshHUDAndDock();
      window.NFS.audio.newsAlert();
      window.NFS.ui.toast('⚡ 본편 실시간 러시 개시! 신뢰도 80% 이하로 떨어지지 않게 처리하세요!');
    }

    saveGame() {
      if (!this.started || this.cutsceneLock || window.NFS.ui.isDialogueActive() || this.state.gameOver) {
        window.NFS.audio.error();
        window.NFS.ui.toast('⚠ 현재 상태에서는 저장할 수 없습니다.');
        return;
      }
      try {
        const p = this.state.player;
        const snapshot = {
          ...this.state,
          player: {
            ...p,
            px: p.x,
            py: p.y,
            moving: false,
            moveProgress: 0,
            fromX: p.x,
            fromY: p.y,
            toX: p.x,
            toY: p.y,
            stepFrame: 0
          }
        };
        localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot));
        this.updateContinueButtonVisibility();
        window.NFS.audio.confirm();
        window.NFS.ui.toast('💾 게임 진행 상황이 저장되었습니다!');
      } catch (err) {
        window.NFS.ui.toast('⚠ 저장에 실패했습니다.');
      }
    }

    loadGame() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') throw new Error('invalid save');
        if (parsed.gameOver) {
          this.clearSavedGame();
          window.NFS.audio.error();
          window.NFS.ui.toast('⚠ 게임 오버 기록의 이어하기 데이터는 폐기되었습니다.');
          return;
        }
        const base = createInitialState();
        this.state = Object.assign(base, parsed);
        this.state.flags = Object.assign(base.flags, parsed.flags || {});
        if (!Array.isArray(this.state.owned)) this.state.owned = [];
        if (!Array.isArray(this.state.preparedVials)) this.state.preparedVials = [];
        if (!Array.isArray(this.state.analysisReports)) this.state.analysisReports = [];
        if (!Array.isArray(this.state.unlockedCodex)) this.state.unlockedCodex = [];
        if (!Array.isArray(this.state.completedTimestamps)) this.state.completedTimestamps = [];
        if (!Array.isArray(this.state.preparedBatches)) this.state.preparedBatches = [];
        if (!Array.isArray(this.state.roomsUnlocked)) this.state.roomsUnlocked = ['office', 'lab'];
        if (!this.state.roomsUnlocked.includes('office')) this.state.roomsUnlocked.push('office');
        if (!this.state.roomsUnlocked.includes('lab')) this.state.roomsUnlocked.push('lab');
        if (!Array.isArray(this.state.machines)) this.state.machines = [];
        if (!Array.isArray(this.state.cases)) this.state.cases = [];
        if (!this.state.facilityCounts || typeof this.state.facilityCounts !== 'object' || Array.isArray(this.state.facilityCounts)) {
          this.state.facilityCounts = {};
        }
        const defaultWbs = window.NFS.tycoon.createDefaultWorkbenches();
        this.state.workbenches =
          parsed.workbenches && typeof parsed.workbenches === 'object' && !Array.isArray(parsed.workbenches)
            ? { ...defaultWbs, ...parsed.workbenches }
            : defaultWbs;

        this.state.peakReliability = Math.max(
          typeof this.state.peakReliability === 'number' ? this.state.peakReliability : 0,
          typeof this.state.reliability === 'number' ? this.state.reliability : 90
        );
        if (typeof this.state.tutorialElapsedSec !== 'number') {
          this.state.tutorialElapsedSec = 0;
        }

        const pol = Object.assign(base.police, parsed.police && typeof parsed.police === 'object' ? parsed.police : {});
        if (this.state.mode === 'rush' && (!parsed.police || typeof parsed.police !== 'object')) {
          pol.visible = true;
          pol.x = 7;
          pol.y = 7;
          pol.dir = 'left';
        }
        pol.px = pol.x;
        pol.py = pol.y;
        this.state.police = pol;

        const { MAPS, COLS, ROWS, ROOM_SPAWNS } = window.NFS.maps;
        if (!MAPS[this.state.mapId] || !this.state.roomsUnlocked.includes(this.state.mapId)) {
          this.state.mapId = 'office';
        }

        const p = Object.assign(base.player, parsed.player && typeof parsed.player === 'object' ? parsed.player : {});
        p.x = Math.max(1, Math.min(COLS - 2, Math.round(p.x || 2)));
        p.y = Math.max(1, Math.min(ROWS - 2, Math.round(p.y || 2)));
        if (window.NFS.maps.isBlocked(this.state.mapId, p.x, p.y, this.state)) {
          const sp = ROOM_SPAWNS[this.state.mapId] || { x: 2, y: 2 };
          p.x = sp.x;
          p.y = sp.y;
        }
        p.px = p.x;
        p.py = p.y;
        p.moving = false;
        p.moveProgress = 0;
        p.fromX = p.x;
        p.fromY = p.y;
        p.toX = p.x;
        p.toY = p.y;
        p.stepFrame = 0;
        this.state.player = p;

        this.started = true;
        this.cutsceneLock = false;
        this.newsFlashTimer = 0;
        this.autoPath = [];
        this.pendingInteract = null;
        this.keys = {};
        this.codes = {};
        this.gameOverHandled = false;
        this.togglePause(false);
        if (window.NFS.ui.closeDialogue) window.NFS.ui.closeDialogue();
        window.NFS.ui.resetAIHistory();
        document.getElementById('title-screen').classList.add('hidden');
        document.getElementById('hud-bar').classList.remove('hidden');
        document.getElementById('tactical-dock').classList.remove('hidden');
        this.refreshHUDAndDock();
        this.syncSceneBGM();
        window.NFS.ui.toast('📂 저장된 게임을 불러왔습니다!');
        if (!this.state.flags.openingDone && this.state.mode !== 'rush') {
          this.state.mapId = 'office';
          this.state.player.x = 2;
          this.state.player.y = 2;
          this.state.player.px = 2;
          this.state.player.py = 2;
          this.state.police = { visible: false, x: 5, y: 10, px: 5, py: 10, dir: 'up', stepFrame: 0 };
          this.runOpeningCutscene();
        }
      } catch (err) {
        this.startNewGame();
      }
    }

    /* ================= 오프닝 컷신 ================= */
    runOpeningCutscene() {
      this.cutsceneLock = true;
      const ui = window.NFS.ui;

      ui.startDialogue(
        [
          {
            speakerName: '내레이션',
            portrait: 'narrator',
            text: '평화로운 국과수의 오후...\n약독물 감정관 김동훈은 사무실에서 TV로 축구 경기를 보고 있다.'
          },
          {
            speakerName: '김동훈 감정관',
            portrait: 'kim',
            text: '크으~ 오늘 공격수 움직임 좋네! 오랜만에 한가한 오후다.'
          },
          {
            speakerName: 'TV 뉴스 속보',
            portrait: 'tv',
            onShow: () => {
              this.state.tvMode = 'news';
              this.newsFlashTimer = 36;
              window.NFS.audio.newsAlert();
              window.NFS.audio.playBGM('investigation');
            },
            text: '삐-뽀! [긴급 뉴스 속보]\n방금 전 우리 지역에서 의문의 "니코틴 살인사건"이 발생했습니다!\n현장에서 정체불명의 독극물 의심 액체가 발견되어 경찰이 수사에 착수했습니다!'
          },
          {
            speakerName: '김동훈 감정관',
            portrait: 'kim',
            text: '뭐?! 우리 지역에서 니코틴 살인사건이라고?!\n곧 경찰에서 감정을 의뢰해 오겠군...'
          }
        ],
        () => {
          // 경찰관 입장 연출 (10 x 12 사무실)
          this.walkPolicePath(
            [
              { x: 5, y: 9 },
              { x: 3, y: 9 },
              { x: 3, y: 2 }
            ],
            () => {
              this.state.police.dir = 'left';
              this.state.player.dir = 'right';
              ui.startDialogue(
                [
                  {
                    speakerName: '형사 (지역 경찰서)',
                    portrait: 'police',
                    text: '김동훈 감정관님! 방금 뉴스 보셨습니까?\n니코틴 살인사건과 관련해 긴급 감정을 요청드리러 왔습니다!'
                  },
                  {
                    speakerName: '형사 (지역 경찰서)',
                    portrait: 'police',
                    onShow: () => {
                      this.state.evidenceDelivered = true;
                      window.NFS.audio.confirm();
                    },
                    text: '현장에서 발견된 의심 액체(니코틴 원액 추정)를 회의 테이블에 인계했습니다.\n이 현장품에서 니코틴 성분이 검출되는지 신속히 분석해 주십시오!'
                  },
                  {
                    speakerName: '김동훈 감정관',
                    portrait: 'kim',
                    text: '알겠습니다, 형사님. 바로 분석에 착수하겠습니다.\n(니코틴은 우리 가상의 지역 국과수에선 아직 다뤄본 적이 없는 물질이군...)'
                  },
                  {
                    speakerName: '김동훈 감정관',
                    portrait: 'kim',
                    text: '(게다가 우리 연구소는 문을 연 지 얼마 되지 않아 실험실엔 아무 장비도 없다.\n우리에게 주어진 것은 개소 예산 50억 원과 약독물 전문가인 나 김동훈 뿐!)'
                  },
                  {
                    speakerName: '김동훈 감정관',
                    portrait: 'kim',
                    text: '(먼저 사무실 위쪽 책상의 PC에서 AI(제미나이)에게 니코틴 분석법을 물어보고,\n장비·시약 구매 사이트에서 필요한 물품을 구비한 뒤 실험실로 가자!)'
                  }
                ],
                () => {
                  // 경찰관 회의 테이블 옆 대기 위치로 이동
                  this.walkPolicePath(
                    [
                      { x: 3, y: 5 },
                      { x: 7, y: 5 },
                      { x: 7, y: 7 }
                    ],
                    () => {
                      this.state.police.dir = 'left';
                      this.state.flags.openingDone = true;
                      this.cutsceneLock = false;
                      this.refreshHUDAndDock();
                      window.NFS.ui.toast('🎯 퀘스트 시작: 사무실 PC에서 AI(제미나이)에게 질문하세요!');
                    }
                  );
                }
              );
            }
          );
        }
      );
    }

    walkPolicePath(waypoints, onDone) {
      const pol = this.state.police;
      pol.visible = true;
      // 1타일 단위 스텝으로 확장해 부드럽게 걷도록 보정
      const steps = [];
      let cx = pol.x;
      let cy = pol.y;
      for (const wp of waypoints) {
        while (cx !== wp.x || cy !== wp.y) {
          if (cx !== wp.x) cx += Math.sign(wp.x - cx);
          else if (cy !== wp.y) cy += Math.sign(wp.y - cy);
          steps.push({ x: cx, y: cy });
        }
      }
      if (steps.length === 0) {
        if (onDone) onDone();
        return;
      }

      let idx = 0;
      const stepNext = () => {
        if (idx >= steps.length) {
          pol.stepFrame = 0;
          if (onDone) onDone();
          return;
        }
        const target = steps[idx++];
        const dx = target.x - pol.x;
        const dy = target.y - pol.y;
        if (Math.abs(dx) >= Math.abs(dy)) {
          pol.dir = dx >= 0 ? 'right' : 'left';
        } else {
          pol.dir = dy >= 0 ? 'down' : 'up';
        }

        const startX = pol.x;
        const startY = pol.y;
        let prog = 0;
        const anim = setInterval(() => {
          if (!this.started) {
            clearInterval(anim);
            return;
          }
          if (this.paused || (window.NFS.ui && window.NFS.ui.exitConfirmOpen)) return;
          prog += 0.2;
          pol.px = startX + (target.x - startX) * Math.min(1, prog);
          pol.py = startY + (target.y - startY) * Math.min(1, prog);
          pol.stepFrame = (pol.stepFrame + 1) % 4;
          if (prog >= 1) {
            clearInterval(anim);
            pol.x = target.x;
            pol.y = target.y;
            pol.px = target.x;
            pol.py = target.y;
            stepNext();
          }
        }, 32);
      };
      stepNext();
    }

    /* ================= 입력 & 클릭 길찾기 ================= */
    bindInputs() {
      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        this.keys[key] = true;
        if (e.code) this.codes[e.code] = true;

        if (!this.started) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        if (key === 'p' && !e.repeat && !['input', 'textarea'].includes((document.activeElement?.tagName || '').toLowerCase())) {
          e.preventDefault();
          this.togglePause();
          return;
        }

        if (this.paused) return;

        if (key === 'escape' && !e.repeat && window.NFS.ui.modalOpen && !this.state.gameOver) {
          window.NFS.ui.closeModal();
          return;
        }

        if (window.NFS.ui.modalOpen) return;

        // 숫자키 1~4 구역 빠른 전환 (스타크래프트 부대지정)
        if (!e.repeat && !this.cutsceneLock && !window.NFS.ui.isDialogueActive()) {
          const roomKeys = { '1': 'office', '2': 'lab', '3': 'lab2', '4': 'utility' };
          if (roomKeys[key]) {
            this.switchRoom(roomKeys[key]);
            return;
          }
        }

        if (!e.repeat && (key === ' ' || key === 'enter' || key === 'z')) {
          e.preventDefault();
          if (window.NFS.ui.isDialogueActive()) {
            window.NFS.ui.advanceDialogue();
          } else if (!this.cutsceneLock) {
            this.tryInteract();
          }
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.key.toLowerCase()] = false;
        if (e.code) this.codes[e.code] = false;
      });

      window.addEventListener('blur', () => {
        this.keys = {};
        this.codes = {};
      });

      // 캔버스 터치/클릭 이동 & 오브젝트 원탭 상호작용 (D-pad 제거)
      this.canvas.addEventListener('click', (e) => {
        if (!this.started || this.paused || window.NFS.ui.modalOpen) return;
        if (window.NFS.ui.isDialogueActive()) {
          window.NFS.ui.advanceDialogue();
          return;
        }
        if (this.cutsceneLock) return;

        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        const cx = (e.clientX - rect.left) * scaleX;
        const cy = (e.clientY - rect.top) * scaleY;
        const tx = Math.floor(cx / window.NFS.maps.TILE_SIZE);
        const ty = Math.floor(cy / window.NFS.maps.TILE_SIZE);

        this.handleCanvasTileClick(tx, ty);
      });
    }

    isUnlockedPortal(map, tx, ty) {
      const portal = map.portals.find((pt) => pt.x === tx && pt.y === ty);
      if (!portal) return false;
      if (portal.reqRoom && !(this.state.roomsUnlocked || ['office', 'lab']).includes(portal.reqRoom)) {
        return false;
      }
      return true;
    }

    handleCanvasTileClick(tx, ty) {
      const { MAPS, isBlocked } = window.NFS.maps;
      const map = MAPS[this.state.mapId];
      const p = this.state.player;
      const startX = p.moving ? p.toX : p.x;
      const startY = p.moving ? p.toY : p.y;

      // 클릭한 타일에 오브젝트나 경찰 NPC가 있는지 확인
      let clickedTarget = null;
      if (
        this.state.mapId === 'office' &&
        this.state.police.visible &&
        Math.round(this.state.police.x) === tx &&
        Math.round(this.state.police.y) === ty
      ) {
        clickedTarget = { type: 'npc', id: 'police', x: tx, y: ty, w: 1, h: 1 };
      } else {
        for (const obj of map.objects) {
          if (obj.kind === 'workbench_slot' && this.state.mode !== 'rush') continue;
          if (tx >= obj.x && tx < obj.x + obj.w && ty >= obj.y && ty < obj.y + obj.h) {
            clickedTarget = { type: 'object', obj, x: obj.x, y: obj.y, w: obj.w, h: obj.h };
            break;
          }
        }
      }

      if (clickedTarget) {
        // 인접한 빈 타일 중 가장 가까운 곳으로 이동 후 상호작용
        const candidates = [];
        for (let ox = clickedTarget.x; ox < clickedTarget.x + clickedTarget.w; ox++) {
          for (let oy = clickedTarget.y; oy < clickedTarget.y + clickedTarget.h; oy++) {
            const adj = [
              { x: ox, y: oy + 1, dir: 'up' },
              { x: ox, y: oy - 1, dir: 'down' },
              { x: ox - 1, y: oy, dir: 'right' },
              { x: ox + 1, y: oy, dir: 'left' }
            ];
            for (const c of adj) {
              if (!isBlocked(this.state.mapId, c.x, c.y, this.state)) {
                candidates.push(c);
              }
            }
          }
        }
        if (candidates.length === 0) return;
        candidates.sort(
          (a, b) => Math.abs(a.x - startX) + Math.abs(a.y - startY) - (Math.abs(b.x - startX) + Math.abs(b.y - startY))
        );
        const already = candidates.find((c) => c.x === startX && c.y === startY);
        if (already) {
          if (p.moving) {
            this.autoPath = [];
            this.pendingInteract = already.dir;
          } else {
            p.dir = already.dir;
            this.tryInteract();
          }
          return;
        }
        let bestCand = null;
        let bestPath = null;
        for (const cand of candidates) {
          const candidatePath = this.findPath(startX, startY, cand.x, cand.y);
          if (candidatePath && (!bestPath || candidatePath.length < bestPath.length)) {
            bestPath = candidatePath;
            bestCand = cand;
          }
        }
        if (bestPath && bestCand) {
          this.autoPath = bestPath;
          this.pendingInteract = bestCand.dir;
        }
        return;
      }

      // 포탈 타일 클릭 허용 (미해금 포탈 차단 및 안내)
      const portalObj = map.portals.find((pt) => pt.x === tx && pt.y === ty);
      if (portalObj && !this.isUnlockedPortal(map, tx, ty)) {
        window.NFS.audio.error();
        window.NFS.ui.toast('🔒 제2실험실(5억 원)을 증축하면 개방됩니다.');
        return;
      }
      if (portalObj || !isBlocked(this.state.mapId, tx, ty, this.state)) {
        const path = this.findPath(startX, startY, tx, ty, true);
        if (path) {
          this.autoPath = path;
          this.pendingInteract = null;
        }
      }
    }

    findPath(sx, sy, gx, gy, allowGoalPortal = false) {
      const { MAPS, isBlocked } = window.NFS.maps;
      const map = MAPS[this.state.mapId];
      const queue = [{ x: sx, y: sy, path: [] }];
      const visited = new Set([`${sx},${sy}`]);

      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur.x === gx && cur.y === gy) return cur.path;

        const dirs = [
          { dx: 0, dy: -1, dir: 'up' },
          { dx: 0, dy: 1, dir: 'down' },
          { dx: -1, dy: 0, dir: 'left' },
          { dx: 1, dy: 0, dir: 'right' }
        ];
        for (const d of dirs) {
          const nx = cur.x + d.dx;
          const ny = cur.y + d.dy;
          const key = `${nx},${ny}`;
          if (visited.has(key)) continue;
          const isPortalGoal = allowGoalPortal && nx === gx && ny === gy && this.isUnlockedPortal(map, nx, ny);
          if (!isPortalGoal && isBlocked(this.state.mapId, nx, ny, this.state)) continue;
          visited.add(key);
          queue.push({ x: nx, y: ny, path: [...cur.path, { x: nx, y: ny, dir: d.dir }] });
        }
      }
      return null;
    }

    /* ================= 상호작용 로직 ================= */
    tryInteract() {
      const target = window.NFS.maps.findInteractiveTarget(
        this.state.mapId,
        this.state.player.x,
        this.state.player.y,
        this.state.player.dir,
        this.state
      );
      if (!target) return;

      const ui = window.NFS.ui;
      window.NFS.audio.confirm();

      if (target.type === 'npc' && target.id === 'police') {
        this.handlePoliceTalk();
        return;
      }

      const obj = target.obj;
      switch (obj.interact) {
        case 'pc':
          ui.openPCModal(this.state, this.state.mode === 'rush' ? 'nfis' : 'ai');
          break;
        case 'workbench':
          this.openWorkbenchWithTutorialBrief(obj.id);
          break;
        case 'workbench_slot':
          if (this.state.workbenches && this.state.workbenches[obj.workbenchSlot]) {
            ui.openWorkbenchModal(this.state, obj.workbenchSlot);
          } else {
            ui.toast('🧪 빈 실험대 슬롯입니다. PC [시약·설비몰]에서 [실험대 추가]를 구매하세요!');
          }
          break;
        case 'machine':
          ui.openMachineModal(this.state, obj.machineSlot);
          break;
        case 'gcms':
          ui.openGCMSModal(this.state);
          break;
        case 'fridge':
          ui.startDialogue([
            {
              speakerName: '증거물 냉장고',
              portrait: 'kim',
              text:
                this.state.mode === 'rush'
                  ? `현재 증거물 보관 현황: ${this.state.fridgeUsed || 0} / ${this.state.fridgeMax || 12}건.\n포화 시 신규 의뢰 수령이 중단되고 신뢰도가 하락하므로 사무실 PC에서 증설하세요.`
                  : '감정 완료된 증거물을 보관하는 냉장고다.'
            }
          ]);
          break;
        case 'power':
          ui.startDialogue([
            {
              speakerName: '실험실 전기설비',
              portrait: 'kim',
              text:
                this.state.mode === 'rush'
                  ? `현재 사용 전력: ${window.NFS.tycoon.getPowerUsed(this.state)} / ${this.state.powerMax || 6} kW.\n대형 장비 증설 시 사무실 PC에서 전기설비를 추가하세요.`
                  : '실험실 전력 분전반이다.'
            }
          ]);
          break;
        case 'clean_station':
          ui.startDialogue([
            {
              speakerName: '유지보수 스테이션',
              portrait: 'kim',
              text: '장비 소모품(라이너·컬럼·이온소스·펌프)이 보관되어 있는 정비 구역이다.'
            }
          ]);
          break;
        case 'honor_board':
          ui.openHonorModal(this.state);
          break;
        case 'tv':
          ui.startDialogue([
            {
              speakerName: 'TV 화면',
              portrait: 'tv',
              text:
                this.state.tvMode === 'news'
                  ? '[속보] 관내 니코틴 살인사건 수사 중! 국과수 약독물 감정 결과에 지역 사회의 이목이 집중되고 있습니다.'
                  : '축구 경기 중계가 나오고 있다.'
            }
          ]);
          break;
        case 'meeting_table':
          ui.startDialogue([
            {
              speakerName: '회의 테이블',
              portrait: 'kim',
              text: this.state.evidenceDelivered
                ? '증거물 상자 안에 [사건 #01 현장 수거 의심 액체 (니코틴 원액 추정)] 시료가 보관되어 있다.\n실험실에서 전처리 레시피를 조합해 GC-MS로 분석하자!'
                : '깔끔한 회의 테이블이다.'
            }
          ]);
          break;
        case 'bookshelf':
          ui.startDialogue([
            {
              speakerName: '약독물 참고서적',
              portrait: 'kim',
              text: '[약독물 추출법 요약]\n• 1단계 단순희석: 기초시약+기초재료 (고농도 원액)\n• 2단계 LLE: 기초세트 + 원심분리기 (위내용물; 소변은 질소농축 추가)\n• 3단계 SPE: 고급세트 + 질소농축기 (혈액 등 최고 정밀 전처리)'
            }
          ]);
          break;
        case 'sofa':
          ui.startDialogue([{ speakerName: '김동훈 감정관', portrait: 'kim', text: '사건을 해결하기 전까진 쉴 틈이 없다!' }]);
          break;
        case 'plant':
          ui.startDialogue([{ speakerName: '김동훈 감정관', portrait: 'kim', text: '개소 기념으로 선물받은 화분이다. 싱싱하게 자라고 있다.' }]);
          break;
        case 'equip_centrifuge':
          ui.startDialogue([
            {
              speakerName: '장비 구역',
              portrait: 'kim',
              text: this.state.owned.includes('centrifuge')
                ? '고속 원심분리기가 정상 가동 대기 중입니다. (LLE 전처리에 활용됩니다)'
                : '비어 있는 [원심분리기] 설치 구역입니다. 사무실 PC에서 구매할 수 있습니다.'
            }
          ]);
          break;
        case 'equip_nitrogen':
          ui.startDialogue([
            {
              speakerName: '장비 구역',
              portrait: 'kim',
              text: this.state.owned.includes('nitrogen_evap')
                ? '질소농축기가 정상 가동 대기 중입니다. (소변 LLE · 혈액 SPE 질소농축에 활용됩니다)'
                : '비어 있는 [질소농축기] 설치 구역입니다. 사무실 PC에서 구매할 수 있습니다.'
            }
          ]);
          break;
        case 'equip_autospe':
          ui.startDialogue([
            {
              speakerName: '장비 구역',
              portrait: 'kim',
              text: this.state.owned.includes('auto_spe')
                ? '자동전처리장비(Auto-SPE)가 가동 중입니다! SPE 전처리 시간이 대폭 단축됩니다.'
                : '비어 있는 [자동전처리장비] 설치 구역입니다. SPE 시간 절약을 위해 사무실 PC에서 구매할 수 있습니다.'
            }
          ]);
          break;
      }
    }

    openWorkbenchWithTutorialBrief(workbenchId) {
      const ui = window.NFS.ui;
      if (this.state.mode === 'rush') {
        ui.openWorkbenchModal(this.state, workbenchId);
        return;
      }
      const f = this.state.flags || (this.state.flags = {});
      let flagKey = null;
      let lines = null;

      if (!f.quest1Done && !f.tutPrepBrief1) {
        flagKey = 'tutPrepBrief1';
        lines = [
          {
            speakerName: '김동훈 감정관',
            portrait: 'kim',
            text: '우리가 사용하는 추출법은 크게 3가지가 있어.\n단순희석, LLE(액상 분리 추출), SPE(고상 추출)가 있지. 뒤로 갈수록 방해 물질을 정교하게 걸러내 더 정밀한 시험이 가능하다구!'
          },
          {
            speakerName: '김동훈 감정관',
            portrait: 'kim',
            text: '시료의 농도와 방해물 정도에 따른 원리를 이해하면 암기도 훨씬 쉽지.\n이번 현장품(의심 액체)은 고농도 원액이니, 간단히 [단순희석]만 해서 GC-MS로 분석하면 되겠군!'
          }
        ];
      } else if (f.quest1Done && !f.quest2Done && !f.tutPrepBrief2) {
        flagKey = 'tutPrepBrief2';
        lines = [
          {
            speakerName: '김동훈 감정관',
            portrait: 'kim',
            text: '위 내용물은 아직 약물 농도가 높은 편이지만, 다른 방해물질이 많아 단순희석만 하면 노이즈가 생겨.\n그러니 [LLE(액상 분리 추출)]로 방해물질을 걸러내는 게 적절해!'
          }
        ];
      } else if (f.quest2Done && !f.quest3Done && !f.tutPrepBrief3) {
        flagKey = 'tutPrepBrief3';
        lines = [
          {
            speakerName: '김동훈 감정관',
            portrait: 'kim',
            text: '혈액에는 방해물질도 많고, 약 성분은 극미량만 존재해.\n시간이 오래 걸리더라도 가장 정밀한 [SPE(고상 추출)] 후 [질소농축] 과정까지 거쳐야 확실히 검출할 수 있어!'
          }
        ];
      }

      if (lines && flagKey) {
        ui.startDialogue(lines, () => {
          f[flagKey] = true;
          ui.openWorkbenchModal(this.state, workbenchId);
        });
        return;
      }
      ui.openWorkbenchModal(this.state, workbenchId);
    }

    handlePoliceTalk() {
      const ui = window.NFS.ui;
      const case1Report = this.state.analysisReports.find((r) => r.sampleId === 'case1_liquid');

      if (!this.state.flags.quest1Done && case1Report) {
        window.NFS.audio.fanfare();
        ui.startDialogue(
          [
            {
              speakerName: '김동훈 감정관',
              portrait: 'kim',
              text: `형사님! 현장 수거 의심 액체에 대한 감정이 완료되었습니다.\n${case1Report.methodName} 전처리 후 GC-MS 분석 결과, 고농도 "니코틴(Nicotine)"이 검출되었습니다! (일치율 ${case1Report.matchRate})`
            },
            {
              speakerName: '형사 (지역 경찰서)',
              portrait: 'police',
              text: '오오! 역시 약독물 전문가 김동훈 감정관님이십니다!\n아무 장비도 없던 신설 연구소에서 이렇게 빠르게 완벽한 감정서를 내주실 줄이야!'
            },
            {
              speakerName: '형사 (지역 경찰서)',
              portrait: 'police',
              text: '🎉 [퀘스트 1 클리어!] 이 결정적 증거로 즉시 수사에 속도를 내겠습니다!\n명예의 벽에도 첫 번째 신문 기사가 걸렸군요! 다음으로 경구 음독 확인을 위해 [위 내용물 시료](LLE 권장)를 감식해 주십시오!'
            }
          ],
          () => {
            this.state.flags.quest1Done = true;
            ui.updateHUD(this.state);
            ui.toast('🏆 퀘스트 1 클리어! 사무실 [명예의 벽]에 신문 스크랩이 추가되었습니다!');
          }
        );
        return;
      }

      // 퀘스트 2: 위 내용물 LLE 감식 완료 보고
      if (this.state.flags.quest1Done && this.state.flags.gastricAnalyzed && !this.state.flags.quest2Done) {
        window.NFS.audio.fanfare();
        ui.startDialogue(
          [
            {
              speakerName: '김동훈 감정관',
              portrait: 'kim',
              text: '형사님, 위 내용물 시료를 LLE(액상 분리 추출)로 정밀 분석한 결과 고농도 니코틴이 검출되었습니다! 피해자의 경구 음독이 확실합니다.'
            },
            {
              speakerName: '형사 (지역 경찰서)',
              portrait: 'police',
              text: '🎉 [퀘스트 2 클리어!] 위 내용물에서까지 니코틴이 검출되었군요! 명예의 벽에 특종 기사도 실렸습니다!'
            },
            {
              speakerName: '형사 (지역 경찰서)',
              portrait: 'police',
              text: '그런데 용의자 측 변호사가 "피해자는 원래 헤비 스모커였다"며 발뺌하고 있습니다!\n마지막으로 [피해자 혈액 시료]를 가장 정밀한 [SPE + 질소농축]으로 감식해 혈중 니코틴·코티닌 농도를 입증해 주십시오!'
            }
          ],
          () => {
            this.state.flags.quest2Done = true;
            ui.updateHUD(this.state);
            ui.toast('🏆 퀘스트 2 클리어! 이제 마지막 [혈액 시료]를 SPE+질소농축으로 감식하세요!');
          }
        );
        return;
      }

      // 퀘스트 3 이후: 흡연자 알리바이 반박 과학적 추리!
      if (this.state.flags.quest2Done && this.state.flags.bloodAnalyzed && !this.state.flags.rebuttalDone) {
        ui.startDialogue([
          {
            speakerName: '형사 (지역 경찰서)',
            portrait: 'police',
            text: '김동훈 감정관님! 큰일 났습니다!\n용의자 측 변호사가 "피해자는 평소 하루 두 갑씩 피우던 헤비 스모커였으니 혈액에서 니코틴이 나오는 건 당연하다"며 혐의를 부인하고 있습니다!'
          },
          {
            speakerName: '형사 (지역 경찰서)',
            portrait: 'police',
            text: '방금 SPE+질소농축으로 분석한 혈액 결과(니코틴 4.8 mg/L, 코티닌 0.18 mg/L)로 어떻게 반박하면 좋을까요?',
            choices: [
              {
                label: '단순 흡연자도 4.8 mg/L까지 나올 수 있으니 무혐의 처리합시다.',
                action: () => window.NFS.audio.error(),
                nextLines: [
                  {
                    speakerName: '김동훈 감정관',
                    portrait: 'kim',
                    text: '(잠깐! 4.8 mg/L는 치사량 2.0 mg/L의 2배가 넘고, 대사체인 코티닌이 극소량인 점을 다시 생각해 보자!)'
                  }
                ]
              },
              {
                label: '니코틴은 치사량(4.8 mg/L)인데 대사체 코티닌(0.18 mg/L)이 극소량입니다! 급성 독살 증거입니다!',
                action: () => {
                  window.NFS.audio.fanfare();
                  this.state.flags.rebuttalDone = true;
                  this.state.flags.quest3Done = true;
                },
                nextLines: [
                  {
                    speakerName: '형사 (지역 경찰서)',
                    portrait: 'police',
                    text: '아하!! 체내에서 코티닌으로 대사될 시간조차 없이 단시간에 고농도 니코틴이 투여되었다는 완벽한 과학적 반박이군요!'
                  },
                  {
                    speakerName: '형사 (지역 경찰서)',
                    portrait: 'police',
                    text: '🎉 [사건 완전 해결!] 용의자의 알리바이가 완전히 무너졌습니다!\n이제 하단 대시보드의 [⚡ 본편 무한 러시 모드 시작] 버튼으로 전국 의뢰를 맡아보십시오!'
                  }
                ]
              },
              {
                label: 'GC-MS 장비 오작동일 수도 있으니 재판에서 뺍시다.',
                action: () => window.NFS.audio.error(),
                nextLines: [
                  {
                    speakerName: '김동훈 감정관',
                    portrait: 'kim',
                    text: '(NIST 일치율 99.4%의 정밀 결과였다. 대사체 코티닌 비율로 논리적으로 반박해야 해!)'
                  }
                ]
              }
            ]
          }
        ], () => {
          ui.updateHUD(this.state);
          if (this.state.flags.rebuttalDone) {
            ui.toast('🏆 튜토리얼 완전 정복! [명예의 벽]과 [독극물 도감]을 확인해 보세요!');
          }
        });
        return;
      }

      if (this.state.flags.quest1Done) {
        ui.startDialogue([
          {
            speakerName: '형사 (지역 경찰서)',
            portrait: 'police',
            text: this.state.flags.quest3Done
              ? '김동훈 감정관님 덕분에 현장품, 위 내용물, 혈액(코티닌 비율 추리)까지 완벽히 입증했습니다! 명예의 벽에 표창장도 걸렸더군요!'
              : this.state.flags.quest2Done
              ? '위 내용물 감식 감사합니다! 이제 마지막으로 [혈액 시료]를 SPE + 질소농축으로 분석해 주십시오.'
              : '현장품 니코틴 검출 감사합니다! 다음으로 [위 내용물 시료]를 LLE로 분석해 보십시오.'
          }
        ]);
        return;
      }

      ui.startDialogue([
        {
          speakerName: '형사 (지역 경찰서)',
          portrait: 'police',
          text: '김동훈 감정관님, 현장품 니코틴 원액 분석 잘 부탁드립니다!\n먼저 사무실 PC에서 AI 자문을 구하고 장비와 시약을 구매해 보시는 건 어떨까요?'
        }
      ]);
    }

    /* ================= 메인 게임 루프 & 렌더링 ================= */
    update(dtSec) {
      if (this.paused || (window.NFS.ui && window.NFS.ui.exitConfirmOpen)) {
        this.keys = {};
        this.codes = {};
        return;
      }
      this.tick += 1;
      if (this.newsFlashTimer > 0) this.newsFlashTimer = Math.max(0, this.newsFlashTimer - dtSec * 60);

      // 본편 실시간 러시 타이머는 모달/미니게임 중에도 계속 진행
      if (this.started && !this.cutsceneLock && this.state.mode === 'rush' && !this.state.gameOver) {
        window.NFS.tycoon.tick(this.state, dtSec, {
          onToast: (msg) => window.NFS.ui.toast(msg),
          onSpawn: (c) => {
            window.NFS.audio.confirm();
            window.NFS.ui.toast(`🚓 신규 의뢰: ${c.id} ${c.sampleName}(${c.substanceName})`);
          },
          onMachineReady: (m) => {
            window.NFS.audio.fanfare();
            window.NFS.ui.toast(`❗ [${m.name}] 분석 완료! 장비에서 결과를 회수하세요.`);
          },
          onMachineFault: (m) => {
            window.NFS.audio.error();
            window.NFS.ui.toast(
              `🔧 [${m.name}] 고장 발생 (${(m.fault && m.fault.symptom) || '점검 필요'})! 장비에서 수리하세요.`,
              4500
            );
          },
          onWorkbenchReady: (wb) => {
            window.NFS.audio.fanfare();
            window.NFS.ui.toast(`❗ [${wb.name}] 전처리 완료! 실험대에서 시료를 회수하세요.`);
          }
        });
      } else if (this.started && !this.cutsceneLock && !this.state.gameOver) {
        this.state.tutorialElapsedSec = (this.state.tutorialElapsedSec || 0) + dtSec;
      }

      if (this.started && this.state.gameOver && !this.gameOverHandled) {
        this.gameOverHandled = true;
        this.clearSavedGame();
        if (window.NFS.ui.closeDialogue) window.NFS.ui.closeDialogue();
        window.NFS.audio.error();
        window.NFS.ui.openGameOverModal(
          this.state,
          () => this.startRushMode(true),
          () => this.returnToTitleScreen()
        );
      }

      if (this.started && !this.cutsceneLock && !this.state.gameOver) {
        this.uiSyncTimer += dtSec;
        if (this.uiSyncTimer >= 0.25) {
          this.uiSyncTimer = 0;
          this.refreshHUDAndDock();
        }
      }

      if (!this.started || this.cutsceneLock || window.NFS.ui.isDialogueActive() || window.NFS.ui.modalOpen || this.state.gameOver) {
        this.keys = {};
        this.codes = {};
        return;
      }

      const p = this.state.player;
      const { MAPS, isBlocked } = window.NFS.maps;

      if (p.moving) {
        p.moveProgress += dtSec * 10.8;
        p.px = p.fromX + (p.toX - p.fromX) * Math.min(1, p.moveProgress);
        p.py = p.fromY + (p.toY - p.fromY) * Math.min(1, p.moveProgress);
        if (Math.floor(p.moveProgress * 4) > 0) {
          p.stepFrame = Math.floor(this.tick / 5) % 4;
        }

        if (p.moveProgress >= 1) {
          p.x = p.toX;
          p.y = p.toY;
          p.px = p.x;
          p.py = p.y;
          p.moving = false;
          p.moveProgress = 0;

          // 포탈 체크
          const map = MAPS[this.state.mapId];
          const portal = map.portals.find((pt) => pt.x === p.x && pt.y === p.y);
          if (portal) {
            if (portal.reqRoom && !(this.state.roomsUnlocked || []).includes(portal.reqRoom)) {
              window.NFS.audio.error();
              window.NFS.ui.toast('🔒 아직 해금되지 않은 구역입니다.');
              return;
            }
            window.NFS.audio.door();
            this.autoPath = [];
            this.pendingInteract = null;
            this.state.mapId = portal.targetMap;
            p.x = portal.spawnX;
            p.y = portal.spawnY;
            p.px = portal.spawnX;
            p.py = portal.spawnY;
            p.dir = portal.spawnDir;
            this.syncSceneBGM();
            this.refreshHUDAndDock();
            return;
          }

          if (this.autoPath.length === 0 && this.pendingInteract) {
            p.dir = this.pendingInteract;
            this.pendingInteract = null;
            this.tryInteract();
          }
        }
        return;
      }

      // 자동 길찾기 우선
      if (this.autoPath.length > 0) {
        const nextStep = this.autoPath.shift();
        p.dir = nextStep.dir;
        this.beginStep(nextStep.x, nextStep.y);
        return;
      }

      // 키보드 이동 (한글 IME에서도 동작하도록 e.code 병행 확인)
      let dx = 0;
      let dy = 0;
      let dir = p.dir;
      if (this.codes['ArrowUp'] || this.codes['KeyW'] || this.keys['arrowup'] || this.keys['w']) {
        dy = -1;
        dir = 'up';
      } else if (this.codes['ArrowDown'] || this.codes['KeyS'] || this.keys['arrowdown'] || this.keys['s']) {
        dy = 1;
        dir = 'down';
      } else if (this.codes['ArrowLeft'] || this.codes['KeyA'] || this.keys['arrowleft'] || this.keys['a']) {
        dx = -1;
        dir = 'left';
      } else if (this.codes['ArrowRight'] || this.codes['KeyD'] || this.keys['arrowright'] || this.keys['d']) {
        dx = 1;
        dir = 'right';
      } else {
        p.stepFrame = 0;
        return;
      }

      p.dir = dir;
      const nx = p.x + dx;
      const ny = p.y + dy;
      const map = MAPS[this.state.mapId];
      const portalObj = map.portals.find((pt) => pt.x === nx && pt.y === ny);
      if (portalObj && !this.isUnlockedPortal(map, nx, ny)) {
        window.NFS.audio.error();
        window.NFS.ui.toast('🔒 제2실험실(5억 원)을 증축하면 개방됩니다.');
        return;
      }
      if (portalObj || !isBlocked(this.state.mapId, nx, ny, this.state)) {
        this.beginStep(nx, ny);
      }
    }

    beginStep(nx, ny) {
      const p = this.state.player;
      p.fromX = p.x;
      p.fromY = p.y;
      p.toX = nx;
      p.toY = ny;
      p.moving = true;
      p.moveProgress = 0;
    }

    render() {
      const ctx = this.ctx;
      const { MAPS, COLS, ROWS, TILE_SIZE, findInteractiveTarget } = window.NFS.maps;
      const { drawTile, drawMapObject, drawChibiCharacter } = window.NFS.sprites;

      // 타이틀 프리뷰 스프라이트 애니메이트
      const titleSpriteCanvas = document.getElementById('title-sprite-canvas');
      if (titleSpriteCanvas && !document.getElementById('title-screen').classList.contains('hidden')) {
        const tctx = titleSpriteCanvas.getContext('2d');
        tctx.imageSmoothingEnabled = false;
        tctx.clearRect(0, 0, 128, 96);
        drawChibiCharacter(tctx, 14, 18, 'kim', 'down', Math.floor(this.tick / 14) % 4, 3);
        drawChibiCharacter(tctx, 68, 18, 'police', 'down', 0, 3);
      }

      const map = MAPS[this.state.mapId];
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

      // 1. 타일 렌더
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          drawTile(ctx, c, r, map.tiles[r][c], map.id, this.tick);
        }
      }

      if (window.NFS.sprites.drawPathOverlay && this.autoPath.length > 0) {
        window.NFS.sprites.drawPathOverlay(ctx, this.autoPath, TILE_SIZE, this.tick);
      }

      // 문 안내 라벨
      ctx.save();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      for (const lbl of map.labels) {
        const portalAt = map.portals.find((pt) => pt.x === lbl.x && pt.y === lbl.y);
        const locked = portalAt && portalAt.reqRoom && !(this.state.roomsUnlocked || ['office', 'lab']).includes(portalAt.reqRoom);
        const labelText = locked ? '🔒 2실험실' : lbl.text;
        const lx = lbl.x * TILE_SIZE + TILE_SIZE / 2;
        const ly = lbl.y === 0 ? 15 : lbl.y * TILE_SIZE + 38;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(lx - 32, ly - 11, 64, 15);
        ctx.fillStyle = locked ? '#94a3b8' : '#fde047';
        ctx.fillText(labelText, lx, ly);
      }
      ctx.restore();

      // 2. 오브젝트 + 캐릭터 Y-정렬 렌더
      const drawables = [];
      for (const obj of map.objects) {
        drawables.push({
          sortY: obj.y + obj.h,
          draw: () => drawMapObject(ctx, obj, this.state, this.tick)
        });
      }

      if (this.state.mapId === 'office' && this.state.police.visible) {
        const pol = this.state.police;
        drawables.push({
          sortY: pol.py + 0.95,
          draw: () =>
            drawChibiCharacter(
              ctx,
              pol.px * TILE_SIZE,
              pol.py * TILE_SIZE - 10,
              'police',
              pol.dir,
              pol.stepFrame,
              3
            )
        });
      }

      const p = this.state.player;
      drawables.push({
        sortY: p.py + 0.95,
        draw: () =>
          drawChibiCharacter(
            ctx,
            p.px * TILE_SIZE,
            p.py * TILE_SIZE - 10,
            'kim',
            p.dir,
            p.moving ? p.stepFrame : 0,
            3
          )
      });

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (const d of drawables) d.draw();

      // 3. 인접 상호작용 말풍선 힌트
      if (this.started && !this.cutsceneLock && !window.NFS.ui.isDialogueActive() && !window.NFS.ui.modalOpen) {
        const target = findInteractiveTarget(this.state.mapId, p.x, p.y, p.dir, this.state);
        if (target) {
          let tx = p.px * TILE_SIZE + TILE_SIZE / 2;
          let ty = p.py * TILE_SIZE - 18;
          if (target.type === 'object') {
            tx = (target.obj.x + target.obj.w / 2) * TILE_SIZE;
            ty = target.obj.y * TILE_SIZE - 8;
          } else if (target.type === 'npc') {
            tx = this.state.police.px * TILE_SIZE + TILE_SIZE / 2;
            ty = this.state.police.py * TILE_SIZE - 18;
          }
          ty = Math.max(22, ty);

          const text = `▶ ${target.label}`;
          ctx.save();
          ctx.font = 'bold 11px sans-serif';
          const tw = ctx.measureText(text).width + 14;
          const bx = Math.max(8, Math.min(this.canvas.width - tw - 8, tx - tw / 2));
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.strokeStyle = '#ffd447';
          ctx.lineWidth = 2;
          ctx.fillRect(bx, ty - 16, tw, 20);
          ctx.strokeRect(bx, ty - 16, tw, 20);
          ctx.fillStyle = '#ffd447';
          ctx.textAlign = 'center';
          ctx.fillText(text, bx + tw / 2, ty - 2);
          ctx.restore();
        }
      }

      // 4. 뉴스 속보 플래시 효과
      if (this.newsFlashTimer > 0 && Math.floor(this.newsFlashTimer / 4) % 2 === 0) {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.24)';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    loop(timestamp = 0) {
      const now = timestamp || performance.now();
      const dtSec = this.lastFrameTime ? Math.min(0.1, Math.max(0, (now - this.lastFrameTime) / 1000)) : 1 / 60;
      this.lastFrameTime = now;

      this.update(dtSec);
      this.render();
      requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.NFS.engine = new GameEngine();
  });
})();
