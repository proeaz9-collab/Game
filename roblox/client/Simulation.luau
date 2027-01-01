-- Local single-player game. Positions are compressed for the Roblox scene.
local D = require(script.Parent.Data)
local Drive=require(script.Parent.Drive)
local track=require(script.Parent.Tracks)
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
local assignments={1,1,2,2,3,4}
local pads={{-575,-560,40},{-430,-705,20},{-190,-770,340},{70,-700,320},{-50,-520,322},{30,-590,306}}
function S:note(msg)
 self.msg=msg
 self.untilTime=self.t+3
end
function S:queue(w)
 for i=1,w.n or 1 do
  self.sequence+=1
  self.total+=1
  local at=self.m.id=="endless" and w.t or w.t/self.d.pace
  table.insert(self.queueList,{w=w,num=self.sequence,t=at+(i-1)*(w.gap or 5),offset=(i-(1+(w.n or 1))/2)*(w.sp or 180)*.018})
 end
end
local raid=require(script.Parent.Raids)
function S:raid()
 self.round+=1
 local nextTime=self.t+6
 for _,q in ipairs(self.queueList) do nextTime=math.max(nextTime,q.t+12) end
 local sites={}
 for _,v in pairs(self.sites) do if not v.dead then table.insert(sites,v) end end
 if self.round>1 then
  nextTime=math.max(nextTime,self.t+10)
  self.ammo.berkut+=5+math.floor(self.round/2)
  self.ammo.sokil+=9+self.round
  self.ammo.stozhar=(self.ammo.stozhar or 0)+1
  self.ammo.perel=(self.ammo.perel or 0)+self.round%2
 end
 for _,w in ipairs(raid(self.round==1 and 2 or 2+self.round*1.25,nextTime,sites)) do self:queue(w) end
 self:note("НАЛІТ  "..self.round)
end
function S.new(m,d)
 local self=setmetatable({m=m,d=d,t=0,score=0,fired=0,strikes=0,sunk=0,wasted=0,total=0,sequence=0,airKills=0,kills=0,hits=0,round=0,hp={},cars={},targets={},shots={},effects={},sites={},queueList={},ammo=table.clone(m.ammo),cool=0,lock=0,car=m.drive and 3 or 1,weapon=2,untilTime=0,auto=false},S)
 for _,k in ipairs(S.places) do self.hp[k]=100 end
 for i,p in ipairs(pads) do
  local a=m.park and m.park["l"..i] or p
  self.cars[i]={type=assignments[i],loaded=math.min(i>4 and 1 or 4,math.max(0,(m.ammo[S.keys[assignments[i]]] or 0)-(i<=4 and i%2==0 and 4 or 0))),next=0,pos=V(a[1]*.23,0,-a[2]*.23),az=a[3],ready=a[4]~=0,speed=0,heavy=i>4}
  Drive.new(self.cars[i])
 end
 for _,p in ipairs(m.sites or {}) do
  local x={hp=2,radius=p.r,az=p.az,site=true,k=p.k,name=p.name,pos=polar(p.az,1900+p.r*6)+V(0,3,0),age=0}
  self.sites[p.k]=x
  table.insert(self.targets,x)
 end
 if m.drive then
  self.goal=V(m.drive.e*.23,0,-m.drive.n*.23)
  self.total=1
  self.lesson=1
 else
  for _,w in ipairs(m.waves) do self:queue(w) end
 end
 if m.id=="endless" then self:raid() end
 return self
end
function S:select(x)
 if x~=self.target then
  self.target=x self.lock=x and x.q or 0 self.tracking=x and x.locked or false
 end
