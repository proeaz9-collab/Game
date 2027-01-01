-- Copy into StarterPlayerScripts for a test build only.
local S=require(script.Parent.Simulation)
local D=require(script.Parent.Data)
math.randomseed(35)
for _,m in ipairs(D.MISSIONS) do
 local s=S.new(m,D.DIFFICULTY.normal)
 if m.drive then
  local c=s.cars[3]
  assert(not c.ready)
  local delta=s.goal-c.pos
  c.az=math.deg(math.atan2(delta.X,-delta.Z))
  for i=1,math.floor(delta.Magnitude/.46) do s:step(.01,1,0) end
  for i=1,180 do s:step(.01,0,0) end
  s:deploy()
  s:step(.01,0,0)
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
s.tracking=true
for i=1,40 do s:step(.1,0,0) end
assert(s.lock==1)
assert(not s:fire(3))
assert(s:fire(2) and not s:fire(2))
for i=1,100 do s:step(.1,0,0) end
assert(s.kills==1 and s.ammo.sokil==15)
s.hp.port=0
s:step(.1,0,0)
assert(s.done=="Об’єкт втрачено")
local e=S.new({id="endless",ammo={berkut=8,sokil=8},waves={}},D.DIFFICULTY.easy)
e.auto=true
for i=1,2000 do e:step(.1,0,0) end
assert(e.round>1)
print("SCENARIOS PASS")
