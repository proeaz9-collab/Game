#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r default.project.json client server "$tmp"
cp tests/Driving.luau tests/Reference.luau tests/Scenarios.client.luau "$tmp/client/"
cd "$tmp"
"${RUSTUDIO:-rustudio}" --build Test.rbxl default.project.json
"${RUSTUDIO:-rustudio}" Test.rbxl --play-only --no-render --fixed-dt 1/30 --screenshot check.png --shots 2 --log report.log
grep -E 'RESULT|SCENARIOS|\[Client\]' report.log
if grep -F "Error: [Client]" report.log; then exit 1; fi
grep -q 'SCENARIOS PASS' report.log
