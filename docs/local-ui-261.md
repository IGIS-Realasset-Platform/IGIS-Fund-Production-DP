# LOCAL-UI-261 사업유형·현재단계 태그 구분

LOCAL-UI-261: 전체 프로젝트 목록 사업유형은 청회색·6px 모서리, 현재단계는 웜베이지·완전 둥근 태그로 구분. 태그 높이26px/글자13px/패딩·행높이·열폭·명칭·자료·필터/정렬은 유지. 신규 자유입력도 같은 역할별 표현 적용. 저장/취소/오류 경로 변경 없음.

기존 확인: 두 열 모두 radius8px이며 공사/오피스는 blue, 인허가/대형복합은 violet을 공유해 역할 구분 실패. 역할별 클래스를 추가하고 조회표에만 스타일 적용한다. 로컬 화면에서 3개 사업의 역할별 색상·모서리와 26px 높이 확인. 기존 정렬/지역필터 검사 통과. Node24 revision24 캡처·공유패키지 40파일 검증 통과. 브라우저 필터 조작 재검수는 생략; 기능 코드 변경 없음.

캡처 seedHash: `a1ef88d738ad4b8ad86de1355acb8aae6307e9ff7d6f44e724adfcfa7d0cd4ee`.

검증 소스 SHA-256:
- `scripts/local-preview/portfolio.js`: `ebdd42e9e250d25bfeaa425fa839f0e4203b55d194e9577e15e9c3ab275e4b3c`
- `scripts/local-preview/portfolio.css`: `73d489b8b4ccf4bb716cddee383c678d9a825d8033c5f36915cc7f75989c1ed1`
