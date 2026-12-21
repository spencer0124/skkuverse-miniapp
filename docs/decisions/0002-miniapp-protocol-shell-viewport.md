# 0002. miniapp 전용 protocol, manifest의 shell, 주입한 viewport

- 문제: 0.1.0이 app의 v1 단방향 message 재사용, 응답·safe area·miniapp 소유 shell 없음
- 결정: miniapp 채널은 자기 request/response protocol, miniapp이 선언한 shell, app이 주입한 safe area

| ID | 결정 |
| --- | --- |
| D1 | 모든 message는 한 envelope |
| D2 | app이 page script 전에 host object 주입 |
| D3 | safe area는 주입한 두 층 |
| D4 | miniapp이 manifest에 shell 선언 |
| D5 | `MiniappRoot`가 일반 browser를 기본 차단 |

## 결정

### D1. 모든 message는 한 envelope

- 결정: page → app은 `window.ReactNativeWebView.postMessage`
  - notification `{ method, params }`
  - request `{ id, method, params }`
  - `{ cancel: { id } }` (ADR 0005 D5)
- 결정: app → page는 `window.skkuverse.receive`
  - `{ ack: { id } }` (ADR 0005 D5)
  - response `{ id, ok: true, result }` 또는 `{ id, ok: false, error }`
  - event `{ event, data }`
- 결정: method 이름은 `<namespace>.<verb>`
  - 새 method는 method registry 항목 하나, envelope 변경 없음 (ADR 0005 D8)
- 감수: v1 `web:*` message를 보내는 page는 mini-app shell에서 응답 없음
- 기각: v1 유지, v2 병행
  - 출시 전이라 보호할 page 없음, parser마다 두 번째 형식 비용

### D2. app이 page script 전에 host object 주입

- 결정: `hostBootstrapScript`가 page script 전에 frozen `window.skkuverse` 정의
  - 내용: `protocol`, `presentation`, `capabilities`, `getViewport`, `receive`
  - `origin`을 주면 그 origin의 top window에서만 설치
- 결정: script는 이 저장소가 build, app은 값만 공급
- 결정: `hostDeliverScript`가 전달마다 page origin 재확인
- 근거: `receive` 동작과 CSS 변수 이름을 한 곳이 소유, app과 page가 어긋나지 않음

### D3. safe area는 주입한 두 층

- 결정: viewport는 `safeArea`, `contentSafeArea`, `chrome`
  - `safeArea`: 기기가 가리는 영역 (status bar, notch, home indicator)
  - `contentSafeArea`: app header와 bar가 가리는 영역
  - `chrome`: app UI가 `glass`인지 `opaque`인지
- 결정: host가 CSS 변수 `--sv-safe-*`, `--sv-content-*`, 합 `--sv-inset-*` 설정
  - `<html>`의 `data-sv-chrome`에 `chrome`
  - `viewport.changed` event로 갱신
- 결정: app 밖에서 `MiniappRoot`가 safe 층은 `env(safe-area-inset-*)`, content 층은 0
- 기각: `env(safe-area-inset-*)`만 사용
  - Android WebView 138 이상에서 0
  - app 자신의 UI를 모름
  - iOS에서 scroll view inset과 중복

### D4. miniapp이 manifest에 shell 선언

- 결정: shell은 miniapp이 serve하는 `skkuverse.json`의 `shell` block
  - 필드: `bar`, `header`, `statusBar`, `background`
  - `presentation`이 `game`이면 `shell` block 없음 (ADR 0005 D14)
- 결정: skkuverse-server가 first-party miniapp의 manifest를 받아 `GET /miniapps/:id`에 병합
  - 순서: 기본값, registry 항목, manifest
  - registry가 identity 보유
  - page origin에서 받은 manifest는 `shell`만 공급 (ADR 0005 D4)
- 결정: `shell.set`이 session 중 표현 필드 변경
  - `bar`는 layout이라 manifest 전용
- 근거: miniapp의 frame 변경이 server release 없이 miniapp 저장소 한 줄
- 감수: manifest 변경은 server의 manifest cache와 registry 응답 cache만큼 늦게 도달
- 감수: server가 shell parser 사본 유지
- 기각: page가 runtime에만 shell 선언
  - app이 기본 frame을 먼저 그린 뒤 page script 실행 때 jump

### D5. `MiniappRoot`가 일반 browser를 기본 차단

- 결정: miniapp은 `MiniappRoot` 안에서 render
  - SDK hook은 `MiniappRoot` 밖에서 throw
- 결정: app 밖이면 "skkuverse app에서 열기" 화면
  - `browser="allow"`로 해제
- 감수: browser에서 열려도 안 되는 동작은 server 확인 필요
