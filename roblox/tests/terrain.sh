#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r default.project.json client server "$tmp"
cd "$tmp"
cat >>client/Shield.client.luau <<'LUA'
task.spawn(function()
 local land=require(script.Parent.Land)
 while not land.region do task.wait() end
 local sim=S.new(D.MISSIONS[2],D.DIFFICULTY.normal)
 local c=sim.cars[3]
 local delta=sim.goal-c.pos
 c.az=math.deg(math.atan2(delta.X,-delta.Z))
 for i=1,2400 do
  local d=sim.goal-c.pos
  if d.Magnitude<c.speed*c.speed/12*.23+.5 then break end
  local heading=math.deg(math.atan2(d.X,-d.Z))
  sim:step(1/30,1,math.clamp(((heading-c.az+180)%360-180)*.07,-1,1))
 end
 for i=1,300 do sim:step(1/30,c.speed>1 and -1 or 0,0) end
 local distance=(sim.goal-c.pos).Magnitude/.23
 print("TERRAIN STOP",distance,c.speed,c.odo)
 sim:deploy()
 for i=1,300 do sim:step(1/30,0,0) end
 assert(sim.lesson==2,sim.msg or "outside goal")
 print("TERRAIN PASS")
end)
LUA
"${RUSTUDIO:-rustudio}" --build Terrain.rbxl default.project.json
"${RUSTUDIO:-rustudio}" Terrain.rbxl --play-only --no-render --fixed-dt 1/30 --screenshot check.png --shots 4 --log report.log
grep -E 'TERRAIN|\[Client\]' report.log
if grep -F 'Error: [Client]' report.log; then exit 1; fi
grep -q 'TERRAIN PASS' report.log
