-- Copy into StarterPlayerScripts for a test build only.
local S=require(script.Parent.Simulation)
local D=require(script.Parent.Data)
math.randomseed(35)
local Drive=require(script.Parent.Drive)
for chassis,rows in ipairs(require(script.Parent.Driving)) do
 local car={pos=Vector3.zero,az=0,speed=0,ready=false,heavy=chassis==2}
 Drive.new(car)
 for i,row in ipairs(rows) do
  for j=1,row[1] do Drive.step(car,1/120,row[2],row[3],{car}) end
  local distance=(car.pos/.23-Vector3.new(row[4],0,-row[5])).Magnitude
  local heading=math.abs((car.az-row[6]+180)%360-180)
  assert(distance<.01 and heading<.01 and math.abs(car.speed-row[7])<.01 and car.gear==row[8] and math.abs(car.rpm-row[9])<1,"Drive "..chassis.." / "..i)
 end
end
print("DRIVING PASS",16)
for _,m in ipairs(D.MISSIONS) do
 local s=S.new(m,D.DIFFICULTY.normal)
 if m.drive then
  local c=s.cars[3]
  assert(not c.ready)
  local delta=s.goal-c.pos
  c.az=math.deg(math.atan2(delta.X,-delta.Z))
  for i=1,12000 do
   if (s.goal-c.pos).Magnitude<=c.speed*c.speed/12*.23+.2 then break end
   s:step(.01,1,0)
  end
  for i=1,900 do s:step(.01,c.speed>1 and -1 or 0,0) end
  assert(math.abs(c.speed)<.02 and c.gear>=1)
  s:deploy()
  for i=1,100 do s:step(.1,0,0) end
  assert(s.lesson==2,"drive failed")
 end
 s.auto=true
 for i=1,6000 do
  s:step(.1,0,0)
  if s.done then break end
 end
 print("RESULT",m.id,s.done,s.kills,s.hits)
 assert(s.done and s.kills>0,m.id)
end
local s=S.new(D.MISSIONS[1],D.DIFFICULTY.normal)
s:step(6.1,0,0)
assert(s.target.k=="shershen")
s:toggle() s.optical=true
for i=1,40 do s:step(.1,0,0) end
assert(s.lock==1)
assert(not s:fire(3))
assert(s:fire(2) and not s:fire(2))
for i=1,100 do s:step(.1,0,0) end
assert(s.kills==1 and s.ammo.sokil==15)
s.hp.center=0
for i=1,42 do s:step(.1,0,0) end
assert(s.done=="Об’єкт втрачено")
local e=S.new({id="endless",ammo={berkut=8,sokil=8},waves={}},D.DIFFICULTY.easy)
e.auto=true
for i=1,2000 do e:step(.1,0,0) end
assert(e.round>1)
local a=S.new(D.MISSIONS[5],D.DIFFICULTY.normal)
local platform=a.sites.a
a:select(platform)
local shot=assert(a:fire(3))
shot.chance=1
assert(a.cars[5].loaded==0)
for i=1,100 do a:step(.1,0,0) end
assert(platform.hp==1 and not platform.dead)
for i=1,360 do a:step(.1,0,0) end
assert(a.cars[5].loaded==1)
local b=S.new(D.MISSIONS[6],D.DIFFICULTY.normal)
for i=1,910 do b:step(.1,0,0) end
local decoys=0
for _,v in ipairs(b.targets) do if v.k=="blip" then decoys+=1 end end
assert(decoys>=3)
local editor=require(script.Parent.Editor)
editor.page=2 editor.change(2,1)
editor.page=3 editor.change(4,1) editor.change(2,1)
local custom=editor.make()
assert(#custom.sites==1 and #custom.waves==3 and custom.waves[3].from=="a")
local reference=require(script.Parent.Reference)
for _,r in ipairs(reference) do
 local sim=S.new(D.MISSIONS[r[1]],D.DIFFICULTY[r[2]])
 for i=1,24000 do
  sim:step(.05,0,0)
  if sim.done then break end
 end
 print("COMPARE",sim.m.id,r[2],sim.t,r[3],sim.hits,sim.score,sim.grade)
 assert(math.abs(sim.t-r[3])<=.051 and sim.hits==r[4] and sim.score==r[5] and sim.grade==r[6],sim.m.id)
 for k,h in pairs(r[7]) do assert(math.abs(sim.hp[k]-h)<.001,k) end
end
local profile=require(script.Parent.Profile)
local data={options={3,4,3,2,2},editor=editor.export(),results={["1"]={200,"А+"}}}
local saved=assert(profile(data))
editor.random() editor.restore(saved.editor)
assert(editor.make().waves[3].from=="a" and saved.results["1"][1]==200)
data.editor[1][1][1]=99
assert(not profile(data))
print("SCENARIOS PASS",#reference)
