(function () {
  window.NFS = window.NFS || {};

  function createDefaultWorkbenches() {
    return {
      workbench: { id: 'workbench', name: '제1실험실 실험대', mapId: 'lab', status: 'idle', job: null, elapsedSec: 0, totalSec: 0 },
      workbench_2: { id: 'workbench_2', name: '제2실험실 실험대', mapId: 'lab2', status: 'idle', job: null, elapsedSec: 0, totalSec: 0 }
    };
  }

  function createRushDefaults() {
    return {
      mode: 'tutorial', // 'tutorial' | 'rush'
      reliability: 90.0,
      powerMax: 6,
      fridgeMax: 12,
      fridgeUsed: 0,
      roomsUnlocked: ['office', 'lab'],
      machines: [],
      workbenches: createDefaultWorkbenches(),
      cases: [],
      preparedBatches: [],
      nextCaseNo: 101,
      rushElapsedSec: 0,
      spawnCooldown: 3,
      fridgePenaltyTimer: 0,
      completedCount: 0,
      completedTimestamps: [],
      peakCasesPerHour: 0,
      facilityCounts: {},
      gameOver: false,
      gameOverReason: null
    };
  }

  function getPowerUsed(state) {
    const { ANALYZER_TYPES, EQUIPMENT } = window.NFS.data;
    let total = 0;

    if (Array.isArray(state.machines)) {
      for (const m of state.machines) {
        const t = ANALYZER_TYPES.find((x) => x.id === m.typeId);
        total += t ? t.powerKw : 2;
      }
    }

    if (Array.isArray(state.owned)) {
      for (const eqId of state.owned) {
        if (eqId === 'gcms') continue; // 본편에서는 state.machines 기준으로 합산
        const eq = EQUIPMENT.find((x) => x.id === eqId);
        if (eq && eq.powerKw) total += eq.powerKw;
      }
    }
    return total;
  }

  function getCasesPerHour(state) {
    const elapsed = state.rushElapsedSec || 0;
    if (elapsed < 10) return 0;
    const windowSec = Math.min(300, elapsed);
    const cutoff = elapsed - windowSec;
    const recent = (state.completedTimestamps || []).filter((t) => t >= cutoff).length;
    const rate = (recent / windowSec) * 3600;
    const rounded = Math.round(rate * 10) / 10;
    if (rounded > (state.peakCasesPerHour || 0)) {
      state.peakCasesPerHour = rounded;
    }
    return rounded;
  }

  function getAverageCasesPerHour(state) {
    const elapsed = state.rushElapsedSec || 0;
    const completed = state.completedCount || 0;
    if (elapsed <= 0 || completed <= 0) return 0;
    return Math.round(((completed / elapsed) * 3600) * 10) / 10;
  }

  function getEmptyMachineSlot(state) {
    const { MACHINE_SLOTS } = window.NFS.maps;
    const unlocked = state.roomsUnlocked || ['office', 'lab'];
    const usedIds = new Set((state.machines || []).map((m) => m.slotId));
    return MACHINE_SLOTS.find((s) => unlocked.includes(s.mapId) && !usedIds.has(s.slotId)) || null;
  }

  function getEmptyWorkbenchSlot(state) {
    const slots = (window.NFS.maps && window.NFS.maps.WORKBENCH_SLOTS) || [];
    const unlocked = state.roomsUnlocked || ['office', 'lab'];
    const wbs = state.workbenches || {};
    return slots.find((s) => unlocked.includes(s.mapId) && !wbs[s.slotId]) || null;
  }

  function getAnalyzerCountLabel(state, typeId) {
    return (state.machines || []).filter((m) => m.typeId === typeId).length + 1;
  }

  function enterRushMode(state, options = {}) {
    const { ANALYZER_TYPES } = window.NFS.data;
    state.mode = 'rush';
    state.flags.openingDone = true;
    state.evidenceDelivered = true;
    state.tvMode = 'news';
    state.reliability = 90.0;
    state.gameOver = false;
    state.gameOverReason = null;
    state.rushElapsedSec = 0;
    state.spawnCooldown = 40;
    state.fridgePenaltyTimer = 0;
    state.fridgeUsed = 0;
    state.cases = [];
    state.preparedBatches = [];
    state.workbenches = createDefaultWorkbenches();
    state.nextCaseNo = 101;
    state.completedCount = 0;
    state.completedTimestamps = [];
    state.peakCasesPerHour = 0;

    if (!Array.isArray(state.roomsUnlocked)) state.roomsUnlocked = ['office', 'lab'];
    if (!Array.isArray(state.machines)) state.machines = [];
    if (!state.facilityCounts) state.facilityCounts = {};

    if (options.quickStart) {
      state.budget = 4500000000; // 45억 원 (기초 장비 1대 + 시약 보유 상태)
      state.owned = ['gcms', 'basic_reagent', 'basic_supply'];
      state.flags.askedAI = true;
      state.flags.quest1Done = true;
      state.flags.quest2Done = true;
      state.flags.quest3Done = true;
      state.machines = [];
    }

    // 튜토리얼에서 GC-MS를 보유한 상태라면 lab_m1에 자동 등록
    if (state.owned.includes('gcms') && state.machines.length === 0) {
      const gcmsMeta = ANALYZER_TYPES.find((x) => x.id === 'gcms');
      state.machines.push({
        id: 'm_1',
        slotId: 'lab_m1',
        mapId: 'lab',
        typeId: 'gcms',
        name: `${gcmsMeta.shortName} #1`,
        status: 'idle',
        currentBatch: null,
        elapsedSec: 0,
        totalSec: 0,
        fault: null,
        repairSec: 0,
        contaminated: Boolean(state.gcmsContaminated)
      });
    }

    // 초기 경찰 의뢰 1건 즉시 접수
    spawnCase(state);
  }

  function buyAnalyzer(state, typeId) {
    const { ANALYZER_TYPES } = window.NFS.data;
    const type = ANALYZER_TYPES.find((x) => x.id === typeId);
    if (!type) return { ok: false, message: '알 수 없는 장비입니다.' };

    if (state.budget < type.price) {
      return { ok: false, message: '예산이 부족합니다!' };
    }

    const usedKw = getPowerUsed(state);
    if (usedKw + type.powerKw > (state.powerMax || 6)) {
      return {
        ok: false,
        message: `전력이 부족합니다! (필요 +${type.powerKw} kW, 잔여 ${(state.powerMax || 6) - usedKw} kW)`
      };
    }

    const slot = getEmptyMachineSlot(state);
    if (!slot) {
      return {
        ok: false,
        message: '빈 장비 슬롯이 없습니다! [제2실험실]을 증축하세요.'
      };
    }

    state.budget -= type.price;
    if (!state.owned.includes(typeId)) state.owned.push(typeId);
    const num = getAnalyzerCountLabel(state, typeId);
    const machine = {
      id: `m_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      slotId: slot.slotId,
      mapId: slot.mapId,
      typeId,
      name: `${type.shortName} #${num}`,
      status: 'idle',
      currentBatch: null,
      elapsedSec: 0,
      totalSec: 0,
      fault: null,
      repairSec: 0,
      contaminated: false
    };
    state.machines.push(machine);

    return {
      ok: true,
      machine,
      message: `🛒 [${machine.name}] 구매 완료! (${slot.label}에 설치됨)`
    };
  }

  function buyFacility(state, facId) {
    const { FACILITIES } = window.NFS.data;
    const fac = FACILITIES.find((x) => x.id === facId);
    if (!fac) return { ok: false, message: '알 수 없는 설비입니다.' };

    if (fac.reqRoom && !(state.roomsUnlocked || []).includes(fac.reqRoom)) {
      return { ok: false, message: '먼저 [설비·보관동]을 증축해야 설치할 수 있습니다!' };
    }
    if (fac.unique && fac.type === 'room' && (state.roomsUnlocked || []).includes(fac.roomId)) {
      return { ok: false, message: '이미 해금된 구역입니다.' };
    }
    if (state.budget < fac.price) {
      return { ok: false, message: '예산이 부족합니다!' };
    }

    if (fac.type === 'workbench') {
      const slot = getEmptyWorkbenchSlot(state);
      if (!slot) {
        const hasLab2 = (state.roomsUnlocked || []).includes('lab2');
        return {
          ok: false,
          message: hasLab2
            ? '모든 실험대 추가 슬롯(1실 +2, 2실 +2)이 설치 완료되었습니다!'
            : '1실험실 실험대 슬롯(+2대)이 모두 찼습니다! [제2실험실]을 증축하면 2대 더 추가할 수 있습니다.'
        };
      }
      state.budget -= fac.price;
      state.facilityCounts = state.facilityCounts || {};
      state.facilityCounts[facId] = (state.facilityCounts[facId] || 0) + 1;
      if (!state.workbenches) state.workbenches = createDefaultWorkbenches();
      state.workbenches[slot.slotId] = {
        id: slot.slotId,
        name: slot.name,
        mapId: slot.mapId,
        status: 'idle',
        job: null,
        elapsedSec: 0,
        totalSec: 0
      };
      return { ok: true, slot, message: `🧪 [${slot.name}] 설치 완료! (${slot.label})` };
    }

    state.budget -= fac.price;
    state.facilityCounts = state.facilityCounts || {};
    state.facilityCounts[facId] = (state.facilityCounts[facId] || 0) + 1;

    if (fac.type === 'room') {
      state.roomsUnlocked.push(fac.roomId);
      return { ok: true, message: `🏗️ [${fac.shortName}] 개방 완료! 이제 이동할 수 있습니다.` };
    }
    if (fac.type === 'power') {
      state.powerMax = (state.powerMax || 6) + fac.powerAdd;
      return { ok: true, message: `⚡ [${fac.shortName}] 증설 완료! 최대 전력 +${fac.powerAdd} kW` };
    }
    if (fac.type === 'fridge') {
      state.fridgeMax = (state.fridgeMax || 12) + fac.fridgeAdd;
      return { ok: true, message: `🧊 [${fac.shortName}] 설치 완료! 보관 용량 +${fac.fridgeAdd}건` };
    }
    return { ok: true, message: `${fac.shortName} 구매 완료!` };
  }

  const PROTOCOL_HINT_LIMIT = 10; // 처음 10건(CASE-101 ~ CASE-110)만 하단 추출법 노출

  function getCaseOrder(c) {
    if (!c) return Infinity;
    if (typeof c.caseNo === 'number') return c.caseNo - 100;
    const m = String(c.id || '').match(/(\d+)/);
    return m ? parseInt(m[1], 10) - 100 : Infinity;
  }

  function isProtocolHintVisible(c) {
    const order = getCaseOrder(c);
    return order >= 1 && order <= PROTOCOL_HINT_LIMIT;
  }

  function spawnCase(state) {
    const { RUSH_SAMPLES, RUSH_SUBSTANCES, getProtocol } = window.NFS.data;
    const elapsed = state.rushElapsedSec || 0;

    // 초반에는 보유 장비(GC-MS/단순희석) 위주, 이후 소변 → 5분(또는 LC/IC 보유) 시 32조합 전체 등장
    const hasLleEquip = state.owned.includes('centrifuge') && state.owned.includes('nitrogen_evap');
    const hasAdvancedAnalyzers = state.owned.includes('ic') || state.owned.includes('lcms');
    let samplePool = hasLleEquip ? RUSH_SAMPLES.slice(0, 2) : RUSH_SAMPLES.slice(0, 1);
    let subPool = RUSH_SUBSTANCES.filter((s) => s.code === 'NIC' || s.code === 'MET');

    if (hasAdvancedAnalyzers || elapsed >= 300) {
      samplePool = RUSH_SAMPLES;
      subPool = RUSH_SUBSTANCES;
    } else if (elapsed >= 180 || (state.completedCount || 0) >= 3) {
      samplePool = RUSH_SAMPLES.slice(0, 2);
      subPool = RUSH_SUBSTANCES.filter((s) => s.code === 'NIC' || s.code === 'MET');
    }

    const sample = samplePool[Math.floor(Math.random() * samplePool.length)];
    const sub = subPool[Math.floor(Math.random() * subPool.length)];
    const proto = getProtocol(sample.id, sub.code);
    const urgent = elapsed > 240 && Math.random() < 0.15;
    const baseDeadline = sample.difficulty === 1 ? 240 : sample.difficulty === 2 ? 300 : 360;
    const deadlineSec = urgent ? Math.round(baseDeadline * 0.75) : baseDeadline;
    const caseNo = state.nextCaseNo || 101;
    state.nextCaseNo = caseNo + 1;

    const newCase = {
      id: `CASE-${caseNo}`,
      caseNo,
      sampleType: sample.id,
      sampleName: sample.shortName,
      substanceCode: sub.code,
      substanceName: sub.name,
      suspectedSubstance: sub.code,
      protocol: proto,
      deadlineSec,
      remainingSec: deadlineSec,
      status: 'received', // received | observed | designed | sequenced | prepped | analyzing | ready_pickup | collected | completed | expired
      reward: urgent ? sub.baseReward * 2 : sub.baseReward,
      urgent,
      createdAt: elapsed,
      machineId: null,
      resultValue: (Math.random() * 4.5 + 1.2).toFixed(2),
      resultUnit: sub.unit,
      positive: true
    };

    state.cases.push(newCase);
    return newCase;
  }

  function applyReliability(state, delta, reason) {
    const cur = typeof state.reliability === 'number' ? state.reliability : 90.0;
    const next = Math.max(0, Math.min(100, Math.round((cur + delta) * 10) / 10));
    state.reliability = next;
    if (state.mode === 'rush' && next <= 80.0 && !state.gameOver) {
      state.gameOver = true;
      state.gameOverReason = reason || '신뢰도 80.0% 이하 하락으로 국과수 특별감사 업무정지';
    }
    return next;
  }

  function injectBatchToMachine(state, machineId, batchId) {
    const machine = (state.machines || []).find((m) => m.id === machineId);
    if (!machine) return { ok: false, message: '장비를 찾을 수 없습니다.' };
    if (machine.status !== 'idle') return { ok: false, message: '현재 대기 중인 빈 장비가 아닙니다.' };

    const batches = state.preparedBatches || [];
    const batchIdx = batches.findIndex((b) => b.id === batchId);
    if (batchIdx === -1) return { ok: false, message: '전처리된 배치를 찾을 수 없습니다.' };
    const batch = batches[batchIdx];

    if (batch.analyzerType !== machine.typeId) {
      return { ok: false, message: `이 배치는 ${batch.analyzerType.toUpperCase()} 전용입니다.` };
    }

    batches.splice(batchIdx, 1);
    machine.status = 'running';
    machine.currentBatch = batch;
    machine.elapsedSec = 0;
    machine.totalSec = batch.totalSec || 12;

    for (const c of state.cases || []) {
      if ((batch.caseIds || []).includes(c.id) && c.status !== 'completed') {
        c.status = 'analyzing';
        c.machineId = machine.id;
        c.batchMeta = {
          wrongBuild: Boolean(batch.wrongBuild),
          lcmsNoFilter: Boolean(batch.lcmsNoFilter),
          missingQc: Boolean(batch.missingQc),
          purityPct: batch.purityPct || 95,
          analyzerType: batch.analyzerType,
          extraction: batch.extraction
        };
      }
    }

    return {
      ok: true,
      message: `💉 [${machine.name}]에 ${batch.caseIds.length}건 시퀀스 주입 완료! (${machine.totalSec}초 소요)`
    };
  }

  function collectMachineResult(state, machineId) {
    const machine = (state.machines || []).find((m) => m.id === machineId);
    if (!machine || machine.status !== 'ready_pickup') {
      return { ok: false, message: '회수할 분석 결과가 없습니다.' };
    }
    const batchCaseIds = (machine.currentBatch && machine.currentBatch.caseIds) || [];
    let collectedCount = 0;
    for (const c of state.cases || []) {
      if (batchCaseIds.includes(c.id) && c.status !== 'completed') {
        c.status = 'collected';
        collectedCount += 1;
      }
    }
    machine.status = 'idle';
    machine.currentBatch = null;
    machine.elapsedSec = 0;
    machine.totalSec = 0;
    return {
      ok: true,
      collectedCount,
      message: `📥 [${machine.name}] 결과 ${collectedCount}건 회수 완료! 사무실 PC(NFIS)에서 감정서를 작성하세요.`
    };
  }

  function completeCaseReport(state, caseId, options = {}) {
    const c = (state.cases || []).find((x) => x.id === caseId);
    if (!c || c.status !== 'collected') {
      return { ok: false, message: '회수 완료된 의뢰만 감정서를 제출할 수 있습니다.' };
    }

    c.status = 'completed';
    state.fridgeUsed = (state.fridgeUsed || 0) + 1;
    state.completedCount = (state.completedCount || 0) + 1;
    state.completedTimestamps = state.completedTimestamps || [];
    state.completedTimestamps.push(state.rushElapsedSec || 0);

    const hasTypo = Boolean(options.hasTypo || (options.typoCount && options.typoCount > 0));
    const typoCount = typeof options.typoCount === 'number' ? options.typoCount : hasTypo ? 1 : 0;
    const meta = c.batchMeta || {};
    const wrongBuild = Boolean(options.wrongBuild || meta.wrongBuild);
    const lcmsNoFilter = Boolean(options.lcmsNoFilter || meta.lcmsNoFilter);
    const missingQc = Boolean(options.missingQc || meta.missingQc);
    const ratio = c.deadlineSec > 0 ? c.remainingSec / c.deadlineSec : 0;

    let relDelta = 0.5;
    let reward = c.reward || 35000000;
    let gradeLabel = '정시 완벽 처리';

    if (wrongBuild || lcmsNoFilter) {
      relDelta = -6.0;
      reward = 0;
      gradeLabel = lcmsNoFilter ? 'LC-MS/MS 미여과 오판' : '추출/장비 빌드 오판';
    } else if (typoCount > 0) {
      relDelta = -(4.0 * typoCount);
      reward = Math.round(reward * 0.5);
      gradeLabel = `감정서 오타 ${typoCount}건 미수정`;
    } else if (c.remainingSec <= 0) {
      relDelta = -1.5;
      reward = Math.round(reward * 0.5);
      gradeLabel = '납기 초과 지연 제출';
    } else if (ratio >= 0.4) {
      relDelta = c.urgent ? 2.0 : 1.0;
      reward = Math.round(reward * 1.3);
      gradeLabel = '조기 완벽 처리';
    }

    if (missingQc && !(wrongBuild || lcmsNoFilter)) {
      relDelta = Math.round((relDelta - 2.5) * 10) / 10;
      gradeLabel += ' (QC 누락)';
    }

    state.budget += reward;
    applyReliability(
      state,
      relDelta,
      wrongBuild || lcmsNoFilter ? '감정 방법 오류로 인한 오판 제출' : typoCount > 0 ? '감정서 오타 검수 실패' : '신뢰도 임계치 미달'
    );
    getCasesPerHour(state);

    return { ok: true, gradeLabel, relDelta, reward };
  }

  function tick(state, dtSec, hooks = {}) {
    if (!state || state.mode !== 'rush' || state.gameOver) return;
    const dt = Math.max(0, Math.min(0.25, dtSec));
    state.rushElapsedSec = (state.rushElapsedSec || 0) + dt;

    // 1. 냉장고 포화 체크
    const saturated = (state.fridgeUsed || 0) >= (state.fridgeMax || 12);
    if (saturated) {
      state.fridgePenaltyTimer = (state.fridgePenaltyTimer || 0) + dt;
      if (state.fridgePenaltyTimer >= 10) {
        state.fridgePenaltyTimer -= 10;
        applyReliability(state, -0.5, '증거물 냉장고 포화 방치');
        if (hooks.onToast) hooks.onToast('🧊 냉장고 포화! 신뢰도 -0.5% (증설 필요)');
      }
    } else {
      state.fridgePenaltyTimer = 0;
      const activeCases = (state.cases || []).filter((c) => c.status !== 'completed');
      state.spawnCooldown = (state.spawnCooldown || 0) - dt;
      if (state.spawnCooldown <= 0 && activeCases.length < 6) {
        const created = spawnCase(state);
        const interval = Math.max(28, 55 - Math.floor((state.rushElapsedSec || 0) / 90) * 3);
        state.spawnCooldown = interval;
        if (hooks.onSpawn) hooks.onSpawn(created);
      }
    }

    // 2. 의뢰 마감 타이머 실시간 차감 (미처리 소멸 없이 지연 상태로 계속 진행)
    for (const c of state.cases || []) {
      if (c.status === 'completed') continue;
      c.remainingSec -= dt;
      if (c.remainingSec <= 0 && !c.overdueNotified) {
        c.overdue = true;
        c.overdueNotified = true;
        if (hooks.onToast) hooks.onToast(`⏰ [${c.id}] 납기 초과! 완료 시 지연 제출로 처리됩니다.`);
      }
    }

    // 3. 분석 장비 실시간 진행 & 수리 타이머
    for (const m of state.machines || []) {
      if (m.status === 'running') {
        m.elapsedSec += dt;
        if (m.elapsedSec >= m.totalSec) {
          m.elapsedSec = m.totalSec;
          m.status = 'ready_pickup';
          const batchCaseIds = (m.currentBatch && m.currentBatch.caseIds) || [];
          for (const c of state.cases || []) {
            if (batchCaseIds.includes(c.id) && c.status !== 'completed') {
              c.status = 'ready_pickup';
            }
          }
          if (hooks.onMachineReady) hooks.onMachineReady(m);
        }
      } else if (m.status === 'repairing') {
        m.repairSec -= dt;
        if (m.repairSec <= 0) {
          m.repairSec = 0;
          m.status = 'idle';
          m.fault = null;
          if (hooks.onToast) hooks.onToast(`🔧 [${m.name}] 엔지니어 수리 완료!`);
        }
      }
    }

    // 4. 실험대 전처리 백그라운드 실시간 진행
    if (state.workbenches) {
      for (const wb of Object.values(state.workbenches)) {
        if (wb && wb.status === 'running') {
          wb.elapsedSec += dt;
          if (wb.elapsedSec >= wb.totalSec) {
            wb.elapsedSec = wb.totalSec;
            wb.status = 'ready_pickup';
            const caseIds = (wb.job && wb.job.caseIds) || [];
            for (const c of state.cases || []) {
              if (caseIds.includes(c.id) && c.status !== 'completed') {
                c.status = 'prep_ready';
              }
            }
            if (hooks.onWorkbenchReady) hooks.onWorkbenchReady(wb);
          }
        }
      }
    }
  }

  /**
   * 실험대 상태 객체를 안전하게 반환한다.
   */
  function getWorkbench(state, workbenchId = 'workbench') {
    if (!state.workbenches) state.workbenches = createDefaultWorkbenches();
    if (!state.workbenches[workbenchId]) {
      const slotMeta =
        window.NFS.maps && Array.isArray(window.NFS.maps.WORKBENCH_SLOTS)
          ? window.NFS.maps.WORKBENCH_SLOTS.find((s) => s.slotId === workbenchId)
          : null;
      state.workbenches[workbenchId] = {
        id: workbenchId,
        name: slotMeta ? slotMeta.name : workbenchId === 'workbench_2' ? '제2실험실 실험대' : '제1실험실 실험대',
        mapId: slotMeta ? slotMeta.mapId : workbenchId === 'workbench_2' ? 'lab2' : 'lab',
        status: 'idle',
        job: null,
        elapsedSec: 0,
        totalSec: 0
      };
    }
    return state.workbenches[workbenchId];
  }

  /**
   * 실험대에서 백그라운드 전처리를 시작한다.
   */
  function startWorkbenchPrep(state, workbenchId, job, totalSec) {
    const wb = getWorkbench(state, workbenchId);
    if (wb.status !== 'idle') {
      return { ok: false, message: '실험대가 이미 사용 중이거나 회수 대기 중입니다.' };
    }
    const caseIds = (job && job.caseIds) || [];
    wb.status = 'running';
    wb.job = job;
    wb.elapsedSec = 0;
    wb.totalSec = Math.max(1, totalSec || 12);
    for (const c of state.cases || []) {
      if (caseIds.includes(c.id) && c.status !== 'completed') {
        c.status = 'prepping';
      }
    }
    return { ok: true, workbench: wb };
  }

  /**
   * 완료된 실험대 전처리 시료를 회수해 preparedBatches로 이동한다.
   */
  function collectWorkbenchPrep(state, workbenchId) {
    const wb = getWorkbench(state, workbenchId);
    if (wb.status !== 'ready_pickup' || !wb.job) {
      return { ok: false, message: '회수할 전처리 완료 시료가 없습니다.' };
    }
    const job = wb.job;
    const caseIds = job.caseIds || [];
    const activeCases = (state.cases || []).filter((c) => caseIds.includes(c.id) && c.status !== 'completed');
    const activeCaseIds = activeCases.map((c) => c.id);
    for (const c of activeCases) {
      c.status = 'prepped';
    }
    if (!Array.isArray(state.preparedBatches)) state.preparedBatches = [];
    if (activeCaseIds.length > 0) {
      state.preparedBatches.push({
        ...job,
        id: job.id || `batch_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        caseIds: activeCaseIds,
        caseLabels: activeCases.map((c) => `${c.id}(${c.substanceName})`)
      });
    }
    wb.status = 'idle';
    wb.job = null;
    wb.elapsedSec = 0;
    wb.totalSec = 0;
    return {
      ok: true,
      caseIds: activeCaseIds,
      analyzerShortName: job.analyzerShortName || (job.analyzerType ? job.analyzerType.toUpperCase() : '분석장비'),
      workbench: wb
    };
  }

  window.NFS.tycoon = {
    createRushDefaults,
    createDefaultWorkbenches,
    enterRushMode,
    getWorkbench,
    startWorkbenchPrep,
    collectWorkbenchPrep,
    getPowerUsed,
    getCasesPerHour,
    getAverageCasesPerHour,
    getEmptyMachineSlot,
    getEmptyWorkbenchSlot,
    buyAnalyzer,
    buyFacility,
    spawnCase,
    PROTOCOL_HINT_LIMIT,
    isProtocolHintVisible,
    applyReliability,
    injectBatchToMachine,
    collectMachineResult,
    completeCaseReport,
    tick
  };
})();
