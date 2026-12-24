# REVIEW-PREVIEW-03 — 로컬 작업실과 공유 검토본 연결

## 범위와 보존

- 사용자 승인: 현재 로컬 작업실을 같은 데이터로 공유 주소에 반영하고 이후 작업 브랜치 푸시로 자동 갱신한다.
- 주소: https://iotaseoul.cloud/idm-reviews/
- 사용자님 배포 저장소의 `codex/idm-ui-review`의 코드를 빌드해 공유 저장소 `public/idm-reviews/`를 갱신한다. 기존 루트 서비스 코드·운영 DB·원본 DB는 변경하지 않는다.
- 이름·이메일·사업명·금액은 사용자가 승인한 로컬 더미를 그대로 사용한다. 별도의 대체 사업을 만들지 않는다.
- 로컬 DB 파일은 Git에 포함되지 않으므로 로컬 자료 변경 작업을 커밋할 때 `node scripts/review/capture.mjs`로 공유 스냅샷을 함께 갱신한다. 일반 코드·디자인 변경은 푸시 시 자동 빌드된다.

## 커밋 담당과 푸시 담당 — 2026.11.16

- 에이전트: 코드 수정 → 최신 로컬 자료 캡처·차이 확인 → 공유 패키지 빌드·검사 → 코드와 자료를 함께 커밋. 별도 요청 없는 푸시/수동 배포 금지.
- 사용자: GitHub Desktop에서 `codex/idm-ui-review` 푸시만 실행.
- Feed 브라우저 개인 편집은 캡처가 자동 수집하지 않으므로 해당 기능 작업 시 seed와 별도 대조한다. 마지막 커밋 뒤의 미커밋 로컬 변경은 다음 커밋에 포함한다.
- 성공 기준: 같은 커밋의 화면 소스와 승인된 최신 자료가 패키지에 포함됨. 보존 기준: 운영/원본 DB·다른 사이트 코드·기존 검토 저장자료 유지. UI·금액 정책 변경 없음.

## 흐름

1. GitHub Desktop에서 `codex/idm-ui-review`를 푸시한다.
2. `Publish IDM review`가 커밋된 코드와 검토 스냅샷을 빌드·검사한다.
3. 공유 저장소의 `public/idm-reviews/`를 갱신한다. 기존 `public/idm-review/`에는 자동 이동 없는 빈 HTML만 남긴다.
4. GITHUB_TOKEN 커밋은 후속 push 작업을 자동 유발하지 않으므로, 기존 deploy.yml을 workflow_dispatch로 명시 실행하여 같은 주소에 배포한다. 푸시 직후가 아니라 두 작업이 성공한 뒤 새로고침하면 반영된다.
5. 자료 스냅샷 버전이 바뀌면 새 버전의 로컬 보관 영역을 사용한다. 이전 브라우저 검토자료는 삭제하지 않는다.

## 권한과 실패 처리

- 현재 자동 배포는 사용자님 배포 저장소의 일회성 GITHUB_TOKEN으로 같은 저장소 public/idm-reviews를 갱신한 뒤 기존 deploy.yml을 실행한다. 별도 개인 토큰이나 관용 매니저 저장소를 사용하지 않는다. 이전 PAT 연결 기록은 당시 이력이다.
- 빌드 실패·모듈 누락·지문 불일치·다른 경로 변경·푸시 충돌은 배포를 중단한다. 기존 게시본은 그대로 유지한다.
- 공유 URL은 기존과 같은 공개 검토 주소이며 인증을 새로 추가하지 않는다.

## 검증 상태

- 확인된 실패: 소스 저장소 푸시와 공유 저장소 배포가 연결되지 않음. 옛 정적 복사목록에 금융 모듈 4개 누락. 옛 고정 브라우저 저장키가 이전 데이터를 우선 사용.
- 정적 패키지 검사와 3사업 9단계 실제 브라우저 검사 통과: 최신 요약버튼·핵심지표·조달/투자자·권한/사진·Feed·격리 저장/새로고침. 운영 쓰기 및 외부 통신 0.
- 2026.11.16 연결 토큰 등록 완료(만료 2027.02.14). 자동 배포 성공: 소스 dc622e634021c90c9fe0facec1be203f6d976bcf → 공유 저장소 29179b7. 소스 Actions 43795618103 성공 및 실주소 review-version.json 커밋 일치 확인. 실제 Chrome 새로고침 후 3단계·요약표 버튼·현재 지표·투자자명/금액 확인. 공개 게시물은 revision23, seed 91d019790305c98aee0dd9a0a3c86bf07b0d1991468b07e0ede1bc12da1dff35. 루트 HTML 차이는 기존 Pages 재빌드의 JS/CSS 파일 해시이며 루트 소스 변경은 없음.

- 커밋 담당/푸시 담당 지시 반영 후 재검증: 로컬 재캡처 revision23·3사업·주소록754명, 기존 seed와 동일. `/private/tmp/idm-review-commit-check` 패키지37파일 검사 통과. 이번 작업은 지침 및 검수 기록 커밋까지만 수행하고 푸시하지 않음.


