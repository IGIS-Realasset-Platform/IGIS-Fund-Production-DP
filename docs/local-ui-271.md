# 인허가 상태필터 모서리 잘림 교정

LOCAL-UI-271: 전체 상태 버튼 왼쪽 위가 내부 패널의 28px 둥근 모서리와 overflow:hidden에 의해 잘리는 현상을 제거한다.
- 내부 목록 패널만 모서리 자르기를 제거한다. 바깥 흰 박스와 표 자체 라운딩, 텍스트 시작선, 필터 위아래 여백과 색은 유지한다.
- 필터 선택/빈 결과/전체 복귀와 날짜 편집 기능 및 모든 저장자료는 변경하지 않는다. CSS 변경이므로 저장·취소·오류 경로 추가 없음.
- 검수: 내부 패널 radius28px 확인 및 수정 전 화면 확보. 수정 후 실제 화면과 필터 복귀를 확인한다.

실제1440px 화면에서 내부 패널 모서리 제거·버튼 전체 외곽 노출·완료/전체 필터 복귀 확인. Node24 최신자료 revision26 캡처 동일, 공유40파일 검증 통과. 데이터 쓰기 및 푸시 없음.

## 소스 지문
- scripts/local-preview/permits.css: `6c7f6d77075dfcaca0ad1f63fb7913c278cd2599baa2124fdb0ee679a873e469`
- tests/local-permit-filter-clipping.cjs: `ddc056bddeb431cef7f5926f99b61270dad89819d8fd7339ca41fd8f7b50cbc4`
