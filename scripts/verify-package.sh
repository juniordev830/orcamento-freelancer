#!/usr/bin/env bash
set -euo pipefail
# Only versioned sources and the explicit runtime files can enter the package.
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work"/{first,second,extracted,cache}
export npm_config_cache="$work/cache"
npm run build
name=$(npm pack --ignore-scripts --pack-destination "$work/first")
npm run build
npm pack --ignore-scripts --pack-destination "$work/second" >/dev/null
cmp "$work/first/$name" "$work/second/$name"
tar -xzf "$work/first/$name" -C "$work/extracted"
(
  cd "$work/extracted/package"
  # Consumer needs only Node.js; no installation or network access.
  test ! -d node_modules
  node --test test/cli.test.mjs
  node cli/proposal.mjs --check examples/proposta-exemplo.json
)
printf 'Verified identical local packages: %s\n' "$name"
sha256sum "$work/first/$name"
