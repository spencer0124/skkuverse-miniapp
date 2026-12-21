# 0004. miniapp contract는 실제 browser에서 실행

- 문제: `check`는 file만 읽어 page가 실행 중 하는 일을 다루는 rule을 판정 못 함
- 결정: `@skkuverse/miniapp-contract`가 built miniapp을 Playwright Chromium에 올려 runtime rule 판정

| ID | 결정 |
| --- | --- |
| D1 | runtime rule은 Chromium에서 판정 |
| D2 | rule은 page가 한 일로 판정 |
| D3 | config 필드는 흔적 없이 rule을 끄지 않음 |
| D4 | page는 runner 밖에 닿지 못함 |
| D5 | 판정할 수 없으면 exit 2 |

## 결정

### D1. runtime rule은 Chromium에서 판정

- 결정: `@skkuverse/miniapp-contract`가 exact version `playwright`의 headless Chromium 구동
  - 판정 rule: N1–N4, N6, P1, P2
  - 두 presentation 모두 실행 (ADR 0005 D11)
- 결정: 실행마다 `dist/`를 127.0.0.1에서 serve
  - `ship`이 쓰는 `_headers`·`_redirects`를 `@skkuverse/miniapp-cli/platform`에서 import, CSP 소유자 하나
- 결정: load마다 page script 전에 실제 `hostBootstrapScript` 주입
  - 모든 capability `granted`
  - 모든 post를 기록하는 `ReactNativeWebView`
- 결정: finding은 `check --json`과 같은 필드, rule을 정의한 spec heading 포함
- 결정: `miniapp-contract install`이 Chromium download, package test setup이 같은 명령 실행
- 근거: 2026-11-15 happy-dom 21.0.4가 `script-src 'self'` 아래 inline script 실행, `securitypolicyviolation` 없음
- 감수: browser download는 pnpm `minimumReleaseAge` 밖
  - `playwright` release만 지연, 그 release가 가리키는 browser build는 지연 없이 CDN에서
- 기각: happy-dom에서 runtime rule 실행
  - CSP 미적용, top-level navigation·popup·request interception 없음

### D2. rule은 page가 한 일로 판정

- 결정: N1은 도달한 same-origin route마다 link와 button을 DOM 순서로 click
  - `link.open` post 없는 다른 origin navigation이나 popup은 실패
- 결정: N2는 production bundle이 `.get`·`.getAll`·`.has`로 읽는 query key마다 load
  - 보이는 text, host message, 요청 주소가 plain load와 다르면 실패
- 결정: N3은 host 없이 route마다 load
  - `<html>`에 `data-sv-chrome`이 없으면 `<MiniappRoot>` 밖 render
  - route: 확장자 없는 path나 `.html` path
- 결정: N4는 모든 load의 다른 origin fetch, XHR, EventSource, WebSocket 기록
  - `VITE_*` 값이 이름 대지 않는 origin은 실패
  - cookie를 요구하는 요청은 실패
  - preflight가 필요한 요청은 preflight 전송, 응답이 `Authorization`을 명시해야 함
  - `Access-Control-Allow-Headers: *`는 `Authorization` 미포함
  - simple `GET`·`HEAD`는 production `Origin`으로 그대로 전송
  - simple `POST`는 쓰기라 미전송, `warn` 줄
- 감수: runner가 못 보는 위반은 통과
  - `<a href>`, `<button>`, `[role="button"]`, `<input>` button만 click, `<div onClick>` 제외
  - click으로 같은 자리에 생긴 control은 click하지 않음
  - 150 ms 동안 요청, message, DOM 변화가 없으면 settle, 그 뒤 timer 동작 놓침
  - route는 path 단위, hash route는 `/`
  - N2는 literal `.get`·`.getAll`·`.has` 호출만
  - beacon과 다른 origin image는 abort만, 판정 없음
  - browser 저장소의 `Cookie` header는 전송 전 차단이라 안 보임
- 기각: React 내부로 `<MiniappRoot>` 밖 route 탐지
  - component 이름이 production build에서 사라짐

### D3. config 필드는 흔적 없이 rule을 끄지 않음

- 결정: `operatorPaths`·`queryParams`는 `deploy.config.json` parser 하나(`@skkuverse/miniapp-cli/config`)가 검증
  - `check`, `ship`, runner가 공유
- 결정: `operatorPaths` 항목 규칙
  - `/`로 시작, segment 이름 포함, `*` 없음
  - browser가 보고하는 pathname 형식, `/a/../b`와 escape 안 한 비ASCII 문자 거부
  - 모든 route를 끄는 항목, 어느 route와도 맞지 않는 항목 거부
  - `/admin`은 `/admin`과 `/admin/` 아래만, `/admin.html` 제외
- 결정: 건너뛴 path와 key마다 `warn` 줄

### D4. page는 runner 밖에 닿지 못함

- 결정: 다른 origin navigation은 빈 204 응답, page는 제자리
- 결정: 다른 origin 요청은 abort
  - WebSocket은 `context.routeWebSocket`으로 연결 전 close
- 결정: load마다 browser context에 모든 연결을 거부하는 proxy
  - served origin만 bypass
  - Worker가 연 WebSocket을 잡음
  - 거부는 그 proxy의 load 탓, `warn` 줄만
- 결정: Chromium은 `--force-webrtc-ip-handling-policy=disable_non_proxied_udp`
  - WebRTC UDP는 proxy로만, 이 proxy는 UDP 없음
  - `RTCPeerConnection`은 `warn` 줄만
- 결정: runner 밖으로 나가는 요청은 N4 CORS 확인뿐
  - Node에서 `.env.production`이 이름 댄 backend의 정확한 production URL로
- 결정: 시계 고정, `Math.random` seed
  - N2가 query만 다른 두 load를 비교
- 근거: 2026-11-16 STUN·TURN packet 4개를 보내던 page가 flag 뒤 0개
- 감수: side effect 있는 `GET`은 실행마다 1회 실행
- 기각: backend 요청을 network로 허용
  - runner가 모든 button을 click, button이 backend에 쓸 수 있음

### D5. 판정할 수 없으면 exit 2

- 결정: 판정할 수 없는 package는 exit 2, 통과 아님
  - production CSP가 막는 page: CSP가 막은 것을 이름 댐
  - N4 backend에 닿지 못함
  - 유효한 manifest 없음, Chromium 없음, page load 실패
- 결정: rule 위반은 exit 1, 모두 지키면 exit 0
