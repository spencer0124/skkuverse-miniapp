# 0003. spec checker와 contract runner는 spec 옆에

- 문제: 공개 spec의 `checked` rule이 private 저장소 skkuverse-mini의 checker를 가리킴
- 결정: spec, CLI, contract runner, scaffold template을 이 저장소에 두고 built JavaScript npm package로 출하

## 결정

### D1. spec, checker, test는 한 저장소

- 결정: `@skkuverse/miniapp-cli`가 `check`, `new`, `ship` 보유
  - `check`: spec의 file 기반 `checked` rule 구현
  - `new`: 동봉한 template으로 scaffold
- 결정: spec rule, 그 check, 그 test는 한 PR에서 변경
- 근거: private 저장소의 checker는 외부 독자에게 404, rule 하나가 PR 2개로 분리
- 감수: CLI는 SDK minor마다 release
  - CLI가 `@skkuverse/miniapp`에 `0.x` caret 의존, caret은 minor를 넘지 않음
- 감수: npm에 무관한 `miniapp-cli` 존재
  - scoped 이름 `npx @skkuverse/miniapp-cli`나 install 안의 `pnpm exec miniapp-cli`로 실행
- 기각: skkuverse-mini 전체를 이 저장소로 이동
  - 공개 의도 없던 product, 빌린 asset, history 공개
- 기각: private 저장소를 git submodule로 연결
  - GitHub가 submodule을 저장소 링크로 표시, private이면 404
- 기각: CLI는 private 저장소에 두고 링크
  - spec이 외부에서 못 여는 file을 계속 가리킴
- 기각: spec에 "Enforced by" 열
  - checker가 가진 값의 사본

### D2. browser contract runner는 CLI와 별도 package

- 결정: `@skkuverse/miniapp-contract`가 CLI subcommand 아닌 별도 package (ADR 0004)
- 근거: runner는 Playwright와 Chromium 필요, `check`만 쓰는 사용자에게 불필요
- 기각: CLI 하나에 runner를 subcommand로 포함
  - `check` 사용자 모두가 browser를 install

### D3. 모든 package는 built JavaScript로 출하

- 결정: CLI와 runner는 tsup이 build한 JavaScript 출하
  - CLI는 template 동봉
- 근거: Node 22.23.4·26.12.1이 `node_modules` 아래 `.ts`의 type stripping 거부 (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`)
