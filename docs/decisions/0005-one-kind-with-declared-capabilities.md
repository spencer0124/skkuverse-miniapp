# 0005. miniapp은 한 종류, capability는 manifest에 선언

- 문제: game과 miniapp이 folder, host, grant 목록, runner를 따로 가져 backend와 보상을 두 번 설계
- 결정: package는 한 종류, manifest가 presentation·capability·backend 선언, host는 선언한 capability만 grant

| ID | 결정 |
| --- | --- |
| D1 | page가 보상형 광고 제안을 그림 |
| D2 | 모든 package는 `apps/<id>` 아래 |
| D3 | SDK는 domain별 namespace, `isSupported()`는 지금 호출 가능 |
| D4 | host는 registry의 manifest 사본만 신뢰 |
| D5 | envelope은 모양 유지, `cancel`과 `ack` 추가 |
| D6 | capability는 이름 붙은 세 상태 중 하나 |
| D7 | host가 처리 못 하는 호출은 page에서 reject |
| D8 | method registry 하나가 모든 method 정의 |
| D9 | manifest schema는 별도 entry의 zod 4, parse는 strict |
| D10 | backend는 네 종류 중 하나 |
| D11 | Chromium runner 하나가 두 presentation 판정 |
| D12 | page는 자기 identity 없음 |
| D14 | page가 모든 화면을 그리고 host는 bar만 |

## 결정

### D1. page가 보상형 광고 제안을 그림

- 결정: `Ads.showRewarded({ placement })`는 모든 presentation에 같은 API
  - page가 제안 화면을 그리고 `placement` 지정
  - host가 광고 실행과 grant 결정
- 결정: 결과는 `{ granted: true, rewardId }` 또는 `{ granted: false, reason }`
  - `reason`: `dismissed`, `no_fill`, `rate_limited`, `unavailable`
  - 사용자가 광고를 일찍 닫으면 error 아닌 `dismissed`
- 결정: page는 `rewardId`를 `Backend.call`로 자기 callable에 전달
  - `rewardId`는 page에 불투명
  - `rewardId`는 1회용, 사용자·miniapp id·placement에 묶임
  - backend가 app의 grant 기록과 대조한 뒤 보상, 그 기록과 확인은 저장소 밖
- 결정: host event `game.revive` 없음
- 근거: Meta Instant Games도 광고 `showAsync()`가 resolve할 때만 보상

### D2. 모든 package는 `apps/<id>` 아래

- 결정: `games/` folder 없음, CLI는 presentation을 folder 아닌 manifest에서 읽음
  - folder 하나가 id 유일성 보장
- 결정: host suffix와 `ship`이 쓰는 header는 `presentation`과 `backend`에서 유도
- 결정: `./game`은 별도 entry 유지
  - `shell` page는 game 코드를 bundle하지 않음
- 근거: Apps in Toss web SDK 3.x도 한 platform에서 type 필드로 app 종류 구분

### D3. SDK는 domain별 namespace, `isSupported()`는 지금 호출 가능

- 결정: SDK는 domain마다 namespace 하나
  - `App`, `Haptic`, `Link`, `CampusMap`, `Miniapp`, `Share`, `Analytics`, `Shell`, `Viewport`, `Backend`, `Ads`, `Leaderboard`
  - 호출 하나가 wire method 하나 (`Haptic.impact()` → `haptic.impact`)
- 결정: domain마다 `isSupported()`, 그 method 호출이 지금 SDK gate를 통과하면 true
  - `App.ready()` resolve 전에는 false
  - 그 뒤 host가 capability를 `granted`로 보고하면 true
- 결정: handshake 없이 답하는 예외 둘
  - `App.isSupported()`: host object가 있으면 true
  - `Viewport.isSupported()`: app 안이면 true
- 근거: wire 이름 `<namespace>.<verb>`를 그대로 따라 호출에서 method와 capability로 바로 이동
- 근거: Microsoft Teams JavaScript client library도 capability마다 `isSupported()`

### D4. host는 registry의 manifest 사본만 신뢰

- 결정: manifest는 package의 `skkuverse.json`, 작성자가 기록
- 결정: host는 registry가 보유한 사본으로만 capability grant
  - page bundle은 자기에게 capability를 줄 수 없음
- 결정: registry 사본의 `capabilities`와 `backend`(`functions`, `origins` 포함)는 page 배포가 못 바꾸는 출처에서
  - page origin에서 받은 manifest는 이 두 필드 공급 금지
  - manifest가 registry에 닿는 경로는 저장소 밖
