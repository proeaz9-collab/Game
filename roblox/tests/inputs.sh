#!/bin/sh
# Invoke the same controller dispatch as UserInputService, without a physical pad.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r default.project.json client server "$tmp"
cd "$tmp"
cat >> client/Shield.client.luau <<'LUA'
task.defer(function()
 input("page2") assert(dialog==2)
 input("ButtonL1") assert(dialog==3)
 input("DPadRight") assert(UI.options[1]==4)
 input("ButtonB") assert(not dialog)
 input("page1") assert(choices[1]==10)
 input("R") input("R") input("R") assert(Editor.page==4)
 input("change1") assert(Editor.make().ammo.berkut==33)
 input("U") assert(Editor.make().ammo.berkut==32)
 input("Y") assert(#Editor.make().waves>0)
 input("U") input("pick1")
 input("DPadLeft")
 assert(choices[1]==10)
 input("ButtonA")
 assert(s.m.id=="custom")
 input("ButtonR3")
 assert(paused)
 input("ButtonB")
 assert(menu)
 input("DPadRight")
 input("ButtonA")
 assert(s.m.id=="watch")
 input("ButtonL2")
 s:step(.4,0,0)
 input("ButtonX")
 input("ButtonY")
 assert(s.target and s.tracking and mode==2)
 s.optical=true s:step(1,0,0)
 input("ButtonR2")
 assert(#s.shots==1)
 input("DPadUp")
 input("ButtonB")
 input("ButtonA")
 assert(mode==5 and s.car==2 and not s.cars[2].ready)
 input("DPadDown")
 assert(big)
 print("INPUT PASS")
end)
LUA
"${RUSTUDIO:-rustudio}" --build Pad.rbxl default.project.json
"${RUSTUDIO:-rustudio}" Pad.rbxl --play-only --no-render --fixed-dt 1/30 --screenshot check.png --shots 2 --log report.log
grep -E 'INPUT|\[Client\]' report.log
if grep -F "Error: [Client]" report.log; then exit 1; fi
grep -q 'INPUT PASS' report.log
