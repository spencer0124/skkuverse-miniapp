#!/usr/bin/env bash
set -euo pipefail
export CI=true TZ=UTC LANG=C.UTF-8

self=${BASH_SOURCE[0]}
known_steps() { sed -n 's/^step \([^ ]*\) .*/\1/p' "$self" | tr '\n' ' '; }
skip=" "
while [ $# -gt 0 ]; do
  case "$1" in
    --skip)
      name=${2:-}
      case "$name" in "" | *[!a-z0-9-]*) echo "check-ci: --skip needs a step name: $(known_steps)" >&2; exit 2 ;; esac
      if ! grep -q "^step $name " "$self"; then
        echo "check-ci: no step named '$name' to skip; the steps are: $(known_steps)" >&2
        exit 2
      fi
      skip="$skip$name "
      shift 2
      ;;
    *)
      echo "check-ci: unknown argument '$1' (usage: check-ci.sh [--skip <step>]...)" >&2
      exit 2
      ;;
  esac
done

step() {
  local name=$1
  shift
  case "$skip" in *" $name "*) echo "check-ci: skipped $name (--skip $name)"; return 0 ;; esac
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::group::$name"; else echo "check-ci: $name"; fi
  "$@"
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::endgroup::"; fi
}

step install pnpm install --frozen-lockfile
step build pnpm build
step typecheck pnpm typecheck
step test pnpm test
step lint pnpm lint
step lint-md pnpm lint:md
step knip pnpm knip
step contracts python3 .github/contract-tools/exported/sync_contracts.py check --repo miniapp --root .
step adr python3 .github/contract-tools/exported/lint_adr.py --root .