- 근거: Chrome extension Manifest V3도 packaged manifest의 `permissions`만 browser가 강제
- 기각: kind 두 개 유지
  - backend와 보상형 광고가 두 kind에 모두 필요, 설계 두 번
  - 이 결정이 "game은 miniapp grant를 갖지 않음"을 더 좁게 충족
- 기각: 공유 origin map에 kind flag
  - skkuverse-app ADR 0021이 기각, map consumer 하나의 누락이 game에 모든 miniapp grant
  - miniapp별 grant에서는 누락이 grant 추가 대신 grant 제거

### D5. envelope은 모양 유지, `cancel`과 `ack` 추가

- 결정: message는 notification, request, response, event 유지 (ADR 0002 D1)
- 결정: page는 더 필요 없는 request에 `{ cancel: { id } }` 전송
  - `Backend.call`은 `AbortSignal`을 받고 wire로 취소 전달
  - app은 취소된 request에 응답 없음, 시작 전이면 시작하지 않음
  - 이미 시작한 작업은 되돌리지 않음
- 결정: app은 받아들인 request에 response 전 `{ ack: { id } }`
  - 받아들임: message parse 성공, method grant, params guard 통과
  - 거부한 request는 ack 없이 error response
- 결정: page는 두 단계로 대기
  - 전송부터 `ACK_TIMEOUT_MS`(2000 ms) 안에 ack 없으면 `internal` reject, `cancel` 전송
  - ack 뒤 method의 `timeoutMs`, 넘으면 `timeout` reject, `cancel` 전송
  - `timeoutMs`가 null인 method(`ads.showRewarded`)는 ack 뒤 response나 `signal`까지 대기
  - response는 어느 단계에서든 request 종료
- 결정: host는 page load 전에 frozen `window.skkuverse` 주입
  - 즉시 읽는 상수: protocol version, presentation, capability map
- 근거: ack 없으면 유실된 `backend.call`이 timeout 75 s 내내 hang으로 보임
- 기각: Penpal이나 Comlink를 transport로 사용
  - 이 채널은 `ReactNativeWebView.postMessage`와 `injectJavaScript`, adapter 필요
  - 상대가 노출한 모든 함수 호출 허용, host는 message마다 선언된 method·guard·byte 한도 확인 필요
  - `./protocol`은 package를 import하지 않음

### D6. capability는 이름 붙은 세 상태 중 하나

- 결정: host가 `capabilities: Partial<Record<Capability, 'granted' | 'not_declared' | 'unsupported'>>` 주입
  - `granted`: registry 사본이 선언했고 host가 제공 가능
  - `not_declared`: manifest가 선언하지 않음
  - `unsupported`: 선언했지만 host가 제공 불가
  - 둘 다 해당하면 `not_declared`, 작성자가 manifest에서 고침
- 결정: map에 없는 key는 `unsupported`
  - capability가 생기기 전에 build된 host는 key를 생략
- 결정: SDK는 이 map만을 page가 할 수 있는 일의 근거로 사용
  - page는 version을 비교하지 않음
- 결정: capability 하나가 method 여러 개를 열 수 있음 (D8)
- 근거: boolean 하나로는 미선언과 미지원 구분 불가, D7의 error code 선택에 필요
- 기각: 선언 여부를 담은 두 번째 boolean map
  - 두 map이 서로 모순 가능 (선언 없이 granted)
- 기각: page 안의 host version 표
  - host release 이력이 필요, host가 실제 grant하는 것과 어긋남

### D7. host가 처리 못 하는 호출은 page에서 reject

- 결정: capability가 `granted`가 아닌 호출은 message 전송 전 typed `MiniappError`로 reject
  - code는 상태 이름 그대로, `not_declared` 또는 `unsupported`
  - `App.ready()` resolve 전 호출은 `not_ready`
  - 한도를 넘거나 guard가 거부한 params는 `invalid_params`
  - app 밖에서도 같은 gate, browser fallback 없음
- 결정: 호출은 `undefined`로 resolve하지 않음
- 결정: 예상된 결과는 error 아닌 결과값 (D1의 `dismissed`)
- 근거: no-op이나 fallback은 grant 누락을 동작 없는 button으로 숨김, reject는 test와 개발 중 실패
- 근거: Telegram Mini Apps `isAvailable()`, Teams `isSupported()`도 호출 전 지원 확인

### D8. method registry 하나가 모든 method 정의

- 결정: `./protocol`의 `METHODS` 하나
  - 항목: 이름, capability(또는 `every-page`), kind(notification·request), params guard, timeout, params byte 한도
- 결정: host는 registry로 grant, SDK는 registry로 호출 gate, `docs-gen`은 registry로 protocol 표 생성
- 결정: 일반 method와 겹치는 game 전용 method는 일반 method로 통합
  - `game.haptic`은 `haptic.impact`로, style union 하나
