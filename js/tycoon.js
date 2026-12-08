(function () {
  window.NFS = window.NFS || {};

  function getDifficulty() {
    const d = (window.NFS && window.NFS.difficulty) || {};
    return {
      budget: { tutorialInitial: 5000000000, rushQuickStart: 4500000000, ...(d.budget || {}) },
      spawn: {
        initialSpawnCooldownSec: 3,
        firstSpawnCooldownSec: 40,
        baseIntervalSec: 55,
        minIntervalSec: 28,
        speedupStepSec: 90,
        speedupDropSec: 3,
        maxActiveCases: 6,
        midTierUnlockElapsedSec: 180,
        midTierUnlockCompleted: 3,
        fullPoolUnlockElapsedSec: 300,
        urgentStartElapsedSec: 240,
        urgentChance: 0.15,
        urgentDeadlineMultiplier: 0.75,
        urgentRewardMultiplier: 2,
        ...(d.spawn || {})
      },
      deadlines: { difficulty1Sec: 240, difficulty2Sec: 300, difficulty3Sec: 360, ...(d.deadlines || {}) },
      reliability: { initial: 90.0, max: 100.0, gameOverThreshold: 80.0, ...(d.reliability || {}) },
      infra: { initialPowerMax: 6, initialFridgeMax: 12, fridgePenaltyIntervalSec: 10, fridgePenaltyDelta: -0.5, ...(d.infra || {}) },
      protocolHintLimit: typeof d.protocolHintLimit === 'number' ? d.protocolHintLimit : 10,
      scoring: {
        earlyThresholdRatio: 0.4,
        earlyRelDelta: 1.0,
        earlyUrgentRelDelta: 2.0,
        earlyRewardMultiplier: 1.3,
        onTimeRelDelta: 0.5,
        overdueRelDelta: -1.5,
        overdueRewardMultiplier: 0.5,
        typoRelDeltaPerItem: -4.0,
        typoRewardMultiplier: 0.5,
        wrongBuildRelDelta: -6.0,
        missingQcRelDelta: -2.5,
        ...(d.scoring || {})
      },
      prepTiming: {
        greenStartPct: 38,
        greenEndPct: 62,
        cursorSpeedPerTick: 3.1,
        autoSpeSec: 30,
        perfectPurity: 98,
        failPurity: 78,
        lowPurityThreshold: 85,
        lowPurityRewardMult: 0.75,
        lowPurityRelDelta: -0.5,
        ...(d.prepTiming || {})
      },
      faults: {
        enabled: true,
        gracePeriodSec: 180,
        chancePerRun: 0.14,
        lowPurityBonusChance: 0.15,
        noFilterBonusChance: 0.25,
        maxConcurrent: 2,
        cooldownSec: 90,
        directFixCost: 5000000,
        wrongFixPenaltySec: 5,
        engineerCallCost: 10000000,
        engineerRepairSec: 60,
        ...(d.faults || {})
      }
    };
  }

  function computeSpawnInterval(elapsedSec) {
    const sp = getDifficulty().spawn;
    const step = Math.max(1, sp.speedupStepSec || 90);
    const drop = Math.max(0, sp.speedupDropSec || 0);
    const base = Math.max(1, sp.baseIntervalSec || 55);
    const min = Math.max(1, sp.minIntervalSec || 28);
    return Math.max(min, base - Math.floor((elapsedSec || 0) / step) * drop);
  }

  function createDefaultWorkbenches() {
    return {
      workbench: { id: 'workbench', name: '제1실험실 실험대', mapId: 'lab', status: 'idle', job: null, elapsedSec: 0, totalSec: 0 },
      workbench_2: { id: 'workbench_2', name: '제2실험실 실험대', mapId: 'lab2', status: 'idle', job: null, elapsedSec: 0, totalSec: 0 }
    };
  }

  function createRushDefaults() {
    const diff = getDifficulty();
    return {
      mode: 'tutorial', // 'tutorial' | 'rush'
      reliability: diff.reliability.initial,
      peakReliability: diff.reliability.initial,
      powerMax: diff.infra.initialPowerMax,
      fridgeMax: diff.infra.initialFridgeMax,
      fridgeUsed: 0,
      roomsUnlocked: ['office', 'lab'],
      machines: [],
      workbenches: createDefaultWorkbenches(),
      cases: [],
      preparedBatches: [],
      nextCaseNo: 101,
      rushElapsedSec: 0,
      spawnCooldown: diff.spawn.initialSpawnCooldownSec,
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
    const diff = getDifficulty();
    state.mode = 'rush';
    state.flags.openingDone = true;
    state.evidenceDelivered = true;
    state.tvMode = 'news';
    state.reliability = diff.reliability.initial;
    state.peakReliability = diff.reliability.initial;
    state.gameOver = false;
    state.gameOverReason = null;
    state.rushElapsedSec = 0;
    state.spawnCooldown = diff.spawn.firstSpawnCooldownSec;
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
      state.budget = diff.budget.rushQuickStart;
      state.owned = ['gcms', 'basic_reagent', 'basic_supply'];
      state.flags.askedAI = true;
      state.flags.quest1Done = true;
      state.flags.gastricAnalyzed = true;
      state.flags.quest2Done = true;
      state.flags.bloodAnalyzed = true;
      state.flags.rebuttalDone = true;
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
        level: 1,
        status: 'idle',
        currentBatch: null,
        elapsedSec: 0,
        totalSec: 0,
        fault: null,
        repairSec: 0,
        faultCooldownSec: 0,
        fixRetryDelaySec: 0,
        faultCheckedForBatch: false,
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
      level: 1,
      status: 'idle',
      currentBatch: null,
      elapsedSec: 0,
      totalSec: 0,
      fault: null,
      repairSec: 0,
      faultCooldownSec: 0,
      fixRetryDelaySec: 0,
      faultCheckedForBatch: false,
      contaminated: false
    };
    state.machines.push(machine);

    return {
      ok: true,
      machine,
      message: `🛒 [${machine.name}] 구매 완료! (${slot.label}에 설치됨)`
    };
  }

  const MAX_MACHINE_LEVEL = 5;
  const MACHINE_UPGRADE_COST_MULT = [0.4, 0.8, 1.2, 1.6]; // Lv.1->2, 2->3, 3->4, 4->5 계단식 배율

  function getMachineLevel(machine) {
    const lv = machine && typeof machine.level === 'number' ? Math.floor(machine.level) : 1;
    return Math.max(1, Math.min(MAX_MACHINE_LEVEL, lv));
  }

  function getMachineSpeedMultiplier(levelOrMachine) {
    const lv =
      typeof levelOrMachine === 'number'
        ? Math.max(1, Math.min(MAX_MACHINE_LEVEL, Math.floor(levelOrMachine)))
        : getMachineLevel(levelOrMachine);
    // Lv.1=1.0, Lv.2=0.875, Lv.3=0.75, Lv.4=0.625, Lv.5=0.5 (기존의 절반)
    return 1 - (lv - 1) * 0.125;
  }

  function getMachineCycleSec(machine) {
    const { ANALYZER_TYPES } = window.NFS.data;
    const type = ANALYZER_TYPES.find((x) => x.id === (machine && machine.typeId));
    const baseCycle = type ? type.cycleSec : 12;
    return Math.round(baseCycle * getMachineSpeedMultiplier(machine) * 10) / 10;
  }

  function getMachineBatchDuration(machine, baseTotalSec) {
    const base = Math.max(1, baseTotalSec || 12);
    return Math.max(1, Math.round(base * getMachineSpeedMultiplier(machine) * 10) / 10);
  }

  function getMachineUpgradeCost(machine) {
    const lv = getMachineLevel(machine);
    if (lv >= MAX_MACHINE_LEVEL) return null;
    const { ANALYZER_TYPES } = window.NFS.data;
    const type = ANALYZER_TYPES.find((x) => x.id === (machine && machine.typeId));
    const basePrice = type ? type.price : 250000000;
    const mult = MACHINE_UPGRADE_COST_MULT[lv - 1] || 1.6;
    return Math.round((basePrice * mult) / 10000000) * 10000000;
  }

  function upgradeMachine(state, machineId) {
    const machine = (state.machines || []).find((m) => m.id === machineId);
    if (!machine) return { ok: false, message: '장비를 찾을 수 없습니다.' };
    if (machine.status === 'fault' || machine.status === 'repairing') {
      return { ok: false, message: '고장 또는 수리 중인 장비는 수리 완료 후 레벨업할 수 있습니다.' };
    }
    const curLv = getMachineLevel(machine);
    if (curLv >= MAX_MACHINE_LEVEL) {
      return { ok: false, message: `이미 최고 레벨(Lv.${MAX_MACHINE_LEVEL})입니다.` };
    }
    const cost = getMachineUpgradeCost(machine);
    if ((state.budget || 0) < cost) {
      return { ok: false, message: '예산이 부족합니다!' };
    }

    state.budget -= cost;
    machine.level = curLv + 1;

    // 분석 진행 중 레벨업 시 현재 진행 비율을 유지하며 총 소요 시간을 즉시 단축
    if (machine.status === 'running' && machine.totalSec > 0) {
      const progress = Math.max(0, Math.min(1, (machine.elapsedSec || 0) / machine.totalSec));
      const baseTotal =
        (machine.currentBatch && machine.currentBatch.totalSec) ||
        machine.totalSec / getMachineSpeedMultiplier(curLv);
      machine.totalSec = getMachineBatchDuration(machine, baseTotal);
      machine.elapsedSec = Math.min(machine.totalSec, machine.totalSec * progress);
    }

    const reductionPct = Math.round((1 - getMachineSpeedMultiplier(machine)) * 1000) / 10;
    return {
      ok: true,
      level: machine.level,
      cost,
      message: `⬆ [${machine.name}] Lv.${machine.level} 업그레이드 완료! (분석 시간 -${reductionPct}%)`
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
    const limit = getDifficulty().protocolHintLimit;
    const order = getCaseOrder(c);
    return order >= 1 && order <= limit;
  }

  function spawnCase(state) {
    const { RUSH_SAMPLES, RUSH_SUBSTANCES, getProtocol } = window.NFS.data;
    const diff = getDifficulty();
    const sp = diff.spawn;
    const dl = diff.deadlines;
    const elapsed = state.rushElapsedSec || 0;

    // 초반에는 보유 장비(GC-MS/단순희석) 위주, 이후 위내용물 → 후반(또는 LC/IC 보유) 시 32조합 전체 등장
    const hasLleEquip = state.owned.includes('centrifuge') && state.owned.includes('nitrogen_evap');
    const hasAdvancedAnalyzers = state.owned.includes('ic') || state.owned.includes('lcms');
    let samplePool = hasLleEquip ? RUSH_SAMPLES.slice(0, 2) : RUSH_SAMPLES.slice(0, 1);
    let subPool = RUSH_SUBSTANCES.filter((s) => s.code === 'NIC' || s.code === 'MET');

    if (hasAdvancedAnalyzers || elapsed >= sp.fullPoolUnlockElapsedSec) {
      samplePool = RUSH_SAMPLES;
      subPool = RUSH_SUBSTANCES;
    } else if (elapsed >= sp.midTierUnlockElapsedSec || (state.completedCount || 0) >= sp.midTierUnlockCompleted) {
      samplePool = RUSH_SAMPLES.slice(0, 2);
      subPool = RUSH_SUBSTANCES.filter((s) => s.code === 'NIC' || s.code === 'MET');
    }

    const sample = samplePool[Math.floor(Math.random() * samplePool.length)];
    const sub = subPool[Math.floor(Math.random() * subPool.length)];
    const proto = getProtocol(sample.id, sub.code);
    const urgent = elapsed > sp.urgentStartElapsedSec && Math.random() < sp.urgentChance;
    const baseDeadline =
      sample.difficulty === 1 ? dl.difficulty1Sec : sample.difficulty === 2 ? dl.difficulty2Sec : dl.difficulty3Sec;
    const deadlineSec = urgent ? Math.round(baseDeadline * sp.urgentDeadlineMultiplier) : baseDeadline;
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
      reward: urgent ? Math.round(sub.baseReward * sp.urgentRewardMultiplier) : sub.baseReward,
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
    const relCfg = getDifficulty().reliability;
    const cur = typeof state.reliability === 'number' ? state.reliability : relCfg.initial;
    const prevPeakRel = typeof state.peakReliability === 'number' ? state.peakReliability : cur;
    const next = Math.max(0, Math.min(relCfg.max, Math.round((cur + delta) * 10) / 10));
    state.reliability = next;
    state.peakReliability = Math.max(prevPeakRel, next);

    const data = window.NFS.data;
    if (data && data.getReliabilityTitle) {
      const prevPeakTitle = data.getReliabilityTitle(prevPeakRel);
      const nextPeakTitle = data.getReliabilityTitle(state.peakReliability);
      if (data.unlockTitlesForReliability) {
        data.unlockTitlesForReliability(next);
      }
      if (nextPeakTitle && (!prevPeakTitle || nextPeakTitle.minRel > prevPeakTitle.minRel)) {
        if (window.NFS.audio && window.NFS.audio.fanfare) window.NFS.audio.fanfare();
        if (window.NFS.ui && window.NFS.ui.toast) {
          window.NFS.ui.toast(`${nextPeakTitle.icon} 칭호 획득! [${nextPeakTitle.name}] (신뢰도 ${next.toFixed(1)}% 달성!)`, 4500);
        }
        if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent('nfs-title-unlocked', { detail: nextPeakTitle }));
        }
      }
    }

    if (state.mode === 'rush' && next <= relCfg.gameOverThreshold && !state.gameOver) {
      state.gameOver = true;
      state.gameOverReason =
        reason || `신뢰도 ${relCfg.gameOverThreshold.toFixed(1)}% 이하 하락으로 국과수 특별감사 업무정지`;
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

    const pt = getDifficulty().prepTiming;
    batches.splice(batchIdx, 1);
    machine.status = 'running';
    machine.currentBatch = batch;
    machine.elapsedSec = 0;
    machine.totalSec = getMachineBatchDuration(machine, batch.totalSec || 12);
    machine.faultCheckedForBatch = false;

    for (const c of state.cases || []) {
      if ((batch.caseIds || []).includes(c.id) && c.status !== 'completed') {
        c.status = 'analyzing';
        c.machineId = machine.id;
        c.batchMeta = {
          wrongBuild: Boolean(batch.wrongBuild),
          lcmsNoFilter: Boolean(batch.lcmsNoFilter),
          missingQc: Boolean(batch.missingQc),
          purityPct: typeof batch.purityPct === 'number' ? batch.purityPct : pt.perfectPurity,
          analyzerType: batch.analyzerType,
          extraction: batch.extraction,
          useFilter: Boolean(batch.useFilter),
          useConc: Boolean(batch.useConc),
          summaryLabel: batch.summaryLabel || ''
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

    const diff = getDifficulty();
    const sc = diff.scoring;
    const pt = diff.prepTiming;
    const purityPct = typeof meta.purityPct === 'number' ? meta.purityPct : pt.perfectPurity;
    const isLowPurity = purityPct < pt.lowPurityThreshold;

    let relDelta = sc.onTimeRelDelta;
    let reward = c.reward || 35000000;
    let gradeLabel = '정시 완벽 처리';
    const isOverdue = c.remainingSec <= 0;

    if (wrongBuild || lcmsNoFilter) {
      relDelta = sc.wrongBuildRelDelta;
      reward = 0;
      gradeLabel = lcmsNoFilter ? 'LC-MS/MS 미여과 오판' : '추출/장비 빌드 오판';
    } else if (typoCount > 0) {
      relDelta = sc.typoRelDeltaPerItem * typoCount;
      reward = Math.round(reward * sc.typoRewardMultiplier);
      const parts = [`감정서 오타 ${typoCount}건 미수정`];
      if (isOverdue) {
        relDelta = Math.round((relDelta + sc.overdueRelDelta) * 10) / 10;
        reward = Math.round(reward * sc.overdueRewardMultiplier);
        parts.push('납기 초과');
      }
      if (isLowPurity) {
        relDelta = Math.round((relDelta + pt.lowPurityRelDelta) * 10) / 10;
        reward = Math.round(reward * pt.lowPurityRewardMult);
        parts.push(`저회수율 ${purityPct}%`);
      }
      gradeLabel = parts.join(' + ');
    } else if (isLowPurity) {
      if (isOverdue) {
        relDelta = Math.round((sc.overdueRelDelta + pt.lowPurityRelDelta) * 10) / 10;
        reward = Math.round(reward * sc.overdueRewardMultiplier * pt.lowPurityRewardMult);
        gradeLabel = `지연 + 저회수율 (${purityPct}%)`;
      } else {
        relDelta = pt.lowPurityRelDelta;
        reward = Math.round(reward * pt.lowPurityRewardMult);
        gradeLabel = `저회수율 (${purityPct}%)`;
      }
    } else if (isOverdue) {
      relDelta = sc.overdueRelDelta;
      reward = Math.round(reward * sc.overdueRewardMultiplier);
      gradeLabel = '납기 초과 지연 제출';
    } else if (ratio >= sc.earlyThresholdRatio) {
      relDelta = c.urgent ? sc.earlyUrgentRelDelta : sc.earlyRelDelta;
      reward = Math.round(reward * sc.earlyRewardMultiplier);
      gradeLabel = '조기 완벽 처리';
    }

    if (missingQc && !(wrongBuild || lcmsNoFilter)) {
      relDelta = Math.round((relDelta + sc.missingQcRelDelta) * 10) / 10;
      gradeLabel += ' (QC 누락)';
    }

    if (!Array.isArray(state.unlockedCodex)) state.unlockedCodex = [];
    if (wrongBuild || lcmsNoFilter) {
      if (!state.unlockedCodex.includes('matrix_noise')) state.unlockedCodex.push('matrix_noise');
    } else if (c.substanceCode === 'NIC') {
      if (!state.unlockedCodex.includes('nicotine')) state.unlockedCodex.push('nicotine');
      if (c.sampleType === 'blood' && !state.unlockedCodex.includes('cotinine')) {
        state.unlockedCodex.push('cotinine');
      }
    }

    state.budget += reward;
    applyReliability(
      state,
      relDelta,
      wrongBuild || lcmsNoFilter ? '감정 방법 오류로 인한 오판 제출' : typoCount > 0 ? '감정서 오타 검수 실패' : '신뢰도 임계치 미달'
    );
    getCasesPerHour(state);

    return { ok: true, gradeLabel, relDelta, reward, purityPct, isLowPurity };
  }

  function maybeTriggerMachineFault(state, machine, diff) {
    const fCfg = diff.faults;
    if (!fCfg || !fCfg.enabled) return false;
    if (machine.faultCheckedForBatch) return false;
    machine.faultCheckedForBatch = true;

    if ((state.rushElapsedSec || 0) < (fCfg.gracePeriodSec || 0)) return false;
    if ((machine.faultCooldownSec || 0) > 0) return false;

    const faultedCount = (state.machines || []).filter(
      (m) => m.status === 'fault' || m.status === 'repairing'
    ).length;
    if (faultedCount >= (fCfg.maxConcurrent || 1)) return false;

    const batch = machine.currentBatch || {};
    const pt = diff.prepTiming;
    const purity = typeof batch.purityPct === 'number' ? batch.purityPct : pt.perfectPurity;
    let chance = fCfg.chancePerRun || 0;
    if (purity < pt.lowPurityThreshold) chance += fCfg.lowPurityBonusChance || 0;
    if (batch.lcmsNoFilter) chance += fCfg.noFilterBonusChance || 0;

    if (Math.random() >= chance) return false;

    const catalog =
      window.NFS.data && window.NFS.data.getMachineFaultCatalog
        ? window.NFS.data.getMachineFaultCatalog(machine.typeId)
        : (window.NFS.data && window.NFS.data.GCMS_FAULTS) || [];
    if (!catalog.length) return false;

    const picked = catalog[Math.floor(Math.random() * catalog.length)];
    machine.status = 'fault';
    machine.fault = { ...picked };
    machine.fixRetryDelaySec = 0;
    return true;
  }

  function repairMachineDirect(state, machineId, fixId) {
    const { formatKRW } = window.NFS.data;
    const fCfg = getDifficulty().faults;
    const machine = (state.machines || []).find((m) => m.id === machineId);
    if (!machine || machine.status !== 'fault' || !machine.fault) {
      return { ok: false, message: '수리가 필요한 고장 상태가 아닙니다.' };
    }
    if ((machine.fixRetryDelaySec || 0) > 0) {
      return { ok: false, message: `재정비 대기 중입니다 (${Math.ceil(machine.fixRetryDelaySec)}초 남음).` };
    }
    const cost = fCfg.directFixCost || 0;
    if ((state.budget || 0) < cost) {
      return { ok: false, message: `예산이 부족합니다! (소모품비 ${formatKRW(cost)})` };
    }

    state.budget -= cost;
    if (fixId === machine.fault.fixId) {
      const fixedSymptom = machine.fault.symptom;
      machine.fault = null;
      machine.fixRetryDelaySec = 0;
      machine.faultCooldownSec = fCfg.cooldownSec || 90;
      machine.status = machine.currentBatch && machine.totalSec > 0 && machine.elapsedSec < machine.totalSec ? 'running' : 'idle';
      return {
        ok: true,
        fixed: true,
        message: `🔧 [${machine.name}] ${fixedSymptom} 직접 수리 완료! (${cost > 0 ? `${formatKRW(cost)} 소모` : '무료'})`
      };
    }

    machine.fixRetryDelaySec = fCfg.wrongFixPenaltySec || 5;
    return {
      ok: true,
      fixed: false,
      message: `❌ 오조치! 증상과 맞지 않습니다. (소모품비 ${formatKRW(cost)} 손실 · ${machine.fixRetryDelaySec}초 후 재시도 가능)`
    };
  }

  function callEngineerForMachine(state, machineId) {
    const { formatKRW } = window.NFS.data;
    const fCfg = getDifficulty().faults;
    const machine = (state.machines || []).find((m) => m.id === machineId);
    if (!machine || machine.status !== 'fault') {
      return { ok: false, message: '고장 정지된 장비만 엔지니어를 호출할 수 있습니다.' };
    }
    const cost = fCfg.engineerCallCost || 0;
    if ((state.budget || 0) < cost) {
      return { ok: false, message: `예산이 부족합니다! (출장비 ${formatKRW(cost)})` };
    }

    state.budget -= cost;
    machine.status = 'repairing';
    machine.repairSec = fCfg.engineerRepairSec || 60;
    machine.fixRetryDelaySec = 0;
    return {
      ok: true,
      message: `📞 [${machine.name}] 엔지니어 호출 완료! (${formatKRW(cost)} · ${machine.repairSec}초 후 복구)`
    };
  }

  function emergencyRepairMachine(state, machineId) {
    const fCfg = getDifficulty().faults;
    const machine = (state.machines || []).find((m) => m.id === machineId);
    if (!machine || machine.status !== 'fault') {
      return { ok: false, message: '고장 정지된 장비만 응급 복구를 진행할 수 있습니다.' };
    }
    const minCost = fCfg.directFixCost || 0;
    if ((state.budget || 0) >= minCost) {
      return { ok: false, message: '보유 예산이 충분하므로 일반 메인터넌스 또는 엔지니어를 이용하세요.' };
    }
    const sec = Math.max(20, Math.round((fCfg.engineerRepairSec || 60) * 0.75));
    machine.status = 'repairing';
    machine.repairSec = sec;
    machine.fixRetryDelaySec = 0;
    return {
      ok: true,
      repairSec: sec,
      message: `🆘 [${machine.name}] 예비 부품 응급 자체 복구 시작! (무료 · ${sec}초 후 복구)`
    };
  }

  function tick(state, dtSec, hooks = {}) {
    if (!state || state.mode !== 'rush' || state.gameOver) return;
    const diff = getDifficulty();
    const dt = Math.max(0, Math.min(0.25, dtSec));
    state.rushElapsedSec = (state.rushElapsedSec || 0) + dt;

    // 1. 냉장고 포화 체크
    const saturated = (state.fridgeUsed || 0) >= (state.fridgeMax || diff.infra.initialFridgeMax);
    if (saturated) {
      state.fridgePenaltyTimer = (state.fridgePenaltyTimer || 0) + dt;
      const penInterval = Math.max(1, diff.infra.fridgePenaltyIntervalSec || 10);
      if (state.fridgePenaltyTimer >= penInterval) {
        state.fridgePenaltyTimer -= penInterval;
        applyReliability(state, diff.infra.fridgePenaltyDelta, '증거물 냉장고 포화 방치');
        if (hooks.onToast) hooks.onToast(`🧊 냉장고 포화! 신뢰도 ${diff.infra.fridgePenaltyDelta}% (증설 필요)`);
      }
    } else {
      state.fridgePenaltyTimer = 0;
      const activeCases = (state.cases || []).filter((c) => c.status !== 'completed');
      state.spawnCooldown = (state.spawnCooldown || 0) - dt;
      if (state.spawnCooldown <= 0 && activeCases.length < diff.spawn.maxActiveCases) {
        const created = spawnCase(state);
        const interval = computeSpawnInterval(state.rushElapsedSec || 0);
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

    // 3. 분석 장비 실시간 진행 & 고장/수리 타이머
    for (const m of state.machines || []) {
      if ((m.faultCooldownSec || 0) > 0) {
        m.faultCooldownSec = Math.max(0, m.faultCooldownSec - dt);
      }
      if (m.status === 'running') {
        m.elapsedSec += dt;
        if (m.totalSec > 0 && m.elapsedSec >= m.totalSec * 0.5 && !m.faultCheckedForBatch) {
          if (maybeTriggerMachineFault(state, m, diff)) {
            if (hooks.onMachineFault) hooks.onMachineFault(m);
            continue;
          }
        }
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
      } else if (m.status === 'fault') {
        if ((m.fixRetryDelaySec || 0) > 0) {
          m.fixRetryDelaySec = Math.max(0, m.fixRetryDelaySec - dt);
        }
      } else if (m.status === 'repairing') {
        m.repairSec -= dt;
        if (m.repairSec <= 0) {
          m.repairSec = 0;
          m.fault = null;
          m.fixRetryDelaySec = 0;
          m.faultCooldownSec = diff.faults.cooldownSec || 90;
          m.status = m.currentBatch && m.totalSec > 0 && m.elapsedSec < m.totalSec ? 'running' : 'idle';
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
    getDifficulty,
    computeSpawnInterval,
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
    MAX_MACHINE_LEVEL,
    getMachineLevel,
    getMachineSpeedMultiplier,
    getMachineCycleSec,
    getMachineBatchDuration,
    getMachineUpgradeCost,
    upgradeMachine,
    buyFacility,
    spawnCase,
    PROTOCOL_HINT_LIMIT,
    isProtocolHintVisible,
    applyReliability,
    injectBatchToMachine,
    collectMachineResult,
    completeCaseReport,
    maybeTriggerMachineFault,
    repairMachineDirect,
    callEngineerForMachine,
    emergencyRepairMachine,
    tick
  };
})();
