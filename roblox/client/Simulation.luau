-- Local single-player game. Positions are compressed for the Roblox scene.
local D = require(script.Parent.Data)
local S = {}
S.__index = S
local V = Vector3.new
local function polar(az,r)
 local a=math.rad(az)
 return V(math.sin(a)*r,0,-math.cos(a)*r)
end
S.polar=polar
S.keys={"berkut","sokil","stozhar","perel"}
S.places={"field","battery","center","port","power","oil"}
S.locations={}
for i,k in ipairs(S.places) do
 local p=D.PLACES[k]
 S.locations[k]=V(p.e*.23,0,-p.n*.23)
end
local pads={{-575,-560,40},{-430,-705,20},{-190,-770,340},{70,-700,320},{-50,-520,322},{30,-590,306}}
function S:note(msg)
 self.msg=msg
 self.untilTime=self.t+3
end
function S:queue(w)
 for i=1,w.n or 1 do
  table.insert(self.queueList,{w=w,t=w.t+(i-1)*(w.gap or 4),offset=(i-(1+(w.n or 1))/2)*(w.sp or 180)*.018})
 end
end
function S:raid()
 self.round+=1
 local pool={"shershen","stryzh","kometa","gadyuka","blysk"}
 for j=1,math.min(16,2+self.round) do
  local k=pool[math.random(math.min(5,1+self.round))]
  self:queue({k=k,az=math.random(260,345),t=self.t+j*5,to=S.places[math.random(6)],r=k=="shershen" and 12 or 55,blips=k=="gadyuka" and 2 or nil})
 end
 self.ammo.berkut+=8
 self.ammo.sokil+=10
 self:note("НАЛІТ  "..self.round)
end
function S.new(m,d)
 local self=setmetatable({m=m,d=d,t=0,score=0,kills=0,hits=0,round=0,hp={},cars={},targets={},shots={},effects={},sites={},queueList={},ammo=table.clone(m.ammo),cool=0,lock=0,car=m.drive and 3 or 1,weapon=2,untilTime=0,auto=false},S)
 for _,k in ipairs(S.places) do self.hp[k]=100 end
 for i,p in ipairs(pads) do
  local a=m.park and m.park["l"..i] or p
  self.cars[i]={pos=V(a[1]*.23,0,-a[2]*.23),az=a[3],ready=a[4]~=0,speed=0,heavy=i>4}
 end
 for _,p in ipairs(m.sites or {}) do
  local x={site=true,k=p.k,name=p.name,pos=polar(p.az,1900+p.r*6)+V(0,3,0),age=0}
  self.sites[p.k]=x
  table.insert(self.targets,x)
 end
 if m.drive then
  self.goal=V(m.drive.e*.23,0,-m.drive.n*.23)
  self.lesson=1
 else
  for _,w in ipairs(m.waves) do self:queue(w) end
 end
 if m.id=="endless" then self:raid() end
 return self
end
function S:select(x)
 if x~=self.target then self.target=x self.lock=0 self.tracking=false end
end
function S:next()
 local n=#self.targets
 if n>0 then self:select(self.targets[(table.find(self.targets,self.target) or 0)%n+1]) end
end
function S:skip()
 if self.lesson or #self.shots>0 then return end
 for _,x in ipairs(self.targets) do if not x.site then return end end
 local t=math.huge
 for _,q in ipairs(self.queueList) do t=math.min(t,q.t) end
 if t<math.huge then self.t=math.max(self.t,t-.2) end
end
function S:deploy()
 local c=self.cars[self.car]
 if math.abs(c.speed)>1 then self:note("Спочатку зупиніться") return end
 c.ready=not c.ready
 self:note(c.ready and "Розгорнуто" or "Можна їхати")
end
function S:fire(i,manualCar)
 local x=self.target
 local key=S.keys[i]
 local w=D.SHOTS[key]
 self.weapon=i
 if self.lesson and ((self.lesson<3 and i>2) or (self.lesson==1)) then self:note("Спочатку пройдіть урок керування") return end
 if not x then self:note("Немає цілі") return end
 if (i>2)~=(x.site==true) then self:note(x.site and "Платформа • оберіть 3 або 4" or "Повітря • оберіть 1 або 2") return end
 if self.cool>0 then self:note("Підготовка до пуску") return end
 if (self.ammo[key] or 0)<=0 then self:note("Боєкомплект вичерпано") return end
 local car=self.cars[self.car]
 if not manualCar and (not car.ready or car.heavy~=(i>2)) then
  for _,v in ipairs(self.cars) do if v.ready and v.heavy==(i>2) then car=v break end end
 end
 if not car.ready or car.heavy~=(i>2) then self:note("Потрібна розгорнута машина відповідного типу") return end
 local p=car.pos+V(0,9,0)
 local s={target=x,pos=p,start=p,age=0,duration=math.clamp((x.pos-p).Magnitude/365,1.5,9),chance=math.min(1,(w.base or w.hit)*self.d.hit*(self.lock>=1 and 1.12 or .84)),key=key}
 if self.m.tutorial or self.m.drive then s.chance=1 end
 table.insert(self.shots,s)
 self.ammo[key]-=1
 self.cool=1.4
 self:note("ПУСК  /  "..w.name)
 return s
