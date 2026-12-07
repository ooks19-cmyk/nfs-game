(function () {
  window.NFS = window.NFS || {};

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRichText(text) {
    return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }

  class UIManager {
    constructor() {
      this.dialogueQueue = [];
      this.currentLine = null;
      this.typingTimer = null;
      this.charIndex = 0;
      this.isTyping = false;
      this.onDialogueComplete = null;
      this.modalOpen = false;
      this.modalLocked = false;
      this.lastDockHtml = '';
      this.dockEnterRushCb = null;
      this.onStateChange = null;
      this.activeIntervals = [];
      this.resetAIHistory();

      this.bindBaseEvents();
    }

    resetAIHistory() {
      this.aiHistory = [
        {
          role: 'bot',
          text: '안녕하세요, 김동훈 감정관님! **Gemini 약독물 분석 AI**입니다.\n니코틴 살인사건 시료 분석 방법이나 추출법, 코티닌 감별, 필요 장비에 대해 무엇이든 물어보세요.'
        }
      ];
    }

    registerInterval(id) {
      this.activeIntervals.push(id);
      return id;
    }

    clearActiveIntervals() {
      while (this.activeIntervals.length > 0) {
        clearInterval(this.activeIntervals.pop());
      }
    }

    bindBaseEvents() {
      const nextBtn = document.getElementById('dialogue-next-btn');
      const dialogueBox = document.getElementById('dialogue-box');
      if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.advanceDialogue();
        });
      }
      if (dialogueBox) {
        dialogueBox.addEventListener('click', (e) => {
          if (e.target.closest('.dialogue-choices button')) return;
          this.advanceDialogue();
        });
      }

      const closeBtn = document.getElementById('modal-close-btn');
      const backdrop = document.getElementById('modal-backdrop');
      if (closeBtn) closeBtn.addEventListener('click', () => this.closeModal());
      if (backdrop) {
        backdrop.addEventListener('click', (e) => {
          if (e.target === backdrop && !this.modalLocked) this.closeModal();
        });
      }

      const dockBody = document.getElementById('dock-body');
      if (dockBody) {
        dockBody.addEventListener('click', (e) => {
          if (e.target.closest('#btn-enter-rush-dock') && this.dockEnterRushCb) {
            this.dockEnterRushCb();
          }
        });
      }

      this.bindTooltipEvents();
    }

    bindTooltipEvents() {
      this.activeTooltipTarget = null;

      document.addEventListener('pointerover', (e) => {
        const target = e.target.closest('[data-tt-title]');
        if (!target) return;
        this.activeTooltipTarget = target;
        this.showTooltip(target, e.clientX, e.clientY);
      });

      document.addEventListener('pointermove', (e) => {
        if (!this.activeTooltipTarget) return;
        const target = e.target.closest('[data-tt-title]');
        if (target !== this.activeTooltipTarget) {
          if (target) {
            this.activeTooltipTarget = target;
            this.showTooltip(target, e.clientX, e.clientY);
          } else {
            this.hideTooltip();
          }
          return;
        }
        this.positionTooltip(e.clientX, e.clientY);
      });

      document.addEventListener('pointerout', (e) => {
        if (!this.activeTooltipTarget) return;
        const related = e.relatedTarget ? e.relatedTarget.closest('[data-tt-title]') : null;
        if (related !== this.activeTooltipTarget) {
          this.hideTooltip();
        }
      });

      document.addEventListener('focusin', (e) => {
        const target = e.target.closest('[data-tt-title]');
        if (!target) return;
        this.activeTooltipTarget = target;
        const rect = target.getBoundingClientRect();
        this.showTooltip(target, rect.right, rect.top);
      });

      document.addEventListener('focusout', (e) => {
        if (!this.activeTooltipTarget) return;
        const related = e.relatedTarget ? e.relatedTarget.closest('[data-tt-title]') : null;
        if (related !== this.activeTooltipTarget) {
          this.hideTooltip();
        }
      });
    }

    showTooltip(el, clientX, clientY) {
      const tip = document.getElementById('ui-tooltip');
      if (!tip || !el) return;
      const title = el.dataset.ttTitle || '';
      const meta = el.dataset.ttMeta || '';
      const body = el.dataset.ttBody || '';
      const extra = el.dataset.ttExtra || '';

      const nl2br = (txt) => escapeHtml(txt).replace(/\n/g, '<br/>');
      tip.innerHTML = `
        <div class="tt-title">${nl2br(title)}</div>
        ${meta ? `<div class="tt-meta">${nl2br(meta)}</div>` : ''}
        ${body ? `<div class="tt-body">${nl2br(body)}</div>` : ''}
        ${extra ? `<div class="tt-extra">${nl2br(extra)}</div>` : ''}
      `;
      tip.classList.remove('hidden');
      this.positionTooltip(clientX, clientY);
    }

    positionTooltip(clientX, clientY) {
      const tip = document.getElementById('ui-tooltip');
      if (!tip || tip.classList.contains('hidden')) return;
      const pad = 8;
      const offset = 14;
      const rect = tip.getBoundingClientRect();

      let left = (typeof clientX === 'number' ? clientX : 0) + offset;
      let top = (typeof clientY === 'number' ? clientY : 0) + offset;

      if (left + rect.width > window.innerWidth - pad) {
        left = (typeof clientX === 'number' ? clientX : window.innerWidth) - rect.width - offset;
      }
      if (top + rect.height > window.innerHeight - pad) {
        top = (typeof clientY === 'number' ? clientY : window.innerHeight) - rect.height - offset;
      }

      left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, left));
      top = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, top));

      tip.style.left = `${Math.round(left)}px`;
      tip.style.top = `${Math.round(top)}px`;
    }

    hideTooltip() {
      this.activeTooltipTarget = null;
      const tip = document.getElementById('ui-tooltip');
      if (tip) tip.classList.add('hidden');
    }

    toast(message) {
      const container = document.getElementById('toast-container');
      if (!container) return;
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = message;
      container.appendChild(el);
      setTimeout(() => {
        el.remove();
      }, 3000);
    }

    updateHUD(state) {
      const { formatKRW } = window.NFS.data;
      const tycoon = window.NFS.tycoon;
      const hudLoc = document.getElementById('hud-location');
      const hudBudget = document.getElementById('hud-budget');
      const hudQuest = document.getElementById('hud-quest');
      const relWrap = document.getElementById('hud-reliability-wrap');
      const relTxt = document.getElementById('hud-reliability');
      const relFill = document.getElementById('hud-rel-fill');
      const hudPower = document.getElementById('hud-power');
      const hudFridge = document.getElementById('hud-fridge');
      const hudRate = document.getElementById('hud-rate');

      const locNames = {
        office: '📍 사무실',
        lab: '🧪 1실험실',
        lab2: '🧪 2실험실',
        utility: '⚡ 설비동'
      };
      if (hudLoc) hudLoc.textContent = locNames[state.mapId] || '📍 사무실';
      if (hudBudget) hudBudget.textContent = `💰 ${formatKRW(state.budget)}`;

      const isRush = state.mode === 'rush';
      if (relWrap) relWrap.classList.toggle('hidden', !isRush);
      if (hudPower) hudPower.classList.toggle('hidden', !isRush);
      if (hudFridge) hudFridge.classList.toggle('hidden', !isRush);
      if (hudRate) hudRate.classList.toggle('hidden', !isRush);
      if (hudQuest) hudQuest.classList.toggle('hidden', isRush);

      if (isRush && tycoon) {
        const rel = state.reliability ?? 90.0;
        if (relTxt) relTxt.textContent = `${rel.toFixed(1)}%`;
        if (relFill) relFill.style.width = `${Math.max(0, Math.min(100, rel))}%`;
        if (relWrap) {
          relWrap.classList.toggle('warn', rel > 82 && rel <= 85);
          relWrap.classList.toggle('danger', rel <= 82);
        }
        if (hudPower) hudPower.textContent = `⚡ ${tycoon.getPowerUsed(state)}/${state.powerMax || 6}kW`;
        if (hudFridge) hudFridge.textContent = `🧊 ${state.fridgeUsed || 0}/${state.fridgeMax || 12}`;
        if (hudRate) hudRate.textContent = `⏱ ${tycoon.getCasesPerHour(state).toFixed(1)}/h`;
      } else if (hudQuest) {
        hudQuest.textContent = `🎯 ${this.getCurrentObjectiveText(state)}`;
      }
    }

    updateTacticalDock(state, onSelectRoom, onEnterRush) {
      const dock = document.getElementById('tactical-dock');
      if (!dock) return;

      const roomBtns = dock.querySelectorAll('#room-tabs .room-tab-btn');
      const unlocked = state.roomsUnlocked || ['office', 'lab'];
      const machines = state.machines || [];
      const workbenches = state.workbenches ? Object.values(state.workbenches) : [];

      roomBtns.forEach((btn) => {
        const room = btn.dataset.room;
        const isUnlocked = unlocked.includes(room);
        const hasPickup =
          machines.some((m) => m.mapId === room && m.status === 'ready_pickup') ||
          workbenches.some((wb) => wb && wb.mapId === room && wb.status === 'ready_pickup');
        const hasFault = machines.some((m) => m.mapId === room && m.status === 'fault');
        btn.classList.toggle('active', state.mapId === room);
        btn.classList.toggle('locked', !isUnlocked);
        btn.classList.toggle('alert', hasPickup);
        btn.classList.toggle('fault', hasFault);

        const baseNames = { office: '1 사무실', lab: '2 1실험실', lab2: '3 2실험실', utility: '4 설비동' };
        let label = baseNames[room] || room;
        if (!isUnlocked) label += ' 🔒';
        else if (hasFault) label += ' 🔧';
        else if (hasPickup) label += ' !';
        btn.textContent = label;

        if (!btn.dataset.bound && onSelectRoom) {
          btn.dataset.bound = '1';
          btn.addEventListener('click', () => onSelectRoom(room));
        }
      });

      const body = document.getElementById('dock-body');
      if (!body) return;
      this.dockEnterRushCb = onEnterRush || null;

      if (state.mode !== 'rush') {
        const objText = this.getCurrentObjectiveText(state);
        const canRush = Boolean(state.flags && state.flags.quest3Done);
        const nextHtml = `
          <div class="dock-section-title">
            <span>📘 튜토리얼 진행 가이드</span>
            <span>${state.flags.quest3Done ? '3/3 완료' : '진행 중'}</span>
          </div>
          <div class="dock-card">
            <div style="color:#e0f2fe;line-height:1.45;">${escapeHtml(objText)}</div>
            <div style="color:#93c5fd;font-size:10.5px;">화면을 터치해 이동하고 오브젝트를 원탭해 조작하세요.</div>
          </div>
          ${
            canRush
              ? `<button class="pixel-btn success small" id="btn-enter-rush-dock">⚡ 본편 무한 러시 모드 시작하기!</button>`
              : ''
          }
        `;
        if (nextHtml !== this.lastDockHtml) {
          this.lastDockHtml = nextHtml;
          body.innerHTML = nextHtml;
        }
        return;
      }

      const prevScroll = body.scrollTop;
      const activeCases = (state.cases || []).filter((c) => c.status !== 'completed');
      const statusTextMap = {
        received: '접수됨',
        observed: '성상완료',
        designed: '디자인완료',
        sequenced: '시퀀스완료',
        prepping: '전처리중',
        prep_ready: '! 시료회수대기',
        prepped: '전처리완료(주입대기)',
        analyzing: '분석중',
        ready_pickup: '! 회수대기',
        collected: '감정서대기'
      };

      const rushHtml = `
        <div class="dock-section-title">
          <span>📋 실시간 의뢰 (${activeCases.length}건)</span>
          <span style="color:#fde047;">완료 ${state.completedCount || 0}건</span>
        </div>
        <div class="dock-grid">
          ${
            activeCases.length === 0
              ? '<div class="dock-card" style="color:#94a3b8;">새로운 경찰 의뢰 대기 중...</div>'
              : activeCases
                  .slice(0, 4)
                  .map((c) => {
                    const pct = c.deadlineSec > 0 ? Math.max(0, Math.min(100, (c.remainingSec / c.deadlineSec) * 100)) : 0;
                    const isOverdue = c.remainingSec <= 0;
                    const timeText = isOverdue
                      ? `지연 +${Math.ceil(Math.abs(c.remainingSec))}s`
                      : `${Math.ceil(c.remainingSec)}s`;
                    const isLow = isOverdue || c.remainingSec <= 30 || c.urgent;
                    const showProto =
                      window.NFS.tycoon && window.NFS.tycoon.isProtocolHintVisible
                        ? window.NFS.tycoon.isProtocolHintVisible(c)
                        : false;
                    return `
                      <div class="dock-card ${c.urgent || isOverdue ? 'urgent' : ''} ${c.status === 'ready_pickup' || c.status === 'prep_ready' ? 'ready' : ''}">
                        <div class="dock-card-top">
                          <span>${c.urgent ? '🚨' : isOverdue ? '⏰' : ''}${escapeHtml(c.id)} · ${escapeHtml(c.sampleName)}(${escapeHtml(c.substanceName)})</span>
                          <span style="color:${isLow ? '#fca5a5' : '#7dd3fc'};">${timeText}</span>
                        </div>
                        <div style="display:flex;justify-content:space-between;font-size:10px;color:#cbd5e1;">
                          <span>${escapeHtml(statusTextMap[c.status] || c.status)}</span>
                          ${
                            showProto
                              ? `<span>${escapeHtml(c.protocol.label)}</span>`
                              : '<span style="color:#64748b;">추출법 비공개</span>'
                          }
                        </div>
                        <div class="mini-bar-bg">
                          <div class="mini-bar-fill ${isLow ? 'danger' : ''}" style="width:${pct}%"></div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
        <div class="dock-section-title" style="margin-top:2px;">
          <span>🔬 분석 장비 (${machines.length}대) · 주입대기 ${(state.preparedBatches || []).length}배치</span>
          <span>전력 ${window.NFS.tycoon.getPowerUsed(state)}/${state.powerMax || 6}kW</span>
        </div>
        <div class="dock-grid">
          ${workbenches
            .filter((wb) => wb && wb.status !== 'idle')
            .map((wb) => {
              const pct = wb.totalSec > 0 ? Math.min(100, Math.round((wb.elapsedSec / wb.totalSec) * 100)) : 0;
              const isReady = wb.status === 'ready_pickup';
              return `
                <div class="dock-card ${isReady ? 'ready' : ''}">
                  <div class="dock-card-top">
                    <span>🧪 ${escapeHtml(wb.name)}</span>
                    <span style="color:${isReady ? '#fde047' : '#38bdf8'};">${isReady ? '! 시료 회수 필요' : `전처리중 ${pct}%`}</span>
                  </div>
                  <div class="mini-bar-bg">
                    <div class="mini-bar-fill ${isReady ? 'ok' : ''}" style="width:${isReady ? 100 : pct}%"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
          ${
            machines.length === 0
              ? '<div class="dock-card" style="color:#fca5a5;">보유 장비 없음 — 사무실 PC에서 구매하세요.</div>'
              : machines
                  .map((m) => {
                    const pct = m.totalSec > 0 ? Math.min(100, Math.round((m.elapsedSec / m.totalSec) * 100)) : 0;
                    const stLabel =
                      m.status === 'running'
                        ? `분석중 ${pct}%`
                        : m.status === 'ready_pickup'
                        ? '! 결과 회수 필요'
                        : m.status === 'fault'
                        ? '🔧 고장'
                        : m.status === 'repairing'
                        ? `📞 수리중 ${Math.ceil(m.repairSec)}s`
                        : '대기 중';
                    return `
                      <div class="dock-card ${m.status === 'ready_pickup' ? 'ready' : ''}">
                        <div class="dock-card-top">
                          <span>${escapeHtml(m.name)}</span>
                          <span style="color:${
                            m.status === 'ready_pickup' ? '#fde047' : m.status === 'fault' ? '#f87171' : '#4ade80'
                          };">${stLabel}</span>
                        </div>
                        <div class="mini-bar-bg">
                          <div class="mini-bar-fill ${m.status === 'ready_pickup' ? 'ok' : ''}" style="width:${
                      m.status === 'ready_pickup' ? 100 : pct
                    }%"></div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      `;
      if (rushHtml !== this.lastDockHtml) {
        this.lastDockHtml = rushHtml;
        body.innerHTML = rushHtml;
        body.scrollTop = prevScroll;
      }
    }

    getCurrentObjectiveText(state) {
      if (!state.flags.openingDone) {
        return '오프닝 브리핑 진행 중...';
      }
      if (!state.flags.quest1Done) {
        if (!state.flags.askedAI) return '사무실 PC에서 Gemini AI에게 니코틴 분석법 질문하기';
        if (!state.owned.includes('gcms')) return '사무실 PC 장비몰에서 GC-MS 구입하기';
        if (!state.owned.includes('basic_reagent') || !state.owned.includes('basic_supply')) {
          return '사무실 PC 시약몰에서 기초시약·기초재료 세트 구입하기';
        }
        const hasVial1 = state.preparedVials.some((v) => v.sampleId === 'case1_liquid');
        const hasReport1 = state.analysisReports.some((r) => r.sampleId === 'case1_liquid');
        if (!hasReport1 && !hasVial1) return '실험실 작업대에서 단순 희석 레시피로 시료 전처리하기';
        if (!hasReport1 && hasVial1) return '실험실 GC-MS로 전처리 시료 분석하기';
        return '사무실 경찰관에게 니코틴 감정 결과 보고하기!';
      }
      if (!state.flags.quest2Done) {
        if (state.flags.bloodAnalyzed) return '사무실 경찰관에게 혈액 정량 결과 보고 & 알리바이 반박하기!';
        return '[추가 의뢰 #2] 혈액 시료 LLE 분석 (원심분리기+질소농축기)';
      }
      if (!state.flags.quest3Done) {
        return '[최종 감식 #3] 위 내용물 SPE 분석 (고급시약+고급재료)';
      }
      return '모든 니코틴 살인사건 감정 의뢰 완수! (명예의 벽 & 도감 확인)';
    }

    /* ================= 대화창 시스템 ================= */
    startDialogue(lines, onComplete) {
      this.dialogueQueue = lines.slice();
      this.onDialogueComplete = onComplete || null;
      document.getElementById('dialogue-box').classList.remove('hidden');
      this.showNextLine();
    }

    isDialogueActive() {
      return !document.getElementById('dialogue-box').classList.contains('hidden');
    }

    showNextLine() {
      if (this.typingTimer) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }

      if (this.dialogueQueue.length === 0) {
        document.getElementById('dialogue-box').classList.add('hidden');
        const cb = this.onDialogueComplete;
        this.onDialogueComplete = null;
        if (cb) cb();
        return;
      }

      this.currentLine = this.dialogueQueue.shift();
      const speakerEl = document.getElementById('dialogue-speaker');
      const textEl = document.getElementById('dialogue-text');
      const choicesEl = document.getElementById('dialogue-choices');
      const portraitCanvas = document.getElementById('dialogue-portrait');

      speakerEl.textContent = this.currentLine.speakerName || '시스템';
      window.NFS.sprites.drawPortrait(portraitCanvas, this.currentLine.portrait || 'narrator');
      choicesEl.innerHTML = '';
      choicesEl.classList.add('hidden');

      if (this.currentLine.onShow) {
        this.currentLine.onShow();
      }

      const fullText = this.currentLine.text || '';
      textEl.textContent = '';
      this.charIndex = 0;
      this.isTyping = true;

      this.typingTimer = setInterval(() => {
        this.charIndex += 1;
        textEl.textContent = fullText.slice(0, this.charIndex);
        if (this.charIndex % 3 === 0) window.NFS.audio.blip();
        if (this.charIndex >= fullText.length) {
          this.finishTyping();
        }
      }, 22);
    }

    finishTyping() {
      if (this.typingTimer) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }
      this.isTyping = false;
      if (!this.currentLine) return;
      document.getElementById('dialogue-text').textContent = this.currentLine.text || '';

      if (this.currentLine.choices && this.currentLine.choices.length > 0) {
        const choicesEl = document.getElementById('dialogue-choices');
        choicesEl.innerHTML = '';
        choicesEl.classList.remove('hidden');
        this.currentLine.choices.forEach((c) => {
          const btn = document.createElement('button');
          btn.className = 'pixel-btn small primary';
          btn.textContent = `▶ ${c.label}`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.NFS.audio.confirm();
            if (c.nextLines && c.nextLines.length > 0) {
              this.dialogueQueue = [...c.nextLines, ...this.dialogueQueue];
            }
            if (c.action) c.action();
            this.showNextLine();
          });
          choicesEl.appendChild(btn);
        });
      }
    }

    advanceDialogue() {
      if (!this.isDialogueActive()) return;
      if (this.isTyping) {
        this.finishTyping();
        return;
      }
      if (this.currentLine && this.currentLine.choices && this.currentLine.choices.length > 0) {
        return;
      }
      window.NFS.audio.confirm();
      this.showNextLine();
    }

    /* ================= 모달 공통 ================= */
    openModal(title, renderFn) {
      this.clearActiveIntervals();
      this.hideTooltip();
      this.modalLocked = false;
      const closeBtn = document.getElementById('modal-close-btn');
      if (closeBtn) closeBtn.classList.remove('hidden');
      this.modalOpen = true;
      document.getElementById('modal-title').textContent = title;
      const content = document.getElementById('modal-content');
      content.innerHTML = '';
      renderFn(content);
      document.getElementById('modal-backdrop').classList.remove('hidden');
    }

    closeModal(force = false) {
      if (this.modalLocked && !force) return;
      this.clearActiveIntervals();
      this.hideTooltip();
      this.modalLocked = false;
      this.modalOpen = false;
      document.getElementById('modal-backdrop').classList.add('hidden');
      if (this.onStateChange) this.onStateChange();
    }

    /* ================= 사무실 PC OS 모달 ================= */
    openPCModal(state, initialTab = 'ai') {
      let activeTab = initialTab;
      const { EQUIPMENT, ANALYZER_TYPES, FACILITIES, REAGENTS, RUSH_SAMPLES, RUSH_SUBSTANCES, getProtocol, formatKRW, queryGeminiAI, getIconSVG } = window.NFS.data;
      const isRush = state.mode === 'rush';

      const renderProtocolMatrixTable = () => {
        const formatShortCell = (proto) => {
          const prepMap = {
            simple_dilution: '단순',
            lle: 'LLE',
            spe: 'SPE',
            deprotein: '제단백'
          };
          const eqMap = { gcms: 'GC', lcms: 'LC', ic: 'IC' };
          const clsMap = { gcms: 'mx-gc', lcms: 'mx-lc', ic: 'mx-ic' };
          let text = prepMap[proto.extraction] || proto.extraction;
          if (proto.requireConcentrate) text += '+농축';
          if (proto.analyzer === 'lcms' || proto.analyzer === 'ic') text += '+여과';
          text += `→${eqMap[proto.analyzer] || proto.analyzer}`;
          return `<span class="mx-badge ${clsMap[proto.analyzer] || ''}">${escapeHtml(text)}</span>`;
        };

        return `
          <div class="ai-matrix-wrap">
            <table class="ai-matrix-table">
              <thead>
                <tr>
                  <th>물질 (코드)</th>
                  ${RUSH_SAMPLES.map((s) => `<th>${escapeHtml(s.shortName)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${RUSH_SUBSTANCES.map((sub) => {
                  const displayCode = sub.code === 'MET' ? 'MA/MET' : sub.code;
                  return `
                    <tr>
                      <td class="mx-sub-cell"><strong>${escapeHtml(sub.name)}</strong><span>${escapeHtml(displayCode)}</span></td>
                      ${RUSH_SAMPLES.map((smp) => `<td>${formatShortCell(getProtocol(smp.id, sub.code))}</td>`).join('')}
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="ai-matrix-legend">
            ⏱ 전처리: 단순(1s) · 제단백(2s) · LLE(3s) · SPE(5s) / Auto-SPE(30s) &nbsp;|&nbsp; ⚠ LC-MS/MS·IC 여과 필수
          </div>
        `;
      };

      const renderVisualFlows = (flows) => {
        if (!Array.isArray(flows) || flows.length === 0) return '';
        return `
          <div class="ai-visual-wrap">
            ${flows
              .map(
                (flow) => `
              <div class="ai-flow-row ${flow.warn ? 'warn' : ''}">
                <div class="ai-flow-tag">${escapeHtml(flow.tag)}</div>
                <div class="ai-flow-steps">
                  ${flow.steps
                    .map(
                      (s, idx) => `
                    ${idx > 0 ? '<span class="ai-flow-arrow">➜</span>' : ''}
                    <div class="ai-flow-node ${s.highlight ? 'highlight' : ''}">
                      ${getIconSVG(s.icon)}
                      <span>${escapeHtml(s.label)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `;
      };

      this.openModal('🖥️ 국과수 감정관 PC - K-NFS 포털', (root) => {
        const render = () => {
          this.clearActiveIntervals();
          this.hideTooltip();
          root.innerHTML = `
            <div class="pc-desktop">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div class="pc-tabs">
                  <button class="pc-tab-btn ${activeTab === 'ai' ? 'active' : ''}" data-tab="ai">✨ AI</button>
                  ${
                    isRush
                      ? `<button class="pc-tab-btn ${activeTab === 'nfis' ? 'active' : ''}" data-tab="nfis">📋 NFIS 업무시스템</button>`
                      : ''
                  }
                  <button class="pc-tab-btn ${activeTab === 'equip' ? 'active' : ''}" data-tab="equip">🔬 분석장비몰</button>
                  <button class="pc-tab-btn ${activeTab === 'reagent' ? 'active' : ''}" data-tab="reagent">🧪 시약·설비몰</button>
                </div>
                <div class="hud-badge budget-badge">잔여: ${formatKRW(state.budget)}</div>
              </div>
              <div id="pc-tab-body"></div>
            </div>
          `;

          root.querySelectorAll('.pc-tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              this.hideTooltip();
              window.NFS.audio.confirm();
              activeTab = btn.dataset.tab;
              render();
            });
          });

          const body = root.querySelector('#pc-tab-body');

          if (activeTab === 'ai') {
            body.innerHTML = `
              <div class="ai-chat-wrap">
                <div class="ai-banner">
                  <div><strong>Gemini Forensic AI</strong> — 약독물 프로토콜 & 메인터넌스</div>
                  <button class="pixel-btn small success" id="btn-ai-matrix" type="button">📊 일괄표</button>
                </div>
                <div class="ai-messages" id="ai-msg-list">
                  ${this.aiHistory
                    .map((m) =>
                      m.role === 'bot'
                        ? `<div class="ai-msg bot">${
                            m.isMatrixTable
                              ? `<div style="font-weight:900;color:#ffd447;margin-bottom:6px;">📌 ${escapeHtml(m.title || '')}</div>${renderProtocolMatrixTable()}`
                              : m.diagramOnly && m.visualFlows
                              ? `<div style="font-weight:900;color:#ffd447;margin-bottom:6px;">📌 ${escapeHtml(m.title || '')}</div>${renderVisualFlows(m.visualFlows)}`
                              : `${renderVisualFlows(m.visualFlows)}<div>${formatRichText(m.text)}</div>`
                          }</div>`
                        : `<div class="ai-msg user">${escapeHtml(m.text)}</div>`
                    )
                    .join('')}
                </div>
                <div class="ai-quick-prompts">
                  <button class="pixel-btn small success" data-q="추출법 일괄표 보여줘">📊 추출법 일괄표</button>
                  <button class="pixel-btn small primary" data-q="니코틴 분석 방법 알려줘">💬 니코틴(NIC)</button>
                  <button class="pixel-btn small" data-q="MA 필로폰 분석 프로토콜은?">💬 필로폰(MA)</button>
                  <button class="pixel-btn small" data-q="대마 THC 분석 프로토콜은?">🌿 대마(THC)</button>
                  <button class="pixel-btn small" data-q="졸피뎀 ZOL 분석 프로토콜은?">💊 졸피뎀(ZOL)</button>
                  <button class="pixel-btn small" data-q="글리포세이트 GLY 분석 프로토콜은?">🧪 글리포세이트(GLY)</button>
                  <button class="pixel-btn small" data-q="IC 칼륨 청산 글리콜산">⚡ IC(K·CN·GLA)</button>
                  <button class="pixel-btn small" data-q="LC-MS 여과 필수 수칙">🔬 LC-MS(여과)</button>
                  <button class="pixel-btn small" data-q="단순 희석 레시피 알려줘">💧 단순희석</button>
                  <button class="pixel-btn small" data-q="LLE 액상 분리 추출 조건은?">🧪 LLE</button>
                  <button class="pixel-btn small" data-q="SPE 고상 추출 조건은?">🧬 SPE</button>
                  <button class="pixel-btn small" data-q="제단백 전처리 방법은?">🧫 제단백</button>
                  <button class="pixel-btn small" data-q="의뢰 시퀀스 입력 및 STD 코드표 알려줘">📋 시퀀스·코드</button>
                  <button class="pixel-btn small" data-q="GC-MS 고장 메인터넌스 방법">🔧 고장 수리법</button>
                </div>
                <form class="ai-input-row" id="ai-form">
                  <input type="text" id="ai-input" placeholder="물질명, 장비, 고장 증상을 질문하세요..." />
                  <button class="pixel-btn primary" type="submit">전송</button>
                </form>
              </div>
            `;

            const msgList = body.querySelector('#ai-msg-list');
            msgList.scrollTop = msgList.scrollHeight;

            const sendAIQuestion = (qText) => {
              if (!qText.trim()) return;
              this.aiHistory.push({ role: 'user', text: qText.trim() });
              const reply = queryGeminiAI(qText);
              const useDiagramOnly = isRush && Array.isArray(reply.visualFlows) && reply.visualFlows.length > 0;
              this.aiHistory.push({
                role: 'bot',
                title: reply.title,
                text: `📌 [${reply.title}]\n${reply.body}`,
                visualFlows: reply.visualFlows || null,
                diagramOnly: useDiagramOnly,
                isMatrixTable: Boolean(reply.isMatrixTable)
              });
              if (qText.includes('니코틴') || qText.includes('분석') || reply.title.includes('니코틴')) {
                state.flags.askedAI = true;
                if (!isRush) {
                  this.toast('✅ AI 자문 완료! 이제 GC-MS와 기초 시약·재료 세트를 구매하세요.');
                }
              }
              window.NFS.audio.confirm();
              this.updateHUD(state);
              render();
            };

            const matrixBtn = body.querySelector('#btn-ai-matrix');
            if (matrixBtn) {
              matrixBtn.addEventListener('click', () => sendAIQuestion('추출법 일괄표 보여줘'));
            }

            body.querySelectorAll('.ai-quick-prompts button').forEach((b) => {
              b.addEventListener('click', () => sendAIQuestion(b.dataset.q));
            });

            body.querySelector('#ai-form').addEventListener('submit', (e) => {
              e.preventDefault();
              const input = body.querySelector('#ai-input');
              sendAIQuestion(input.value);
            });
          } else if (activeTab === 'nfis') {
            const list = (state.cases || []).slice().reverse();
            const statusDesc = {
              received: '접수됨 (실험대 대기)',
              observed: '성상관찰 완료',
              designed: '디자인 완료',
              sequenced: '시퀀스 완료',
              prepped: '전처리 완료 (장비 주입 대기)',
              analyzing: '장비 분석 중',
              ready_pickup: '! 장비에서 결과 회수 필요',
              collected: '회수 완료 — 감정서 작성 가능',
              completed: '✅ 최종 제출 완료'
            };
            let snapshotSig = list.map((x) => `${x.id}:${x.status}`).join('|');
            body.innerHTML = `
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div style="font-size:12px;color:#93c5fd;">
                  📋 <strong>NFIS 업무처리시스템</strong> — 장비에서 결과를 회수한 건만 감정서를 작성할 수 있습니다.
                </div>
                ${
                  list.length === 0
                    ? '<div style="padding:18px;text-align:center;color:#94a3b8;">접수된 의뢰가 없습니다.</div>'
                    : list
                        .map((c) => {
                          const canReport = c.status === 'collected';
                          return `
                            <div style="background:#18233b;border:1px solid ${
                              canReport ? '#4ade80' : c.status === 'ready_pickup' ? '#facc15' : '#344873'
                            };border-radius:5px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                              <div>
                                <div style="font-weight:800;font-size:13px;color:#f8fafc;">
                                  ${escapeHtml(c.id)} · ${escapeHtml(c.sampleName)} (${escapeHtml(c.substanceName)} 의심)
                                </div>
                                <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">
                                  상태: <strong style="color:${canReport ? '#4ade80' : '#fde047'};">${
                            statusDesc[c.status] || c.status
                          }</strong>
                                  ${
                                    c.status !== 'completed'
                                      ? ` · <span data-case-timer="${c.id}" style="color:${
                                          c.remainingSec <= 0 ? '#fca5a5' : '#cbd5e1'
                                        };">${
                                          c.remainingSec <= 0
                                            ? `지연 +${Math.ceil(Math.abs(c.remainingSec))}초`
                                            : `남은시간 ${Math.ceil(c.remainingSec)}초`
                                        }</span>`
                                      : ''
                                  }
                                </div>
                              </div>
                              ${
                                canReport
                                  ? `<button class="pixel-btn success small nfis-report-btn" data-cid="${c.id}">📝 감정서 작성</button>`
                                  : ''
                              }
                            </div>
                          `;
                        })
                        .join('')
                }
              </div>
            `;

            body.querySelectorAll('.nfis-report-btn').forEach((btn) => {
              btn.addEventListener('click', () => {
                if (window.NFS.minigames) {
                  window.NFS.minigames.openReportProofreadModal(state, btn.dataset.cid, () => {
                    this.openPCModal(state, 'nfis');
                  });
                } else {
                  const res = window.NFS.tycoon.completeCaseReport(state, btn.dataset.cid, { typoCount: 0 });
                  if (res.ok) {
                    const sign = res.relDelta >= 0 ? '+' : '';
                    window.NFS.audio.fanfare();
                    this.toast(`✅ [${btn.dataset.cid}] ${res.gradeLabel}! (+${formatKRW(res.reward)}, 신뢰도 ${sign}${res.relDelta}%)`);
                    this.updateHUD(state);
                    if (this.onStateChange) this.onStateChange();
                    render();
                  }
                }
              });
            });

            this.registerInterval(
              setInterval(() => {
                if (!this.modalOpen || activeTab !== 'nfis') return;
                const curList = (state.cases || []).slice().reverse();
                const curSig = curList.map((x) => `${x.id}:${x.status}`).join('|');
                if (curSig !== snapshotSig) {
                  render();
                  return;
                }
                curList.forEach((c) => {
                  const span = body.querySelector(`[data-case-timer="${c.id}"]`);
                  if (span) {
                    const isOver = c.remainingSec <= 0;
                    span.style.color = isOver ? '#fca5a5' : '#cbd5e1';
                    span.textContent = isOver
                      ? `지연 +${Math.ceil(Math.abs(c.remainingSec))}초`
                      : `남은시간 ${Math.ceil(c.remainingSec)}초`;
                  }
                });
              }, 500)
            );
          } else if (activeTab === 'equip') {
            const { getIconSVG } = window.NFS.data;
            if (isRush) {
              const tycoon = window.NFS.tycoon;
              const usedKw = tycoon.getPowerUsed(state);
              const maxKw = state.powerMax || 6;
              const freeSlot = tycoon.getEmptyMachineSlot(state);
              body.innerHTML = `
                <div style="font-size:12px;color:#93c5fd;margin-bottom:8px;">
                  ⚡ 가용 전력: <strong>${usedKw}/${maxKw} kW</strong> &nbsp;|&nbsp;
                  슬롯 상태: <strong>${freeSlot ? freeSlot.label : '빈 슬롯 없음 (2실험실 증축 필요)'}</strong>
                </div>
                <div class="shop-icon-grid">
                  ${ANALYZER_TYPES.map((item) => {
                    const count = (state.machines || []).filter((m) => m.typeId === item.id).length;
                    const canAfford = state.budget >= item.price;
                    const hasPower = usedKw + item.powerKw <= maxKw;
                    const canBuy = canAfford && hasPower && Boolean(freeSlot);
                    return `
                      <div class="shop-tile"
                           tabindex="0"
                           data-tt-title="${escapeHtml(item.name)}"
                           data-tt-meta="${escapeHtml(item.meta)}"
                           data-tt-body="${escapeHtml(item.desc)}"
                           data-tt-extra="${escapeHtml(`보유: ${count}대 · 가격 ${formatKRW(item.price)} · 전력 ${item.powerKw} kW`)}">
                        <div class="shop-tile-top">
                          <span class="shop-price-pill">${formatKRW(item.price)}</span>
                          <span class="tt-hint-badge">${count}대</span>
                        </div>
                        <div class="icon-slot-lg">${getIconSVG(item.id)}</div>
                        <div class="shop-tile-name">${escapeHtml(item.shortName)} (${item.powerKw}kW)</div>
                        <button class="pixel-btn primary small buy-analyzer-btn" data-id="${item.id}" ${
                      canBuy ? '' : 'disabled'
                    } style="width:100%;">
                          ${!freeSlot ? '슬롯 부족' : !hasPower ? '전력 부족' : !canAfford ? '예산 부족' : '🛒 증설 구매'}
                        </button>
                      </div>
                    `;
                  }).join('')}
                </div>
              `;
              body.querySelectorAll('.buy-analyzer-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                  const res = tycoon.buyAnalyzer(state, btn.dataset.id);
                  if (res.ok) {
                    window.NFS.audio.purchase();
                    this.toast(res.message);
                    this.updateHUD(state);
                    if (this.onStateChange) this.onStateChange();
                    render();
                  } else {
                    window.NFS.audio.error();
                    this.toast(`❌ ${res.message}`);
                  }
                });
              });
            } else {
              // 튜토리얼 모드 기존 장비 구매
              body.innerHTML = `
                <p style="font-size:12px;color:#93c5fd;margin-bottom:8px;">💡 K-Forensic 조달몰 — 아이콘에 마우스를 올리거나 탭하면 상세 설명이 표시됩니다.</p>
                <div class="shop-icon-grid">
                  ${EQUIPMENT.map((item) => {
                    const isOwned = state.owned.includes(item.id);
                    const canAfford = state.budget >= item.price;
                    return `
                      <div class="shop-tile ${isOwned ? 'owned' : ''}"
                           tabindex="0"
                           data-tt-title="${escapeHtml(item.name)}"
                           data-tt-meta="${escapeHtml(item.meta)}"
                           data-tt-body="${escapeHtml(item.desc)}">
                        <div class="shop-tile-top">
                          <span class="shop-price-pill">${formatKRW(item.price)}</span>
                          <span class="tt-hint-badge">?</span>
                        </div>
                        <div class="icon-slot-lg">${getIconSVG(item.id)}</div>
                        <div class="shop-tile-name">${escapeHtml(item.shortName)}</div>
                        ${
                          isOwned
                            ? `<button class="pixel-btn success small" disabled style="width:100%;">✔ 보유 중</button>`
                            : `<button class="pixel-btn primary small buy-btn" data-id="${item.id}" ${
                                canAfford ? '' : 'disabled'
                              } style="width:100%;">🛒 구매</button>`
                        }
                      </div>
                    `;
                  }).join('')}
                </div>
              `;
              body.querySelectorAll('.buy-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                  const item = EQUIPMENT.find((x) => x.id === btn.dataset.id);
                  if (!item || state.owned.includes(item.id) || state.budget < item.price) return;
                  state.budget -= item.price;
                  state.owned.push(item.id);
                  window.NFS.audio.purchase();
                  this.toast(`🛒 [${item.shortName}] 구매 완료! 실험실에 설치되었습니다.`);
                  this.updateHUD(state);
                  if (this.onStateChange) this.onStateChange();
                  render();
                });
              });
            }
          } else if (activeTab === 'reagent') {
            const { getIconSVG } = window.NFS.data;
            const auxEquip = isRush ? EQUIPMENT.filter((e) => e.id !== 'gcms') : [];
            const reagentAndAux = [...REAGENTS, ...auxEquip];
            body.innerHTML = `
              <p style="font-size:12px;color:#93c5fd;margin-bottom:8px;">🧪 시약·전처리 보조장비 구매</p>
              <div class="shop-icon-grid" style="margin-bottom:14px;">
                ${reagentAndAux
                  .map((item) => {
                    const isOwned = state.owned.includes(item.id);
                    const canAfford = state.budget >= item.price;
                    return `
                      <div class="shop-tile ${isOwned ? 'owned' : ''}"
                           tabindex="0"
                           data-tt-title="${escapeHtml(item.name)}"
                           data-tt-meta="${escapeHtml(item.meta)}"
                           data-tt-body="${escapeHtml(item.desc)}">
                        <div class="shop-tile-top">
                          <span class="shop-price-pill">${formatKRW(item.price)}</span>
                          <span class="tt-hint-badge">?</span>
                        </div>
                        <div class="icon-slot-lg">${getIconSVG(item.id)}</div>
                        <div class="shop-tile-name">${escapeHtml(item.shortName)}</div>
                        ${
                          isOwned
                            ? `<button class="pixel-btn success small" disabled style="width:100%;">✔ 보유 중</button>`
                            : `<button class="pixel-btn primary small buy-reagent-btn" data-id="${item.id}" ${
                                canAfford ? '' : 'disabled'
                              } style="width:100%;">🛒 구매</button>`
                        }
                      </div>
                    `;
                  })
                  .join('')}
              </div>
              ${
                isRush
                  ? `
                <p style="font-size:12px;color:#fde047;margin-bottom:8px;font-weight:800;">🏗️ 연구소 확장 · 전기설비 · 냉장고 증설</p>
                <div class="shop-icon-grid">
                  ${FACILITIES.map((fac) => {
                    const unlocked = (state.roomsUnlocked || []).includes(fac.roomId);
                    const done = fac.unique && fac.type === 'room' && unlocked;
                    const missingRoom = fac.reqRoom && !(state.roomsUnlocked || []).includes(fac.reqRoom);
                    const canAfford = state.budget >= fac.price;
                    const cnt = (state.facilityCounts && state.facilityCounts[fac.id]) || 0;
                    const isWorkbench = fac.type === 'workbench';
                    const wbEmpty = isWorkbench ? window.NFS.tycoon.getEmptyWorkbenchSlot(state) : null;
                    const hasLab2 = (state.roomsUnlocked || []).includes('lab2');
                    const wbMaxNow = hasLab2 ? 4 : 2;
                    const wbFull = isWorkbench && !wbEmpty;
                    const badgeTxt = fac.unique ? '구역' : isWorkbench ? `${cnt}/${wbMaxNow}` : `${cnt}회`;
                    const btnDisabled = !canAfford || missingRoom || wbFull;
                    const btnLabel = missingRoom
                      ? '설비동 필요'
                      : wbFull
                      ? hasLab2
                        ? '✔ 최대 설치'
                        : '2실 증축 필요'
                      : '🏗️ 증설';
                    return `
                      <div class="shop-tile ${done || (wbFull && hasLab2) ? 'owned' : ''}"
                           tabindex="0"
                           data-tt-title="${escapeHtml(fac.name)}"
                           data-tt-meta="${escapeHtml(fac.meta)}"
                           data-tt-body="${escapeHtml(fac.desc)}">
                        <div class="shop-tile-top">
                          <span class="shop-price-pill">${formatKRW(fac.price)}</span>
                          <span class="tt-hint-badge">${badgeTxt}</span>
                        </div>
                        <div class="icon-slot-lg">${getIconSVG(fac.id)}</div>
                        <div class="shop-tile-name">${escapeHtml(fac.shortName)}</div>
                        ${
                          done
                            ? `<button class="pixel-btn success small" disabled style="width:100%;">✔ 개방됨</button>`
                            : `<button class="pixel-btn primary small buy-fac-btn" data-id="${fac.id}" ${
                                btnDisabled ? 'disabled' : ''
                              } style="width:100%;">${btnLabel}</button>`
                        }
                      </div>
                    `;
                  }).join('')}
                </div>
              `
                  : ''
              }
            `;

            body.querySelectorAll('.buy-reagent-btn').forEach((btn) => {
              btn.addEventListener('click', () => {
                const item = reagentAndAux.find((x) => x.id === btn.dataset.id);
                if (!item || state.owned.includes(item.id) || state.budget < item.price) return;
                if (isRush && item.powerKw) {
                  const used = window.NFS.tycoon.getPowerUsed(state);
                  if (used + item.powerKw > (state.powerMax || 6)) {
                    window.NFS.audio.error();
                    this.toast('❌ 전력이 부족합니다! 전기설비를 먼저 증설하세요.');
                    return;
                  }
                }
                state.budget -= item.price;
                state.owned.push(item.id);
                window.NFS.audio.purchase();
                this.toast(`🛒 [${item.shortName}] 구매 완료!`);
                this.updateHUD(state);
                if (this.onStateChange) this.onStateChange();
                render();
              });
            });

            body.querySelectorAll('.buy-fac-btn').forEach((btn) => {
              btn.addEventListener('click', () => {
                const res = window.NFS.tycoon.buyFacility(state, btn.dataset.id);
                if (res.ok) {
                  window.NFS.audio.purchase();
                  this.toast(res.message);
                  this.updateHUD(state);
                  if (this.onStateChange) this.onStateChange();
                  render();
                } else {
                  window.NFS.audio.error();
                  this.toast(`❌ ${res.message}`);
                }
              });
            });
          }
        };

        render();
      });
    }

    /* ================= 본편 분석 장비 슬롯 모달 (시료 주입 + 실시간 진행 + 결과 회수) ================= */
    openMachineModal(state, slotId) {
      if (state.mode !== 'rush') {
        if (slotId === 'lab_m1') {
          this.openGCMSModal(state);
        } else {
          this.toast('💡 이 슬롯은 본편 러시 모드에서 추가 장비를 배치할 때 사용됩니다.');
        }
        return;
      }

      const machine = (state.machines || []).find((m) => m.slotId === slotId);
      if (!machine) {
        window.NFS.audio.error();
        this.toast('비어 있는 슬롯입니다. 사무실 PC → 분석장비몰에서 장비를 구매하세요!');
        return;
      }

      this.openModal(`🔬 ${machine.name} 워크스테이션`, (root) => {
        const render = () => {
          this.clearActiveIntervals();
          const pct = machine.totalSec > 0 ? Math.min(100, Math.round((machine.elapsedSec / machine.totalSec) * 100)) : 0;
          const allBatches = state.preparedBatches || [];
          const matchingBatches = allBatches.filter((b) => b.analyzerType === machine.typeId);

          root.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:12px;font-size:13px;">
              <div style="background:#18233b;padding:12px;border-radius:5px;border:1px solid #3f578a;">
                <div><strong>장비명:</strong> ${escapeHtml(machine.name)} (${escapeHtml(machine.typeId.toUpperCase())})</div>
                <div style="margin-top:4px;"><strong>현재 상태:</strong> ${
                  machine.status === 'ready_pickup'
                    ? '<span style="color:#fde047;font-weight:800;">! 분석 완료 — 결과 회수 대기</span>'
                    : machine.status === 'running'
                    ? `<span style="color:#38bdf8;font-weight:800;" id="machine-run-status">분석 진행 중 (${pct}% · ${Math.ceil(
                        Math.max(0, machine.totalSec - machine.elapsedSec)
                      )}초 남음)</span>`
                    : machine.status === 'fault'
                    ? '<span style="color:#f87171;font-weight:800;">🔧 고장 정지</span>'
                    : machine.status === 'repairing'
                    ? `<span style="color:#93c5fd;" id="machine-repair-status">📞 엔지니어 수리 중 (${Math.ceil(machine.repairSec)}초 남음)</span>`
                    : '<span style="color:#4ade80;font-weight:800;">대기 중 (전처리 배치 주입 가능)</span>'
                }</div>
                ${
                  machine.status === 'running'
                    ? `<div class="progress-bar-bg" style="margin-top:8px;"><div class="progress-bar-fill" id="machine-run-bar" style="width:${pct}%"></div></div>`
                    : ''
                }
              </div>

              ${
                machine.status === 'idle'
                  ? `
                <div style="background:#101829;border:1px solid #334770;border-radius:5px;padding:10px;">
                  <div style="font-weight:800;color:#7dd3fc;margin-bottom:8px;">💉 주입 가능한 전처리 배치 (${matchingBatches.length}개)</div>
                  ${
                    matchingBatches.length === 0
                      ? `<div style="font-size:12px;color:#94a3b8;line-height:1.5;">
                          현재 이 장비(${machine.typeId.toUpperCase()})에 주입할 전처리 완료 배치가 없습니다.<br/>
                          ${
                            allBatches.length > 0
                              ? `<span style="color:#fde047;">참고: 다른 장비(${allBatches.map((b) => b.analyzerType.toUpperCase()).join(', ')})용 배치가 ${allBatches.length}개 대기 중입니다.</span>`
                              : '먼저 [전처리 실험대]에서 시료를 전처리하세요.'
                          }
                        </div>`
                      : matchingBatches
                          .map(
                            (b) => `
                          <div style="background:#18233b;border:1px solid #41598c;border-radius:4px;padding:8px 10px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                            <div>
                              <div style="font-weight:800;color:#f8fafc;">${escapeHtml(b.caseLabels.join(', '))}</div>
                              <div style="font-size:11px;color:#cbd5e1;">${escapeHtml(b.summaryLabel)} · 예상 ${b.totalSec}초</div>
                            </div>
                            <button class="pixel-btn primary small btn-inject-batch" data-bid="${b.id}">💉 주입 및 분석 시작</button>
                          </div>
                        `
                          )
                          .join('')
                  }
                </div>
              `
                  : ''
              }

              ${
                machine.status === 'ready_pickup'
                  ? `<button class="pixel-btn primary" id="btn-pickup-result">📥 분석 결과 회수하기</button>`
                  : ''
              }
            </div>
          `;

          root.querySelectorAll('.btn-inject-batch').forEach((btn) => {
            btn.addEventListener('click', () => {
              const res = window.NFS.tycoon.injectBatchToMachine(state, machine.id, btn.dataset.bid);
              if (res.ok) {
                window.NFS.audio.confirm();
                this.toast(res.message);
                render();
              } else {
                window.NFS.audio.error();
                this.toast(`❌ ${res.message}`);
              }
            });
          });

          const pickupBtn = root.querySelector('#btn-pickup-result');
          if (pickupBtn) {
            pickupBtn.addEventListener('click', () => {
              const res = window.NFS.tycoon.collectMachineResult(state, machine.id);
              if (res.ok) {
                window.NFS.audio.confirm();
                this.toast(res.message);
                this.closeModal();
              }
            });
          }

          if (machine.status === 'running' || machine.status === 'repairing') {
            let lastStatus = machine.status;
            this.registerInterval(
              setInterval(() => {
                if (!this.modalOpen) return;
                if (machine.status !== lastStatus) {
                  render();
                  return;
                }
                if (machine.status === 'running') {
                  const p = machine.totalSec > 0 ? Math.min(100, Math.round((machine.elapsedSec / machine.totalSec) * 100)) : 0;
                  const bar = root.querySelector('#machine-run-bar');
                  const st = root.querySelector('#machine-run-status');
                  if (bar) bar.style.width = `${p}%`;
                  if (st) st.textContent = `분석 진행 중 (${p}% · ${Math.ceil(Math.max(0, machine.totalSec - machine.elapsedSec))}초 남음)`;
                } else if (machine.status === 'repairing') {
                  const repEl = root.querySelector('#machine-repair-status');
                  if (repEl) repEl.textContent = `📞 엔지니어 수리 중 (${Math.ceil(Math.max(0, machine.repairSec))}초 남음)`;
                }
              }, 300)
            );
          }
        };

        render();
      });
    }

    /* ================= 게임오버 모달 ================= */
    openGameOverModal(state, onRestartRush, onBackTitle) {
      const mins = Math.floor((state.rushElapsedSec || 0) / 60);
      const secs = Math.floor((state.rushElapsedSec || 0) % 60);
      const avgCasesPerHour =
        window.NFS.tycoon && window.NFS.tycoon.getAverageCasesPerHour
          ? window.NFS.tycoon.getAverageCasesPerHour(state)
          : 0;

      this.openModal('🚨 국과수 특별감사 — 업무정지 (GAME OVER)', (root) => {
        this.modalLocked = true;
        const closeBtn = document.getElementById('modal-close-btn');
        if (closeBtn) closeBtn.classList.add('hidden');
        root.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:14px;text-align:center;padding:8px;">
            <div style="font-size:18px;font-weight:900;color:#f87171;">
              신뢰도 ${(state.reliability || 0).toFixed(1)}% (80.0% 이하 하락)
            </div>
            <div style="background:#2a1215;border:1px solid #ef4444;border-radius:5px;padding:10px;color:#fecaca;font-size:13px;">
              <strong>종료 사유:</strong> ${escapeHtml(state.gameOverReason || '신뢰도 임계치 미달')}
            </div>
            <div style="background:#18233b;border:1px solid #3f578a;border-radius:5px;padding:12px;font-size:13px;line-height:1.8;">
              <div>⏱ 총 버틴 시간: <strong>${mins}분 ${secs}초</strong></div>
              <div>📦 누적 처리 완료: <strong>${state.completedCount || 0}건</strong></div>
              <div>📊 평균 시간당 처리건: <strong>${avgCasesPerHour.toFixed(1)} 건/h</strong></div>
              <div>🚀 최고 시간당 처리건: <strong>${(state.peakCasesPerHour || 0).toFixed(1)} 건/h</strong></div>
            </div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button class="pixel-btn primary" id="btn-retry-rush">⚡ 본편 러시 재도전</button>
              <button class="pixel-btn" id="btn-back-title">🏠 타이틀 화면으로</button>
            </div>
          </div>
        `;
        root.querySelector('#btn-retry-rush').addEventListener('click', () => {
          this.closeModal(true);
          if (onRestartRush) onRestartRush();
        });
        root.querySelector('#btn-back-title').addEventListener('click', () => {
          this.closeModal(true);
          if (onBackTitle) onBackTitle();
        });
      });
    }

    /* ================= 실험실 전처리 레시피 작업대 (튜토리얼 / 본편 분기) ================= */
    openWorkbenchModal(state, workbenchId = 'workbench') {
      if (state.mode === 'rush' && window.NFS.minigames) {
        window.NFS.minigames.openRushWorkbench(state, workbenchId);
        return;
      }
      const { SAMPLES, EXTRACTION_METHODS, EQUIPMENT, REAGENTS, RECIPE_OPTIONS, getIconSVG } = window.NFS.data;
      const allCatalog = [...EQUIPMENT, ...REAGENTS];

      const availableSamples = SAMPLES.filter((s) => {
        if (s.id === 'case1_liquid') return true;
        if (s.id === 'case2_blood') return state.flags.quest1Done;
        if (s.id === 'case3_gastric') return state.flags.quest2Done;
        return false;
      });

      let selectedSampleId = availableSamples[availableSamples.length - 1].id;
      let selectedMethodId =
        selectedSampleId === 'case2_blood'
          ? 'lle'
          : selectedSampleId === 'case3_gastric'
          ? 'spe'
          : 'simple_dilution';
      let solvent =
        selectedSampleId === 'case2_blood'
          ? 'ethyl_acetate'
          : selectedSampleId === 'case3_gastric'
          ? 'ammonia_methanol'
          : 'methanol';
      let mixMethod =
        selectedMethodId === 'lle' ? 'centrifuge_mix' : selectedMethodId === 'spe' ? 'elution' : 'vortex';
      let filterMethod = selectedMethodId === 'spe' ? 'spe_cartridge' : 'ptfe';

      // 미니게임 상태: 'idle' | 'pipette' | 'lle' | 'spe'
      let minigameMode = 'idle';

      const checkMethodReady = (method) => {
        const missing = method.requiredItems.filter((id) => !state.owned.includes(id));
        return { ready: missing.length === 0, missing };
      };

      this.openModal('🧪 약독물 전처리 작업대 — 실험 레시피 & 손맛 조제', (root) => {
        const finishVialPrep = (sample, method, purityPct, matrixIssue, note) => {
          this.clearActiveIntervals();
          minigameMode = 'idle';

          const insufficientMethod = !sample.validExtractions.includes(method.id);
          const filterSkipped = filterMethod === 'none';
          const matrixContaminated = Boolean(matrixIssue || insufficientMethod);

          state.preparedVials = state.preparedVials.filter((v) => v.sampleId !== sample.id);
          state.preparedVials.push({
            id: `vial_${sample.id}`,
            sampleId: sample.id,
            sampleName: sample.name,
            methodId: method.id,
            methodName: method.name,
            solvent,
            purityPct,
            matrixContaminated,
            filterSkipped,
            quality: matrixContaminated
              ? '⚠ 불순물/매트릭스 혼입'
              : purityPct >= 95
              ? `★최상급 (${purityPct}%)`
              : `양호 (${purityPct}%)`
          });

          if (matrixContaminated || filterSkipped) {
            window.NFS.audio.error();
            this.toast(`⚠ [${sample.name}] 조제 완료 (${note || '불순물 주의'}) — GC-MS에서 확인하세요.`);
          } else {
            window.NFS.audio.fanfare();
            this.toast(`✅ [${sample.name}] 전처리 완료! (회수율 ${purityPct}%) GC-MS로 이동하세요.`);
          }
          this.updateHUD(state);
          render();
        };

        const launchMiniGame = (sample, method) => {
          this.clearActiveIntervals();
          this.hideTooltip();
          root.querySelectorAll('.icon-tile').forEach((b) => {
            b.disabled = true;
          });
          const area = root.querySelector('#minigame-area');
          if (!area) return;

          if (method.id === 'simple_dilution') {
            minigameMode = 'pipette';
            let pos = 10;
            let dir = 1;
            area.innerHTML = `
              <div class="minigame-box">
                <div style="font-size:13px;font-weight:800;color:#7dd3fc;">
                  💧 [단순 희석 미니게임] 정밀 피펫팅! 초록색 눈금(1.00 mL)에서 정지하세요!
                </div>
                <div class="timing-track">
                  <div class="timing-zone-yellow"></div>
                  <div class="timing-zone-green"></div>
                  <div class="timing-cursor" id="pipette-cursor" style="left:10%;"></div>
                </div>
                <button class="pixel-btn success" id="btn-pipette-stop">💧 지금 분주! (클릭)</button>
              </div>
            `;
            const cursor = area.querySelector('#pipette-cursor');
            this.registerInterval(
              setInterval(() => {
                if (!this.modalOpen) return;
                pos += dir * 2.8;
                if (pos >= 96) {
                  pos = 96;
                  dir = -1;
                } else if (pos <= 4) {
                  pos = 4;
                  dir = 1;
                }
                if (cursor) cursor.style.left = `${pos}%`;
              }, 24)
            );
            area.querySelector('#btn-pipette-stop').addEventListener('click', () => {
              let purity = 68;
              if (pos >= 41 && pos <= 59) purity = 98;
              else if (pos >= 28 && pos <= 72) purity = 86;
              finishVialPrep(sample, method, purity, false, `회수율 ${purity}%`);
            });
          } else if (method.id === 'lle') {
            minigameMode = 'lle';
            let suctionPct = 6;
            area.innerHTML = `
              <div class="minigame-box">
                <div style="font-size:13px;font-weight:800;color:#fde047;">
                  🧪 [LLE 층 분리 미니게임] 노란 유기층만 빨아들이고 붉은 혈액층(55%) 직전에 멈추세요!
                </div>
                <div class="lle-tube-wrap">
                  <div class="lle-tube">
                    <div class="lle-organic"></div>
                    <div class="lle-interface"></div>
                    <div class="lle-aqueous"></div>
                    <div class="lle-pipette-line" id="lle-line" style="top:6%;"></div>
                  </div>
                  <div style="flex:1;display:flex;flex-direction:column;gap:8px;font-size:12.5px;">
                    <div>현재 흡입 깊이: <strong id="lle-depth-txt" style="color:#38bdf8;">6%</strong> / 목표: <strong>40~53%</strong></div>
                    <div style="color:#fca5a5;">55% 이상 내려가면 혈액 수층이 혼입되어 GC-MS 분석이 망가집니다!</div>
                    <button class="pixel-btn primary" id="btn-lle-stop">✋ 흡입 정지! (분리 완료)</button>
                  </div>
                </div>
              </div>
            `;
            const line = area.querySelector('#lle-line');
            const depthTxt = area.querySelector('#lle-depth-txt');
            this.registerInterval(
              setInterval(() => {
                if (!this.modalOpen) return;
                suctionPct += 1.4;
                if (line) line.style.top = `${Math.min(82, suctionPct)}%`;
                if (depthTxt) depthTxt.textContent = `${Math.round(suctionPct)}%`;
                window.NFS.audio.labTick();
                if (suctionPct >= 75) {
                  finishVialPrep(sample, method, 42, true, '수층 과다 혼입!');
                }
              }, 55)
            );
            area.querySelector('#btn-lle-stop').addEventListener('click', () => {
              if (suctionPct >= 55) {
                finishVialPrep(sample, method, 48, true, '혈액 수층 혼입됨!');
              } else if (suctionPct >= 40) {
                finishVialPrep(sample, method, 97, false, '완벽한 LLE 분리!');
              } else {
                finishVialPrep(sample, method, 74, false, '회수율 다소 낮음');
              }
            });
          } else if (method.id === 'spe') {
            minigameMode = 'spe';
            const hasAuto = state.owned.includes('auto_spe');
            if (hasAuto) {
              let pct = 0;
              area.innerHTML = `
                <div class="minigame-box">
                  <div style="font-size:13px;font-weight:800;color:#c084fc;">
                    ⚡ [자동전처리장비(Auto-SPE) 가동 중] 정밀 유속 자동 제어...
                  </div>
                  <div class="progress-bar-bg"><div class="progress-bar-fill" id="spe-auto-bar" style="width:0%"></div></div>
                  <div style="font-size:12px;color:#cbd5e1;" id="spe-auto-txt">컨디셔닝 → 로딩 → 세척 → 용출 자동 수행 중 (0%)</div>
                </div>
              `;
              this.registerInterval(
                setInterval(() => {
                  if (!this.modalOpen) return;
                  pct = Math.min(100, pct + 8);
                  const b = area.querySelector('#spe-auto-bar');
                  const t = area.querySelector('#spe-auto-txt');
                  if (b) b.style.width = `${pct}%`;
                  if (t) t.textContent = `Auto-SPE 정밀 추출 진행 중... (${pct}%)`;
                  window.NFS.audio.labTick();
                  if (pct >= 100) {
                    finishVialPrep(sample, method, 99, false, 'Auto-SPE 초고순도 정제!');
                  }
                }, 90)
              );
            } else {
              let progress = 0;
              let flow = 50;
              area.innerHTML = `
                <div class="minigame-box">
                  <div style="font-size:13px;font-weight:800;color:#c084fc;">
                    🧬 [SPE 유속 컨트롤] 버튼을 눌러 초록 구간(적정 유속)을 유지하며 용출하세요!
                  </div>
                  <div style="font-size:12px;">현재 유속 압력:</div>
                  <div class="timing-track">
                    <div class="timing-zone-green" style="left:35%;width:35%;"></div>
                    <div class="timing-cursor" id="spe-flow-cursor" style="left:50%;"></div>
                  </div>
                  <div class="progress-bar-bg"><div class="progress-bar-fill" id="spe-prog-bar" style="width:0%"></div></div>
                  <button class="pixel-btn primary" id="btn-spe-pump">💧 펌프 압력 주기 (연타)</button>
                </div>
              `;
              const fCursor = area.querySelector('#spe-flow-cursor');
              const pBar = area.querySelector('#spe-prog-bar');
              area.querySelector('#btn-spe-pump').addEventListener('click', () => {
                flow = Math.min(95, flow + 18);
                window.NFS.audio.confirm();
              });
              this.registerInterval(
                setInterval(() => {
                  if (!this.modalOpen) return;
                  flow = Math.max(8, flow - 3.5);
                  const inGreen = flow >= 35 && flow <= 70;
                  progress = Math.min(100, progress + (inGreen ? 7 : 3));
                  if (fCursor) fCursor.style.left = `${flow}%`;
                  if (pBar) pBar.style.width = `${progress}%`;
                  if (progress >= 100) {
                    finishVialPrep(sample, method, inGreen ? 96 : 80, false, 'SPE 정제 완료');
                  }
                }, 120)
              );
            }
          }
        };

        const render = () => {
          this.clearActiveIntervals();
          this.hideTooltip();
          const sample = SAMPLES.find((s) => s.id === selectedSampleId);
          const method = EXTRACTION_METHODS.find((m) => m.id === selectedMethodId);
          const solventObj = RECIPE_OPTIONS.solvents.find((x) => x.id === solvent) || RECIPE_OPTIONS.solvents[0];
          const mixObj = RECIPE_OPTIONS.mixes.find((x) => x.id === mixMethod) || RECIPE_OPTIONS.mixes[0];
          const filterObj = RECIPE_OPTIONS.filters.find((x) => x.id === filterMethod) || RECIPE_OPTIONS.filters[0];
          const { ready, missing } = checkMethodReady(method);
          const isInsufficient = !sample.validExtractions.includes(method.id);
          const isLocked = minigameMode !== 'idle';

          const buildMethodTooltipExtra = (m) => {
            const lines = m.requiredItems.map((reqId) => {
              const itemObj = allCatalog.find((x) => x.id === reqId);
              const ok = state.owned.includes(reqId);
              return `${ok ? '✓' : '✗'} ${itemObj ? itemObj.shortName : reqId}`;
            });
            if (m.speedupItem) {
              const hasSpeed = state.owned.includes(m.speedupItem);
              lines.push(hasSpeed ? '⚡ 자동전처리장비 가속 적용' : '💡 자동전처리장비(선택: 시간절약)');
            }
            return `필수 조건:\n${lines.join('  ')}`;
          };

          root.innerHTML = `
            <div style="font-size:12px;color:#93c5fd;margin-bottom:8px;">
              💡 각 아이콘에 마우스를 올리면 상세 설명과 조건이 툴팁으로 표시됩니다.
            </div>

            <!-- 상단 레시피 조합 식 바 -->
            <div class="recipe-formula-bar">
              <div class="formula-slot"
                   data-tt-title="${escapeHtml(sample.name)}"
                   data-tt-meta="${escapeHtml(`${sample.tag} · ${sample.matrix}`)}"
                   data-tt-body="${escapeHtml(sample.desc)}">
                <span class="formula-slot-kind">시료</span>
                ${getIconSVG(sample.id)}
                <span class="formula-slot-label">${escapeHtml(sample.shortName)}</span>
              </div>
              <span class="formula-op">+</span>
              <div class="formula-slot"
                   data-tt-title="${escapeHtml(method.name)}"
                   data-tt-meta="${escapeHtml(method.badge)}"
                   data-tt-body="${escapeHtml(method.desc)}"
                   data-tt-extra="${escapeHtml(buildMethodTooltipExtra(method))}">
                <span class="formula-slot-kind">추출법</span>
                ${getIconSVG(method.id)}
                <span class="formula-slot-label">${escapeHtml(method.shortName)}</span>
              </div>
              <span class="formula-op">+</span>
              <div class="formula-slot"
                   data-tt-title="${escapeHtml(solventObj.name)}"
                   data-tt-meta="추출·희석 용매"
                   data-tt-body="${escapeHtml(solventObj.desc)}">
                <span class="formula-slot-kind">용매</span>
                ${getIconSVG(solventObj.id)}
                <span class="formula-slot-label">${escapeHtml(solventObj.shortName)}</span>
              </div>
              <span class="formula-op">+</span>
              <div class="formula-slot"
                   data-tt-title="${escapeHtml(mixObj.name)}"
                   data-tt-meta="교반·추출 공정"
                   data-tt-body="${escapeHtml(mixObj.desc)}">
                <span class="formula-slot-kind">공정</span>
                ${getIconSVG(mixObj.id)}
                <span class="formula-slot-label">${escapeHtml(mixObj.shortName)}</span>
              </div>
              <span class="formula-op">+</span>
              <div class="formula-slot"
                   data-tt-title="${escapeHtml(filterObj.name)}"
                   data-tt-meta="여과·분주"
                   data-tt-body="${escapeHtml(filterObj.desc)}">
                <span class="formula-slot-kind">여과</span>
                ${getIconSVG(filterObj.id)}
                <span class="formula-slot-label">${escapeHtml(filterObj.shortName)}</span>
              </div>
              <span class="formula-op">➔</span>
              <div class="formula-slot result-slot"
                   data-tt-title="전처리 완료 GC 바이알"
                   data-tt-meta="${ready ? '조제 준비 완료' : '장비/시약 부족'}"
                   data-tt-body="선택한 조합으로 전처리 미니게임을 완료하면 GC-MS 분석용 바이알이 생성됩니다.">
                <span class="formula-slot-kind">결과물</span>
                ${getIconSVG('vial')}
                <span class="formula-slot-label">GC 바이알</span>
              </div>
            </div>

            <div class="recipe-layout">
              <div style="display:flex;flex-direction:column;gap:12px;">
                <div class="recipe-section">
                  <h3>1. 분석 시료</h3>
                  <div class="icon-tile-row">
                    ${availableSamples
                      .map(
                        (s) => `
                        <button class="icon-tile ${s.id === selectedSampleId ? 'selected' : ''}"
                                data-sample="${s.id}"
                                ${isLocked ? 'disabled' : ''}
                                data-tt-title="${escapeHtml(s.name)}"
                                data-tt-meta="${escapeHtml(`${s.tag} · ${s.matrix}`)}"
                                data-tt-body="${escapeHtml(s.desc)}">
                          ${s.id === selectedSampleId ? '<span class="tile-status-badge" style="color:#ffd447;">✔</span>' : ''}
                          ${getIconSVG(s.id)}
                          <span class="icon-tile-label">${escapeHtml(s.shortName)}</span>
                        </button>
                      `
                      )
                      .join('')}
                  </div>
                </div>

                <div class="recipe-section">
                  <h3>2. 추출법 (총 3종)</h3>
                  <div class="icon-tile-row">
                    ${EXTRACTION_METHODS.map((m) => {
                      const status = checkMethodReady(m);
                      return `
                        <button class="icon-tile ${m.id === selectedMethodId ? 'selected' : ''} ${
                          status.ready ? '' : 'locked'
                        }"
                                data-method="${m.id}"
                                ${isLocked ? 'disabled' : ''}
                                data-tt-title="${escapeHtml(m.name)}"
                                data-tt-meta="${escapeHtml(`${m.badge} · ${status.ready ? '실행 가능' : '장비/시약 부족'}`)}"
                                data-tt-body="${escapeHtml(m.desc)}"
                                data-tt-extra="${escapeHtml(buildMethodTooltipExtra(m))}">
                          <span class="tile-status-badge" style="color:${status.ready ? '#4ade80' : '#f87171'};">
                            ${status.ready ? '✔' : '🔒'}
                          </span>
                          ${getIconSVG(m.id)}
                          <span class="icon-tile-label">${escapeHtml(m.shortName)}</span>
                          <span class="req-dot-row" aria-hidden="true">
                            ${m.requiredItems
                              .map((reqId) => {
                                const ok = state.owned.includes(reqId);
                                return `<span class="req-dot ${ok ? 'ok' : 'miss'}"></span>`;
                              })
                              .join('')}
                          </span>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              </div>

              <div class="recipe-section">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid #2e416b;padding-bottom:6px;">
                  <h3 style="border-bottom:none;padding-bottom:0;">3. 레시피 조합 & 조제</h3>
                  ${
                    isInsufficient
                      ? `<span class="caution-pill"
                               tabindex="0"
                               data-tt-title="⚠ 매트릭스 간섭 주의"
                               data-tt-meta="${escapeHtml(`${sample.shortName} + ${method.shortName}`)}"
                               data-tt-body="이 시료는 단백질·지질 방해물이 많아 ${method.shortName}만으로는 GC-MS 크로마토그램이 노이즈로 뒤덮일 수 있습니다. LLE 또는 SPE를 권장합니다.">
                          ⚠ 간섭 주의
                        </span>`
                      : ''
                  }
                </div>

                ${
                  !ready
                    ? `
                  <div style="background:rgba(220,38,38,0.14);border:1px solid #ef4444;border-radius:4px;padding:10px;font-size:12.5px;">
                    <div style="font-weight:800;color:#fca5a5;margin-bottom:8px;">🔒 부족한 장비·시약 (사무실 PC에서 구매하세요)</div>
                    <div class="vial-chip-row">
                      ${missing
                        .map((id) => {
                          const itemObj = allCatalog.find((x) => x.id === id);
                          return `
                            <div class="vial-chip"
                                 style="border-color:#ef4444;"
                                 tabindex="0"
                                 data-tt-title="${escapeHtml(itemObj ? itemObj.name : id)}"
                                 data-tt-meta="미보유 필수 항목"
                                 data-tt-body="${escapeHtml(itemObj ? itemObj.desc : '')}">
                              ${getIconSVG(id)}
                              <span>${escapeHtml(itemObj ? itemObj.shortName : id)}</span>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                `
                    : `
                  <div class="cook-steps">
                    <div>
                      <div class="palette-group-label">① 추출·희석 용매</div>
                      <div class="icon-tile-row">
                        ${RECIPE_OPTIONS.solvents
                          .map(
                            (opt) => `
                          <button class="icon-tile ${solvent === opt.id ? 'selected' : ''}"
                                  data-solvent="${opt.id}"
                                  ${isLocked ? 'disabled' : ''}
                                  data-tt-title="${escapeHtml(opt.name)}"
                                  data-tt-meta="용매"
                                  data-tt-body="${escapeHtml(opt.desc)}">
                            ${getIconSVG(opt.id)}
                            <span class="icon-tile-label">${escapeHtml(opt.shortName)}</span>
                          </button>
                        `
                          )
                          .join('')}
                      </div>
                    </div>

                    <div>
                      <div class="palette-group-label">② 교반·추출 공정</div>
                      <div class="icon-tile-row">
                        ${RECIPE_OPTIONS.mixes
                          .map(
                            (opt) => `
                          <button class="icon-tile ${mixMethod === opt.id ? 'selected' : ''}"
                                  data-mix="${opt.id}"
                                  ${isLocked ? 'disabled' : ''}
                                  data-tt-title="${escapeHtml(opt.name)}"
                                  data-tt-meta="교반·추출 공정"
                                  data-tt-body="${escapeHtml(opt.desc)}">
                            ${getIconSVG(opt.id)}
                            <span class="icon-tile-label">${escapeHtml(opt.shortName)}</span>
                          </button>
                        `
                          )
                          .join('')}
                      </div>
                    </div>

                    <div>
                      <div class="palette-group-label">③ 여과 및 분주</div>
                      <div class="icon-tile-row">
                        ${RECIPE_OPTIONS.filters
                          .map(
                            (opt) => `
                          <button class="icon-tile ${filterMethod === opt.id ? 'selected' : ''}"
                                  data-filter="${opt.id}"
                                  ${isLocked ? 'disabled' : ''}
                                  data-tt-title="${escapeHtml(opt.name)}"
                                  data-tt-meta="여과·분주"
                                  data-tt-body="${escapeHtml(opt.desc)}">
                            ${getIconSVG(opt.id)}
                            <span class="icon-tile-label">${escapeHtml(opt.shortName)}</span>
                          </button>
                        `
                          )
                          .join('')}
                      </div>
                    </div>
                  </div>

                  <div id="minigame-area">
                    <button class="pixel-btn primary" id="btn-start-prep" style="width:100%;">
                      ⚗️ 전처리 조제 시작 (미니게임)
                    </button>
                  </div>
                `
                }

                <div style="margin-top:4px;">
                  <div style="font-size:12px;color:#93c5fd;font-weight:700;margin-bottom:6px;">
                    🧪 조제 완료된 GC 바이알 (${state.preparedVials.length}개)
                  </div>
                  <div class="vial-chip-row">
                    ${
                      state.preparedVials.length === 0
                        ? '<span style="font-size:12px;color:#64748b;">아직 전처리 완료된 시료 바이알이 없습니다.</span>'
                        : state.preparedVials
                            .map((v) => {
                              const sObj = SAMPLES.find((x) => x.id === v.sampleId);
                              return `
                                <div class="vial-chip"
                                     tabindex="0"
                                     data-tt-title="${escapeHtml(v.sampleName)}"
                                     data-tt-meta="${escapeHtml(v.methodName)}"
                                     data-tt-body="${escapeHtml(`상태: ${v.quality}\n회수율: ${v.purityPct || 95}%`)}"
                                     data-tt-extra="실험실 GC-MS 장비에서 분석할 수 있습니다.">
                                  ${getIconSVG('vial')}
                                  <span>${escapeHtml(sObj ? sObj.shortName : v.sampleName)}</span>
                                  <span style="color:${v.matrixContaminated ? '#fca5a5' : '#4ade80'};">${escapeHtml(v.quality)}</span>
                                </div>
                              `;
                            })
                            .join('')
                    }
                  </div>
                </div>
              </div>
            </div>
          `;

          root.querySelectorAll('[data-sample]').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedSampleId = btn.dataset.sample;
              if (selectedSampleId === 'case1_liquid') {
                selectedMethodId = 'simple_dilution';
                solvent = 'methanol';
                mixMethod = 'vortex';
                filterMethod = 'ptfe';
              } else if (selectedSampleId === 'case2_blood') {
                selectedMethodId = 'lle';
                solvent = 'ethyl_acetate';
                mixMethod = 'centrifuge_mix';
                filterMethod = 'ptfe';
              } else if (selectedSampleId === 'case3_gastric') {
                selectedMethodId = 'spe';
                solvent = 'ammonia_methanol';
                mixMethod = 'elution';
                filterMethod = 'spe_cartridge';
              }
              window.NFS.audio.confirm();
              render();
            });
          });

          root.querySelectorAll('[data-method]').forEach((btn) => {
            btn.addEventListener('click', () => {
              selectedMethodId = btn.dataset.method;
              if (selectedMethodId === 'simple_dilution') {
                mixMethod = 'vortex';
                filterMethod = 'ptfe';
              } else if (selectedMethodId === 'lle') {
                mixMethod = 'centrifuge_mix';
                filterMethod = 'ptfe';
              } else if (selectedMethodId === 'spe') {
                mixMethod = 'elution';
                filterMethod = 'spe_cartridge';
              }
              window.NFS.audio.confirm();
              render();
            });
          });

          root.querySelectorAll('[data-solvent]').forEach((btn) => {
            btn.addEventListener('click', () => {
              solvent = btn.dataset.solvent;
              window.NFS.audio.confirm();
              render();
            });
          });

          root.querySelectorAll('[data-mix]').forEach((btn) => {
            btn.addEventListener('click', () => {
              mixMethod = btn.dataset.mix;
              window.NFS.audio.confirm();
              render();
            });
          });

          root.querySelectorAll('[data-filter]').forEach((btn) => {
            btn.addEventListener('click', () => {
              filterMethod = btn.dataset.filter;
              window.NFS.audio.confirm();
              render();
            });
          });

          const startBtn = root.querySelector('#btn-start-prep');
          if (startBtn) {
            startBtn.addEventListener('click', () => {
              if (solvent === 'water') {
                window.NFS.audio.error();
                this.toast('❌ 수돗물은 GC-MS 주입 및 유기 추출에 부적합합니다! 유기용매를 선택하세요.');
                return;
              }
              if (method.id === 'lle' && mixMethod !== 'centrifuge_mix') {
                window.NFS.audio.error();
                this.toast('❌ LLE 추출법에는 [원심분리 + 질소농축] 공정을 선택해야 합니다!');
                return;
              }
              if (method.id === 'spe' && (mixMethod !== 'elution' || filterMethod !== 'spe_cartridge')) {
                window.NFS.audio.error();
                this.toast('❌ SPE 추출법에는 [컨디셔닝→용출] 공정과 [SPE 정제]를 선택하세요!');
                return;
              }
              this.hideTooltip();
              window.NFS.audio.confirm();
              launchMiniGame(sample, method);
            });
          }
        };

        render();
      });
    }

    /* ================= GC-MS 분석기 모달 (트랩 + 코티닌 + 도감 해금) ================= */
    openGCMSModal(state) {
      if (!state.owned.includes('gcms')) {
        window.NFS.audio.error();
        this.toast('❌ GC-MS 장비가 아직 설치되지 않았습니다. 사무실 PC에서 먼저 구입하세요!');
        return;
      }

      let selectedVialId = state.preparedVials[state.preparedVials.length - 1]?.id || null;
      let isScanning = false;
      let scanPct = 0;
      let scanComplete = false;
      let lastOutcome = null; // 'ok' | 'matrix_trap' | 'column_trap'

      const unlockCodex = (id) => {
        if (!state.unlockedCodex) state.unlockedCodex = [];
        if (!state.unlockedCodex.includes(id)) {
          state.unlockedCodex.push(id);
          return true;
        }
        return false;
      };

      this.openModal('🖥️ GC-MS 기체크로마토그래프-질량분석기 워크스테이션', (root) => {
        const drawCharts = (progress, vial, isTrap) => {
          const ticCanvas = root.querySelector('#tic-canvas');
          const msCanvas = root.querySelector('#ms-canvas');
          if (!ticCanvas || !msCanvas) return;

          // 1. 크로마토그램
          const tctx = ticCanvas.getContext('2d');
          const tw = ticCanvas.width;
          const th = ticCanvas.height;
          tctx.fillStyle = '#050a14';
          tctx.fillRect(0, 0, tw, th);
          tctx.strokeStyle = '#1e293b';
          tctx.lineWidth = 1;
          for (let i = 1; i < 5; i++) {
            tctx.beginPath();
            tctx.moveTo(0, (th / 5) * i);
            tctx.lineTo(tw, (th / 5) * i);
            tctx.stroke();
          }

          const maxX = Math.floor((tw - 20) * (progress / 100));
          tctx.strokeStyle = isTrap ? '#f87171' : '#4ade80';
          tctx.lineWidth = 2;
          tctx.beginPath();
          const purityScale = vial ? Math.max(0.55, (vial.purityPct || 90) / 100) : 1;

          for (let x = 10; x <= 10 + maxX; x++) {
            const norm = (x - 10) / (tw - 20);
            let y;
            if (isTrap) {
              // 매트릭스 방해물 노이즈 폭주!
              const hump = Math.sin(norm * 18) * 35 + Math.cos(norm * 47) * 28 + Math.sin(norm * 93) * 20;
              y = th - 36 - Math.abs(hump) - (norm > 0.25 ? 25 : 0);
            } else {
              const nicPeak = Math.exp(-Math.pow((norm - 0.535) / 0.022, 2)) * (th - 44) * purityScale;
              const cotPeak =
                vial && vial.sampleId === 'case2_blood'
                  ? Math.exp(-Math.pow((norm - 0.68) / 0.02, 2)) * 28
                  : 0;
              const solventPeak = Math.exp(-Math.pow((norm - 0.12) / 0.015, 2)) * 28;
              const extraNoise = vial && vial.filterSkipped ? Math.abs(Math.sin(x * 1.4)) * 18 : Math.sin(x * 0.7) * 1.2;
              y = th - 20 - nicPeak - cotPeak - solventPeak - extraNoise;
            }
            if (x === 10) tctx.moveTo(x, y);
            else tctx.lineTo(x, y);
          }
          tctx.stroke();

          if (progress > 56 && !isTrap) {
            const px = 10 + (tw - 20) * 0.535;
            tctx.fillStyle = '#facc15';
            tctx.font = 'bold 11px sans-serif';
            tctx.textAlign = 'center';
            tctx.fillText('Nicotine (6.42m)', px, 20);
          }
          if (progress > 72 && !isTrap && vial && vial.sampleId === 'case2_blood') {
            const cx = 10 + (tw - 20) * 0.68;
            tctx.fillStyle = '#38bdf8';
            tctx.font = 'bold 10px sans-serif';
            tctx.textAlign = 'center';
            tctx.fillText('Cotinine (7.85m)', cx, th - 58);
          }
          if (progress > 60 && isTrap) {
            tctx.fillStyle = '#fca5a5';
            tctx.font = 'bold 12px sans-serif';
            tctx.textAlign = 'center';
            tctx.fillText('⚠ 매트릭스 간섭 과다 (판독 불가)', tw / 2, 24);
          }

          // 2. 질량 스펙트럼
          const mctx = msCanvas.getContext('2d');
          const mw = msCanvas.width;
          const mh = msCanvas.height;
          mctx.fillStyle = '#050a14';
          mctx.fillRect(0, 0, mw, mh);

          mctx.strokeStyle = '#334155';
          mctx.beginPath();
          mctx.moveTo(12, mh - 22);
          mctx.lineTo(mw - 12, mh - 22);
          mctx.stroke();

          if (progress > 55) {
            const reveal = Math.min(1, (progress - 55) / 40);
            if (isTrap) {
              // 지저분한 지방산 단편 이온들
              for (let m = 40; m <= 170; m += 7) {
                const ix = 20 + ((m - 30) / 150) * (mw - 40);
                const h = (((m * 37) % 65) + 25) * reveal;
                mctx.strokeStyle = '#f87171';
                mctx.lineWidth = 2;
                mctx.beginPath();
                mctx.moveTo(ix, mh - 22);
                mctx.lineTo(ix, mh - 22 - h);
                mctx.stroke();
              }
            } else {
              const ions = [
                { mz: 42, rel: 18 },
                { mz: 51, rel: 10 },
                { mz: 65, rel: 12 },
                { mz: 84, rel: 100, label: '84 (Base)' },
                { mz: 92, rel: 11 },
                { mz: 119, rel: 15 },
                { mz: 133, rel: 34, label: '133' },
                { mz: 161, rel: 19 },
                { mz: 162, rel: 26, label: '162 (M+)' }
              ];
              ions.forEach((ion) => {
                const ix = 20 + ((ion.mz - 30) / 150) * (mw - 40);
                const barH = (ion.rel / 100) * (mh - 48) * reveal;
                mctx.strokeStyle = ion.label ? '#38bdf8' : '#64748b';
                mctx.lineWidth = ion.label ? 3 : 2;
                mctx.beginPath();
                mctx.moveTo(ix, mh - 22);
                mctx.lineTo(ix, mh - 22 - barH);
                mctx.stroke();

                if (ion.label && reveal > 0.7) {
                  mctx.fillStyle = '#fde047';
                  mctx.font = 'bold 10px sans-serif';
                  mctx.textAlign = 'center';
                  mctx.fillText(ion.label, ix, mh - 26 - barH);
                }
              });
            }
          }
        };

        const render = () => {
          const selectedVial = state.preparedVials.find((v) => v.id === selectedVialId);
          root.innerHTML = `
            <div class="gcms-panel">
              ${
                state.gcmsContaminated
                  ? `
                <div style="background:rgba(220,38,38,0.18);border:2px solid #ef4444;border-radius:4px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div style="font-size:12.5px;color:#fecaca;">
                    <strong>🚨 GC 컬럼 오염 경보!</strong> 이전 미여과/불순물 시료로 인해 컬럼에 잔류물이 남았습니다. 세척을 권장합니다.
                  </div>
                  <button class="pixel-btn danger small" id="btn-clean-gcms">🧼 공시료(Blank) 세척</button>
                </div>
              `
                  : ''
              }
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;background:#18233b;padding:10px 12px;border-radius:4px;border:1px solid #3f578a;">
                <div>
                  <div style="font-size:12px;color:#93c5fd;font-weight:700;">오토샘플러 주입 바이알 선택</div>
                  ${
                    state.preparedVials.length === 0
                      ? `<div style="font-size:13px;color:#fca5a5;margin-top:4px;">전처리 완료된 바이알이 없습니다. 먼저 [전처리 실험대]에서 레시피를 조제하세요!</div>`
                      : `<select id="gcms-vial-select" style="margin-top:4px;background:#0c1220;color:#fff;border:1px solid #597bc4;padding:6px 10px;border-radius:4px;font-family:inherit;" ${
                          isScanning ? 'disabled' : ''
                        }>
                          ${state.preparedVials
                            .map(
                              (v) =>
                                `<option value="${v.id}" ${v.id === selectedVialId ? 'selected' : ''}>${v.sampleName} (${
                                  v.methodName
                                } · ${v.quality})</option>`
                            )
                            .join('')}
                        </select>`
                  }
                </div>
                <button class="pixel-btn primary" id="btn-run-gcms" ${
                  !selectedVial || isScanning ? 'disabled' : ''
                }>▶ GC-MS 분석 실행</button>
              </div>

              <div class="gcms-charts">
                <div class="chart-box">
                  <h4>📈 Total Ion Chromatogram (TIC)</h4>
                  <canvas id="tic-canvas" width="360" height="170"></canvas>
                </div>
                <div class="chart-box">
                  <h4>📊 Mass Spectrum (EI, 70 eV)</h4>
                  <canvas id="ms-canvas" width="360" height="170"></canvas>
                </div>
              </div>

              <div id="gcms-result-area">
                ${
                  scanComplete && selectedVial && lastOutcome === 'column_trap'
                    ? `
                  <div class="analysis-report" style="border-color:#ef4444;background:#2a1215;">
                    <div style="font-size:15px;font-weight:900;color:#f87171;margin-bottom:6px;">
                      ❌ [판독 불가] GC 컬럼 오염으로 인한 베이스라인 노이즈 과다!
                    </div>
                    <div>• <strong>원인:</strong> 이전 분석에서 남은 컬럼 오염 잔류물이 검출기를 방해하고 있습니다.</div>
                    <div>• <strong>해결책:</strong> 상단의 <strong>[🧼 공시료(Blank) 세척]</strong> 버튼을 눌러 컬럼을 세척한 뒤 다시 분석하세요!</div>
                  </div>
                `
                    : scanComplete && selectedVial && lastOutcome === 'matrix_trap'
                    ? `
                  <div class="analysis-report" style="border-color:#ef4444;background:#2a1215;">
                    <div style="font-size:15px;font-weight:900;color:#f87171;margin-bottom:6px;">
                      ❌ [판독 불가] 생체 매트릭스 간섭으로 니코틴 피크 확인 실패!
                    </div>
                    <div>• <strong>원인:</strong> ${selectedVial.sampleName}에 지질·단백질 방해물이 제거되지 않았습니다.</div>
                    <div>• <strong>해결책:</strong> 작업대에서 <strong>LLE(또는 SPE)</strong>를 사용해 혈액층을 건드리지 않고 깨끗하게 재전처리하세요!</div>
                  </div>
                `
                    : scanComplete && selectedVial
                    ? `
                  <div class="analysis-report">
                    <div style="font-size:15px;font-weight:900;color:#4ade80;margin-bottom:6px;">
                      ✅ [국과수 감정 결과] 니코틴(Nicotine) 양성 검출!
                    </div>
                    <div>• <strong>검체명:</strong> ${selectedVial.sampleName}</div>
                    <div>• <strong>적용 전처리 / 회수율:</strong> ${selectedVial.methodName} (회수율 ${selectedVial.purityPct || 95}%)</div>
                    <div>• <strong>NIST 일치율:</strong> 99.4% &nbsp;|&nbsp; <strong>주요 이온(m/z):</strong> 84, 133, 162</div>
                    ${
                      selectedVial.sampleId === 'case2_blood'
                        ? `<div style="margin-top:6px;padding:8px;background:#0b172a;border:1px solid #38bdf8;border-radius:4px;color:#e0f2fe;">
                            🔬 <strong>혈중 정량 & 대사체 결과:</strong><br/>
                            • 혈중 <strong>니코틴(Nicotine)</strong>: <strong style="color:#f87171;">4.8 mg/L</strong> (치사량 기준 2.0 mg/L 초과!)<br/>
                            • 혈중 <strong>코티닌(Cotinine, RT 7.85m)</strong>: <strong style="color:#fde047;">0.18 mg/L</strong> (극소량)
                          </div>`
                        : ''
                    }
                    <div style="margin-top:8px;color:#fde047;font-weight:700;">
                      ▶ 감정서 & 독극물 도감이 갱신되었습니다! 사무실 경찰관에게 결과를 보고하세요.
                    </div>
                  </div>
                `
                    : `<div style="font-size:12.5px;color:#94a3b8;text-align:center;padding:8px;">
                        ${isScanning ? '⏳ GC 오븐 승온 및 질량 스펙트럼 스캔 중...' : '바이알을 선택하고 [GC-MS 분석 실행]을 누르세요.'}
                      </div>`
                }
              </div>
            </div>
          `;

          const isTrapActive = lastOutcome === 'matrix_trap' || lastOutcome === 'column_trap';
          drawCharts(scanComplete ? 100 : scanPct, selectedVial, isTrapActive);

          const cleanBtn = root.querySelector('#btn-clean-gcms');
          if (cleanBtn) {
            cleanBtn.addEventListener('click', () => {
              state.gcmsContaminated = false;
              scanComplete = false;
              scanPct = 0;
              lastOutcome = null;
              window.NFS.audio.purchase();
              this.toast('🧼 공시료(Blank) 세척 완료! GC-MS 컬럼이 정상 복구되었습니다.');
              render();
            });
          }

          const sel = root.querySelector('#gcms-vial-select');
          if (sel) {
            sel.addEventListener('change', (e) => {
              selectedVialId = e.target.value;
              scanComplete = false;
              scanPct = 0;
              lastOutcome = null;
              render();
            });
          }

          const runBtn = root.querySelector('#btn-run-gcms');
          if (runBtn) {
            runBtn.addEventListener('click', () => {
              if (!selectedVial || isScanning) return;
              isScanning = true;
              scanComplete = false;
              scanPct = 0;
              const isMatrixTrap = Boolean(selectedVial.matrixContaminated);
              const isColumnTrap = Boolean(!isMatrixTrap && state.gcmsContaminated);
              const isTrap = isMatrixTrap || isColumnTrap;
              lastOutcome = isMatrixTrap ? 'matrix_trap' : isColumnTrap ? 'column_trap' : 'ok';
              render();

              this.registerInterval(
                setInterval(() => {
                  if (!this.modalOpen) return;
                  scanPct = Math.min(100, scanPct + 4);
                  drawCharts(scanPct, selectedVial, isTrap);
                  if (scanPct % 12 === 0) window.NFS.audio.labTick();

                  if (scanPct >= 100) {
                    this.clearActiveIntervals();
                    isScanning = false;
                    scanComplete = true;

                    if (selectedVial.filterSkipped || isMatrixTrap) {
                      state.gcmsContaminated = true;
                    }

                    if (isTrap) {
                      if (isMatrixTrap) unlockCodex('matrix_noise');
                      window.NFS.audio.error();
                      this.toast(
                        isColumnTrap
                          ? '🚨 GC 컬럼 오염으로 판독 실패! [공시료(Blank) 세척] 후 재분석하세요.'
                          : '❌ 매트릭스 간섭 과다로 판독 실패! (도감에 방해물 기록됨)'
                      );
                    } else {
                      const newlyUnlockedNic = unlockCodex('nicotine');
                      if (selectedVial.sampleId === 'case2_blood') {
                        unlockCodex('cotinine');
                        state.flags.bloodAnalyzed = true;
                      }
                      if (selectedVial.sampleId === 'case3_gastric') {
                        state.flags.quest3Done = true;
                      }
                      if (!state.analysisReports.some((r) => r.sampleId === selectedVial.sampleId)) {
                        state.analysisReports.push({
                          sampleId: selectedVial.sampleId,
                          sampleName: selectedVial.sampleName,
                          methodName: selectedVial.methodName,
                          substance: '니코틴 (Nicotine, C10H14N2)',
                          matchRate: '99.4%'
                        });
                      }
                      window.NFS.audio.fanfare();
                      this.toast(
                        newlyUnlockedNic
                          ? '🎉 니코틴 검출 성공! [독극물 도감]에 니코틴이 등록되었습니다!'
                          : '🎉 GC-MS 분석 완료! 니코틴 성분 검출!'
                      );
                    }
                    this.updateHUD(state);
                    render();
                  }
                }, 65)
              );
            });
          }
        };

        render();
      });
    }

    /* ================= 명예의 벽 (신문 스크랩 & 표창장) 모달 ================= */
    openHonorModal(state) {
      const { HONOR_RECORDS } = window.NFS.data;
      const earned = HONOR_RECORDS.filter((h) => state.flags[h.questFlag]);

      this.openModal('🏆 명예의 벽 — 사건 해결 기사 & 표창장', (root) => {
        if (earned.length === 0) {
          root.innerHTML = `
            <div style="text-align:center;padding:24px;color:#cbd5e1;font-size:13.5px;line-height:1.7;">
              아직 벽에 걸린 신문 스크랩이나 표창장이 없습니다.<br/>
              <strong>첫 번째 니코틴 사건</strong>을 해결해 신설 국과수의 이름을 알리세요!
            </div>
          `;
          return;
        }
        root.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:14px;">
            ${earned
              .map(
                (item) => `
              <div class="newspaper-card">
                <div class="paper-tag">📰 ${item.type}</div>
                <h4>${item.headline}</h4>
                <p>${item.body}</p>
              </div>
            `
              )
              .join('')}
          </div>
        `;
      });
    }

    /* ================= 인벤토리 모달 ================= */
    openInventoryModal(state) {
      const { EQUIPMENT, REAGENTS, formatKRW } = window.NFS.data;
      const isRush = state.mode === 'rush';

      this.openModal('🎒 감정관 인벤토리 & 보유 자산', (root) => {
        const eqOwned = EQUIPMENT.filter((e) => state.owned.includes(e.id));
        const rgOwned = REAGENTS.filter((r) => state.owned.includes(r.id));
        const machines = state.machines || [];
        const batches = state.preparedBatches || [];
        root.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:14px;font-size:13px;">
            <div style="background:#18233b;padding:10px 14px;border-radius:4px;border:1px solid #41598c;">
              <strong>소속:</strong> 신설 지역 국과수 약독물과 · 김동훈 감정관 &nbsp;|&nbsp;
              <strong>남은 예산:</strong> <span style="color:#ffd447;font-weight:800;">${formatKRW(state.budget)}</span>
              ${
                isRush
                  ? `<div style="margin-top:4px;font-size:12px;color:#93c5fd;">
                      신뢰도: <strong>${(state.reliability ?? 90).toFixed(1)}%</strong> · 전력: <strong>${window.NFS.tycoon.getPowerUsed(state)}/${state.powerMax || 6}kW</strong> · 냉장고: <strong>${state.fridgeUsed || 0}/${state.fridgeMax || 12}건</strong>
                    </div>`
                  : ''
              }
            </div>
            ${
              isRush
                ? `
              <div>
                <h4 style="color:#7dd3fc;margin-bottom:6px;">🔬 본편 분석 장비 (${machines.length}대)</h4>
                ${
                  machines.length === 0
                    ? '<p style="color:#94a3b8;">설치된 분석 장비가 없습니다.</p>'
                    : machines.map((m) => `<div>• <strong>${escapeHtml(m.name)}</strong> (${m.mapId}) — ${m.status}</div>`).join('')
                }
              </div>
              <div>
                <h4 style="color:#7dd3fc;margin-bottom:6px;">🧪 주입 대기 전처리 배치 (${batches.length})</h4>
                ${
                  batches.length === 0
                    ? '<p style="color:#94a3b8;">없음</p>'
                    : batches.map((b) => `<div>• ${escapeHtml(b.caseLabels.join(', '))} [${escapeHtml(b.summaryLabel)}]</div>`).join('')
                }
              </div>
            `
                : `
              <div>
                <h4 style="color:#7dd3fc;margin-bottom:6px;">🔬 실험실 설치 장비 (${eqOwned.length}/${EQUIPMENT.length})</h4>
                ${
                  eqOwned.length === 0
                    ? '<p style="color:#94a3b8;">보유 중인 장비가 없습니다. 사무실 PC에서 구매하세요.</p>'
                    : eqOwned.map((i) => `<div>• <strong>${i.name}</strong> — ${i.meta}</div>`).join('')
                }
              </div>
            `
            }
            <div>
              <h4 style="color:#7dd3fc;margin-bottom:6px;">🧪 보유 시약·재료 세트 (${rgOwned.length}/${REAGENTS.length})</h4>
              ${
                rgOwned.length === 0
                  ? '<p style="color:#94a3b8;">보유 중인 시약·재료 세트가 없습니다.</p>'
                  : rgOwned.map((i) => `<div>• <strong>${i.name}</strong> — ${i.meta}</div>`).join('')
              }
            </div>
            <div>
              <h4 style="color:#4ade80;margin-bottom:6px;">📄 발행된 감정서 (${state.analysisReports.length})</h4>
              ${
                state.analysisReports.length === 0
                  ? '<p style="color:#94a3b8;">아직 발행된 감정서가 없습니다.</p>'
                  : state.analysisReports
                      .map((r) => `<div>• <strong>${r.sampleName}</strong> → ${r.substance} (일치율 ${r.matchRate})</div>`)
                      .join('')
              }
            </div>
          </div>
        `;
      });
    }

    /* ================= 퀘스트 · 독극물 도감 · 추출법 도감 모달 ================= */
    openQuestCodexModal(state, initialTab = 'quests') {
      const { QUESTS, EXTRACTION_METHODS, POISON_CODEX, EQUIPMENT, REAGENTS } = window.NFS.data;
      const catalog = [...EQUIPMENT, ...REAGENTS];
      const unlocked = state.unlockedCodex || [];
      let tab = initialTab;

      this.openModal('📘 도감 & 사건 퀘스트', (root) => {
        const render = () => {
          root.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:14px;font-size:13px;">
              <div class="pc-tabs">
                <button class="pc-tab-btn ${tab === 'quests' ? 'active' : ''}" data-ctab="quests">📋 사건 퀘스트</button>
                <button class="pc-tab-btn ${tab === 'poison' ? 'active' : ''}" data-ctab="poison">☠️ 독극물 도감 (${unlocked.length}/${POISON_CODEX.length})</button>
                <button class="pc-tab-btn ${tab === 'extract' ? 'active' : ''}" data-ctab="extract">⚗️ 3대 추출법</button>
              </div>
              <div id="codex-body"></div>
            </div>
          `;

          root.querySelectorAll('[data-ctab]').forEach((b) => {
            b.addEventListener('click', () => {
              window.NFS.audio.confirm();
              tab = b.dataset.ctab;
              render();
            });
          });

          const body = root.querySelector('#codex-body');

          if (tab === 'quests') {
            body.innerHTML = QUESTS.map((q) => {
              const done =
                (q.id === 'quest_1' && state.flags.quest1Done) ||
                (q.id === 'quest_2' && state.flags.quest2Done) ||
                (q.id === 'quest_3' && state.flags.quest3Done);
              const isUnlocked =
                q.id === 'quest_1' ||
                (q.id === 'quest_2' && state.flags.quest1Done) ||
                (q.id === 'quest_3' && state.flags.quest2Done);
              if (!isUnlocked) return '';
              return `
                <div style="background:#18233b;border:1px solid ${done ? '#22c55e' : '#3f578a'};padding:10px 12px;border-radius:4px;margin-bottom:8px;">
                  <div style="font-weight:800;color:${done ? '#4ade80' : '#f8fafc'};">
                    ${done ? '✅ [완료] ' : '🎯 '}${q.title}
                  </div>
                  <p style="color:#cbd5e1;margin:4px 0 6px;">${q.summary}</p>
                  <ul style="padding-left:18px;color:#93c5fd;line-height:1.6;">
                    ${q.steps.map((s) => `<li>${s}</li>`).join('')}
                  </ul>
                </div>
              `;
            }).join('');
          } else if (tab === 'poison') {
            body.innerHTML = `
              <div class="codex-grid">
                ${POISON_CODEX.map((p) => {
                  const has = unlocked.includes(p.id);
                  return `
                    <div class="codex-card ${has ? 'unlocked' : 'locked'}">
                      <div style="font-weight:900;font-size:14px;color:${has ? '#7dd3fc' : '#94a3b8'};">
                        ${has ? `☠️ ${p.name}` : '🔒 미확인 물질 (GC-MS 분석 시 해금)'}
                      </div>
                      ${
                        has
                          ? `
                        <div style="font-size:11.5px;color:#fde047;">${p.formula} · RT: ${p.rt}</div>
                        <div style="font-size:11.5px;color:#4ade80;">주요 이온: ${p.ions}</div>
                        <div style="font-size:11.5px;color:#fca5a5;">${p.lethal}</div>
                        <p style="font-size:12px;color:#cbd5e1;line-height:1.5;margin-top:4px;">${p.desc}</p>
                      `
                          : `<p style="font-size:12px;color:#64748b;">실험실에서 해당 물질이나 현상을 분석하면 도감에 등록됩니다.</p>`
                      }
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          } else {
            body.innerHTML = EXTRACTION_METHODS.map((m) => {
              const reqNames = m.requiredItems.map((id) => catalog.find((x) => x.id === id)?.shortName || id);
              return `
                <div style="background:#101829;border:1px solid #334770;padding:9px 12px;border-radius:4px;margin-bottom:6px;">
                  <strong>${m.name}</strong> <span style="color:#7dd3fc;">(${m.badge})</span>
                  <div style="color:#cbd5e1;margin-top:3px;">${m.desc}</div>
                  <div style="color:#fde047;margin-top:4px;font-size:12px;">
                    필수 조건: ${reqNames.join(' + ')}${m.speedupItem ? ' (+ 자동전처리장비: 시간 절약)' : ''}
                  </div>
                </div>
              `;
            }).join('');
          }
        };

        render();
      });
    }
  }

  window.NFS.ui = new UIManager();
})();