end
function S:toggle()
 local x=self.target
 if not x then return end
 local n=0
 for _,v in ipairs(self.targets) do if v.locked then n+=1 end end
 if not x.locked and n>=6 then self:note("Зайнято всі 6 каналів") return end
 x.locked=not x.locked
 self.tracking=x.locked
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
 if math.abs(c.speed)>.6 then self:note("Спочатку зупиніться") return end
 if not c.want and c.dep==0 and Drive.level(c)>.55 then self:note("Тут завеликий нахил, пошукайте рівніше місце") return end
 c.want=not c.want c.ready=false
 self:note(c.want and "Розгортання" or "Складання")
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
 if not x.site and (not x.locked or (x.q or 0)<.25) then
  self:note("Спершу супровід 25%  •  C / △") return
 end
 local function available(c)
  return c.ready and c.type==i and c.loaded>0 and c.next<=self.t
 end
 if not manualCar then
  for _,v in ipairs(self.cars) do
   if available(v) and (not available(car) or v.loaded>car.loaded) then car=v end
  end
 end
 if not available(car) then self:note("Перевірте тип машини, розгортання та заряд") return end
 car.loaded-=1 car.next=self.t+1.6
 if car.loaded==0 then car.reload=self.t+(car.heavy and D.RELOAD2 or D.RELOAD) end
 local p=car.pos+V(0,9,0)
 local s={target=x,pos=p,start=p,age=0,duration=math.clamp((x.pos-p).Magnitude/365,1.5,9),chance=math.min(1,(w.base or w.hit)*self.d.hit*(self.lock>=1 and 1.12 or .84)),key=key}
 if not x.site then
  local fit=x.low and (i==2 and 1 or .8) or (i==1 and 1 or .62)
  local mod=({kometa=.97,gadyuka=.90,blysk=.84,stryzh=.97,shershen=.96,blip=1})[x.k]
  s.chance=math.min(.97,w.base*fit*mod*self.d.hit*(.22+.78*x.q))
 else s.chance=math.min(.98,w.hit*self.d.hit) end
 if self.m.tutorial or self.m.drive then s.chance=1 end
 if x.site then self.strikes+=1 else self.fired+=1 end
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
 local dest=D.PLACES[w.to]
 local duration=w.T or ((polar(w.az,w.r*1000)-V(dest.e,0,-dest.n)).Magnitude*1.02/(a.speed or 370))
 local duration0,path=track(self.m.id or "",self.d.pace,q.num or 0)
 duration=duration0 or duration/self.d.pace
 local x={path=path,radius=w.r,az=w.az,k=w.k,name=a.name,to=w.to,age=0,fresh=true,start=start+V(q.offset,0,0),finish=S.locations[w.to],duration=duration,low=low,pos=start,drop=w.blips}
 table.insert(self.targets,x)
 if not self.target or (self.target.site and #self.shots==0 and self.m.goal~="sites") then self:select(x) end
end
function S:blast(pos)
 table.insert(self.effects,{pos=pos,age=0})
end
function S:step(dt,gas,turn)
 if self.done then return end
 self.t+=dt
 self.cool=math.max(0,self.cool-dt)
 self.sweep=(self.t*125)%360
 self.jam=false
 for _,period in ipairs(self.m.jam or {}) do
  if self.t>period[1] and self.t<period[2] then self.jam=period end
 end
 for _,v in ipairs(self.cars) do
  if v.loaded==0 and (not v.reload or self.t>=v.reload) then
   local available=self.ammo[S.keys[v.type]] or 0
   for _,other in ipairs(self.cars) do if other.type==v.type then available-=other.loaded end end
   v.loaded=math.clamp(available,0,v.heavy and 1 or 4)
   v.reload=nil
  end
 end
 for i,v in ipairs(self.cars) do
  if i==self.car or v.dep>0 and v.dep<1 or v.ready~=v.want or v.speed~=0 then
   Drive.step(v,dt,i==self.car and gas or 0,i==self.car and turn or 0,self.cars)
  end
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
   if x.fresh then x.fresh=nil else x.age+=dt end
   local f=math.min(1,x.age/x.duration)
   local arc=math.sin(f*math.pi)
   local h=x.low and (1-f)*48+arc*26 or 4*f*(1-f)*(1+.12*math.sin(2*math.pi*f))*(x.k=="blysk" and 380 or 660)
   if x.drop and f>.5 then
    for j=1,x.drop do
     table.insert(self.targets,{radius=x.radius,az=x.az,k="blip",name="Гадюка",start=x.start+polar(j*123,350),finish=x.finish,to=x.to,age=x.age,duration=x.duration,pos=x.pos})
    end
    x.drop=nil
   end
   local sway=x.k=="gadyuka" and math.sin(f*32)*arc*95 or 0
   if x.path then
    local p=x.path(f)
    if x.map and dt>0 then x.speed=(p-x.map).Magnitude/dt end
    x.map=p
    local flat=V(p.X,0,p.Z)
    x.az=math.deg(math.atan2(p.X,-p.Z))%360
    local r=flat.Magnitude
    -- Retain local scale at the coast and compress distant scenery.
    local span=math.min(r*.23,950+math.sqrt(math.max(0,r-4130)) * 4)
    local y=math.min(p.Y*.23,125+math.sqrt(math.max(0,p.Y-543))*2)
    x.pos=flat*(span/math.max(.001,r))+V(0,y,0)
   else
    x.pos=x.start:Lerp(x.finish,f)+V(sway,h,0)
   end
   if x.k=="blip" and f>.87 then x.dead=true
   elseif f>=1 then
    self.score-=math.round(D.KINDS[x.k].points*.6)
    self.hp[x.to]=math.max(0,self.hp[x.to]-D.KINDS[x.k].damage*(x.to=="battery" and 1.2 or 1))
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
     if x.site then
      x.hp-=1
      x.dead=x.hp<=0
      if x.dead then self.sunk+=1 end
      self.score+=x.dead and 700 or 300
      for j=#self.queueList,1,-1 do
       local q=self.queueList[j]
       if q.w.from==x.k then
        if x.dead then table.remove(self.queueList,j) self.score+=60 self.total-=1 else q.t+=30 end
       end
      end
     else
      x.dead=true
      if x.k=="blip" then self.wasted+=1 else self.airKills+=1 self.score+=math.round(D.KINDS[x.k].points*(2-x.age/x.duration)) end
     end
     if x.dead and x.k~="blip" then self.kills+=1 end
     self:blast(x.pos)
     self:note(x.dead and ("Знищено • "..x.name) or "Платформу пошкоджено • пуски відкладено на 30 с")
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
  elseif x.site then sea+=1 elseif x.k~="blip" then air+=1 end
 end
 if not self.target or self.target.dead then
  local pick=self.targets[1]
  for _,x in ipairs(self.targets) do
   if not x.site and (pick.site or x.duration-x.age<pick.duration-pick.age) then pick=x end
  end
  self:select(pick)
 end
 local channels=0
 for _,x in ipairs(self.targets) do if x.locked then channels+=1 end end
 for _,x in ipairs(self.targets) do
  if not x.site then
   if self.auto and not x.locked and channels<6 and x.k~="blip" then x.locked=true channels+=1 end
   local optical=self.optical and x==self.target
   local jam=self.jam and math.abs((math.deg(math.atan2(x.pos.X,-x.pos.Z))-self.jam[3]+180)%360-180)<self.jam[4]
   local angle=x.az or 0
   local pass=(self.sweep-angle)%360<=dt*125
   local distance=x.map and V(x.map.X,0,x.map.Z).Magnitude or (x.radius or 1)*1000*(1-x.age/x.duration)
   if optical or (pass and distance<D.KINDS[x.k].seen*(jam and .25 or 1)) then
    x.contact=self.t
    x.echo=x.map and x.map/1000 or x.age/x.duration
    if not x.history then x.history={} end
    if pass then
     table.insert(x.history,x.echo)
     if #x.history>14 then table.remove(x.history,1) end
    end
   end
   local rate=(optical and 1.7 or jam and .22 or 1)/(D.KINDS[x.k].lockT*self.d.lock)
   x.q=math.clamp((x.q or 0)+dt*(x.locked and rate or -.25),0,optical and 1 or jam and .45 or .9)
   if optical then
    x.viewTime=(x.viewTime or 0)+dt
    if x.viewTime>1.6 then x.name=D.KINDS[x.k].name end
   end
  end
 end
 self.tracking=self.target and self.target.locked or false
 self.lock=self.target and self.target.q or 0
 if self.auto then self.wasAuto=true end
 if self.auto and self.cool==0 and self.t>=(self.robotAt or 0) then
  self.robotAt=self.t+.4
  for _,x in ipairs(self.targets) do
   local busy=false
   for _,shot in ipairs(self.shots) do if shot.target==x then busy=true end end
   if not busy and (x.site or x.q>.72) and not (self.lesson and self.lesson<3 and x.site) then
    local i=x.site and 4 or (x.low and 2 or 1)
    local alt=i%2==0 and i-1 or i+1
    self:select(x)
    if self:fire(i) or self:fire(alt) then break end
   end
  end
 end
 if self.m.id=="endless" and #self.queueList<2 then self:raid() end
 local dead=self.hp.center<=0 or self.hp.battery<=0
 local left=self.m.goal=="sites" and sea or 0
 local quiet=#self.queueList==0 and air==0 and #self.shots==0
 if self.lesson and not dead then
  if self.lesson==2 and air==0 then self.done="Дрон прорвався"
  elseif self.lesson==3 and sea==0 then self.done="Завдання виконано" end
 elseif dead or quiet then
  if not dead and left>0 and (self.ammo.perel or 0)+(self.ammo.stozhar or 0)>0 then
   if not self.quiet then self:note("Нальоти вичерпано. Потопіть решту платформ") end
   self.quiet=(self.quiet or 0)+dt
   if self.quiet<260 then return end
  end
  self.endTime=(self.endTime or 0)+dt
  if self.endTime<=4 then return end
  self.done=dead and "Об’єкт втрачено" or left>0 and "Залишилися платформи" or self.m.goal=="sites" and "Платформи знищено" or "Вахту завершено"
 else self.endTime=0 end
 if self.done then
  local q=0
  for _,v in pairs(self.hp) do q+=v end
  q/=600
  self.integrity=q
  self.win=not dead and q>.55 and left==0 and self.done~="Дрон прорвався"
  local k=self.total>0 and self.airKills/self.total or 1
  self.score=math.max(0,self.score+math.round(q*400))
  self.grade=q>.985 and k>.98 and "А+" or q>.92 and k>.79 and "А" or q>.8 and k>.49 and "Б" or q>.55 and "В" or "Г"
  if left>0 then self.grade=left<#self.m.sites and q>.55 and "В" or "Г" end
  if q<=.55 and not dead then self.done="Оборону прорвано" end
  if dead or self.done=="Дрон прорвався" then self.grade="Г" end
 end
end
return S
