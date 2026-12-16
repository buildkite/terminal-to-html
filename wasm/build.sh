#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p dist/wasm
work=$(mktemp -d "$PWD/dist/wasm/build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/package"
cp LICENSE wasm/package.json wasm/package-lock.json wasm/NOTICE wasm/bindings.ts "$work/package/"

run=(docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$work:/out")
"${run[@]}" -e GOPATH=/tmp/go -v "$PWD:/src:ro" -w /src tinygo/tinygo:0.41.1@sha256:b216f534ddbf277444407b014a3328b5c1ade403cc397f3ab48a14789bf99d0e bash -ec '
  # TinyGo also invokes Go tools that inspect the mounted checkout.
  export GOFLAGS=-buildvcs=false
  go build -o /out/terminal-to-html ./cmd/terminal-to-html
  tinygo build -target wasm -buildmode=c-shared -scheduler=none -no-debug -opt=z -panic=trap -o /out/package/terminal.wasm ./cmd/terminal-to-html-wasm
  cat "$(go env GOROOT)/LICENSE" "$(go list -m -f "{{.Dir}}" github.com/buildkite/osc7501)/LICENSE" >> /out/package/NOTICE

  # Keep TinyGo globals local and hide the synthetic require injected by Vite.
  {
    echo "const Go = (function (global, require) {"
    cat "$(tinygo env TINYGOROOT)/targets/wasm_exec.js"
    echo "return global.Go; })({ crypto, performance, TextEncoder, TextDecoder });"
  } > /out/package/wasm_exec.js
'

cp wasm/verify.mjs wasm/test/worker.ts "$work/"
node=node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
"${run[@]}" -w /out/package "$node" npm ci --ignore-scripts --no-audit --no-fund
"${run[@]}" --network none -w /out "$node" sh -ec '
  tsc() { package/node_modules/.bin/tsc --strict --target es2022 --module preserve --lib es2022,webworker "$@"; }
  tsc --declaration package/bindings.ts
  cat package/bindings.js >> package/wasm_exec.js
  archive=$(npm pack ./package --ignore-scripts --silent)
  npm install --offline --ignore-scripts --no-audit --no-fund --no-save "./$archive"
  tsc --noEmit worker.ts
  node --expose-gc verify.mjs
'
./wasm/verify-browser.sh "$work"/*.tgz
mv "$work"/*.tgz dist/wasm/
