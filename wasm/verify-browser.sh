#!/usr/bin/env bash
set -euo pipefail

image=terminal-to-html-browser-test
docker build --load --platform linux/amd64 --tag "$image" "$(dirname "$0")/test"
# Chrome runs without its own sandbox. Only expose the tarball and loopback.
docker run --rm --pull=never --init --platform linux/amd64 --network none --read-only \
  --user 1000:1000 --cap-drop ALL --security-opt no-new-privileges \
  --memory 1g --memory-swap 1g --cpus 2 --pids-limit 180 \
  --ulimit fsize=67108864:67108864 --tmpfs /tmp:rw,nosuid,nodev,noexec,size=160m \
  --mount "type=bind,src=$(realpath "$1"),dst=/package.tgz,readonly" "$image"
