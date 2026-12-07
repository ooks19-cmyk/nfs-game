(function () {
  window.NFS = window.NFS || {};

  const INITIAL_BUDGET =
    window.NFS.difficulty &&
    window.NFS.difficulty.budget &&
    typeof window.NFS.difficulty.budget.tutorialInitial === 'number'
      ? window.NFS.difficulty.budget.tutorialInitial
      : 5000000000; // 50억 원
  const PLAYER_NICKNAME_KEY = 'nfs_player_nickname';
  const DEFAULT_ANALYST_NAME = '김동훈';

  function hasHangulBatchim(word) {
    if (!word) return false;
    const code = word.charCodeAt(word.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
    return false;
  }

  function getAnalystName() {
    try {
      const saved = localStorage.getItem(PLAYER_NICKNAME_KEY);
      const trimmed = saved ? saved.trim() : '';
      if (trimmed) return trimmed.slice(0, 40);
    } catch (e) {}
    const cloud = window.NFS && window.NFS.cloud;
    const user = cloud && cloud.getUser ? cloud.getUser() : null;
    if (user && !user.isAnonymous && user.displayName) {
      return String(user.displayName).trim().slice(0, 40) || DEFAULT_ANALYST_NAME;
    }
    return DEFAULT_ANALYST_NAME;
  }

  function setAnalystNameLocal(rawName) {
    const cleaned = String(rawName || '').trim().slice(0, 40);
    if (!cleaned) return '';
    try {
      localStorage.setItem(PLAYER_NICKNAME_KEY, cleaned);
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('nfs-analyst-name-changed', { detail: { name: cleaned } }));
    return cleaned;
  }

  function applyAnalystName(text) {
    if (text == null) return '';
    const str = String(text);
    const name = getAnalystName();
    if (!str || name === DEFAULT_ANALYST_NAME) return str;
    const topicParticle = hasHangulBatchim(name) ? '은' : '는';
    return str.replace(/김동훈은/g, `${name}${topicParticle}`).replace(/김동훈/g, name);
  }

  const UNLOCKED_TITLES_KEY = 'nfs_unlocked_titles';
  const ANALYST_TITLES = [
    { id: 'legend', minRel: 100.0, name: '전설의 감정관', icon: '👑', tier: 'legend' },
    { id: 'best', minRel: 98.0, name: '최고의 감정관', icon: '🌟', tier: 'best' },
    { id: 'trusted', minRel: 95.0, name: '신뢰의 감정관', icon: '🛡️', tier: 'trusted' }
  ];

  function getReliabilityTitle(reliability) {
    const rel = typeof reliability === 'number' ? reliability : 0;
    for (const t of ANALYST_TITLES) {
      if (rel >= t.minRel) return t;
    }
    return null;
  }

  function getUnlockedTitleIds() {
    try {
      const raw = localStorage.getItem(UNLOCKED_TITLES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function unlockTitlesForReliability(reliability) {
    const rel = typeof reliability === 'number' ? reliability : 0;
    const prev = getUnlockedTitleIds();
    const nextSet = new Set(prev);
    const newlyUnlocked = [];
    for (const t of ANALYST_TITLES) {
      if (rel >= t.minRel && !nextSet.has(t.id)) {
        nextSet.add(t.id);
        newlyUnlocked.push(t);
      }
    }
    if (newlyUnlocked.length > 0) {
      try {
        localStorage.setItem(UNLOCKED_TITLES_KEY, JSON.stringify(Array.from(nextSet)));
      } catch (e) {}
    }
    return newlyUnlocked;
  }

  function getHighestUnlockedTitle() {
    const ids = new Set(getUnlockedTitleIds());
    for (const t of ANALYST_TITLES) {
      if (ids.has(t.id)) return t;
    }
    return null;
  }

  function formatKRW(amount) {
    if (amount >= 100000000) {
      const eok = Math.floor(amount / 100000000);
      const restMan = Math.floor((amount % 100000000) / 10000);
      return restMan > 0
        ? `${eok}억 ${restMan.toLocaleString('ko-KR')}만 원`
        : `${eok}억 원`;
    }
    if (amount >= 10000) {
      return `${Math.floor(amount / 10000).toLocaleString('ko-KR')}만 원`;
    }
    return `${amount.toLocaleString('ko-KR')}원`;
  }

  const EQUIPMENT = [
    {
      id: 'gcms',
      name: 'GC-MS (기체크로마토그래프-질량분석기)',
      shortName: 'GC-MS',
      price: 250000000, // 2억 5천만 원
      powerKw: 2,
      category: 'equipment',
      labSlot: 'gcms',
      meta: '휘발성 유기화합물·알칼로이드 정밀 분석 (2 kW)',
      desc: '시료를 기화시켜 컬럼으로 분리한 뒤 질량 스펙트럼으로 물질을 동정합니다. 니코틴 등 약독물 분석의 핵심 장비입니다.'
    },
    {
      id: 'centrifuge',
      name: '고속 원심분리기 (Centrifuge)',
      shortName: '원심분리기',
      price: 30000000, // 3천만 원
      powerKw: 1,
      category: 'equipment',
      labSlot: 'centrifuge',
      meta: 'LLE(액상 분리 추출) 필수 장비 (1 kW)',
      desc: '시료와 추출 용매를 고속 회전시켜 비중 차이에 따라 유기층과 수층을 깨끗하게 분리합니다.'
    },
    {
      id: 'nitrogen_evap',
      name: '질소농축기 (Nitrogen Evaporator)',
      shortName: '질소농축기',
      price: 45000000, // 4천 5백만 원
      powerKw: 1,
      category: 'equipment',
      labSlot: 'nitrogen',
      meta: '소변 LLE · 혈액 SPE 질소농축 필수 장비 (1 kW)',
      desc: '질소 가스를 분사해 추출 용매를 부드럽게 휘발시켜 저농도·극미량 성분을 고감도로 농축합니다.'
    },
    {
      id: 'auto_spe',
      name: '자동전처리장비 (Auto-SPE System)',
      shortName: '자동전처리장비',
      price: 180000000, // 1억 8천만 원
      powerKw: 2,
      category: 'equipment',
      labSlot: 'autospe',
      meta: 'SPE 시퀀스 전체 고정 30초 자동 처리 (2 kW)',
      desc: '고상추출(SPE) 카트리지 컨디셔닝, 로딩, 세척, 용출 과정을 자동화해 6개 이상 배치 시 압도적인 시간 절약을 제공합니다.'
    }
  ];

  // 본편 분석 장비 3종 (시료·Blank·STD 주입당 분석 시간 동일)
  const ANALYZER_TYPES = [
    {
      id: 'gcms',
      name: 'GC-MS (기체크로마토그래프-질량분석기)',
      shortName: 'GC-MS',
      price: 250000000, // 2억 5천만 원
      powerKw: 2,
      cycleSec: 12,
      requireFilter: false,
      meta: '2 kW · 주입당 12초 · 니코틴·필로폰·대마(현장)',
      desc: '휘발성 약독물 분석의 표준 장비입니다. 필로폰은 혈액을 포함한 전 검체에서 GC-MS로만 분석합니다.'
    },
    {
      id: 'lcms',
      name: 'LC-MS/MS (액체크로마토그래프-텐덤질량분석기)',
      shortName: 'LC-MS/MS',
      price: 600000000, // 6억 원
      powerKw: 4,
      cycleSec: 18,
      requireFilter: true,
      meta: '4 kW · 주입당 18초 · 졸피뎀·글리포세이트·대마(생체)',
      desc: '고감도 비휘발성·극미량 약독물 분석 장비입니다. 적용 전 예외 없이 0.22 μm 여과(Filter)가 필수입니다!'
    },
    {
      id: 'ic',
      name: 'IC (이온크로마토그래프)',
      shortName: 'IC',
      price: 350000000, // 3억 5천만 원
      powerKw: 3,
      cycleSec: 15,
      requireFilter: true,
      meta: '3 kW · 주입당 15초 · 칼륨·청산·글리콜산 전용',
      desc: '무기 양이온·음이온 및 극성 독성 이온(칼륨 K⁺, 청산 CN⁻, 글리콜산/에틸렌글리콜) 정밀 분석 장비입니다.'
    }
  ];

  // 본편 인프라·구역 확장 설비
  const FACILITIES = [
    {
      id: 'room_lab2',
      name: '제2실험실 증축',
      shortName: '제2실험실',
      price: 500000000, // 5억 원
      type: 'room',
      roomId: 'lab2',
      unique: true,
      meta: '구역 확장 · 장비 슬롯 +4 / 실험대 +1',
      desc: '제2실험실을 개방해 추가 분석 장비 4대와 작업대를 설치하고 병렬 처리량을 높입니다. (단축키 3)'
    },
    {
      id: 'room_utility',
      name: '설비·보관동 증축',
      shortName: '설비·보관동',
      price: 300000000, // 3억 원
      type: 'room',
      roomId: 'utility',
      unique: true,
      meta: '구역 확장 · 대형 변압기·워크인 냉장실 해금',
      desc: '고용량 전기설비와 대형 증거물 보관 냉장실을 설치할 수 있는 설비·보관동을 개방합니다. (단축키 4)'
    },
    {
      id: 'power_panel',
      name: '소형 분전반 증설',
      shortName: '소형 분전반',
      price: 40000000, // 4천만 원
      type: 'power',
      powerAdd: 4,
      meta: '전기설비 · 최대 전력 +4 kW',
      desc: '실험실 분전반 용량을 증설해 추가 장비를 가동할 수 있게 합니다.'
    },
    {
      id: 'power_ups',
      name: '실험실 UPS 증설',
      shortName: '실험실 UPS',
      price: 120000000, // 1억 2천만 원
      type: 'power',
      powerAdd: 8,
      meta: '전기설비 · 최대 전력 +8 kW · 피크 방어',
      desc: '무정전 전원장치(UPS)를 설치해 전력 상한을 8 kW 늘리고 전력 피크 장애를 방어합니다.'
    },
    {
      id: 'power_transformer',
      name: '전용 변압기 증설',
      shortName: '전용 변압기',
      price: 300000000, // 3억 원
      type: 'power',
      powerAdd: 16,
      reqRoom: 'utility',
      meta: '전기설비 · 최대 전력 +16 kW (설비동 필요)',
      desc: '설비·보관동 전용 고압 변압기를 증설해 다수의 대형 분석 장비를 동시 운용합니다.'
    },
    {
      id: 'fridge_mid',
      name: '중형 증거물 냉장고',
      shortName: '중형 냉장고',
      price: 30000000, // 3천만 원
      type: 'fridge',
      fridgeAdd: 15,
      meta: '보관 인프라 · 냉장고 용량 +15건',
      desc: '증거물 법적 보관용 중형 냉장고를 추가 설치해 누적 처리 한도를 늘립니다.'
    },
    {
      id: 'fridge_walkin',
      name: '대형 워크인 냉장실',
      shortName: '워크인 냉장실',
      price: 120000000, // 1억 2천만 원
      type: 'fridge',
      fridgeAdd: 40,
      reqRoom: 'utility',
      meta: '보관 인프라 · 냉장고 용량 +40건 (설비동 필요)',
      desc: '설비·보관동에 대형 워크인 저온 보관실을 구축해 대량 의뢰 누적을 수용합니다.'
    },
    {
      id: 'workbench_add',
      name: '전처리 실험대 증설',
      shortName: '실험대 추가',
      price: 50000000, // 5천만 원
      type: 'workbench',
      meta: '병렬 전처리 +1 · 1실/2실 각 최대 2대 추가 (0 kW)',
      desc: '개방된 실험실(1실 최대 +2대, 2실 최대 +2대)에 전처리 실험대를 추가 설치해 여러 배치를 동시에 전처리합니다.'
    }
  ];

  const REAGENTS = [
    {
      id: 'basic_reagent',
      name: '기초 시약 세트',
      shortName: '기초시약세트',
      price: 1500000, // 150만 원
      category: 'reagent',
      meta: '단순 희석 / LLE 전처리 가능',
      desc: '메탄올(HPLC급), 에틸아세테이트, 증류수, 기본 완충액 등 약독물 기초 전처리에 필요한 표준 용매 세트입니다.'
    },
    {
      id: 'basic_supply',
      name: '기초 재료 세트',
      shortName: '기초재료세트',
      price: 800000, // 80만 원
      category: 'reagent',
      meta: '단순 희석 / LLE 실험 기구',
      desc: 'GC 바이알, 마이크로피펫 & 팁, 코니칼 튜브, 시린지 필터 등 시료 취급과 희석에 필요한 기본 소모품 세트입니다.'
    },
    {
      id: 'adv_reagent',
      name: '고급 시약 세트',
      shortName: '고급시약세트',
      price: 6000000, // 600만 원
      category: 'reagent',
      meta: 'SPE(고상 추출) 필수 시약',
      desc: '고순도 인산완충액, 암모니아수-메탄올 용출액, 내부표준물질(Nicotine-d4) 등 정밀 SPE 전용 시약입니다.'
    },
    {
      id: 'adv_supply',
      name: '고급 재료 세트',
      shortName: '고급재료세트',
      price: 4500000, // 450만 원
      category: 'reagent',
      meta: 'SPE(고상 추출) 필수 소모품',
      desc: '혼합모드 양이온교환 SPE 카트리지, 진공 매니폴드, 정밀 유리 인서트 등 미량 추출 전용 재료입니다.'
    }
  ];

  const EXTRACTION_METHODS = [
    {
      id: 'simple_dilution',
      name: '단순 희석 (Simple Dilution)',
      shortName: '단순 희석',
      badge: '기초 전처리',
      desc: '고농도 원액이나 비교적 깨끗한 액체 시료를 적합한 용매에 희석해 분석합니다. (GC-MS는 여과 불필요, LC-MS/MS·IC는 여과 필수)',
      requiredItems: ['basic_reagent', 'basic_supply'],
      durationMs: 2200,
      recommendedFor: ['case1_liquid']
    },
    {
      id: 'lle',
      name: 'LLE (액상 분리 추출)',
      shortName: 'LLE',
      badge: '중급 정밀 전처리',
      desc: '수용성/생체 시료에 유기용매를 넣고 원심분리해 방해물과 표적 성분을 분리합니다. (단순 희석보다 정밀, 농축 선택)',
      requiredItems: ['basic_reagent', 'basic_supply', 'centrifuge'],
      durationMs: 3600,
      recommendedFor: ['case3_gastric']
    },
    {
      id: 'spe',
      name: 'SPE (고상 추출)',
      shortName: 'SPE',
      badge: '고급 정밀 전처리',
      desc: '고상 추출 카트리지에 시료를 통과시켜 방해 물질을 선택 제거하고 극미량 물질까지 고순도로 회수합니다.',
      requiredItems: ['adv_reagent', 'adv_supply'],
      speedupItem: 'auto_spe',
      durationMs: 5200,
      fastDurationMs: 1600,
      recommendedFor: ['case2_blood']
    }
  ];

  const SAMPLES = [
    {
      id: 'case1_liquid',
      questId: 'quest_1',
      name: '현장 수거 의심 액체 (니코틴 원액 추정)',
      shortName: '현장 원액',
      tag: '사건 #01 현장품',
      matrix: '고농도 투명 액체 시료 (10 mL)',
      desc: '살인사건 현장의 음료병 옆에서 발견된 정체불명의 액체. 고농도 원액이므로 단순 희석 전처리에 적합합니다.',
      validExtractions: ['simple_dilution', 'lle', 'spe'],
      idealSolvent: 'methanol',
      idealFilter: 'ptfe',
      idealMix: 'vortex'
    },
    {
      id: 'case3_gastric',
      questId: 'quest_2',
      name: '위 내용물 잔류 시료 (경구 음독)',
      shortName: '위 내용물',
      tag: '사건 #01 2차 의뢰',
      matrix: '복합 위 내용물 (비교적 고농도)',
      desc: '경구 음독 경로를 입증할 위 내용물 시료. 단순 희석으로는 방해물이 남아 LLE(액상 분리 추출)만으로 분리합니다.',
      validExtractions: ['lle', 'spe'],
      idealSolvent: 'ethyl_acetate',
      idealFilter: 'ptfe',
      idealMix: 'centrifuge_mix'
    },
    {
      id: 'case2_blood',
      questId: 'quest_3',
      name: '피해자 혈액 시료 (생체 매트릭스)',
      shortName: '혈액 시료',
      tag: '사건 #01 최종 감식',
      matrix: '전혈 시료 (단백질·지질 다량 · 극미량)',
      desc: '혈중 니코틴·코티닌 비율로 급성 독살을 입증할 최종 시료. 가장 정밀한 SPE + 질소농축 전처리가 필수입니다.',
      validExtractions: ['spe'],
      requireConcentrate: true,
      idealSolvent: 'ammonia_methanol',
      idealFilter: 'spe_cartridge',
      idealMix: 'elution'
    }
  ];

  const RECIPE_OPTIONS = {
    solvents: [
      {
        id: 'methanol',
        shortName: '메탄올',
        name: '메탄올 (Methanol)',
        desc: '원액 및 일반 니코틴 용해와 GC-MS 주입에 가장 적합한 표준 유기용매입니다.'
      },
      {
        id: 'ethyl_acetate',
        shortName: '에틸아세테이트',
        name: '에틸아세테이트 (Ethyl Acetate)',
        desc: '위내용물·소변 등 생체 시료의 LLE 액상 분리 추출에 최적화된 유기용매입니다.'
      },
      {
        id: 'ammonia_methanol',
        shortName: '암모니아·MeOH',
        name: '암모니아-메탄올 용출액',
        desc: '양이온교환 SPE 카트리지에서 염기성 니코틴을 용출하는 데 최적입니다.'
      },
      {
        id: 'water',
        shortName: '수돗물',
        name: '일반 수돗물 (H₂O)',
        desc: 'GC-MS 주입 및 유기 추출에 부적합합니다. 선택 시 전처리가 거부됩니다.'
      }
    ],
    mixes: [
      {
        id: 'vortex',
        shortName: '볼텍스',
        name: '볼텍스 교반 (Vortexing)',
        desc: '시료와 용매를 고속 회전 교반해 균질화하는 단순 희석 표준 공정입니다.'
      },
      {
        id: 'centrifuge_mix',
        shortName: '원심+질소',
        name: '원심분리 + 질소농축',
        desc: '유기층을 원심분리한 뒤 질소 가스로 용매를 농축하는 LLE 표준 공정입니다.'
      },
      {
        id: 'elution',
        shortName: 'SPE 용출',
        name: '컨디셔닝 → 로딩 → 세척 → 용출',
        desc: '고상추출(SPE) 카트리지를 통해 방해물을 제거하고 표적 성분만 용출하는 표준 공정입니다.'
      }
    ],
    filters: [
      {
        id: 'ptfe',
        shortName: 'PTFE 필터',
        name: '0.22 μm PTFE 시린지 필터',
        desc: '미세 입자를 제거한 뒤 GC 바이알에 안전하게 분주합니다.'
      },
      {
        id: 'spe_cartridge',
        shortName: 'SPE 정제',
        name: 'SPE 정제 후 인서트 분주',
        desc: 'SPE로 고순도 정제된 소량 추출액을 유리 인서트 바이알에 담습니다.'
      },
      {
        id: 'none',
        shortName: '여과 생략',
        name: '여과 없이 바로 담기 (주의)',
        desc: '여과를 생략하면 GC 컬럼이 오염되고 크로마토그램 노이즈가 증가합니다.'
      }
    ]
  };

  const QUESTS = [
    {
      id: 'quest_1',
      title: '긴급 의뢰 #1: 현장 니코틴 원액 검출',
      summary: '현장에서 수거한 의심 액체에서 니코틴 성분을 검출하여 경찰에 감정 결과를 보고하라.',
      steps: [
        '사무실 PC에서 Gemini AI에게 니코틴 분석법 질문하기',
        '장비 구매 사이트에서 GC-MS 구입하기',
        '시약·재료 구매 사이트에서 기초시약세트·기초재료세트 구입하기',
        '실험실 작업대에서 단순 희석 레시피로 시료 전처리하기',
        '실험실 GC-MS로 전처리된 시료 분석 및 경찰에게 결과 보고하기'
      ]
    },
    {
      id: 'quest_2',
      title: '추가 의뢰 #2: 위 내용물 니코틴 LLE 정밀 감식',
      summary: '위 내용물 시료에서 니코틴을 분리하기 위해 원심분리기를 구비하고 LLE(액상 분리 추출만)로 분석하라.',
      steps: [
        '원심분리기 구입하기 (LLE 조건)',
        '실험실에서 위 내용물 시료를 LLE로 전처리하기',
        'GC-MS 분석 후 경찰관에게 결과 보고하기'
      ]
    },
    {
      id: 'quest_3',
      title: '최종 감식 #3: 피해자 혈액 니코틴 SPE+질소농축 분석',
      summary: '고급시약·고급재료세트와 질소농축기를 구비하고 SPE+질소농축으로 혈중 니코틴·코티닌 비율을 정밀 검출하라. (자동전처리장비 추천)',
      steps: [
        '고급시약·고급재료세트 및 질소농축기 구입하기 (선택: 자동전처리장비)',
        'SPE + 질소농축 레시피로 혈액 시료 전처리하기',
        'GC-MS 최종 분석 완료하기 (이후 경찰관과 알리바이 반박)'
      ]
    }
  ];

  // 본편 의뢰 매트릭스: 4종 검체 × 8종 물질 = 32조합 (농도 순: 현장품 > 위내용물 > 소변 > 혈액)
  const RUSH_SAMPLES = [
    { id: 'scene', name: '현장 수거 시료', shortName: '현장품', difficulty: 1, observationNote: '성상(액체·분말·정제 등)이 육안으로 확인됩니다.' },
    { id: 'gastric', name: '위 내용물 시료', shortName: '위내용물', difficulty: 2, observationNote: '복합 위 내용물 잔류 시료입니다.' },
    { id: 'urine', name: '소변 시료', shortName: '소변', difficulty: 2, observationNote: '' },
    { id: 'blood', name: '혈액 시료', shortName: '혈액', difficulty: 3, observationNote: '' }
  ];

  const RUSH_SUBSTANCES = [
    { code: 'NIC', name: '니코틴', fullName: '니코틴 (Nicotine)', unit: 'mg/L', baseReward: 35000000 },
    { code: 'MET', name: '필로폰', fullName: '필로폰 (Methamphetamine)', unit: 'mg/L', baseReward: 45000000 },
    { code: 'THC', name: '대마', fullName: '대마 (THC / THC-COOH)', unit: 'ng/mL', baseReward: 55000000 },
    { code: 'ZOL', name: '졸피뎀', fullName: '졸피뎀 (Zolpidem)', unit: 'mg/L', baseReward: 60000000 },
    { code: 'GLY', name: '글리포세이트', fullName: '글리포세이트 (Glyphosate)', unit: 'mg/L', baseReward: 75000000 },
    { code: 'K', name: '칼륨', fullName: '칼륨 이온 (K⁺)', unit: 'mmol/L', baseReward: 50000000 },
    { code: 'CN', name: '청산', fullName: '청산 이온 (CN⁻)', unit: 'mg/L', baseReward: 65000000 },
    { code: 'GLA', name: '글리콜산', fullName: '글리콜산 (에틸렌글리콜 대사체)', unit: 'mg/L', baseReward: 65000000 }
  ];

  function getProtocol(sampleType, substanceCode) {
    // 칼륨, 청산, 글리콜산 -> IC 전용 (혈액만 제단백, 현장품·위내용물·소변은 단순희석)
    if (substanceCode === 'K' || substanceCode === 'CN' || substanceCode === 'GLA') {
      const prep = sampleType === 'blood' ? 'deprotein' : 'simple_dilution';
      return {
        extraction: prep,
        requireFilter: true,
        requireConcentrate: false,
        analyzer: 'ic',
        buildKey: `${prep}+filter->ic`,
        label: prep === 'deprotein' ? '제단백 + 여과 → IC' : '단순희석 + 여과 → IC'
      };
    }

    // 필로폰 (MA / MET) -> 전 검체 GC-MS 전용 (GC-MS는 여과 불필요; 위내용물: LLE만, 소변: LLE+질소농축, 혈액: SPE+질소농축)
    if (substanceCode === 'MET') {
      if (sampleType === 'scene') {
        return { extraction: 'simple_dilution', requireFilter: false, requireConcentrate: false, analyzer: 'gcms', buildKey: 'simple_dilution->gcms', label: '단순희석 → GC-MS' };
      }
      if (sampleType === 'gastric') {
        return { extraction: 'lle', requireFilter: false, requireConcentrate: false, analyzer: 'gcms', buildKey: 'lle->gcms', label: 'LLE → GC-MS' };
      }
      if (sampleType === 'urine') {
        return { extraction: 'lle', requireFilter: false, requireConcentrate: true, analyzer: 'gcms', buildKey: 'lle+conc->gcms', label: 'LLE + 질소농축 → GC-MS' };
      }
      return { extraction: 'spe', requireFilter: false, requireConcentrate: true, analyzer: 'gcms', buildKey: 'spe+conc->gcms', label: 'SPE + 질소농축 → GC-MS' };
    }

    // 니코틴 -> 전 검체 GC-MS (GC-MS는 여과 불필요; 위내용물: LLE만, 소변: LLE+질소농축, 혈액: SPE+질소농축)
    if (substanceCode === 'NIC') {
      if (sampleType === 'scene') {
        return { extraction: 'simple_dilution', requireFilter: false, requireConcentrate: false, analyzer: 'gcms', buildKey: 'simple_dilution->gcms', label: '단순희석 → GC-MS' };
      }
      if (sampleType === 'gastric') {
        return { extraction: 'lle', requireFilter: false, requireConcentrate: false, analyzer: 'gcms', buildKey: 'lle->gcms', label: 'LLE → GC-MS' };
      }
      if (sampleType === 'urine') {
        return { extraction: 'lle', requireFilter: false, requireConcentrate: true, analyzer: 'gcms', buildKey: 'lle+conc->gcms', label: 'LLE + 질소농축 → GC-MS' };
      }
      return { extraction: 'spe', requireFilter: false, requireConcentrate: true, analyzer: 'gcms', buildKey: 'spe+conc->gcms', label: 'SPE + 질소농축 → GC-MS' };
    }

    // 대마 -> 현장품만 GC-MS(여과 불필요), 위내용물(LLE)·소변(LLE+질소농축)·혈액(SPE+질소농축) + 여과 -> LC-MS/MS
    if (substanceCode === 'THC') {
      if (sampleType === 'scene') {
        return { extraction: 'simple_dilution', requireFilter: false, requireConcentrate: false, analyzer: 'gcms', buildKey: 'simple_dilution->gcms', label: '단순희석 → GC-MS' };
      }
      if (sampleType === 'gastric') {
        return { extraction: 'lle', requireFilter: true, requireConcentrate: false, analyzer: 'lcms', buildKey: 'lle+filter->lcms', label: 'LLE + 여과 → LC-MS/MS' };
      }
      if (sampleType === 'urine') {
        return { extraction: 'lle', requireFilter: true, requireConcentrate: true, analyzer: 'lcms', buildKey: 'lle+conc+filter->lcms', label: 'LLE + 질소농축 + 여과 → LC-MS/MS' };
      }
      return { extraction: 'spe', requireFilter: true, requireConcentrate: true, analyzer: 'lcms', buildKey: 'spe+conc+filter->lcms', label: 'SPE + 질소농축 + 여과 → LC-MS/MS' };
    }

    // 졸피뎀 -> LC-MS/MS (현장: 단순희석, 위내용물: LLE, 소변: LLE+질소농축, 혈액: SPE+질소농축, 전 검체 여과 필수!)
    if (substanceCode === 'ZOL') {
      if (sampleType === 'scene') {
        return { extraction: 'simple_dilution', requireFilter: true, requireConcentrate: false, analyzer: 'lcms', buildKey: 'simple_dilution+filter->lcms', label: '단순희석 + 여과 → LC-MS/MS' };
      }
      if (sampleType === 'gastric') {
        return { extraction: 'lle', requireFilter: true, requireConcentrate: false, analyzer: 'lcms', buildKey: 'lle+filter->lcms', label: 'LLE + 여과 → LC-MS/MS' };
      }
      if (sampleType === 'urine') {
        return { extraction: 'lle', requireFilter: true, requireConcentrate: true, analyzer: 'lcms', buildKey: 'lle+conc+filter->lcms', label: 'LLE + 질소농축 + 여과 → LC-MS/MS' };
      }
      return { extraction: 'spe', requireFilter: true, requireConcentrate: true, analyzer: 'lcms', buildKey: 'spe+conc+filter->lcms', label: 'SPE + 질소농축 + 여과 → LC-MS/MS' };
    }

    // 글리포세이트 (GLY) -> 현장품 단순희석+여과, 위내용물·소변·혈액은 제단백+여과 → LC-MS/MS
    const glyPrep = sampleType === 'scene' ? 'simple_dilution' : 'deprotein';
    return {
      extraction: glyPrep,
      requireFilter: true,
      requireConcentrate: false,
      analyzer: 'lcms',
      buildKey: `${glyPrep}+filter->lcms`,
      label: `${glyPrep === 'simple_dilution' ? '단순희석' : '제단백'} + 여과 → LC-MS/MS`
    };
  }

  // 분석 장비별 고장 & 유저 메인터넌스 4종
  const GCMS_FAULTS = [
    { id: 'vacuum', symptom: '진공 상태 이상', fixId: 'pump', fixName: '펌프 교체', desc: '로터리/터보 펌프 진공도 저하로 이온 소스 진공이 유지되지 않습니다.' },
    { id: 'sensitivity', symptom: '감도 저하', fixId: 'source', fixName: '소스 클리닝', desc: '이온 소스에 오염물이 축적되어 전체 피크 감도가 급감했습니다.' },
    { id: 'intermittent', symptom: '간헐적 감도 저하', fixId: 'liner', fixName: '라이너 교체', desc: '인젝터 글래스 울/라이너 오염으로 시료 기화가 불안정합니다.' },
    { id: 'peak_shape', symptom: '피크 모양 이상', fixId: 'column', fixName: '컬럼 교체', desc: '컬럼 고정상 손상으로 테일링 및 피크 갈라짐이 발생합니다.' }
  ];

  const LCMS_FAULTS = [
    { id: 'spray_clog', symptom: '분무 노즐 막힘', fixId: 'needle', fixName: 'ESI 니들 세척', desc: '이온화 소스 ESI 니들 끝에 염·미세입자가 침착해 분무가 끊깁니다.' },
    { id: 'high_pressure', symptom: '컬럼 배압 급등', fixId: 'guard', fixName: '가드 컬럼 교체', desc: '고압 LC 컬럼 전단 가드 컬럼에 불순물이 누적되어 압력 상한을 초과했습니다.' },
    { id: 'vacuum', symptom: '진공 상태 이상', fixId: 'pump', fixName: '펌프 교체', desc: '텐덤 질량분석기 터보 펌프 압력 상승으로 탠덤 MS 유지가 불안정합니다.' },
    { id: 'cone_dirty', symptom: '이온 인터페이스 오염', fixId: 'cone', fixName: '콘 클리닝', desc: '샘플 콘과 오리피스 오염으로 이온 전송 효율이 급감했습니다.' }
  ];

  const IC_FAULTS = [
    { id: 'suppressor', symptom: '억제기 효율 저하', fixId: 'suppressor', fixName: '서프레서 재생', desc: '이온 서프레서 재생 부족으로 배경 전도도가 높아졌습니다.' },
    { id: 'bubble', symptom: '유로 기포 유입', fixId: 'degasser', fixName: '디개서 퍼지', desc: '용리액 라인 내 미세 기포 혼입으로 기준선 스파이크가 발생합니다.' },
    { id: 'baseline_drift', symptom: '용리액 농도 이상', fixId: 'eluent', fixName: '용리액 카트리지 교체', desc: '용리액 생성 카트리지 소진으로 이온 머무름 시간이 흔들립니다.' },
    { id: 'cell_dirty', symptom: '검출 셀 오염', fixId: 'cell', fixName: '전도도 셀 세척', desc: '전도도 검출 셀 내부 침착물로 정량 직선성이 저하되었습니다.' }
  ];

  const MACHINE_FAULTS = {
    gcms: GCMS_FAULTS,
    lcms: LCMS_FAULTS,
    ic: IC_FAULTS
  };

  function getMachineFaultCatalog(typeId) {
    return MACHINE_FAULTS[typeId] || GCMS_FAULTS;
  }

  const AI_RESPONSES = [
    {
      exactKeywords: ['nic'],
      primaryKeywords: ['니코틴', 'nicotine'],
      keywords: ['분석', '방법', '검출', '어떻게', '장비', '추천'],
      title: '니코틴(Nicotine · NIC) 표준 분석법 안내',
      visualFlows: [
        {
          tag: '현장 원액 (NIC · GC-MS 여과 불필요)',
          steps: [
            { icon: 'case1_liquid', label: '현장품' },
            { icon: 'simple_dilution', label: '단순 희석' },
            { icon: 'gcms', label: 'GC-MS', highlight: true }
          ]
        },
        {
          tag: '위 내용물 (NIC · LLE만)',
          steps: [
            { icon: 'case3_gastric', label: '위내용물' },
            { icon: 'lle', label: 'LLE 추출' },
            { icon: 'gcms', label: 'GC-MS', highlight: true }
          ]
        },
        {
          tag: '소변 (NIC · LLE+질소농축) / 혈액 (NIC · SPE+질소농축)',
          steps: [
            { icon: 'urine', label: '소변(LLE)·혈액(SPE)' },
            { icon: 'spe', label: 'LLE / SPE' },
            { icon: 'nitrogen_evap', label: '질소농축', highlight: true },
            { icon: 'gcms', label: 'GC-MS', highlight: true }
          ]
        }
      ],
      body: `안녕하세요, 김동훈 감정관님! Gemini 약독물 분석 어시스턴트입니다.

1) **권장 분석 장비: GC-MS (기체크로마토그래프-질량분석기)**
- 니코틴(C₁₀H₁₄N₂, 분자량 162.23)은 **휘발성이 있고 열안정성이 뛰어난 염기성 알칼로이드**입니다.
- 따라서 물질 특성상 **GC-MS**를 이용해 분리 및 질량분석법(EI 스펙트럼, 주요 이온 m/z 84, 133, 162)으로 검출하는 것이 가장 유리하고 확실합니다!

2) **검체별 전처리 프로토콜 (전 검체 GC-MS · 여과 불필요)**
- **현장품**: **단순 희석** → **GC-MS**
- **위 내용물**: **LLE(액상 분리 추출만)** → **GC-MS** (고농도이므로 농축 생략)
- **소변**: **LLE + 질소농축** → **GC-MS**
- **혈액**: **SPE + 질소농축** → **GC-MS** (고급시약·재료 + 질소농축기 필요)

▶ **첫 번째 퀘스트 추천 루트**:
장비 몰에서 **GC-MS**를 구입하고, 시약 몰에서 **기초시약세트**와 **기초재료세트**를 구매한 뒤 실험실로 이동하세요!`
    },
    {
      primaryKeywords: ['단순', '희석'],
      keywords: ['레시피', '용매', '전처리'],
      title: '단순 희석(Simple Dilution) 레시피 팁',
      visualFlows: [
        {
          tag: '표준 공정 (1초/시료 · LC/IC만 여과)',
          steps: [
            { icon: 'case1_liquid', label: '원액 시료' },
            { icon: 'methanol', label: '용매 희석' },
            { icon: 'vortex', label: '볼텍스 교반' },
            { icon: 'vial', label: '바이알(LC·IC 여과)', highlight: true }
          ]
        }
      ],
      body: `고농도 원액 시료의 **단순 희석** 레시피입니다:
- **추출 용매**: **메탄올(Methanol)** 등으로 희석 후 볼텍스 믹서 교반(Vortexing)으로 균질화합니다.
- **여과 적용**: **GC-MS** 분석(니코틴·필로폰·대마 현장품)은 여과하지 않고 바로 주입하며, **LC-MS/MS · IC** 분석은 반드시 **0.22 μm 시린지 필터 여과** 후 주입하세요!`
    },
    {
      exactKeywords: ['lle'],
      primaryKeywords: ['액상', '원심', '질소'],
      keywords: ['위내용물', '소변', '농축'],
      title: 'LLE(액상 분리 추출) 안내',
      visualFlows: [
        {
          tag: '위내용물(LLE만) · 소변(LLE+질소농축)',
          steps: [
            { icon: 'case3_gastric', label: '위내용물 · 소변' },
            { icon: 'ethyl_acetate', label: '유기용매 추출' },
            { icon: 'centrifuge', label: '원심분리', highlight: true },
            { icon: 'nitrogen_evap', label: '소변 질소농축', highlight: true },
            { icon: 'vial', label: '주입(LC만 여과)' }
          ]
        }
      ],
      body: `**LLE(Liquid-Liquid Extraction)**는 서로 섞이지 않는 두 액체(수용액 vs 유기용매) 사이의 분배 계수를 이용해 독성 물질을 분리하는 방법입니다.
- **필수 보유 품목**: 기초시약세트 + 기초재료세트 + **원심분리기** + (소변 시) **질소농축기**
- **위내용물**(고농도)은 **LLE만**, **소변**(NIC·MET·THC·ZOL)은 **LLE + 질소농축**을 적용하세요! (GC-MS는 여과 불필요, LC-MS/MS는 0.22 μm 여과 필수)`
    },
    {
      exactKeywords: ['spe'],
      primaryKeywords: ['고상', '카트리지', '자동전처리'],
      keywords: ['자동', '혈액', '카트리지'],
      title: 'SPE(고상 추출) 및 자동전처리장비 안내',
      visualFlows: [
        {
          tag: '수동 SPE (5초/시료 · 혈액 NIC~ZOL)',
          steps: [
            { icon: 'case2_blood', label: '혈액·극미량' },
            { icon: 'spe', label: 'SPE 카트리지', highlight: true },
            { icon: 'nitrogen_evap', label: '질소농축', highlight: true },
            { icon: 'vial', label: '분주(LC만 여과)' }
          ]
        },
        {
          tag: 'Auto-SPE (시퀀스 전체 30초 고정)',
          steps: [
            { icon: 'adv_supply', label: '6개+ 배치' },
            { icon: 'auto_spe', label: '자동전처리 30s', highlight: true },
            { icon: 'vial', label: '고순도 바이알' }
          ]
        }
      ],
      body: `**SPE(Solid Phase Extraction)**는 고체 흡착제 카트리지를 이용해 극미량의 독성 물질도 방해물 없이 고순도로 정제할 수 있는 고급 기법입니다.
- **필수 보유 품목**: **고급시약세트** + **고급재료세트** + **질소농축기**(혈액 NIC~ZOL 필수)
- **여과 기준**: **GC-MS**(니코틴·필로폰)는 여과 불필요, **LC-MS/MS**(대마·졸피뎀)는 0.22 μm 여과 필수!
- **자동전처리장비(Auto-SPE)**를 추가로 구비하면 샘플 6개 이상 배치 시 시퀀스 전체를 **30초 고정·미니게임 없이** 자동 추출합니다!`
    },
    {
      exactKeywords: ['deprotein'],
      primaryKeywords: ['제단백', '단백질침전', '단백질제거'],
      keywords: ['단백질', '침전'],
      title: '제단백(Deproteinization) 전처리 안내',
      visualFlows: [
        {
          tag: '제단백 표준 공정 (2초/시료)',
          steps: [
            { icon: 'case2_blood', label: '생체 시료' },
            { icon: 'deprotein', label: '제단백 침전', highlight: true },
            { icon: 'ptfe', label: '0.22μm 여과', highlight: true },
            { icon: 'vial', label: '바이알 분주' }
          ]
        },
        {
          tag: '제단백 필수 적용 대상',
          steps: [
            { icon: 'deprotein', label: '글리포세이트(위·소변·혈액)' },
            { icon: 'lcms', label: 'LC-MS/MS', highlight: true },
            { icon: 'deprotein', label: 'K·CN·GLA(혈액 전용)' },
            { icon: 'ic', label: 'IC', highlight: true }
          ]
        }
      ],
      body: `**제단백(Deproteinization)**은 생체 시료 속 고분자 단백질을 유기용매·침전 시약으로 응집시킨 뒤 여과로 제거하는 신속 전처리입니다 (시료당 **2초** 소요).
- **필수 보유 품목**: **기초시약세트 + 기초재료세트**
- **적용 대상**:
  - **글리포세이트(GLY)**: **위내용물 · 소변 · 혈액** 모두 제단백 + 여과 → **LC-MS/MS**
  - **IC 이온(칼륨 K⁺ · 청산 CN⁻ · 글리콜산 GLA)**: **혈액**에서 제단백 + 여과 → **IC** (현장품·위내용물·소변은 단순희석)`
    },
    {
      primaryKeywords: ['코티닌', 'cotinine', '흡연', '스모커', '매트릭스'],
      keywords: ['대사', '치사량', '노이즈', '오염'],
      title: '흡연자 vs 급성 니코틴 중독 감별법 & 매트릭스 주의사항',
      visualFlows: [
        {
          tag: '매트릭스 간섭 함정 (주의)',
          warn: true,
          steps: [
            { icon: 'case2_blood', label: '혈액/위내용물' },
            { icon: 'none', label: '단순희석(생체)', highlight: true },
            { icon: 'gcms', label: '컬럼 오염·실패' }
          ]
        }
      ],
      body: `1) **흡연자 vs 독살 감별 (니코틴 / 코티닌 비율)**:
- 일반 흡연자는 체내에서 니코틴이 **코티닌(Cotinine, RT 7.85m, m/z 98/176)**으로 빠르게 대사되어 코티닌 농도가 높게 유지됩니다.
- 반면 단시간에 고농도 니코틴을 음독해 사망한 경우, 혈중 니코틴은 치사량(> 2.0 mg/L)으로 급증하지만 대사될 시간이 부족해 **코티닌 비율이 매우 낮습니다**!

2) **생체 매트릭스 방해물 주의**:
- 혈액이나 위 내용물에 **단순 희석**만 적용하면 지질·단백질이 제거되지 않아 **GC-MS 크로마토그램이 노이즈로 뒤덮여 판독 불가**가 될 수 있습니다. 반드시 **LLE 또는 SPE**를 사용하세요!`
    },
    {
      exactKeywords: ['lc', 'lcms'],
      primaryKeywords: ['lc-ms', 'lc-ms/ms'],
      keywords: ['여과', '필터'],
      title: 'LC-MS/MS 분석 및 여과(Filter) 필수 수칙',
      visualFlows: [
        {
          tag: '졸피뎀 (ZOL · LC-MS/MS)',
          warn: true,
          steps: [
            { icon: 'case3_gastric', label: '위(LLE)·소변(LLE농축)·혈(SPE농축)' },
            { icon: 'ptfe', label: '0.22μm 여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS (18s)' }
          ]
        },
        {
          tag: '글리포세이트 (GLY · LC-MS/MS)',
          warn: true,
          steps: [
            { icon: 'case2_blood', label: '현장(단순)/생체(제단백)' },
            { icon: 'ptfe', label: '0.22μm 여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS (18s)' }
          ]
        },
        {
          tag: '대마 생체 검체 (THC-COOH · LC-MS/MS)',
          warn: true,
          steps: [
            { icon: 'urine', label: '위(LLE)·소변(LLE농축)·혈(SPE농축)' },
            { icon: 'ptfe', label: '0.22μm 여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS (18s)' }
          ]
        }
      ],
      body: `**LC-MS/MS**는 **졸피뎀(ZOL)**, **글리포세이트(GLY)**, 생체 시료 **대마(THC-COOH)** 같은 비휘발성·극미량 약독물에 사용합니다.

⚠ **절대 주의 (여과 필수)**:
- **LC-MS/MS 적용 전에는 예외 없이 반드시 0.22 μm 시린지 필터 여과**를 거쳐야 합니다!
- 여과 없이 주입 시 초고압 컬럼과 인젝터가 막혀 분석 실패 및 신뢰도 -6.0% 감점이 발생합니다.`
    },
    {
      exactKeywords: ['ic', 'k', 'k+', 'cn', 'cn-', 'gla'],
      primaryKeywords: ['칼륨', '청산', '청산가리', '사이안', '글리콜', '글리콜산', '에틸렌', '부동액'],
      keywords: ['이온'],
      title: 'IC(이온크로마토그래프) 분석 프로토콜 (칼륨·청산·글리콜산)',
      visualFlows: [
        {
          tag: '현장품 / 위내용물 / 소변 (K · CN · GLA)',
          steps: [
            { icon: 'urine', label: '현장·위·소변' },
            { icon: 'simple_dilution', label: '단순 희석' },
            { icon: 'ptfe', label: '여과' },
            { icon: 'ic', label: 'IC (15s)', highlight: true }
          ]
        },
        {
          tag: '혈액 (K · CN · GLA)',
          steps: [
            { icon: 'case2_blood', label: '혈액' },
            { icon: 'deprotein', label: '제단백 침전', highlight: true },
            { icon: 'ptfe', label: '여과' },
            { icon: 'ic', label: 'IC (15s)', highlight: true }
          ]
        }
      ],
      body: `**IC(Ion Chromatography)**는 무기·유기 이온 독극물 전용 장비입니다:
- **대상 물질**: **칼륨(K⁺)**, **청산(CN⁻)**, **글리콜산(GLA, 에틸렌글리콜 대사체)**
- **현장품 / 위내용물 / 소변**: 단순 희석 + 여과 → **IC**
- **혈액**: **제단백 + 여과** → **IC** (단백질 침전 후 여과해야 컬럼 손상을 막습니다!)`
    },
    {
      exactKeywords: ['ma', 'met', 'meth'],
      primaryKeywords: ['필로폰', '메스', '암페타민', '히로뽕', 'methamphetamine'],
      keywords: ['프로토콜'],
      title: '필로폰(MA · MET) 표준 분석 프로토콜',
      visualFlows: [
        {
          tag: '현장품 (MA / MET · GC-MS 여과 불필요)',
          steps: [
            { icon: 'case1_liquid', label: '현장품' },
            { icon: 'simple_dilution', label: '단순 희석' },
            { icon: 'gcms', label: 'GC-MS 전용', highlight: true }
          ]
        },
        {
          tag: '위내용물 (MA / MET · LLE만)',
          steps: [
            { icon: 'case3_gastric', label: '위내용물' },
            { icon: 'lle', label: 'LLE 추출' },
            { icon: 'gcms', label: 'GC-MS 전용', highlight: true }
          ]
        },
        {
          tag: '소변 (LLE+질소농축) / 혈액 (SPE+질소농축)',
          steps: [
            { icon: 'case2_blood', label: '소변(LLE) · 혈액(SPE)' },
            { icon: 'spe', label: 'LLE / SPE', highlight: true },
            { icon: 'nitrogen_evap', label: '질소농축', highlight: true },
            { icon: 'gcms', label: 'GC-MS 전용', highlight: true }
          ]
        }
      ],
      body: `**필로폰(MA · Methamphetamine)**은 휘발성 아민류로, 본 연구소 표준 지침상 **혈액을 포함한 모든 검체에서 GC-MS(여과 불필요)**로만 분석합니다!
- **현장품**: 단순희석 → **GC-MS**
- **위내용물**: **LLE만** → **GC-MS**
- **소변**: **LLE + 질소농축** → **GC-MS**
- **혈액**: **SPE + 질소농축** → **GC-MS**`
    },
    {
      exactKeywords: ['thc'],
      primaryKeywords: ['대마', 'thc-cooh', '마리화나', '칸나비스'],
      keywords: ['분석', '프로토콜'],
      title: '대마(THC · THC-COOH) 표준 분석 프로토콜',
      visualFlows: [
        {
          tag: '현장품 (THC · GC-MS 여과 불필요)',
          steps: [
            { icon: 'case1_liquid', label: '현장품' },
            { icon: 'simple_dilution', label: '단순 희석' },
            { icon: 'gcms', label: 'GC-MS (12s)', highlight: true }
          ]
        },
        {
          tag: '위내용물 (THC · LLE만) / 소변 (LLE+질소농축)',
          warn: true,
          steps: [
            { icon: 'urine', label: '위(LLE)·소변(LLE+농축)' },
            { icon: 'lle', label: 'LLE (+소변농축)', highlight: true },
            { icon: 'ptfe', label: '0.22μm 여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS (18s)', highlight: true }
          ]
        },
        {
          tag: '혈액 (THC-COOH · SPE+질소농축+여과)',
          warn: true,
          steps: [
            { icon: 'case2_blood', label: '혈액' },
            { icon: 'spe', label: 'SPE 정제', highlight: true },
            { icon: 'nitrogen_evap', label: '질소농축', highlight: true },
            { icon: 'ptfe', label: '0.22μm 여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS (18s)', highlight: true }
          ]
        }
      ],
      body: `**대마(THC)**는 현장품과 생체 검체의 분석 장비가 다릅니다!
- **현장품 (원물·액상)**: 단순희석 → **GC-MS (12초 · 여과 불필요)**
- **위내용물**: **LLE만 + 0.22 μm 여과(필수!)** → **LC-MS/MS (18초)**
- **소변**: **LLE + 질소농축 + 0.22 μm 여과(필수!)** → **LC-MS/MS (18초)**
- **혈액 (대사체 THC-COOH)**: **SPE + 질소농축 + 0.22 μm 여과(필수!)** → **LC-MS/MS (18초)**`
    },
    {
      exactKeywords: ['zol'],
      primaryKeywords: ['졸피뎀', 'zolpidem', '수면제', '정제', '알약'],
      keywords: ['분석', '프로토콜'],
      title: '졸피뎀(Zolpidem · ZOL) 표준 분석 프로토콜',
      visualFlows: [
        {
          tag: '현장품 (ZOL)',
          steps: [
            { icon: 'case1_liquid', label: '현장품' },
            { icon: 'simple_dilution', label: '단순 희석' },
            { icon: 'ptfe', label: '여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS', highlight: true }
          ]
        },
        {
          tag: '위내용물 (ZOL · LLE만) / 소변 (LLE+질소농축)',
          warn: true,
          steps: [
            { icon: 'urine', label: '위(LLE)·소변(LLE+농축)' },
            { icon: 'lle', label: 'LLE (+소변농축)', highlight: true },
            { icon: 'ptfe', label: '여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS', highlight: true }
          ]
        },
        {
          tag: '혈액 (ZOL · SPE+질소농축+여과)',
          warn: true,
          steps: [
            { icon: 'case2_blood', label: '혈액' },
            { icon: 'spe', label: 'SPE 정제', highlight: true },
            { icon: 'nitrogen_evap', label: '질소농축', highlight: true },
            { icon: 'ptfe', label: '여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS', highlight: true }
          ]
        }
      ],
      body: `**졸피뎀(ZOL)**은 전 검체에서 **LC-MS/MS**로 분석하며 **0.22 μm 여과가 필수**입니다!
- **현장품**: 단순희석 + 여과 → **LC-MS/MS**
- **위내용물**: **LLE만** + 여과 → **LC-MS/MS**
- **소변**: **LLE + 질소농축** + 여과 → **LC-MS/MS**
- **혈액**: **SPE + 질소농축** + 여과 → **LC-MS/MS**
- 💡 **성상 관찰 단서**: 위내용물에서 **백색 정제(알약) 조각**이 관찰됩니다.`
    },
    {
      exactKeywords: ['gly'],
      primaryKeywords: ['글리포세이트', 'glyphosate', '제초제', '농약', '거품'],
      keywords: ['분석', '프로토콜'],
      title: '글리포세이트(Glyphosate · GLY) 표준 분석 프로토콜',
      visualFlows: [
        {
          tag: '현장품 (GLY)',
          steps: [
            { icon: 'case1_liquid', label: '현장품' },
            { icon: 'simple_dilution', label: '단순 희석' },
            { icon: 'ptfe', label: '여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS', highlight: true }
          ]
        },
        {
          tag: '소변·혈액·위내용물 (GLY · 제단백+여과!)',
          warn: true,
          steps: [
            { icon: 'case2_blood', label: '소변·혈액·위' },
            { icon: 'deprotein', label: '제단백 침전', highlight: true },
            { icon: 'ptfe', label: '0.22μm 여과 필수!', highlight: true },
            { icon: 'lcms', label: 'LC-MS/MS', highlight: true }
          ]
        }
      ],
      body: `**글리포세이트(GLY)**는 수용성 극성 제초제 성분으로 전 검체에서 **LC-MS/MS + 여과 필수**입니다!
- **현장품**: 단순희석 + 여과 → **LC-MS/MS**
- **소변 · 혈액 · 위내용물**: **제단백 + 0.22 μm 여과** → **LC-MS/MS**
- 💡 **성상 관찰 단서**: 위내용물에 물을 부었을 때 계면활성제 반응으로 **다량의 거품**이 발생합니다.`
    },
    {
      exactKeywords: ['std', 'blk', 'nfis'],
      primaryKeywords: ['시퀀스', 'sequence', 'blank', '블랭크', '스탠다드', '코드', '배치', '성상', '감정서', '오타', '검수', '프로시저'],
      keywords: ['입력', '작성', '제출', '회수', '방법'],
      title: '의뢰 시퀀스 작성 · 물질 코드표 · NFIS 제출 안내',
      visualFlows: [
        {
          tag: '시퀀스 입력 순서 (Sample ID)',
          steps: [
            { icon: 'nfis', label: '1. Blank / BLK', highlight: true },
            { icon: 'vial', label: '2. STD-물질코드', highlight: true },
            { icon: 'vial', label: '3. 케이스번호(101)' },
            { icon: 'gcms', label: '동일 빌드 묶음' }
          ]
        },
        {
          tag: '8종 STD 물질 코드표',
          steps: [
            { icon: 'gcms', label: 'GC: NIC · MET' },
            { icon: 'lcms', label: 'LC: THC · ZOL · GLY' },
            { icon: 'ic', label: 'IC: K · CN · GLA' }
          ]
        },
        {
          tag: '분석 완료 후 제출 절차',
          steps: [
            { icon: 'gcms', label: '! 장비 결과 회수', highlight: true },
            { icon: 'nfis', label: 'NFIS 감정서 작성' },
            { icon: 'wrench', label: '오타 검수·제출', highlight: true }
          ]
        }
      ],
      body: `**본편 시퀀스 작성 및 NFIS 제출 절차**:
1) **동일 빌드 다건 묶음**: 물질이 달라도 추출법·보조공정·장비가 같으면 한 배치로 묶어 \`Blank\` 비용(시간)을 절감할 수 있습니다.
2) **시퀀스 Sample ID 필수 입력**:
   - \`Blank\` (또는 \`BLK\`) 1줄 필수
   - 포함된 모든 물질의 표준품 \`STD-<코드>\` 각각 1줄씩 입력 (예: \`STD-NIC\`, \`STD-MET\`, \`STD-THC\`, \`STD-ZOL\`, \`STD-GLY\`, \`STD-K\`, \`STD-CN\`, \`STD-GLA\`)
   - 의뢰 시료 번호 숫자만 입력 (예: \`CASE-101\` → \`101\`)
3) **회수 및 NFIS 검수**: 분석 완료 \`!\` 장비에서 결과를 회수한 뒤, PC **NFIS**에서 감정서 오타(사건번호·날짜·검체·물질·단위·판정)를 수정해 제출하세요.`
    },
    {
      exactKeywords: ['table', 'matrix', 'all'],
      primaryKeywords: ['일괄표', '전체표', '추출법표', '프로토콜표', '전체 프로토콜', '요약표', '한눈에', '일람표'],
      keywords: ['전체', '모든', '일괄', '표'],
      title: '약독물 8종 × 4종 검체 추출법·장비 일괄표 (32조합)',
      isMatrixTable: true,
      body: '8종 약독물 × 4종 검체(현장품·위내용물·소변·혈액) 표준 추출법 및 분석장비 일괄표입니다.'
    },
    {
      exactKeywords: ['고장', '수리', '메인터넌스', 'pump', 'source', 'liner', 'column'],
      primaryKeywords: [
        '고장', '수리', '메인터넌스', '진공', '감도', '피크', '펌프', '소스', '라이너', '컬럼', '엔지니어',
        '분무', '노즐', '배압', '인터페이스', '니들', '가드', '콘', '억제기', '서프레서', '기포', '디개서', '카트리지', '검출 셀'
      ],
      keywords: [],
      title: '분석 장비(GC-MS · LC-MS/MS · IC) 고장 유저 메인터넌스 매뉴얼',
      keepBodyInRush: true,
      visualFlows: [
        {
          tag: 'GC-MS 진공/감도/라이너/피크 (즉시 해결)',
          steps: [
            { icon: 'gcms', label: '진공→펌프' },
            { icon: 'wrench', label: '감도→소스', highlight: true },
            { icon: 'gcms', label: '간헐→라이너' },
            { icon: 'wrench', label: '피크→컬럼', highlight: true }
          ]
        },
        {
          tag: 'LC-MS/MS & IC 고장 조치 (즉시 해결)',
          steps: [
            { icon: 'lcms', label: '노즐→니들 / 진공→펌프' },
            { icon: 'wrench', label: '배압→가드 / 콘→클리닝', highlight: true },
            { icon: 'ic', label: '억제기→재생 / 기포→디개서' },
            { icon: 'wrench', label: '용리액→카트리지 / 셀→세척', highlight: true }
          ]
        }
      ],
      body: `장비 고장 시 알맞은 메인터넌스를 선택하면 **소모품비 500만 원으로 즉시 복구**됩니다:
- **GC-MS**: 진공→**펌프 교체** / 감도 저하→**소스 클리닝** / 간헐적 감도↓→**라이너 교체** / 피크 이상→**컬럼 교체**
- **LC-MS/MS**: 분무 노즐 막힘→**ESI 니들 세척** / 배압 급등→**가드 컬럼 교체** / 진공→**펌프 교체** / 인터페이스 오염→**콘 클리닝**
- **IC**: 억제기 효율↓→**서프레서 재생** / 기포 유입→**디개서 퍼지** / 용리액 농도→**카트리지 교체** / 검출 셀→**전도도 셀 세척**

💡 직접 수리가 어렵다면 **엔지니어 호출** 시 **실시간 60초 + 출장비 1,000만 원**으로 확실히 수리됩니다.`
    }
  ];

  const POISON_CODEX = [
    {
      id: 'nicotine',
      name: '니코틴 (Nicotine)',
      formula: 'C₁₀H₁₄N₂ (MW 162.23)',
      rt: '6.42 min',
      ions: 'm/z 84 (Base), 133, 162 (M+)',
      lethal: '혈중 치사 농도: > 2.0 mg/L',
      desc: '가지과 식물에 존재하는 휘발성 염기성 알칼로이드 독성 물질. 부교감신경절을 과도하게 자극한 뒤 마비시켜 호흡마비를 유발합니다. 열안정성과 휘발성이 있어 GC-MS 분석에 매우 적합합니다.'
    },
    {
      id: 'cotinine',
      name: '코티닌 (Cotinine)',
      formula: 'C₁₀H₁₂N₂O (MW 176.22)',
      rt: '7.85 min',
      ions: 'm/z 98 (Base), 118, 176 (M+)',
      lethal: '대사 지표 물질 (흡연자 감별 마커)',
      desc: '니코틴이 간 효소(CYP2A6)에 의해 산화되어 생성되는 1차 주요 대사산물입니다. 혈중 니코틴 대비 코티닌 비율을 비교하면 단순 흡연과 급성 독살을 과학적으로 감별할 수 있습니다.'
    },
    {
      id: 'matrix_noise',
      name: '생체 매트릭스 방해물 (지질·단백질)',
      formula: '복합 고분자 혼합물',
      rt: '전체 구간 광범위 간섭',
      ions: '다수 지방산/콜레스테롤 단편',
      lethal: '분석 트랩 (전처리 미흡 시 발생)',
      desc: '혈액이나 위 내용물에 단순 희석만 적용하거나 LC·IC 분석 시 필터 여과를 생략할 경우 컬럼과 검출기를 오염시켜 목표 물질의 피크를 가려버립니다. 생체 매트릭스에는 LLE 또는 SPE 추출이 필수입니다.'
    }
  ];

  const HONOR_RECORDS = [
    {
      id: 'honor_1',
      questFlag: 'quest1Done',
      type: '신문 1면 스크랩',
      headline: '[속보] 신설 지역 국과수, "니코틴 살인사건" 첫 정밀 감정 성공!',
      body: '개소 직후 장비조차 없던 신설 지역 국과수의 김동훈 감정관이 신속한 장비 구축과 단순 희석·GC-MS 분석으로 현장에서 수거된 고농도 니코틴 원액을 완벽히 규명해 경찰 수사에 결정적 돌파구를 마련했다.'
    },
    {
      id: 'honor_2',
      questFlag: 'quest2Done',
      type: '사건 특종 기사',
      headline: '[단독] 위 내용물서 고농도 니코틴 검출! 경구 음독 정황 포착!',
      body: '김동훈 감정관은 LLE(액상 분리 추출)로 복합 위 내용물의 방해 물질을 정교하게 걸러내 고농도 니코틴을 검출하며 피해자의 경구 음독 경로를 과학적으로 밝혀냈다.'
    },
    {
      id: 'honor_3',
      questFlag: 'quest3Done',
      type: '국과수 모범 표창장',
      headline: '🏆 표창장 — 약독물 감정관 김동훈',
      body: '위 감정관은 SPE(고상 추출) + 질소농축 정밀 기법을 통해 혈중 니코틴 치사 농도(4.8 mg/L)와 극미량 코티닌(0.18 mg/L)을 동시에 입증하여 흡연 알리바이를 무너뜨린 공로가 크므로 표창합니다.'
    }
  ];

  function queryGeminiAI(promptText) {
    const q = (promptText || '').toLowerCase().trim();
    if (!q) return AI_RESPONSES[0];

    const tokens = q.split(/[^a-z0-9가-힣+\-]+/).filter(Boolean);
    let best = null;
    let bestScore = 0;
    for (const entry of AI_RESPONSES) {
      let score = 0;
      for (const kw of entry.exactKeywords || []) {
        if (tokens.includes(kw.toLowerCase())) score += 10;
      }
      for (const kw of entry.primaryKeywords || []) {
        if (q.includes(kw.toLowerCase())) score += 5;
      }
      for (const kw of entry.keywords || []) {
        if (q.includes(kw.toLowerCase())) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
    return best || AI_RESPONSES[0];
  }

  const ICONS = {
    // 장비
    gcms: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="2" y="20" width="28" height="8" fill="#475569"/><rect x="3" y="8" width="12" height="14" fill="#e2e8f0"/><rect x="5" y="10" width="8" height="5" fill="#1e293b"/><rect x="6" y="17" width="4" height="2" fill="#22c55e"/><rect x="16" y="11" width="7" height="11" fill="#cbd5e1"/><rect x="18" y="13" width="3" height="5" fill="#38bdf8"/><rect x="22" y="4" width="8" height="8" fill="#0f172a"/><rect x="23" y="5" width="6" height="5" fill="#10b981"/><rect x="25" y="12" width="2" height="8" fill="#64748b"/></svg>`,
    centrifuge: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="5" y="12" width="22" height="15" rx="2" fill="#e2e8f0"/><rect x="7" y="7" width="18" height="6" fill="#3b82f6"/><rect x="9" y="15" width="14" height="8" fill="#1e293b"/><rect x="11" y="17" width="4" height="3" fill="#38bdf8"/><rect x="17" y="17" width="4" height="3" fill="#4ade80"/><rect x="13" y="5" width="6" height="2" fill="#93c5fd"/></svg>`,
    nitrogen_evap: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="5" y="23" width="22" height="5" fill="#475569"/><rect x="7" y="5" width="18" height="5" fill="#cbd5e1"/><rect x="10" y="10" width="2" height="9" fill="#38bdf8"/><rect x="15" y="10" width="2" height="9" fill="#38bdf8"/><rect x="20" y="10" width="2" height="9" fill="#38bdf8"/><rect x="9" y="18" width="4" height="5" fill="#facc15"/><rect x="14" y="18" width="4" height="5" fill="#facc15"/><rect x="19" y="18" width="4" height="5" fill="#facc15"/><rect x="13" y="2" width="6" height="3" fill="#0284c7"/></svg>`,
    auto_spe: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="4" y="5" width="24" height="22" fill="#e2e8f0"/><rect x="6" y="7" width="20" height="5" fill="#9333ea"/><rect x="8" y="14" width="3" height="8" fill="#38bdf8"/><rect x="14" y="14" width="3" height="8" fill="#38bdf8"/><rect x="20" y="14" width="3" height="8" fill="#38bdf8"/><rect x="7" y="23" width="18" height="2" fill="#475569"/><rect x="23" y="8" width="2" height="2" fill="#facc15"/></svg>`,
    // 시약·재료
    basic_reagent: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="6" width="6" height="3" fill="#1e293b"/><rect x="5" y="9" width="8" height="17" fill="#bae6fd"/><rect x="6" y="14" width="6" height="10" fill="#38bdf8"/><rect x="16" y="8" width="6" height="3" fill="#1e293b"/><rect x="15" y="11" width="8" height="15" fill="#bbf7d0"/><rect x="16" y="16" width="6" height="8" fill="#4ade80"/><rect x="7" y="11" width="4" height="2" fill="#fff"/></svg>`,
    basic_supply: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="5" width="3" height="18" fill="#e2e8f0"/><rect x="5" y="3" width="5" height="3" fill="#3b82f6"/><rect x="7" y="23" width="1" height="5" fill="#93c5fd"/><rect x="14" y="13" width="6" height="13" fill="#f8fafc"/><rect x="15" y="10" width="4" height="3" fill="#f59e0b"/><rect x="15" y="18" width="4" height="6" fill="#fde047"/><rect x="22" y="15" width="6" height="11" fill="#f8fafc"/><rect x="23" y="12" width="4" height="3" fill="#f59e0b"/></svg>`,
    adv_reagent: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="5" width="7" height="3" fill="#581c87"/><rect x="5" y="8" width="9" height="18" fill="#e9d5ff"/><rect x="6" y="14" width="7" height="10" fill="#a855f7"/><rect x="17" y="7" width="7" height="3" fill="#92400e"/><rect x="16" y="10" width="9" height="16" fill="#fef08a"/><rect x="17" y="15" width="7" height="9" fill="#f59e0b"/><rect x="8" y="10" width="3" height="3" fill="#fff"/></svg>`,
    adv_supply: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="6" width="6" height="14" fill="#f8fafc"/><rect x="7" y="13" width="4" height="4" fill="#c084fc"/><rect x="8" y="20" width="2" height="6" fill="#94a3b8"/><rect x="15" y="6" width="6" height="14" fill="#f8fafc"/><rect x="16" y="13" width="4" height="4" fill="#38bdf8"/><rect x="17" y="20" width="2" height="6" fill="#94a3b8"/><rect x="23" y="12" width="5" height="14" fill="#cbd5e1"/><rect x="24" y="17" width="3" height="7" fill="#a855f7"/></svg>`,
    // 시료
    case1_liquid: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="12" y="4" width="8" height="4" fill="#dc2626"/><rect x="10" y="8" width="12" height="18" fill="#e2e8f0"/><rect x="11" y="14" width="10" height="11" fill="#fde047"/><rect x="12" y="10" width="8" height="3" fill="#94a3b8"/></svg>`,
    case2_blood: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="4" fill="#7c3aed"/><rect x="12" y="8" width="8" height="18" fill="#fca5a5"/><rect x="12" y="13" width="8" height="13" fill="#dc2626"/><rect x="13" y="10" width="6" height="2" fill="#fff"/></svg>`,
    case3_gastric: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="9" y="5" width="14" height="4" fill="#475569"/><rect x="8" y="9" width="16" height="17" fill="#fef3c7"/><rect x="9" y="16" width="14" height="9" fill="#d97706"/><rect x="11" y="19" width="3" height="3" fill="#92400e"/><rect x="17" y="18" width="4" height="4" fill="#b45309"/></svg>`,
    // 추출법
    simple_dilution: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="4" width="3" height="14" fill="#38bdf8"/><rect x="7" y="18" width="1" height="4" fill="#7dd3fc"/><rect x="12" y="11" width="12" height="16" fill="#bae6fd"/><rect x="13" y="17" width="10" height="9" fill="#0ea5e9"/><rect x="15" y="7" width="6" height="4" fill="#94a3b8"/></svg>`,
    lle: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="3" fill="#64748b"/><rect x="10" y="7" width="12" height="19" fill="#e2e8f0"/><rect x="11" y="9" width="10" height="7" fill="#facc15"/><rect x="11" y="16" width="10" height="2" fill="#fff"/><rect x="11" y="18" width="10" height="7" fill="#ef4444"/></svg>`,
    spe: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="15" fill="#e2e8f0"/><rect x="12" y="11" width="8" height="5" fill="#a855f7"/><rect x="14" y="19" width="4" height="4" fill="#94a3b8"/><rect x="15" y="24" width="2" height="3" fill="#38bdf8"/><rect x="11" y="27" width="10" height="2" fill="#475569"/></svg>`,
    // 용매
    methanol: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="4" fill="#0284c7"/><rect x="9" y="8" width="14" height="18" fill="#e0f2fe"/><rect x="10" y="14" width="12" height="11" fill="#38bdf8"/><rect x="12" y="10" width="8" height="3" fill="#bae6fd"/></svg>`,
    ethyl_acetate: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="4" fill="#ca8a04"/><rect x="9" y="8" width="14" height="18" fill="#fef9c3"/><rect x="10" y="14" width="12" height="11" fill="#facc15"/><rect x="12" y="10" width="8" height="3" fill="#fef08a"/></svg>`,
    ammonia_methanol: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="4" fill="#7e22ce"/><rect x="9" y="8" width="14" height="18" fill="#f3e8ff"/><rect x="10" y="14" width="12" height="11" fill="#c084fc"/><rect x="12" y="10" width="8" height="3" fill="#e9d5ff"/></svg>`,
    water: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="15" y="5" width="2" height="4" fill="#60a5fa"/><rect x="13" y="9" width="6" height="4" fill="#60a5fa"/><rect x="11" y="13" width="10" height="10" fill="#3b82f6"/><rect x="13" y="23" width="6" height="3" fill="#2563eb"/><rect x="12" y="15" width="3" height="4" fill="#bfdbfe"/></svg>`,
    // 공정
    vortex: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="21" width="20" height="6" fill="#334155"/><rect x="11" y="7" width="10" height="14" fill="#bae6fd"/><rect x="12" y="12" width="8" height="8" fill="#38bdf8"/><rect x="6" y="10" width="3" height="2" fill="#facc15"/><rect x="23" y="10" width="3" height="2" fill="#facc15"/><rect x="7" y="14" width="2" height="2" fill="#facc15"/><rect x="23" y="14" width="2" height="2" fill="#facc15"/></svg>`,
    centrifuge_mix: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="4" y="13" width="13" height="13" fill="#e2e8f0"/><rect x="6" y="9" width="9" height="4" fill="#3b82f6"/><rect x="19" y="7" width="9" height="4" fill="#cbd5e1"/><rect x="21" y="11" width="2" height="8" fill="#38bdf8"/><rect x="24" y="11" width="2" height="8" fill="#38bdf8"/><rect x="20" y="19" width="7" height="7" fill="#facc15"/></svg>`,
    elution: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="12" y="4" width="8" height="12" fill="#e2e8f0"/><rect x="13" y="9" width="6" height="4" fill="#a855f7"/><rect x="15" y="16" width="2" height="4" fill="#c084fc"/><rect x="11" y="21" width="10" height="7" fill="#38bdf8"/><rect x="6" y="9" width="4" height="2" fill="#4ade80"/></svg>`,
    // 여과
    ptfe: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="14" y="3" width="4" height="9" fill="#cbd5e1"/><rect x="9" y="12" width="14" height="6" fill="#4ade80"/><rect x="11" y="14" width="10" height="2" fill="#dcfce7"/><rect x="14" y="18" width="4" height="5" fill="#94a3b8"/><rect x="15" y="23" width="2" height="5" fill="#38bdf8"/></svg>`,
    spe_cartridge: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="10" y="4" width="12" height="12" fill="#f8fafc"/><rect x="11" y="9" width="10" height="4" fill="#c084fc"/><rect x="13" y="16" width="6" height="4" fill="#94a3b8"/><rect x="12" y="21" width="8" height="7" fill="#e0f2fe"/><rect x="13" y="23" width="6" height="4" fill="#38bdf8"/></svg>`,
    none: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="6" width="20" height="20" fill="#7f1d1d"/><rect x="9" y="9" width="3" height="3" fill="#f87171"/><rect x="20" y="9" width="3" height="3" fill="#f87171"/><rect x="12" y="12" width="3" height="3" fill="#f87171"/><rect x="17" y="12" width="3" height="3" fill="#f87171"/><rect x="14" y="15" width="4" height="3" fill="#fca5a5"/><rect x="12" y="18" width="3" height="3" fill="#f87171"/><rect x="17" y="18" width="3" height="3" fill="#f87171"/><rect x="9" y="21" width="3" height="3" fill="#f87171"/><rect x="20" y="21" width="3" height="3" fill="#f87171"/></svg>`,
    // 공통 바이알
    vial: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="4" fill="#3b82f6"/><rect x="10" y="8" width="12" height="18" fill="#e2e8f0"/><rect x="11" y="15" width="10" height="10" fill="#4ade80"/><rect x="12" y="10" width="8" height="3" fill="#fff"/></svg>`,
    // 본편 신규 장비 & 설비
    lcms: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="2" y="21" width="28" height="7" fill="#334155"/><rect x="3" y="8" width="10" height="14" fill="#cbd5e1"/><rect x="5" y="4" width="3" height="4" fill="#38bdf8"/><rect x="9" y="4" width="3" height="4" fill="#facc15"/><rect x="5" y="11" width="6" height="4" fill="#0f172a"/><rect x="14" y="9" width="10" height="13" fill="#e2e8f0"/><rect x="16" y="12" width="6" height="5" fill="#6366f1"/><rect x="25" y="6" width="5" height="15" fill="#0f172a"/><rect x="26" y="8" width="3" height="6" fill="#22c55e"/></svg>`,
    ic: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="3" y="22" width="26" height="6" fill="#475569"/><rect x="5" y="9" width="14" height="14" fill="#e0f2fe"/><rect x="7" y="4" width="4" height="5" fill="#0ea5e9"/><rect x="12" y="4" width="4" height="5" fill="#38bdf8"/><rect x="7" y="12" width="10" height="5" fill="#0f172a"/><rect x="9" y="14" width="6" height="2" fill="#22d3ee"/><rect x="20" y="11" width="7" height="12" fill="#cbd5e1"/><rect x="22" y="13" width="3" height="5" fill="#4ade80"/></svg>`,
    room_lab2: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="3" y="6" width="26" height="20" fill="#1e293b"/><rect x="5" y="8" width="22" height="16" fill="#334155"/><rect x="7" y="11" width="7" height="10" fill="#38bdf8"/><rect x="18" y="11" width="7" height="10" fill="#4ade80"/><rect x="14" y="14" width="4" height="4" fill="#facc15"/></svg>`,
    room_utility: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="3" y="6" width="26" height="20" fill="#334155"/><rect x="5" y="8" width="10" height="16" fill="#f59e0b"/><rect x="17" y="8" width="10" height="16" fill="#60a5fa"/><rect x="8" y="12" width="4" height="8" fill="#fef08a"/><rect x="20" y="12" width="4" height="8" fill="#dbeafe"/></svg>`,
    power_panel: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="6" y="4" width="20" height="24" fill="#475569"/><rect x="8" y="6" width="16" height="20" fill="#94a3b8"/><rect x="15" y="9" width="4" height="6" fill="#facc15"/><rect x="13" y="14" width="5" height="6" fill="#f59e0b"/><rect x="10" y="22" width="4" height="2" fill="#22c55e"/><rect x="18" y="22" width="4" height="2" fill="#ef4444"/></svg>`,
    power_ups: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="5" y="5" width="22" height="22" fill="#1e293b"/><rect x="7" y="7" width="18" height="7" fill="#334155"/><rect x="9" y="9" width="6" height="3" fill="#4ade80"/><rect x="17" y="9" width="6" height="3" fill="#38bdf8"/><rect x="14" y="16" width="5" height="6" fill="#facc15"/></svg>`,
    power_transformer: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="4" y="10" width="24" height="18" fill="#475569"/><rect x="7" y="5" width="4" height="5" fill="#facc15"/><rect x="14" y="5" width="4" height="5" fill="#facc15"/><rect x="21" y="5" width="4" height="5" fill="#facc15"/><rect x="8" y="14" width="16" height="10" fill="#1e293b"/><rect x="14" y="16" width="4" height="6" fill="#f59e0b"/></svg>`,
    fridge_mid: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="8" y="3" width="16" height="26" fill="#e2e8f0"/><rect x="9" y="4" width="14" height="11" fill="#f8fafc"/><rect x="9" y="17" width="14" height="11" fill="#cbd5e1"/><rect x="20" y="8" width="2" height="4" fill="#38bdf8"/><rect x="20" y="20" width="2" height="4" fill="#38bdf8"/></svg>`,
    fridge_walkin: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="3" y="4" width="26" height="24" fill="#cbd5e1"/><rect x="5" y="6" width="22" height="20" fill="#94a3b8"/><rect x="10" y="8" width="12" height="18" fill="#e0f2fe"/><rect x="19" y="15" width="2" height="4" fill="#0284c7"/><rect x="7" y="6" width="4" height="2" fill="#38bdf8"/></svg>`,
    nfis: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="4" y="4" width="24" height="24" fill="#1e3a8a"/><rect x="7" y="7" width="18" height="18" fill="#f8fafc"/><rect x="9" y="10" width="10" height="2" fill="#2563eb"/><rect x="9" y="14" width="14" height="2" fill="#64748b"/><rect x="9" y="18" width="11" height="2" fill="#64748b"/><rect x="19" y="19" width="4" height="4" fill="#22c55e"/></svg>`,
    urine: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="10" y="4" width="12" height="4" fill="#f59e0b"/><rect x="9" y="8" width="14" height="18" fill="#fef9c3"/><rect x="10" y="13" width="12" height="12" fill="#facc15"/><rect x="11" y="10" width="10" height="2" fill="#fff"/></svg>`,
    deprotein: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="11" y="4" width="10" height="3" fill="#64748b"/><rect x="10" y="7" width="12" height="18" fill="#e2e8f0"/><rect x="11" y="9" width="10" height="9" fill="#38bdf8"/><rect x="11" y="18" width="10" height="6" fill="#f8fafc"/><rect x="12" y="21" width="8" height="3" fill="#cbd5e1"/></svg>`,
    wrench: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="18" y="5" width="8" height="8" fill="#cbd5e1"/><rect x="21" y="5" width="3" height="4" fill="#1e293b"/><rect x="14" y="11" width="6" height="6" fill="#94a3b8"/><rect x="10" y="15" width="6" height="6" fill="#cbd5e1"/><rect x="6" y="19" width="6" height="7" fill="#64748b"/></svg>`,
    workbench_add: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="3" y="14" width="26" height="12" fill="#475569"/><rect x="5" y="16" width="22" height="6" fill="#94a3b8"/><rect x="7" y="9" width="5" height="8" fill="#38bdf8"/><rect x="14" y="10" width="5" height="7" fill="#4ade80"/><rect x="20" y="5" width="8" height="8" fill="#15803d"/><rect x="23" y="6" width="2" height="6" fill="#fff"/><rect x="21" y="8" width="6" height="2" fill="#fff"/></svg>`
  };

  function getIconSVG(key) {
    return ICONS[key] || ICONS.vial;
  }

  window.NFS.data = {
    INITIAL_BUDGET,
    PLAYER_NICKNAME_KEY,
    DEFAULT_ANALYST_NAME,
    getAnalystName,
    setAnalystNameLocal,
    applyAnalystName,
    ANALYST_TITLES,
    getReliabilityTitle,
    getUnlockedTitleIds,
    unlockTitlesForReliability,
    getHighestUnlockedTitle,
    formatKRW,
    EQUIPMENT,
    ANALYZER_TYPES,
    FACILITIES,
    REAGENTS,
    EXTRACTION_METHODS,
    SAMPLES,
    RUSH_SAMPLES,
    RUSH_SUBSTANCES,
    getProtocol,
    GCMS_FAULTS,
    MACHINE_FAULTS,
    getMachineFaultCatalog,
    RECIPE_OPTIONS,
    QUESTS,
    POISON_CODEX,
    HONOR_RECORDS,
    getIconSVG,
    queryGeminiAI
  };
})();
