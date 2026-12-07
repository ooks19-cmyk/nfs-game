(function () {
  window.NFS = window.NFS || {};

  // =========================================================================
  // 국과수 타이쿤 난이도 설정 파일 (이 파일의 숫자만 수정해 난이도를 조절하세요)
  // =========================================================================
  window.NFS.difficulty = {
    // 1. 초기 예산 (원 단위)
    budget: {
      tutorialInitial: 5000000000, // 튜토리얼 시작 예산 (기본 50억 원)
      rushQuickStart: 4500000000   // 본편 러시 바로 시작 예산 (기본 45억 원)
    },

    // 2. 의뢰 스폰 간격 및 동시 의뢰 상한
    spawn: {
      initialSpawnCooldownSec: 3,    // 기본 대기 타이머 초기값 (초)
      firstSpawnCooldownSec: 40,     // 러시 시작 후 2번째 의뢰 등장까지 대기 (초)
      baseIntervalSec: 55,           // 초반 기본 스폰 간격 (초)
      minIntervalSec: 10,            // 후반 최소 스폰 간격 하한선 (초)
      speedupStepSec: 90,            // 몇 초 경과마다 스폰 간격을 단축할지 (초)
      speedupDropSec: 3,             // 단축 주기마다 줄어드는 스폰 간격 (초)
      maxActiveCases: 99,            // 미완료 의뢰 동시 최대 상한 (건)
      midTierUnlockElapsedSec: 180,  // 중반(위내용물) 해금 경과 시간 (초)
      midTierUnlockCompleted: 3,     // 중반 해금 누적 완료 건수 (건)
      fullPoolUnlockElapsedSec: 300, // 32조합 전체 해금 경과 시간 (초)
      urgentStartElapsedSec: 240,    // 긴급 의뢰 등장 시작 경과 시간 (초)
      urgentChance: 0.15,            // 긴급 의뢰 등장 확률 (0.0 ~ 1.0)
      urgentDeadlineMultiplier: 0.75,// 긴급 의뢰 마감시간 배율
      urgentRewardMultiplier: 2      // 긴급 의뢰 보상 배율
    },

    // 3. 검체 난이도별 기본 마감 시간 (초)
    deadlines: {
      difficulty1Sec: 240, // 난이도 1: 현장품 (기본 4분)
      difficulty2Sec: 300, // 난이도 2: 위내용물 · 소변 (기본 5분)
      difficulty3Sec: 360  // 난이도 3: 혈액 (기본 6분)
    },

    // 4. 신뢰도 및 게임오버 기준
    reliability: {
      initial: 90.0,           // 시작 신뢰도 (%)
      max: 100.0,              // 최대 신뢰도 (%)
      gameOverThreshold: 80.0  // 이 수치 이하(<=) 도달 시 게임오버 (%)
    },

    // 5. 초기 인프라 한도 및 냉장고 포화 페널티
    infra: {
      initialPowerMax: 6,           // 초기 최대 전력 (kW)
      initialFridgeMax: 12,         // 초기 냉장고 보관 한도 (건)
      fridgePenaltyIntervalSec: 10, // 냉장고 포화 감점 주기 (초)
      fridgePenaltyDelta: -0.5      // 냉장고 포화 1회 감점 (%)
    },

    // 6. 하단 추출법 가이드 노출 한도
    protocolHintLimit: 10, // 처음 N건(CASE-101 ~ CASE-110)만 하단 추출법 노출

    // 7. 감정서 제출 평가(신뢰도 변동 · 보상 배율)
    scoring: {
      earlyThresholdRatio: 0.4,   // 남은 시간 비율 >= 40% 시 조기 처리
      earlyRelDelta: 1.0,         // 일반 조기 처리 신뢰도 변동 (%)
      earlyUrgentRelDelta: 2.0,   // 긴급 조기 처리 신뢰도 변동 (%)
      earlyRewardMultiplier: 1.3, // 조기 처리 보상 배율
      onTimeRelDelta: 0.5,        // 정시 처리 신뢰도 변동 (%)
      overdueRelDelta: -1.5,      // 납기 초과 지연 제출 신뢰도 변동 (%)
      overdueRewardMultiplier: 0.5,// 지연 제출 보상 배율
      typoRelDeltaPerItem: -4.0,  // 감정서 미수정 오타 1건당 신뢰도 감점 (%)
      typoRewardMultiplier: 0.5,  // 오타 미수정 시 보상 배율
      wrongBuildRelDelta: -6.0,   // 추출/장비 빌드 오판 또는 LC-MS 미여과 감점 (%)
      missingQcRelDelta: -2.5     // 시퀀스 QC 누락 강행 추가 감점 (%)
    },

    // 8. 감정서 오타 검수 및 전처리 타이밍 미니게임
    proofread: {
      typoCount: 2 // 감정서 초안 오타 출제 건수 (0 ~ 7)
    },
    prepTiming: {
      greenStartPct: 38,        // 녹색 성공 구간 시작 (%)
      greenEndPct: 62,          // 녹색 성공 구간 끝 (%)
      cursorSpeedPerTick: 3.1,  // 커서 이동 속도 (24ms당 %)
      autoSpeSec: 30,           // Auto-SPE 고정 소요 시간 (초)
      perfectPurity: 98,        // 녹색 성공 시 회수율 (%)
      failPurity: 78,           // 녹색 실패 시 회수율 (%)
      lowPurityThreshold: 85,   // 이 수치 미만(<) 시 저회수율 페널티 적용 (%)
      lowPurityRewardMult: 0.75,// 저회수율 시 보상 배율
      lowPurityRelDelta: -0.5   // 저회수율 시 신뢰도 변동 (%)
    },

    // 9. 장비 고장 및 메인터넌스
    faults: {
      enabled: true,              // 장비 고장 이벤트 활성화 여부
      gracePeriodSec: 180,        // 시작 후 고장 면제 보호 시간 (초)
      chancePerRun: 0.14,         // 분석 가동당 기본 고장 확률 (0.0 ~ 1.0)
      lowPurityBonusChance: 0.15, // 저회수율(<85%) 시료 가동 시 추가 고장 확률
      noFilterBonusChance: 0.25,  // LC-MS/MS 미여과 시료 가동 시 추가 고장 확률
      maxConcurrent: 2,           // 동시 고장/수리 최대 장비 수 (대)
      cooldownSec: 90,            // 수리 완료 후 동일 장비 재고장 면제 시간 (초)
      directFixCost: 5000000,     // 직접 메인터넌스 소모품비 (500만 원)
      wrongFixPenaltySec: 5,      // 오조치 시 재시도 대기 시간 (초)
      engineerCallCost: 10000000, // 엔지니어 호출 출장비 (1,000만 원)
      engineerRepairSec: 60       // 엔지니어 호출 수리 시간 (초)
    }
  };
})();
