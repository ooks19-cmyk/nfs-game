# 작업 진행 상황 (Progress)

## 작업 목표
- 게임오버 화면에 빌드 오판(`wrongBuild` / `lcmsNoFilter`) 발생 의뢰 목록(선택 빌드 vs 정답 프로토콜) 출력

## 현재 진행 상태
- [x] `js/minigames.js`: `buildBatch()`의 `summaryLabel`을 한글 추출법명(`PREP_LABEL_MAP`)으로 가독성 개선
- [x] `js/tycoon.js`: `injectBatchToMachine()`의 `c.batchMeta`에 `useFilter`, `useConc`, `summaryLabel` 함께 저장
- [x] `js/ui.js`: `openGameOverModal()`에 `❌ 빌드 오판 내역 (N건)` 섹션(케이스·검체·물질, `[빌드 오판]`/`[미여과 오판]`, 선택 빌드 vs 정답 프로토콜, 0건 시 완벽 안내) 추가
- [x] `index.html`: 캐시 버스터 `?v=20261244` 갱신
- [x] `node --check`, 5종 회귀 테스트 + `GAMEOVER_WRONG_BUILD_LIST_OK` 검증 완료

## 다음 단계
- 없음 (완료)
