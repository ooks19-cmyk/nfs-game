(function () {
  window.NFS = window.NFS || {};

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ================= 1. 전처리 실험대 5단계 위자드 (튜토리얼 · 본편 공용) ================= */
  // 다건 선택(빌드 검증) -> 성상 관찰 -> 실험 디자인(드래그 배치) -> 시퀀스(세로 엑셀 타이핑) -> 전처리(녹색 탭 / Auto-SPE)
  function openRushWorkbench(state, workbenchId = 'workbench') {
    const ui = window.NFS.ui;
    const tycoon = window.NFS.tycoon;
    const { ANALYZER_TYPES, EXTRACTION_METHODS, RUSH_SAMPLES, SAMPLES, getProtocol, getIconSVG } = window.NFS.data;
    const isRush = state.mode === 'rush';

    const buildTutorialCases = () => {
      const keyMap = { case1_liquid: 'scene', case3_gastric: 'gastric', case2_blood: 'blood' };
      const codeMap = { case1_liquid: 'CASE-001', case3_gastric: 'CASE-002', case2_blood: 'CASE-003' };
      return (SAMPLES || [])
        .filter((s) => {
          if (s.id === 'case1_liquid') return true;
          if (s.id === 'case3_gastric') return Boolean(state.flags && state.flags.quest1Done);
          if (s.id === 'case2_blood') return Boolean(state.flags && state.flags.quest2Done);
          return false;
        })
        .map((s) => {
          const sampleType = keyMap[s.id] || 'scene';
          const doneReport = (state.analysisReports || []).some((r) => r.sampleId === s.id);
          const doneVial = (state.preparedVials || []).some((v) => v.sampleId === s.id);
          return {
            id: codeMap[s.id] || s.id,
            sampleId: s.id,
            sampleType,
            sampleName: s.shortName,
            fullSampleName: s.name,
            substanceCode: 'NIC',
            substanceName: '니코틴',
            protocol: getProtocol ? getProtocol(sampleType, 'NIC') : { extraction: 'simple_dilution', requireFilter: false, requireConcentrate: false, analyzer: 'gcms', buildKey: 'simple_dilution->gcms', label: '단순희석 → GC-MS' },
            urgent: false,
            remainingSec: 300,
            status: doneReport ? 'analyzed_done' : doneVial ? 'vial_ready' : 'received',
            tutorialSample: s
          };
        });
    };

    const SAMPLE_ICON_MAP = {
      scene: 'case1_liquid',
      urine: 'urine',
      blood: 'case2_blood',
      gastric: 'case3_gastric'
    };
    const PREP_LABEL_MAP = {
      simple_dilution: '단순희석',
      lle: 'LLE',
      spe: 'SPE',
      deprotein: '제단백'
    };
    const EQ_LABEL_MAP = {
      gcms: 'GC-MS',
      lcms: 'LC-MS/MS',
      ic: 'IC'
    };
    const iconSpan = (key, cls = 'wb-btn-icon') =>
      `<span class="${cls}">${getIconSVG(key)}</span>`;
    const renderProtoStrip = (prepKey, filterOn, concOn, analyzerKey) => `
      <div class="wb-proto-strip">
        <span class="wb-mini-chip">${getIconSVG(prepKey || 'vial')}<span>${escapeHtml(PREP_LABEL_MAP[prepKey] || prepKey || '전처리')}</span></span>
        ${filterOn ? `<span class="wb-mini-chip">${getIconSVG('ptfe')}<span>0.22μm 여과</span></span>` : ''}
        ${concOn ? `<span class="wb-mini-chip">${getIconSVG('nitrogen_evap')}<span>질소농축</span></span>` : ''}
        <span style="color:#93c5fd;font-weight:900;">➔</span>
        <span class="wb-mini-chip">${getIconSVG(analyzerKey || 'gcms')}<span>${escapeHtml(EQ_LABEL_MAP[analyzerKey] || (analyzerKey || '').toUpperCase())}</span></span>
      </div>
    `;

    const WORKBENCH_ELIGIBLE = ['received', 'observed', 'designed', 'sequenced'];
    const pendingCases = isRush
      ? (state.cases || []).filter((c) => WORKBENCH_ELIGIBLE.includes(c.status))
      : buildTutorialCases();
    let step = 'select'; // select | observe | design | sequence | prep
    const defaultTutTarget = !isRush
      ? pendingCases.slice().reverse().find((c) => c.status === 'received') || pendingCases[pendingCases.length - 1]
      : pendingCases[0];
    let selectedIds = defaultTutTarget ? [defaultTutTarget.id] : [];
    let mismatchAlert = '';
    let waterTestedIds = {};

    // 실험 디자인 선택값
    let selPrep = 'simple_dilution'; // simple_dilution | lle | spe | deprotein
    let useConc = false;
    let useFilter = false;
    let selAnalyzer = 'gcms'; // gcms | lcms | ic

    // 시퀀스 행 (Sample ID 단일 컬럼 순수 타이핑)
    let seqRows = [{ sampleId: '' }, { sampleId: '' }, { sampleId: '' }];
    let seqWarning = '';
    let missingQcFlag = false;

    // 전처리 상태
    let prepPhase = 'ready'; // ready | timing | running
    let timingPos = 15;
    let timingDir = 1;
    let prepElapsed = 0;
    let prepTotal = 1;
    let prepPurity = 95;

    const getSelectedCases = () =>
      isRush
        ? (state.cases || []).filter((c) => selectedIds.includes(c.id) && c.status !== 'completed')
        : buildTutorialCases().filter((c) => selectedIds.includes(c.id));

    const checkPrepOwnership = () => {
      const missing = [];
      if (selPrep === 'simple_dilution' || selPrep === 'deprotein') {
        if (!state.owned.includes('basic_reagent')) missing.push('기초시약세트');
        if (!state.owned.includes('basic_supply')) missing.push('기초재료세트');
      } else if (selPrep === 'lle') {
        if (!state.owned.includes('basic_reagent')) missing.push('기초시약세트');
        if (!state.owned.includes('basic_supply')) missing.push('기초재료세트');
        if (!state.owned.includes('centrifuge')) missing.push('원심분리기');
      } else if (selPrep === 'spe') {
        if (!state.owned.includes('adv_reagent')) missing.push('고급시약세트');
        if (!state.owned.includes('adv_supply')) missing.push('고급재료세트');
      }
      if (useConc && !state.owned.includes('nitrogen_evap')) {
        if (!missing.includes('질소농축기')) missing.push('질소농축기');
      }
      const hasAnalyzer = isRush
        ? (state.machines || []).some((m) => m.typeId === selAnalyzer)
        : state.owned.includes(selAnalyzer);
      if (!hasAnalyzer) {
        const meta = ANALYZER_TYPES.find((a) => a.id === selAnalyzer);
        missing.push(`${meta ? meta.shortName : selAnalyzer} 장비`);
      }
      return missing;
    };

    const getDesignEval = (cases) => {
      if (!cases.length) return { wrongBuild: true, lcmsNoFilter: false };
      const targetProto = cases[0].protocol;
      const lcmsNoFilter = selAnalyzer === 'lcms' && !useFilter;
      let wrongBuild = false;
      if (selAnalyzer !== targetProto.analyzer) wrongBuild = true;
      if (selPrep !== targetProto.extraction) wrongBuild = true;
      if (targetProto.requireConcentrate && !useConc) wrongBuild = true;
      if (targetProto.requireFilter && !useFilter) wrongBuild = true;
      return { wrongBuild, lcmsNoFilter };
    };

    const validateSequence = (cases) => {
      const nonEmpty = seqRows.filter((r) => r.sampleId.trim());
      const hasBlank = nonEmpty.some((r) => {
        const id = r.sampleId.trim().toLowerCase();
        return id === 'blank' || id === 'blk' || id.startsWith('blank') || id.startsWith('blk');
      });

      const neededCodes = Array.from(new Set(cases.map((c) => c.substanceCode)));
      const missingStds = neededCodes.filter((code) => {
        const lowerCode = code.toLowerCase();
        return !nonEmpty.some((r) => {
          const id = r.sampleId.trim().toLowerCase();
          const isStd = id.startsWith('std') || id.startsWith('standard');
          const tokens = id.split(/[^a-z0-9]+/).filter(Boolean);
          return isStd && (tokens.includes(lowerCode) || id === `std${lowerCode}`);
        });
      });

      const missingSamples = cases.filter((c) => {
        const numOnly = c.id.replace(/^CASE-/i, '').trim().toLowerCase();
        return !nonEmpty.some((r) => r.sampleId.trim().toLowerCase() === numOnly);
      });

      const validRowCount = Math.max(1, nonEmpty.length);
      return { nonEmpty, hasBlank, missingStds, missingSamples, validRowCount };
    };

    ui.openModal(
      isRush ? '🧪 전처리 실험대 — 본편 실시간 프로시저' : '🧪 전처리 실험대 — 튜토리얼 실전 프로시저',
      (root) => {
      const buildBatch = (cases) => {
        const activeTargetCases = cases.filter((c) => c.status !== 'completed');
        if (activeTargetCases.length === 0) return null;
        const analyzerMeta = ANALYZER_TYPES.find((a) => a.id === selAnalyzer);
        const cycleSec = analyzerMeta ? analyzerMeta.cycleSec : 12;
        const { validRowCount } = validateSequence(activeTargetCases);
        const { wrongBuild, lcmsNoFilter } = getDesignEval(activeTargetCases);

        return {
          id: `batch_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          caseIds: activeTargetCases.map((c) => c.id),
          caseLabels: activeTargetCases.map((c) => `${c.id}(${c.substanceName})`),
          analyzerType: selAnalyzer,
          analyzerShortName: analyzerMeta ? analyzerMeta.shortName : selAnalyzer,
          extraction: selPrep,
          useFilter,
          useConc,
          totalSec: validRowCount * cycleSec,
          wrongBuild,
          lcmsNoFilter,
          missingQc: missingQcFlag,
          purityPct: prepPurity,
          summaryLabel: `${PREP_LABEL_MAP[selPrep] || selPrep.toUpperCase()}${useConc ? '+질소농축' : ''}${useFilter ? '+여과' : ''} → ${analyzerMeta ? analyzerMeta.shortName : selAnalyzer}`
        };
      };

      const render = () => {
        const wb = tycoon.getWorkbench(state, workbenchId);
        if (isRush && wb.status === 'running' && wb.job) {
          ui.clearActiveIntervals();
          const pct = wb.totalSec > 0 ? Math.min(100, (wb.elapsedSec / wb.totalSec) * 100) : 0;
          const rem = Math.ceil(Math.max(0, wb.totalSec - wb.elapsedSec));
          root.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="background:#18233b;border:1px solid #3f578a;border-radius:5px;padding:10px;font-size:12.5px;line-height:1.5;">
                <div><strong>🧪 ${escapeHtml(wb.name)} — 전처리 가동 중</strong></div>
                <div style="color:#93c5fd;margin-top:3px;">대상: ${escapeHtml((wb.job.caseLabels || wb.job.caseIds || []).join(', '))}</div>
                <div style="color:#fde047;">프로토콜: ${escapeHtml(wb.job.summaryLabel || '')} (회수율 ${wb.job.purityPct || 95}%)</div>
                ${renderProtoStrip(wb.job.extraction, wb.job.useFilter, wb.job.useConc, wb.job.analyzerType)}
              </div>
              <div class="minigame-box">
                <div style="font-size:13px;font-weight:800;color:#38bdf8;" id="rush-prep-text">
                  ⏳ 전처리 진행 중... (${rem}초 남음)
                </div>
                <div class="progress-bar-bg">
                  <div class="progress-bar-fill" id="rush-prep-bar" style="width:${pct}%"></div>
                </div>
              </div>
              <div style="font-size:11.5px;color:#86efac;background:#0f2419;border:1px solid #22c55e;border-radius:4px;padding:8px;">
                💡 창을 닫아도 실험대에서 전처리가 백그라운드로 계속 진행됩니다. 다른 장비를 확인하거나 의뢰를 접수하세요!
              </div>
              <button class="pixel-btn primary" id="btn-prep-bg-close">닫고 다른 작업 하기</button>
            </div>
          `;
          root.querySelector('#btn-prep-bg-close').addEventListener('click', () => ui.closeModal());
          ui.registerInterval(
            setInterval(() => {
              if (!ui.modalOpen || (window.NFS.engine && window.NFS.engine.paused)) return;
              const curWb = tycoon.getWorkbench(state, workbenchId);
              if (curWb.status !== 'running') {
                ui.clearActiveIntervals();
                render();
                return;
              }
              const curPct = curWb.totalSec > 0 ? Math.min(100, (curWb.elapsedSec / curWb.totalSec) * 100) : 100;
              const curRem = Math.ceil(Math.max(0, curWb.totalSec - curWb.elapsedSec));
              const bar = root.querySelector('#rush-prep-bar');
              const txt = root.querySelector('#rush-prep-text');
              if (bar) bar.style.width = `${curPct}%`;
              if (txt) txt.textContent = `⏳ 전처리 진행 중... (${curRem}초 남음)`;
            }, 100)
          );
          return;
        }

        if (isRush && wb.status === 'ready_pickup' && wb.job) {
          ui.clearActiveIntervals();
          const job = wb.job;
          root.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="background:#0f2419;border:1px solid #22c55e;border-radius:5px;padding:10px;font-size:12.5px;line-height:1.55;">
                <div style="color:#4ade80;font-weight:800;">✅ [${escapeHtml(wb.name)}] 전처리 완료!</div>
                <div style="margin-top:4px;color:#e2e8f0;">대상: ${escapeHtml((job.caseLabels || job.caseIds || []).join(', '))}</div>
                <div style="color:#fde047;">구성: ${escapeHtml(job.summaryLabel || '')} (회수율 ${job.purityPct || 95}%)</div>
                ${renderProtoStrip(job.extraction, job.useFilter, job.useConc, job.analyzerType)}
              </div>
              <button class="pixel-btn success" id="btn-wb-collect">
                📥 전처리 시료 회수하기 (${(job.caseIds || []).length}건)
              </button>
            </div>
          `;
          root.querySelector('#btn-wb-collect').addEventListener('click', () => {
            const res = tycoon.collectWorkbenchPrep(state, workbenchId);
            if (!res.ok) {
              window.NFS.audio.error();
              ui.toast(res.message);
              return;
            }
            window.NFS.audio.fanfare();
            ui.toast(`✅ 전처리 시료 회수 완료 (${res.caseIds.length}건)! 빈 [${res.analyzerShortName}] 장비에 주입하세요.`);
            ui.closeModal();
          });
          return;
        }

        const cases = getSelectedCases();
        const stepsMeta = [
          { id: 'select', label: '📋 1.선택' },
          { id: 'observe', label: '🔍 2.성상' },
          { id: 'design', label: '🧩 3.디자인' },
          { id: 'sequence', label: '📝 4.시퀀스' },
          { id: 'prep', label: '⚗️ 5.전처리' }
        ];

        const headerHtml = `
          <div class="wizard-steps">
            ${stepsMeta
              .map(
                (s) => `<span class="wizard-step ${s.id === step ? 'active' : ''}">${s.label}</span>`
              )
              .join('')}
          </div>
        `;

        if (step === 'select') {
          const allReceived = isRush
            ? (state.cases || []).filter((c) => WORKBENCH_ELIGIBLE.includes(c.status))
            : buildTutorialCases();
          root.innerHTML = `
            ${headerHtml}
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:12px;color:#93c5fd;line-height:1.45;">
                📋 진행할 의뢰를 선택하세요. 물질이 달라도 <strong>동일한 빌드(추출법·장비)</strong>면 한꺼번에 배치할 수 있습니다.
              </div>
              ${
                mismatchAlert
                  ? `<div class="alert-popup-box">
                      <div style="font-weight:900;color:#fca5a5;">⚠ 빌드 불일치로 동시 진행 불가!</div>
                      <div style="font-size:11.5px;color:#fecaca;margin-top:4px;">${escapeHtml(mismatchAlert)}</div>
                    </div>`
                  : ''
              }
              <div style="display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;">
                ${
                  allReceived.length === 0
                    ? '<div style="padding:16px;text-align:center;color:#94a3b8;">대기 중인 신규 의뢰가 없습니다.</div>'
                    : allReceived
                        .map((c) => {
                          const checked = selectedIds.includes(c.id);
                          return `
                            <label class="case-select-row ${checked ? 'checked' : ''}">
                              <input type="checkbox" class="case-chk" value="${c.id}" ${checked ? 'checked' : ''} />
                              <span class="wb-sample-icon">${getIconSVG(SAMPLE_ICON_MAP[c.sampleType] || 'vial')}</span>
                              <div style="flex:1;">
                                <div style="font-weight:800;font-size:12.5px;color:#f8fafc;">
                                  ${c.urgent ? '🚨' : ''}${escapeHtml(c.id)} · ${escapeHtml(c.sampleName)} (${escapeHtml(c.substanceName)} 의심)
                                </div>
                                <div style="font-size:11px;color:${
                                  !isRush
                                    ? c.status === 'analyzed_done'
                                      ? '#4ade80'
                                      : c.status === 'vial_ready'
                                      ? '#fde047'
                                      : '#7dd3fc'
                                    : c.remainingSec <= 0
                                    ? '#fca5a5'
                                    : '#7dd3fc'
                                };">${
                                  !isRush
                                    ? c.status === 'analyzed_done'
                                      ? '✅ GC-MS 분석 완료'
                                      : c.status === 'vial_ready'
                                      ? '🧪 전처리 바이알 보유'
                                      : '신규 튜토리얼 시료 (버튼 눌러 진행)'
                                    : c.remainingSec <= 0
                                    ? `지연 +${Math.ceil(Math.abs(c.remainingSec))}초`
                                    : `남은시간 ${Math.ceil(c.remainingSec)}초`
                                }</div>
                              </div>
                            </label>
                          `;
                        })
                        .join('')
                }
              </div>
              <button class="pixel-btn primary" id="btn-step-observe" ${selectedIds.length === 0 ? 'disabled' : ''}>
                다음: 성상 관찰 ▶ (${selectedIds.length}건 선택)
              </button>
            </div>
          `;

          root.querySelectorAll('.case-chk').forEach((chk) => {
            chk.addEventListener('change', () => {
              mismatchAlert = '';
              if (chk.checked) {
                if (!selectedIds.includes(chk.value)) selectedIds.push(chk.value);
              } else {
                selectedIds = selectedIds.filter((id) => id !== chk.value);
              }
              render();
            });
          });

          const nextBtn = root.querySelector('#btn-step-observe');
          if (nextBtn) {
            nextBtn.addEventListener('click', () => {
              const chosen = getSelectedCases();
              if (chosen.length === 0) return;
              const keys = new Set(chosen.map((c) => c.protocol.buildKey));
              if (keys.size > 1) {
                window.NFS.audio.error();
                const isHintVisible = (c) =>
                  Boolean(
                    window.NFS.tycoon &&
                      window.NFS.tycoon.isProtocolHintVisible &&
                      window.NFS.tycoon.isProtocolHintVisible(c)
                  );
                const hasHidden = chosen.some((c) => !isHintVisible(c));
                mismatchAlert =
                  '서로 다른 빌드의 의뢰가 섞여 있습니다: ' +
                  chosen
                    .map((c) =>
                      isHintVisible(c) ? `${c.id}(${c.protocol.label})` : `${c.id}(${c.sampleName}·${c.substanceName})`
                    )
                    .join(' / ') +
                  (hasHidden ? ' — PC AI 일괄표에서 동일 빌드 여부를 확인하세요.' : '');
                render();
                return;
              }
              mismatchAlert = '';
              if (isRush) {
                for (const c of chosen) c.status = 'observed';
              }
              window.NFS.audio.confirm();
              step = 'observe';
              render();
            });
          }
          return;
        }

        if (step === 'observe') {
          root.innerHTML = `
            ${headerHtml}
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:12px;color:#93c5fd;">
                🔍 <strong>성상 관찰</strong> — 검체의 육안 성상 및 특이 반응을 확인하세요.
              </div>
              ${cases
                .map((c) => {
                  const sMeta = RUSH_SAMPLES.find((x) => x.id === c.sampleType);
                  const isGastric = c.sampleType === 'gastric';
                  const tested = Boolean(waterTestedIds[c.id]);
                  let obsHtml = '<span style="color:#94a3b8;">특이 육안 멘트 없음</span>';
                  if (!isRush && c.tutorialSample) {
                    obsHtml = `<div style="color:#e0f2fe;line-height:1.45;"><div><strong>매트릭스:</strong> ${escapeHtml(c.tutorialSample.matrix)}</div><div style="margin-top:2px;color:#93c5fd;">${escapeHtml(c.tutorialSample.desc)}</div></div>`;
                  } else if (c.sampleType === 'scene') {
                    obsHtml = `<span style="color:#e0f2fe;">${escapeHtml(sMeta ? sMeta.observationNote : '현장 시료 확인')}</span>`;
                  } else if (isGastric && c.substanceCode === 'ZOL') {
                    obsHtml = '<strong style="color:#fde047;">💊 위내용물 속에서 백색 정제(알약) 조각이 관찰됩니다!</strong>';
                  } else if (isGastric && c.substanceCode === 'GLY') {
                    obsHtml = tested
                      ? '<strong style="color:#4ade80;">💧 물을 붓자 다량의 거품이 발생합니다! (글리포세이트/계면활성제 반응)</strong>'
                      : `<button class="pixel-btn small primary water-test-btn" data-cid="${c.id}">💧 물 부어 반응 보기</button>`;
                  }
                  return `
                    <div style="background:#18233b;border:1px solid #3f578a;border-radius:5px;padding:10px;">
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span class="wb-sample-icon">${getIconSVG(SAMPLE_ICON_MAP[c.sampleType] || 'vial')}</span>
                        <div style="font-weight:800;font-size:13px;color:#f8fafc;">${escapeHtml(c.id)} · ${escapeHtml(c.sampleName)}</div>
                      </div>
                      <div style="font-size:12px;margin-top:6px;">${obsHtml}</div>
                    </div>
                  `;
                })
                .join('')}
              <button class="pixel-btn primary" id="btn-step-design">다음: 실험 디자인 ▶</button>
            </div>
          `;

          root.querySelectorAll('.water-test-btn').forEach((b) => {
            b.addEventListener('click', () => {
              waterTestedIds[b.dataset.cid] = true;
              window.NFS.audio.confirm();
              render();
            });
          });
          root.querySelector('#btn-step-design').addEventListener('click', () => {
            window.NFS.audio.confirm();
            step = 'design';
            render();
          });
          return;
        }

        if (step === 'design') {
          const missing = checkPrepOwnership();
          const filterWarning = (selAnalyzer === 'lcms' || selAnalyzer === 'ic') && !useFilter;
          const gcmsFilterNote = selAnalyzer === 'gcms' && useFilter;
          const prepNames = { simple_dilution: '단순희석 (1s)', lle: 'LLE (3s)', spe: 'SPE (5s)', deprotein: '제단백 (2s)' };
          const eqNames = { gcms: 'GC-MS (12s)', lcms: 'LC-MS/MS (18s)', ic: 'IC (15s)' };

          root.innerHTML = `
            ${headerHtml}
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:11.5px;color:#93c5fd;">
                🧩 <strong>실험 디자인</strong> — 아래 블록을 위 슬롯으로 드래그하거나 탭해 빌드 오더를 구성하세요.
              </div>

              <div class="design-pipeline">
                <div class="design-slot drop-slot" data-slot="prep">
                  <span class="slot-kind">1.추출법</span>
                  <div class="wb-slot-icons">${getIconSVG(selPrep)}</div>
                  <strong>${prepNames[selPrep]}</strong>
                </div>
                <span class="formula-op">+</span>
                <div class="design-slot drop-slot" data-slot="addon">
                  <span class="slot-kind">2.전처리보조</span>
                  <div class="wb-slot-icons">${getIconSVG(useFilter ? 'ptfe' : 'none')}${useConc ? getIconSVG('nitrogen_evap') : ''}</div>
                  <strong>${useFilter ? '여과(0.22μm)' : '여과없음'}${useConc ? '+농축' : ''}</strong>
                </div>
                <span class="formula-op">➔</span>
                <div class="design-slot drop-slot" data-slot="analyzer">
                  <span class="slot-kind">3.분석장비</span>
                  <div class="wb-slot-icons">${getIconSVG(selAnalyzer)}</div>
                  <strong>${eqNames[selAnalyzer]}</strong>
                </div>
              </div>

              ${
                filterWarning
                  ? `<div class="alert-popup-box" style="padding:7px 10px;font-size:11.5px;color:#fca5a5;">
                      ⚠ 주의: ${selAnalyzer === 'lcms' ? 'LC-MS/MS' : 'IC'} 적용 전에는 무조건 <strong>여과(0.22 μm)</strong>가 필수입니다!
                    </div>`
                  : gcmsFilterNote
                  ? `<div style="background:#102238;border:1px solid #38bdf8;border-radius:4px;padding:6px 10px;font-size:11.5px;color:#bae6fd;">
                      ℹ 안내: <strong>GC-MS</strong>는 시린지 여과 없이 주입합니다. (여과 토글을 끄고 진행하세요)
                    </div>`
                  : ''
              }

              <div class="palette-group-label">🧪 추출법 블록 (드래그/탭)</div>
              <div class="design-palette">
                ${Object.entries(prepNames)
                  .map(
                    ([k, lbl]) => `
                  <button class="pixel-btn small wb-icon-btn ${selPrep === k ? 'primary' : ''} drag-block"
                          draggable="true" data-kind="prep" data-val="${k}">${iconSpan(k)}<span>${lbl}</span></button>
                `
                  )
                  .join('')}
              </div>

              <div class="palette-group-label">⚙️ 보조 공정 (토글 · 드래그/탭)</div>
              <div class="design-palette">
                <button class="pixel-btn small wb-icon-btn ${useFilter ? 'success' : ''} drag-block"
                        draggable="true" data-kind="filter" data-val="toggle">
                  ${iconSpan(useFilter ? 'ptfe' : 'none')}<span>${useFilter ? '✔ 0.22μm 여과 포함' : '+ 0.22μm 여과'}</span>
                </button>
                <button class="pixel-btn small wb-icon-btn ${useConc ? 'primary' : ''} drag-block"
                        draggable="true" data-kind="conc" data-val="toggle">
                  ${iconSpan('nitrogen_evap')}<span>${useConc ? '✔ 질소농축 포함' : '+ 질소농축'}</span>
                </button>
              </div>

              <div class="palette-group-label">🔬 분석 장비 블록 (드래그/탭)</div>
              <div class="design-palette">
                ${Object.entries(eqNames)
                  .map(
                    ([k, lbl]) => `
                  <button class="pixel-btn small wb-icon-btn ${selAnalyzer === k ? 'primary' : ''} drag-block"
                          draggable="true" data-kind="analyzer" data-val="${k}">${iconSpan(k)}<span>${lbl}</span></button>
                `
                  )
                  .join('')}
              </div>

              ${
                missing.length > 0
                  ? `<div style="font-size:11.5px;color:#fca5a5;background:#2a1215;border:1px solid #ef4444;padding:7px;border-radius:4px;">
                      🔒 부족 항목: ${escapeHtml(missing.join(', '))} (사무실 PC에서 구매하세요)
                    </div>`
                  : ''
              }

              <button class="pixel-btn primary" id="btn-step-seq" ${missing.length > 0 ? 'disabled' : ''}>
                다음: 시퀀스 입력 ▶
              </button>
            </div>
          `;

          const applyBlock = (kind, val) => {
            if (kind === 'prep') selPrep = val;
            else if (kind === 'analyzer') selAnalyzer = val;
            else if (kind === 'filter') useFilter = !useFilter;
            else if (kind === 'conc') useConc = !useConc;
            window.NFS.audio.confirm();
            render();
          };

          root.querySelectorAll('.drag-block').forEach((el) => {
            el.addEventListener('click', () => applyBlock(el.dataset.kind, el.dataset.val));
            el.addEventListener('dragstart', (e) => {
              e.dataTransfer.setData('text/plain', JSON.stringify({ kind: el.dataset.kind, val: el.dataset.val }));
            });
          });

          root.querySelectorAll('.drop-slot').forEach((slot) => {
            slot.addEventListener('dragover', (e) => {
              e.preventDefault();
              slot.classList.add('drag-over');
            });
            slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
            slot.addEventListener('drop', (e) => {
              e.preventDefault();
              slot.classList.remove('drag-over');
              try {
                const payload = JSON.parse(e.dataTransfer.getData('text/plain'));
                applyBlock(payload.kind, payload.val);
              } catch (err) {}
            });
          });

          root.querySelector('#btn-step-seq').addEventListener('click', () => {
            if (isRush) {
              for (const c of cases) c.status = 'designed';
            }
            const neededCodesCount = new Set(cases.map((c) => c.substanceCode)).size;
            const targetRows = Math.max(3, 1 + neededCodesCount + cases.length);
            if (seqRows.every((r) => !r.sampleId.trim())) {
              seqRows = Array.from({ length: targetRows }, () => ({ sampleId: '' }));
            }
            window.NFS.audio.confirm();
            step = 'sequence';
            render();
          });
          return;
        }

        if (step === 'sequence') {
          const eqMeta = ANALYZER_TYPES.find((a) => a.id === selAnalyzer);
          const cycleSec = eqMeta ? eqMeta.cycleSec : 12;
          const neededCodes = Array.from(new Set(cases.map((c) => c.substanceCode)));
          const estSec = Math.max(1, seqRows.filter((r) => r.sampleId.trim()).length) * cycleSec;

          root.innerHTML = `
            ${headerHtml}
            <div style="display:flex;flex-direction:column;gap:8px;">
              <div style="background:#101829;border:1px solid #3b5280;border-radius:4px;padding:7px 9px;font-size:11.5px;line-height:1.5;">
                <div><strong>📋 시퀀스 작성 (Sample ID 단일 입력 · 순수 타이핑)</strong></div>
                <div style="color:#fde047;">필수: <code>Blank</code>(또는 <code>BLK</code>) + <code>${neededCodes.map((x) => `STD-${x}`).join(', ')}</code> + 케이스 번호 <code>${cases.map((c) => c.id.replace(/^CASE-/i, '')).join(', ')}</code></div>
                <div style="color:#7dd3fc;">주입당 ${cycleSec}초 (Blank/STD/시료 동일) · 예상 총 분석시간: <strong id="seq-est-sec">${estSec}초</strong></div>
                ${renderProtoStrip(selPrep, useFilter, useConc, selAnalyzer)}
              </div>

              ${
                seqWarning
                  ? `<div class="alert-popup-box" style="font-size:11.5px;color:#fecaca;">
                      <div><strong>⚠ 시퀀스 누락 확인:</strong> ${escapeHtml(seqWarning)}</div>
                      <div style="margin-top:6px;display:flex;gap:6px;">
                        <button class="pixel-btn small danger" id="btn-force-seq">무시하고 강행 (-2.5%)</button>
                      </div>
                    </div>`
                  : ''
              }

              <div class="seq-table-wrap">
                <table class="seq-table">
                  <thead>
                    <tr>
                      <th style="width:36px;">#</th>
                      <th>Sample ID</th>
                      <th style="width:42px;"></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${seqRows
                      .map(
                        (r, idx) => `
                      <tr>
                        <td style="text-align:center;color:#93c5fd;">${idx + 1}</td>
                        <td><input class="seq-input" data-idx="${idx}" placeholder="예: Blank / STD-${neededCodes[0] || 'NIC'} / ${cases[0] ? cases[0].id.replace(/^CASE-/i, '') : '101'}" value="${escapeHtml(r.sampleId)}" /></td>
                        <td style="text-align:center;"><button class="pixel-btn danger small seq-del-btn" data-idx="${idx}" ${seqRows.length <= 1 ? 'disabled' : ''}>✕</button></td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>

              <div style="display:flex;gap:8px;justify-content:space-between;">
                <button class="pixel-btn small" id="btn-seq-add">+ 행 추가</button>
                <button class="pixel-btn primary" id="btn-step-prep">시퀀스 확정 → 전처리 ▶</button>
              </div>
            </div>
          `;

          root.querySelectorAll('.seq-input').forEach((inp) => {
            inp.addEventListener('input', () => {
              const i = Number(inp.dataset.idx);
              seqRows[i].sampleId = inp.value;
              const estEl = root.querySelector('#seq-est-sec');
              if (estEl) {
                const cnt = Math.max(1, seqRows.filter((r) => r.sampleId.trim()).length);
                estEl.textContent = `${cnt * cycleSec}초`;
              }
            });
            inp.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const i = Number(inp.dataset.idx);
                const nextInp = root.querySelector(`.seq-input[data-idx="${i + 1}"]`);
                if (nextInp) {
                  nextInp.focus();
                } else {
                  seqRows.push({ sampleId: '' });
                  render();
                  const addedInp = root.querySelector(`.seq-input[data-idx="${i + 1}"]`);
                  if (addedInp) addedInp.focus();
                }
              }
            });
          });

          root.querySelectorAll('.seq-del-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              const i = Number(btn.dataset.idx);
              seqRows.splice(i, 1);
              render();
            });
          });

          root.querySelector('#btn-seq-add').addEventListener('click', () => {
            seqRows.push({ sampleId: '' });
            render();
          });

          const forceBtn = root.querySelector('#btn-force-seq');
          if (forceBtn) {
            forceBtn.addEventListener('click', () => {
              missingQcFlag = true;
              seqWarning = '';
              if (isRush) {
                for (const c of cases) c.status = 'sequenced';
              }
              step = 'prep';
              render();
            });
          }

          root.querySelector('#btn-step-prep').addEventListener('click', () => {
            const v = validateSequence(cases);
            const errs = [];
            if (!v.hasBlank) errs.push('Blank 누락');
            if (v.missingStds.length > 0) errs.push(`Standard 누락(${v.missingStds.map((x) => `STD-${x}`).join(', ')})`);
            if (v.missingSamples.length > 0) errs.push(`시료 번호 누락(${v.missingSamples.map((c) => c.id.replace(/^CASE-/i, '')).join(', ')})`);

            if (errs.length > 0) {
              window.NFS.audio.error();
              seqWarning = errs.join(' / ');
              render();
              return;
            }
            missingQcFlag = false;
            seqWarning = '';
            if (isRush) {
              for (const c of cases) c.status = 'sequenced';
            }
            window.NFS.audio.confirm();
            step = 'prep';
            render();
          });
          return;
        }

        // step === 'prep'
        const diffCfg = (window.NFS && window.NFS.difficulty) || {};
        const pt = { greenStartPct: 38, greenEndPct: 62, cursorSpeedPerTick: 3.1, autoSpeSec: 30, ...(diffCfg.prepTiming || {}) };
        const greenStart = Math.max(5, Math.min(85, pt.greenStartPct));
        const greenEnd = Math.max(greenStart + 4, Math.min(95, pt.greenEndPct));
        const autoSpeSec = Math.max(1, pt.autoSpeSec || 30);
        const perSampleSec = selPrep === 'simple_dilution' ? 1 : selPrep === 'deprotein' ? 2 : selPrep === 'lle' ? 3 : 5;
        const manualTotalSec = cases.length * perSampleSec;
        const canAutoSpe = selPrep === 'spe' && state.owned.includes('auto_spe');

        root.innerHTML = `
          ${headerHtml}
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div style="background:#18233b;border:1px solid #3f578a;border-radius:5px;padding:10px;font-size:12.5px;">
              <div><strong>대상 의뢰:</strong> ${escapeHtml(cases.map((c) => c.id).join(', '))} (${cases.length}건)</div>
              <div style="margin-top:4px;color:#7dd3fc;">
                수동 전처리 소요: 시료당 ${perSampleSec}초 × ${cases.length}건 = <strong>${manualTotalSec}초</strong>
                ${canAutoSpe ? ` &nbsp;|&nbsp; <strong style="color:#c084fc;">Auto-SPE: 고정 ${autoSpeSec}초(미니게임 없음)</strong>` : ''}
              </div>
              ${renderProtoStrip(selPrep, useFilter, useConc, selAnalyzer)}
            </div>

            ${
              prepPhase === 'ready'
                ? `
              <button class="pixel-btn primary wb-icon-btn" id="btn-prep-manual">${iconSpan(selPrep)}<span>⚗️ 수동 전처리 시작 (녹색 타이밍 탭 · ${manualTotalSec}초)</span></button>
              ${
                canAutoSpe
                  ? `<button class="pixel-btn success wb-icon-btn" id="btn-prep-autospe">${iconSpan('auto_spe')}<span>⚡ Auto-SPE 일괄 자동 전처리 (고정 ${autoSpeSec}초 · 미니게임 없음)</span></button>`
                  : ''
              }
            `
                : prepPhase === 'timing'
                ? `
              <div class="minigame-box">
                <div style="font-size:13px;font-weight:800;color:#4ade80;">
                  🎯 초록 영역(${greenStart}~${greenEnd}%)에 커서가 들어올 때 탭하세요!
                </div>
                <div class="timing-track">
                  <div class="timing-zone-yellow"></div>
                  <div class="timing-zone-green" style="left:${greenStart}%;width:${greenEnd - greenStart}%;"></div>
                  <div class="timing-cursor" id="rush-timing-cursor" style="left:${timingPos}%;"></div>
                </div>
                <button class="pixel-btn success" id="btn-rush-timing-hit">✋ 지금 타이밍 탭!</button>
              </div>
            `
                : `
              <div class="minigame-box">
                <div style="font-size:13px;font-weight:800;color:#38bdf8;" id="rush-prep-text">
                  ⏳ 전처리 진행 중... (${Math.ceil(Math.max(0, prepTotal - prepElapsed))}초 남음)
                </div>
                <div class="progress-bar-bg">
                  <div class="progress-bar-fill" id="rush-prep-bar" style="width:${Math.min(100, (prepElapsed / prepTotal) * 100)}%"></div>
                </div>
              </div>
            `
            }
          </div>
        `;

        const startProgress = (totalSec, purity) => {
          ui.clearActiveIntervals();
          prepPurity = purity;
          if (!isRush) {
            prepPhase = 'running';
            prepElapsed = 0;
            prepTotal = selPrep === 'spe' && state.owned.includes('auto_spe') ? 3 : Math.max(1, totalSec);
            window.NFS.audio.confirm();
            render();
            ui.registerInterval(
              setInterval(() => {
                if (!ui.modalOpen || (window.NFS.engine && window.NFS.engine.paused)) return;
                prepElapsed = Math.min(prepTotal, prepElapsed + 0.1);
                const bar = root.querySelector('#rush-prep-bar');
                const txt = root.querySelector('#rush-prep-text');
                if (bar) bar.style.width = `${Math.min(100, (prepElapsed / prepTotal) * 100)}%`;
                if (txt) txt.textContent = `⏳ 전처리 진행 중... (${Math.ceil(Math.max(0, prepTotal - prepElapsed))}초 남음)`;
                if (prepElapsed >= prepTotal) {
                  ui.clearActiveIntervals();
                  const methodMeta = (EXTRACTION_METHODS || []).find((m) => m.id === selPrep);
                  const methodName = methodMeta ? `${methodMeta.shortName}${useConc ? '+질소농축' : ''}` : selPrep;
                  let hasIssue = false;
                  if (!Array.isArray(state.preparedVials)) state.preparedVials = [];
                  for (const c of cases) {
                    const sObj = c.tutorialSample;
                    const insufficient = sObj ? !sObj.validExtractions.includes(selPrep) : false;
                    const missingConc = Boolean(sObj && sObj.requireConcentrate && !useConc);
                    const matrixContaminated = insufficient || missingConc;
                    const filterSkipped = (selAnalyzer === 'lcms' || selAnalyzer === 'ic') && !useFilter;
                    if (matrixContaminated || filterSkipped) hasIssue = true;
                    state.preparedVials = state.preparedVials.filter((v) => v.sampleId !== c.sampleId);
                    state.preparedVials.push({
                      id: `vial_${c.sampleId}`,
                      sampleId: c.sampleId,
                      sampleName: c.fullSampleName || c.sampleName,
                      methodId: selPrep,
                      methodName,
                      solvent: selPrep === 'lle' ? 'ethyl_acetate' : selPrep === 'spe' ? 'ammonia_methanol' : 'methanol',
                      purityPct: purity,
                      matrixContaminated,
                      filterSkipped,
                      quality: matrixContaminated
                        ? '⚠ 불순물/농축 부족'
                        : purity >= 95
                        ? `★최상급 (${purity}%)`
                        : `양호 (${purity}%)`
                    });
                  }
                  window.NFS.audio[hasIssue ? 'error' : 'fanfare']();
                  ui.toast(
                    hasIssue
                      ? `⚠ 전처리 완료 (주의: 추출법/농축/여과 확인 필요) — GC-MS에서 확인하세요.`
                      : `✅ 튜토리얼 전처리 완료! (회수율 ${purity}%) 이제 GC-MS 장비로 이동해 분석하세요.`
                  );
                  ui.updateHUD(state);
                  ui.closeModal();
                }
              }, 100)
            );
            return;
          }

          const batch = buildBatch(cases);
          if (!batch) {
            window.NFS.audio.error();
            ui.toast('선택한 의뢰가 이미 완료되었습니다.');
            ui.closeModal();
            return;
          }
          const res = tycoon.startWorkbenchPrep(state, workbenchId, batch, totalSec);
          if (!res.ok) {
            window.NFS.audio.error();
            ui.toast(res.message);
            return;
          }
          window.NFS.audio.confirm();
          ui.toast(`🧪 [${res.workbench.name}] 백그라운드 전처리 시작! 창을 닫아도 계속 진행됩니다.`);
          render();
        };

        const manualBtn = root.querySelector('#btn-prep-manual');
        if (manualBtn) {
          manualBtn.addEventListener('click', () => {
            ui.clearActiveIntervals();
            prepPhase = 'timing';
            timingPos = 15;
            timingDir = 1;
            window.NFS.audio.confirm();
            render();
            ui.registerInterval(
              setInterval(() => {
                if (!ui.modalOpen || (window.NFS.engine && window.NFS.engine.paused)) return;
                timingPos += timingDir * (pt.cursorSpeedPerTick || 3.1);
                if (timingPos >= 95) {
                  timingPos = 95;
                  timingDir = -1;
                } else if (timingPos <= 5) {
                  timingPos = 5;
                  timingDir = 1;
                }
                const cur = root.querySelector('#rush-timing-cursor');
                if (cur) cur.style.left = `${timingPos}%`;
              }, 24)
            );
          });
        }

        const hitBtn = root.querySelector('#btn-rush-timing-hit');
        if (hitBtn) {
          hitBtn.addEventListener('click', () => {
            const inGreen = timingPos >= greenStart && timingPos <= greenEnd;
            const perfectPct = typeof pt.perfectPurity === 'number' ? pt.perfectPurity : 98;
            const failPct = typeof pt.failPurity === 'number' ? pt.failPurity : 78;
            const lowThreshold = typeof pt.lowPurityThreshold === 'number' ? pt.lowPurityThreshold : 85;
            const purity = inGreen ? perfectPct : failPct;
            window.NFS.audio[inGreen ? 'confirm' : 'error']();
            ui.toast(
              inGreen
                ? `🎯 퍼펙트 타이밍! 회수율 ${purity}%`
                : `⚠ 타이밍 어긋남 (회수율 ${purity}% < ${lowThreshold}% · 보상/신뢰도 페널티)`
            );
            startProgress(manualTotalSec, purity);
          });
        }

        const autoBtn = root.querySelector('#btn-prep-autospe');
        if (autoBtn) {
          autoBtn.addEventListener('click', () => {
            window.NFS.audio.confirm();
            startProgress(autoSpeSec, 99);
          });
        }
      };

      render();
    });
  }

  /* ================= 2. NFIS 감정서 오타 검수 미니게임 ================= */
  function openReportProofreadModal(state, caseId, onSubmitted) {
    const ui = window.NFS.ui;
    const { ANALYZER_TYPES, formatKRW } = window.NFS.data;
    const c = (state.cases || []).find((x) => x.id === caseId);
    if (!c || c.status !== 'collected') return;

    const rawAnalyzerId = (
      c.batchMeta && c.batchMeta.analyzerType ? c.batchMeta.analyzerType : c.protocol.analyzer || 'gcms'
    ).toLowerCase();
    const analyzerMeta = ANALYZER_TYPES.find((a) => a.id === rawAnalyzerId);
    const analyzerLabel = analyzerMeta ? analyzerMeta.shortName : rawAnalyzerId.toUpperCase();
    const orig = {
      caseId: c.id,
      date: '2026-12-07',
      sample: c.sampleName,
      substance: c.substanceName,
      value: `${c.resultValue} ${c.resultUnit}`,
      analyzer: analyzerLabel,
      verdict: '양성 (검출)'
    };

    const swappedCaseId = c.id.slice(0, -2) + c.id.slice(-1) + c.id.slice(-2, -1);
    const altCaseId =
      swappedCaseId !== c.id
        ? swappedCaseId
        : c.id.slice(0, -1) + String((Number(c.id.slice(-1)) + 1) % 10);

    const substanceTypoMap = {
      니코틴: '코티닌',
      필로폰: '에페드린',
      대마: '합성대마',
      졸피뎀: '졸피댐',
      글리포세이트: '글루포시네이트',
      칼륨: '나트륨',
      청산: '아질산염',
      글리콜산: '글리세린'
    };

    const typoPool = {
      caseId: altCaseId,
      date: Math.random() < 0.5 ? '2026-11-07' : '2025-12-07',
      sample:
        c.sampleName === '혈액'
          ? '소변'
          : c.sampleName === '소변'
          ? '혈액'
          : c.sampleName === '현장품'
          ? '위내용물'
          : '현장품',
      substance: substanceTypoMap[c.substanceName] || '유사 대사체',
      value: `${c.resultValue} ${c.resultUnit === 'mg/L' ? 'g/L' : 'mol/L'}`,
      analyzer: analyzerLabel === 'GC-MS' ? 'LC-MS/MS' : 'GC-MS',
      verdict: '음성 (불검출)'
    };

    const candidateKeys = ['caseId', 'date', 'sample', 'substance', 'value', 'analyzer', 'verdict'];
    for (let i = candidateKeys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidateKeys[i], candidateKeys[j]] = [candidateKeys[j], candidateKeys[i]];
    }
    const rawTypoCount =
      window.NFS.difficulty &&
      window.NFS.difficulty.proofread &&
      typeof window.NFS.difficulty.proofread.typoCount === 'number'
        ? window.NFS.difficulty.proofread.typoCount
        : 2;
    const typoCountTarget = Math.max(0, Math.min(candidateKeys.length, Math.floor(rawTypoCount)));
    const pickedTypoKeys = candidateKeys.slice(0, typoCountTarget);

    const fields = [
      { key: 'caseId', label: '사건번호' },
      { key: 'date', label: '감정일자' },
      { key: 'sample', label: '검체명' },
      { key: 'substance', label: '검출물질' },
      { key: 'value', label: '정량농도' },
      { key: 'analyzer', label: '분석장비' },
      { key: 'verdict', label: '최종판정' }
    ].map((f) => {
      const hasTypo = pickedTypoKeys.includes(f.key);
      return {
        ...f,
        correctVal: orig[f.key],
        altVal: typoPool[f.key] || orig[f.key],
        currentVal: hasTypo ? typoPool[f.key] : orig[f.key],
        toggled: false
      };
    });

    ui.openModal(`📝 NFIS 감정서 검수 — ${c.id}`, (root) => {
      const render = () => {
        root.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div style="background:#0f172a;border:1px solid #38bdf8;border-radius:5px;padding:9px 11px;font-size:11.5px;line-height:1.55;">
              <div style="font-weight:800;color:#7dd3fc;margin-bottom:3px;">📊 원본 분석 로그 (대조용)</div>
              <div>사건: <strong>${escapeHtml(orig.caseId)}</strong> | 일자: <strong>${orig.date}</strong> | 검체: <strong>${escapeHtml(orig.sample)}</strong></div>
              <div>물질: <strong>${escapeHtml(orig.substance)}</strong> (${escapeHtml(orig.value)}) | 장비: <strong>${escapeHtml(orig.analyzer)}</strong> | 판정: <strong style="color:#4ade80;">${orig.verdict}</strong></div>
              ${(() => {
                const pt = (window.NFS.difficulty && window.NFS.difficulty.prepTiming) || {};
                const purity = c.batchMeta && typeof c.batchMeta.purityPct === 'number' ? c.batchMeta.purityPct : 98;
                const low = typeof pt.lowPurityThreshold === 'number' ? pt.lowPurityThreshold : 85;
                const isLow = purity < low;
                return `<div style="margin-top:2px;color:${isLow ? '#fca5a5' : '#86efac'};">전처리 회수율: <strong>${purity}%</strong> ${
                  isLow ? '(⚠ 저회수율 — 보상 감소 및 조기 보너스 제외)' : '(양호)'
                }</div>`;
              })()}
            </div>

            <div class="report-doc">
              <div style="font-weight:900;font-size:14px;text-align:center;border-bottom:2px solid #1e293b;padding-bottom:6px;margin-bottom:8px;">
                국립과학수사연구원 감정서 (초안)
                <div style="font-size:11px;font-weight:700;color:#475569;margin-top:2px;">
                  담당 감정관: ${(() => {
                    const data = window.NFS.data;
                    const name = data && data.getAnalystName ? data.getAnalystName() : '김동훈';
                    const title = data && data.getReliabilityTitle ? data.getReliabilityTitle(state.reliability) : null;
                    return title ? `[${title.icon} ${escapeHtml(title.name)}] ${escapeHtml(name)}` : escapeHtml(name);
                  })()}
                </div>
              </div>
              <div style="font-size:11px;color:#64748b;margin-bottom:8px;text-align:center;">
                위 원본 로그와 다른 항목(오타)을 탭하여 올바른 값으로 교정하세요.
              </div>
              ${fields
                .map(
                  (f, idx) => `
                <button class="report-field ${f.toggled ? 'fixed' : ''}" data-idx="${idx}">
                  <span class="rf-label">${f.label}</span>
                  <span class="rf-val">${escapeHtml(f.currentVal)}</span>
                  <span class="rf-tag">${f.toggled ? '수정됨' : '탭 수정'}</span>
                </button>
              `
                )
                .join('')}
            </div>

            <button class="pixel-btn success" id="btn-submit-report">✅ 최종 결재 및 경찰 송부</button>
          </div>
        `;

        root.querySelectorAll('.report-field').forEach((btn) => {
          btn.addEventListener('click', () => {
            const f = fields[Number(btn.dataset.idx)];
            f.currentVal = f.currentVal === f.correctVal ? f.altVal : f.correctVal;
            f.toggled = !f.toggled;
            window.NFS.audio.confirm();
            render();
          });
        });

        root.querySelector('#btn-submit-report').addEventListener('click', () => {
          const wrongFields = fields.filter((f) => f.currentVal !== f.correctVal);
          const remainingTypos = wrongFields.length;
          const res = window.NFS.tycoon.completeCaseReport(state, c.id, { typoCount: remainingTypos });
          if (res.ok) {
            window.NFS.audio[res.relDelta >= 0 ? 'fanfare' : 'error']();
            const sign = res.relDelta >= 0 ? '+' : '';
            const rewardText = res.reward > 0 ? `+${formatKRW(res.reward)}, ` : '';
            ui.toast(`📄 [${c.id}] ${res.gradeLabel} (${rewardText}신뢰도 ${sign}${res.relDelta}%)`);
            if (wrongFields.length > 0) {
              const detail = wrongFields
                .map((f) => `${f.label}(제출: ${f.currentVal} → 원본: ${f.correctVal})`)
                .join(' / ');
              ui.toast(`❌ 오타 내역: ${detail}`, 5500);
            }
            ui.updateHUD(state);
            if (ui.onStateChange) ui.onStateChange();
            ui.closeModal();
            if (onSubmitted) onSubmitted();
          }
        });
      };

      render();
    });
  }

  window.NFS.minigames = {
    openRushWorkbench,
    openReportProofreadModal
  };
})();