- 근거: method 하나의 사실이 한 곳, host·SDK·문서가 어긋나지 않음

### D9. manifest schema는 별도 entry의 zod 4, parse는 strict

- 결정: `@skkuverse/miniapp/manifest`가 zod 4로 manifest 정의
  - TypeScript type, parser, JSON Schema의 원본 하나
  - JSON Schema는 `@skkuverse/miniapp/schema/skkuverse.schema.json`으로 출하
  - JSON Schema가 낡으면 test 실패
- 결정: `./protocol`, `.`, `./game`, `./game/ui`, `./testing`은 package import 없음
  - zod는 `./manifest`만 import, entry 경계 test가 강제
- 결정: 모르는 key나 잘못된 값은 parse 실패
- 근거: manifest가 grant와 backend를 담아 오타는 출하 전 실패해야 함
- 기각: 잘못된 필드를 기본값으로 대체하는 관대한 manifest
  - 빠진 필드가 page의 권한이나 호출 대상을 소리 없이 변경
  - `ship`은 `check` 실패 package를 거부, strict parse면 깨진 manifest 배포 불가

### D10. backend는 네 종류 중 하나

- 결정: manifest `backend`는 `kind`가 다음 중 하나인 object
  - `none`
  - `firebase`: page가 이름 댈 수 있는 callable 목록 `functions`, host가 `Backend.call`로 대신 호출
  - `pages`: miniapp 자기 origin의 Pages Functions backend (B1)
  - `http`: miniapp 자기 backend의 `origins` (N4)
- 결정: `firebase` host는 registry 사본의 `functions`에 없는 이름을 callable 호출 전 `not_declared`로 거부
  - page는 Firebase SDK를 import하지 않고 credential 없음
- 결정: `functions`와 `origins`는 항목 1개 이상, 중복 없음
  - 함수 이름: `^[a-z][a-zA-Z0-9]{0,39}$`
  - origin: browser가 `Origin`에 보내는 소문자 `https` origin, DNS 이름, 선택 port, path 없음
- 결정: `capabilities`에 `backend`는 `kind`가 `firebase`일 때만
- 결정: host가 부르는 callable 이름은 `mini_<id>_<fn>`
  - `<id>`의 `-`는 `_`로
  - id에 `_` 없음, 함수 이름에 `_`·`-` 없음, 마지막 `_`가 둘을 구분, 대응은 단사
  - 이름 전체 63자 이하 (Cloud Functions 한도), `parseManifest`가 거부, `check`는 M1으로 보고
  - JSON Schema는 이 합을 표현 못 함
- 근거: game과 miniapp 모두 page에 token 없이 server 사용

### D11. Chromium runner 하나가 두 presentation 판정

- 결정: `@skkuverse/miniapp-contract`가 두 presentation을 Chromium에서 load (ADR 0004)
  - happy-dom harness 없음
  - game이 지키는 protocol rule은 번호 붙은 spec rule (P1, P2)
  - N6은 `checked` rule, game에 N1·N2와 같은 판정
- 근거: happy-dom은 production CSP가 막을 page를 실행, backend 있는 game의 요청은 N4 판정 필요
- 근거: runner 둘은 finding 형식, exit code, install이 둘

### D12. page는 자기 identity 없음

- 결정: page는 자기 backend에 자신을 증명하는 identity나 credential 없음
- 결정: `Backend.call`은 host가 page 대신 호출

### D14. page가 모든 화면을 그리고 host는 bar만

- 결정: page가 시작, 일시정지, 결과 화면 포함 모든 화면을 그림
  - 공유 UI component는 `./game/ui`
- 결정: host는 상단 bar와 닫기 button만
  - 그 밖은 page가 부르는 함수나 구독하는 event (광고, haptic, 공유, backend, leaderboard, back, visibility, safe area)
  - leaderboard는 host의 native 순위 화면
- 결정: `presentation`은 host bar만 선택
  - `shell`: 전체 bar
  - `game`: 닫기 button만 있는 투명 bar
- 결정: manifest에 `game` block 없음
  - 이름과 logo는 registry에, manifest 사본은 registry와 어긋남
- 결정: host overlay를 몰던 wire method 없음
  - `game.ready`, `game.start`, `game.phase`, `game.layout`, `game.over`
- 근거: Apps in Toss game도 더보기·닫기 button만 있는 bar, 시작·결과 화면은 game이 그림
- 기각: host가 그리는 game overlay 유지
  - 새 game 모양마다 app release나 OTA 필요
  - host가 그리는 화면에 보안 속성 없음, 점수 신뢰는 server 검증