## REVIEW-PREVIEW-04 소유권 교정 — 2026.11.16

사용자 승인: 관용 매니저 원본의 복사본을 UX/UI 교정하고 사용자님 기존 GitHub 사이트에서 검토한다. 새 저장소를 사용하지 않는다. 로컬 커밋·더미 원자료·화면을 보존하고 origin을 IGIS-Realasset-Platform/IGIS-Fund-Production-DP로, 작업 브랜치를 codex/idm-ui-review로 교정했다. 관용 매니저 저장소는 upstream 참조 전용/푸시차단이다. 사용자님 저장소 main으로 소스 브랜치를 병합하지 않는다. main에는 자동 생성한 public/idm-reviews를 반영한다. 기존 주소 처리는 LOCAL-UI-410을 따른다.

에이전트는 커밋까지만, 최초 Publish branch 및 이후 Push origin은 사용자가 한다. 방금 만든 this8369/IDM-Development-Review는 빈 상태로 미사용이며 임의 삭제하지 않는다. 새 연결에서 최초 실제 자동 배포는 사용자 푸시 후 확인 대상이다. 이전 연결 성공을 새 연결의 완료로 주장하지 않는다.

## LOCAL-UI-408 검토본 공유 주소 변경 (이전 주소 연결은 LOCAL-UI-410에서 종료)

사용자가 기존 작업 브랜치를 푸시하면 검토본을 `https://iotaseoul.cloud/idm-reviews/`에 게시한다. 기존 검토본은 최초 이전 때 주소 연결용 HTML만 남기고, 하위 페이지와 프로젝트·Feed 링크의 쿼리 및 해시를 새 경로로 전달한다. 이후에는 새 폴더만 갱신한다. 같은 버전의 검토자료는 브라우저에서 이전 저장 키로 계속 조회한다. 루트·다른 서비스·운영 DB·Git 원격 및 브랜치는 그대로 유지한다. 게시 대상에 다른 서비스의 파일이 있으면 중단한다.

로컬 검증 기록 · 검토자료 73 · 74개 파일 패키지. origin/main의 기존 폴더 복사본과 격리 환경에서 최초 이전과 두 번째 게시를 재현했다. 실서버 푸시 및 Pages 배포는 미실행이다. 검수 파일 SHA-256은 다음과 같다.

- scripts/review/review-directories.mjs bd79b75d62e0468fb4a2ecced56d8eed103f79f65e5b1d9e691db8bbaf9cb29e
- scripts/review/publish.mjs 1811f8a6a956183743a1e5d0fc0f12b9495dee6a4f02e5aff5f8b5307932ade0
- scripts/review/review-client.js 8ebc0f8e7cc98ace22be2dfc5249e5f0961c050aa19dc0b4637d82cdb1ca1098
- tests/local-page-routes-browser.mjs 90f43b063b4c0793efec0cf42104546ea627761d28338d4a6fb835543c2f00f7
- tests/review-static-browser.mjs 11c7c882b361a96b857d7c7bd8eed500621b238da8dc9587c9b105209661e477
- dist/review/index.html 3d782ee9bd793a78fec899981b29b38f130ad124ea918c083b92ac0915addfcb

## LOCAL-UI-410 기존 검토 주소 자동 이동 종료

- LOCAL-UI-408의 이전 주소 연결을 종료한다. 기존 검토본 및 연결 HTML 모두 이전 경로에서 화면·링크·스크립트가 없는 빈 문서로 바꾼다. 하위 경로, 쿼리, 해시가 있어도 다른 화면으로 이동하지 않는다.
- 공유 사이트의 공통 404는 루트로 이동하므로 기존 페이지의 index.html만 빈 문서로 남긴다. 검토본 데이터와 실행 파일은 이전 경로에 남기지 않는다.
- 새 주소의 직접 진입, Feed, 저장 키, 공유 사이트 루트와 다른 서비스는 보존한다. 재게시에서 빈 문서를 다시 수정하지 않고, 미확인 파일이 있으면 덮어쓰기 전에 중단한다.

### LOCAL-UI-410 검수 기록

기존 자동 이동 검사에서 실패를 재현하고, main의 연결 HTML과 검사에 사용한 문서의 SHA-256 일치를 확인했다. Node 24로 리비전 73을 캡처하고 74개 파일을 검증했다. 배포용 저장자료 차이는 없다. 로컬 Chrome에서 기존 링크 5개가 이동 없이 빈 화면을 유지했고, 현재 30개 경로와 Feed·저장 복원 검사를 통과했다. 실제 푸시와 배포는 진행하지 않았다.

- scripts/review/review-directories.mjs 895153f4e489425eb3dc2a2aa5aaefe09a21e15051dee2f11eb57ac4139d1483
- tests/local-page-routes-browser.mjs 367fb585e1bf9a7c5d96cd3e45ca0be3c54be106566cf2a50ea09980df4eceff
- dist/review/index.html 3d782ee9bd793a78fec899981b29b38f130ad124ea918c083b92ac0915addfcb
