#!/usr/bin/env bash
set -euo pipefail

ledger_repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
ledger_stage_dir="$(mktemp -d)"
ledger_container_id=''
trap 'if [[ -n "$ledger_container_id" ]]; then docker rm --force "$ledger_container_id" >/dev/null || true; fi; rm -rf -- "$ledger_stage_dir"' EXIT
mkdir "$ledger_stage_dir/ledger-swift"
cp -a "$ledger_repo_dir/packages/ledger-swift/Package.swift" \
  "$ledger_repo_dir/packages/ledger-swift/Sources" \
  "$ledger_repo_dir/packages/ledger-swift/Tests" "$ledger_stage_dir/ledger-swift/"
# Official Swift 6.2.1 jammy Linux/amd64 manifest. No package dependencies/network at runtime.
ledger_swift_image='swift@sha256:2fece3b60e06c190ed4c2b8c855f0717db88f31999b0f11ba62e559502da0302'
ledger_container_id="$(docker create --network none --user "$(id -u):$(id -g)" \
  --workdir /tmp/ledger-swift \
  --env LEDGER_FIXTURES_PATH=/tmp/ledger-v1.json \
  --env CLANG_MODULE_CACHE_PATH=/tmp/ledger-clang-cache \
  --env SWIFTPM_MODULECACHE_OVERRIDE=/tmp/ledger-swift-module-cache \
  "$ledger_swift_image" bash -euc '
    swift --version
    swift test --package-path /tmp/ledger-swift/ledger-swift --scratch-path /tmp/ledger-build --cache-path /tmp/ledger-cache --config-path /tmp/ledger-config --security-path /tmp/ledger-security
    swift build --package-path /tmp/ledger-swift/ledger-swift --configuration release --scratch-path /tmp/ledger-build --cache-path /tmp/ledger-cache --config-path /tmp/ledger-config --security-path /tmp/ledger-security
  ')"
# Preserve the task user's ownership even on rootless Docker; copy no env/auth files.
docker cp -a "$ledger_stage_dir/ledger-swift" "$ledger_container_id:/tmp/ledger-swift"
docker cp -a "$ledger_repo_dir/fixtures/ledger-v1.json" "$ledger_container_id:/tmp/ledger-v1.json"
docker start --attach "$ledger_container_id"
test "$(docker wait "$ledger_container_id")" -eq 0
