#!/usr/bin/env bash
set -euo pipefail
set +x

if [[ ${BUILDKITE_BRANCH:-} != main || ${BUILDKITE_PULL_REQUEST:-} != false || ${BUILDKITE_STEP_KEY:-} != publish-package ]]; then
  echo 'Only the publish-package step on main can publish' >&2
  exit 1
fi
if [[ $# != 1 || ! -f $1 ]]; then
  echo 'Expected exactly one verified package tarball' >&2
  exit 1
fi

audience=https://packages.buildkite.com/buildkite/terminal-to-html
registry=$audience/npm/
node=(docker run --rm -i --user node -w /home/node -v "$(realpath "$1"):/package.tgz:ro"
  node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8)
version=$(tar -xOzf "$1" package/package.json | "${node[@]}" node -e '
  const pkg = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  if (pkg.name !== "@buildkite/terminal-to-html" || !/^\d+\.\d+\.\d+$/.test(pkg.version)) process.exit(1);
  console.log(pkg.version);
')
spec="@buildkite/terminal-to-html@$version"

# Only a missing version should trigger a publish. Fail on other registry errors.
if result=$("${node[@]}" npm view "$spec" version --registry "$registry" 2>&1); then
  echo "Skipping $spec: already published"
  exit 0
elif ! grep -q '^npm error code E404$' <<<"$result"; then
  echo "$result" >&2
  exit 1
fi

# Pass the short-lived credential over stdin, outside the checkout and Docker arguments.
buildkite-agent oidc request-token --audience "$audience" --lifetime 300 |
  "${node[@]}" sh -ec '
    token=$(cat)
    test -n "$token"
    umask 077
    printf "%s:_authToken=%s\n" "${1#https:}" "$token" > "$HOME/.npmrc"
    npm publish /package.tgz --ignore-scripts --registry "$1"
  ' sh "$registry"
