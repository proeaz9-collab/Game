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
 local range=UI.range
 input("ctl2") assert(Map.e==1500 and Map.n==2500)
 local m=Map.mpp
 input("DPadRight") assert(Map.mpp<m and UI.range==range)
 input("DPadLeft") assert(math.abs(Map.mpp-m)<.001)
 Map.pan(20,-50) assert(Map.e>1500 and Map.n>2500)
 input("ButtonR1") assert(Map.preset==3 and Map.mpp<2)
 input("ButtonL1") assert(Map.preset==2)
 input("ButtonB") assert(not big and mode==5)
 input("M") input("ctl1") assert(Map.preset==1 and Map.e<0)
 input("ctl6") assert(not big)
 input("Backspace") input("pick8") input("ButtonA")
 assert(s.m.id=="storm")
 s.done="Вахту завершено" input("ButtonX") assert(s.m.id=="storm" and not s.done)
 s.done="Вахту завершено" input("ButtonA") assert(s.m.id=="endless")
 s.done="Вахту завершено" input("ButtonA") assert(s.m.id=="endless")
 print("INPUT PASS")
end)
LUA
"${RUSTUDIO:-rustudio}" --build Pad.rbxl default.project.json
"${RUSTUDIO:-rustudio}" Pad.rbxl --play-only --no-render --fixed-dt 1/30 --screenshot check.png --shots 2 --log report.log
grep -E 'INPUT|\[Client\]' report.log
if grep -F "Error: [Client]" report.log; then exit 1; fi
grep -q 'INPUT PASS' report.log
