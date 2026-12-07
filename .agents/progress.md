# 작업 진행 상황 (Progress)

## 작업 목표
- 게임오버 모달(`openGameOverModal`)에 평균 시간당 처리건(`건/h`) 지표 계산 및 표시 추가

## 현재 진행 상태
- [x] `js/tycoon.js`: `getAverageCasesPerHour(state)` 추가 및 export
- [x] `js/ui.js`: `openGameOverModal` 통계 카드에 `📊 평균 시간당 처리건` 항목 표시
- [x] `docs/GAME_SPEC.md`, `index.html`: 명세서 2.2절 게임오버 리포트 항목 반영 및 캐시 버전 `?v=20261220` 갱신
- [x] `node --check` 및 Node `vm` 단위 어설션 검증 통과

## 다음 단계
- 없음 (완료, 브라우저 탭 `http://localhost:8765` 활성 유지)
