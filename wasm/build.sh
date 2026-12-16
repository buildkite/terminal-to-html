#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p dist/wasm
work=$(mktemp -d "$PWD/dist/wasm/build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/package"
cp LICENSE wasm/package.json wasm/NOTICE "$work/package/"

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
    cat wasm/bindings.js
  } > /out/package/wasm_exec.js
'

cp wasm/verify.mjs "$work/"
"${run[@]}" --network none -w /out node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 sh -ec '
  archive=$(npm pack ./package --ignore-scripts --silent)
  npm install --offline --ignore-scripts --no-audit --no-fund --no-save "./$archive"
  node --expose-gc verify.mjs
'
./wasm/verify-browser.sh "$work"/*.tgz
mv "$work"/*.tgz dist/wasm/