end
function S:spawn(q)
 local w=q.w
 local a=D.KINDS[w.k]
 local origin=w.from and self.sites[w.from]
 if origin and origin.dead then return end
 local low=a.speed~=nil
 local start=origin and origin.pos or polar(w.az,1250+math.sqrt(w.r)*100)
 local duration=w.T or w.r*1000/(a.speed or 370)
 local x={k=w.k,name=a.name,to=w.to,age=0,start=start+V(q.offset,0,0),finish=S.locations[w.to],duration=math.clamp(duration*.32,22,75),low=low,pos=start,blips=w.blips}
 table.insert(self.targets,x)
 if not self.target or (self.target.site and #self.shots==0 and self.m.goal~="sites") then self:select(x) end
end
function S:blast(pos)
 table.insert(self.effects,{pos=pos,age=0})
end
function S:step(dt,gas,turn)
 if self.done then return end
 dt*=self.d.pace
 self.t+=dt
 self.cool=math.max(0,self.cool-dt)
 local c=self.cars[self.car]
 if not c.ready then
  c.speed+=(gas*46-c.speed)*math.min(1,dt*3)
  c.az+=turn*68*dt
  local p=c.pos+polar(c.az,c.speed*dt)
  c.pos=V(math.clamp(p.X,-395,1580),0,math.clamp(p.Z,-1430,470))
 end
 if self.lesson==1 and (self.cars[3].pos-self.goal).Magnitude<self.m.drive.r*.23 and self.cars[3].ready then
  self.lesson=2
  self:spawn({w=self.m.waves[1],offset=0})
  self:select(self.targets[#self.targets])
 end
 for i=#self.queueList,1,-1 do
  local q=self.queueList[i]
  if self.t>=q.t then self:spawn(q) table.remove(self.queueList,i) end
 end
 for i=#self.effects,1,-1 do
  local e=self.effects[i]
  e.age+=dt
  if e.age>1 then table.remove(self.effects,i) end
 end
 for _,x in ipairs(self.targets) do
  if not x.site then
   x.age+=dt
   local f=math.min(1,x.age/x.duration)
   local arc=math.sin(f*math.pi)
   local h=x.low and (1-f)*48+arc*26 or arc*(x.k=="blysk" and 380 or 660)
   local sway=x.k=="gadyuka" and math.sin(f*32)*arc*95 or 0
   x.pos=x.start:Lerp(x.finish,f)+V(sway,h,0)
   if f>=1 then
    self.hp[x.to]=math.max(0,self.hp[x.to]-D.KINDS[x.k].damage)
    self.hits+=1
    x.dead=true
    self:blast(x.pos)
    self:note("Влучання • "..D.PLACES[x.to].name)
   end
  end
 end
 for i=#self.shots,1,-1 do
  local s=self.shots[i]
  s.age+=dt
  local f=math.min(1,s.age/s.duration)
  local x=s.target
  s.pos=s.start:Lerp(x.pos,f*f)+V(0,math.sin(f*math.pi)*(x.site and 420 or 115),0)
  if f>=1 or x.dead then
   if not x.dead then
    if math.random()<=s.chance then
     x.dead=true
     self.kills+=1
     self.score+=x.site and 450 or D.KINDS[x.k].points
     self:blast(x.pos)
     self:note("Знищено • "..x.name)
     if self.lesson==2 and not x.site then self.lesson=3 self.weapon=3 end
    else self:note("Промах • повторіть пуск") end
   end
   table.remove(self.shots,i)
  end
 end
 local air,sea=0,0
 for i=#self.targets,1,-1 do
  local x=self.targets[i]
  if x.dead then table.remove(self.targets,i)
  elseif x.site then sea+=1 else air+=1 end
 end
 if not self.target or self.target.dead then
  local pick=self.targets[1]
  for _,x in ipairs(self.targets) do
   if not x.site and (pick.site or x.duration-x.age<pick.duration-pick.age) then pick=x end
  end
  self:select(pick)
 end
 if self.target and self.tracking then
  self.lock=math.min(1,self.lock+dt/((self.target.site and 2 or D.KINDS[self.target.k].lockT)*self.d.lock))
 end
 if self.auto and self.cool==0 then
  for _,x in ipairs(self.targets) do
   local busy=false
   for _,s in ipairs(self.shots) do if s.target==x then busy=true end end
   local i=x.site and 4 or (x.low and 2 or 1)
   if (self.ammo[S.keys[i]] or 0)==0 then i=i%2==0 and i-1 or i+1 end
   if not busy and not (self.lesson and self.lesson<3 and x.site) and (self.ammo[S.keys[i]] or 0)>0 then self:select(x) self:fire(i) break end
  end
 end
 for _,hp in pairs(self.hp) do if hp<=0 then self.done="Об’єкт втрачено" return end end
 if self.lesson then
  if self.lesson==2 and air==0 then self.done="Дрон прорвався"
  elseif self.lesson==3 and sea==0 then self.done="Завдання виконано" end
 elseif self.m.goal=="sites" then
  if sea==0 then self.done="Платформи знищено"
  elseif (self.ammo.perel or 0)+(self.ammo.stozhar or 0)==0 and #self.shots==0 then self.done="Немає ракет" end
 elseif air==0 and #self.queueList==0 then
  if self.m.id=="endless" then self:raid() else self.done="Вахту завершено" end
 end
end
return S
