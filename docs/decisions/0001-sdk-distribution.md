# 0001. miniapp SDK와 SDS는 공개 npm package로 배포

- 문제: miniapp마다 design system과 bridge 계약을 복사, 사본을 검사하는 것 없음
- 결정: 이 저장소가 공유 코드를 build한 공개 npm package로 배포, 버전과 출하는 로컬 Changesets

| ID | 결정 |
| --- | --- |
| D1 | 공유 코드는 이 저장소의 npm package |
| D2 | package는 build한 ESM과 declaration으로 출하 |
| D3 | 공개 npm, install에 credential 없음 |
| D4 | 버전과 출하는 로컬 Changesets |
| D5 | page와 app의 계약은 wire protocol, module 아님 |

## 결정

### D1. 공유 코드는 이 저장소의 npm package

- 결정: 이 저장소 하나가 `@skkuverse/*` package 배포
  - `@skkuverse/tokens`: design token, browser용 `css.ts`
  - `@skkuverse/ui`: SKKU Design System의 web port
  - `@skkuverse/miniapp`: bridge protocol, SDK, React binding
  - CLI와 contract runner는 ADR 0003, ADR 0004
- 결정: bridge protocol의 원본은 `@skkuverse/miniapp`의 `./protocol`
  - DOM, React, 의존성 없음
  - skkuverse-app은 npm에서 import, 사본 없음
- 근거: miniapp 6개 시점 `types.ts` 사본 3개가 `appUrl` 누락, bridge helper는 4가지 subset
- 감수: fix는 miniapp이 의존성을 올리고 재배포해야 도달
  - 모든 miniapp은 owner가 재빌드
- 기각: GitHub Packages
  - 공개 package도 install에 token 필요, Pages project마다 secret
- 기각: tag에 고정한 git 의존성
  - pnpm이 install마다 build, lockfile이 artifact 대신 commit 고정
  - private 저장소는 token 필요
- 기각: 사본 유지, miniapp을 contracts manifest에 등록
  - `types.ts` drift만 잡고 helper drift는 못 잡음
  - 저장소마다 design system 사본 유지

### D2. package는 build한 ESM과 declaration으로 출하

- 결정: 각 package는 tsup이 build한 ESM과 `.d.ts` 출하, raw TypeScript 없음
- 근거: `skipLibCheck`는 `.d.ts`만 건너뜀, raw `.ts`는 consumer마다의 compiler flag로 type check

### D3. 공개 npm, install에 credential 없음

- 결정: 공개 package는 모두 public access
  - Cloudflare Pages가 token 없이 install
- 근거: 모든 코드가 browser에 도달, 비밀 없음

### D4. 버전과 출하는 로컬 Changesets

- 결정: 사용자에게 보이는 변경마다 changeset 하나
- 결정: maintainer가 `main`에서 자른 `chore/version-packages`에서 `pnpm changeset version`
  - 그 branch를 Version Packages PR로 `main`에 merge
- 결정: maintainer가 `main`에서 로컬 publish script 실행
  - npm에 없는 version만 의존성 순서로 publish
  - pnpm이 pack하며 `workspace:` 범위를 실제 version으로 변환
  - npm web 2FA login 필요, agent는 publish 불가
- 결정: version이나 publish를 하는 workflow 없음
- 근거: npm trusted publishing이 이 저장소의 OIDC token 거부 (npm/cli#9969)
- 감수: release마다 사람이 package당 browser 2FA 확인
- 기각: workflow가 Version Packages PR 생성
  - workflow `GITHUB_TOKEN`이 연 PR은 check를 시작하지 않음, `main` required check 불충족

### D5. page와 app의 계약은 wire protocol, module 아님

- 결정: miniapp은 `@skkuverse/miniapp`을 npm에서 받아 bundle
- 결정: page와 app 사이 계약은 wire protocol과 host가 주입하는 capability 상태
  - app은 page에 SDK module을 주입하지 않음
  - skkuverse-app ADR 0006 D3의 hosted script를 이 범위로 좁힘
- 감수: miniapp마다 SDK version이 다를 수 있음
  - 각 miniapp `package.json`에 version으로 보임
