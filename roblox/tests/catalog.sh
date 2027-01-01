#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r default.project.json client server "$tmp"
cd "$tmp"
cat >>client/Shield.client.luau <<'LUA'
task.spawn(function()
 while not W.loaded do task.wait() end
 input("page2")
 for j=1,16 do
  UI.spin(.1,true)
  local window=game.Players.LocalPlayer.PlayerGui.ShieldHUD:FindFirstChildWhichIsA("ViewportFrame",true)
  assert(window and window:FindFirstChildOfClass("Model"),"missing model "..j)
  input("Right")
 end
 input("Backspace")
 print("CATALOG PASS",16)
end)
LUA
"${RUSTUDIO:-rustudio}" --build Catalog.rbxl default.project.json
"${RUSTUDIO:-rustudio}" Catalog.rbxl --play-only --no-render --fixed-dt 1/30 --screenshot check.png --shots 3 --log report.log
grep -E 'CATALOG|\[Client\]' report.log
if grep -F "Error: [Client]" report.log; then exit 1; fi
grep -q 'CATALOG PASS' report.log
