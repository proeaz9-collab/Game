-- Two chassis from js/game/drive.js. Speeds are in m/s, world displacement is scaled.
local Land=require(script.Parent.Land)
local Drive={}
local gears={6.6,4.3,3.05,2.2,1.6,1.18,.88,.68}
local V=Vector3.new
local obstacles={V(-39,0,94),V(-58,0,81),V(-76,0,99),V(-91,0,113)}
local function near(pos,old,center)
 local r=(pos-center).Magnitude
 return r<6 and r<(old-center).Magnitude
end
function Drive.new(c)
 c.want=c.ready c.dep=c.ready and 1 or 0
 c.angle=0 c.steer=0 c.rpm=650 c.gear=1 c.shift=0 c.roll=0
end
local function move(c,dt,gas,turn,cars)
 local v=c.speed
 local u=math.abs(v)
 local heavy=c.heavy
 local radius=heavy and .74 or .66
 local final=heavy and 6 or 6.1
 local top=heavy and 22 or 24.5
 local length=heavy and 9.45 or 6.77
 local limit=math.min(math.rad(heavy and 32 or 33)/(1+(u/14)^2),math.atan(length*3.3/(u*u+.1)))
 c.steer+=math.clamp(turn*limit-c.steer,-dt,dt)
 if gas<0 and u<.5 then c.gear=-1 elseif gas>0 and c.gear<0 and u<.5 then c.gear=1 end
 local gi=c.gear<0 and 6.93 or gears[c.gear]
 local rpm=u/radius*gi*final*60/(2*math.pi)
 c.shift=math.max(0,c.shift-dt)
 if c.gear>0 and c.shift==0 then
  local old=c.gear
  if rpm>1650+450*math.abs(gas) and c.gear<8 then c.gear+=1
  elseif rpm<980 and c.gear>1 then c.gear-=1 end
  if old~=c.gear then c.shift=.25 end
 end
 c.rpm+=(math.clamp(rpm,650+math.abs(gas)*420,2350)-c.rpm)*math.min(1,dt*7)
 local torque=heavy and 2150 or 1650
 local power=heavy and 420000 or 335000
 local acceleration=math.min(torque*gi*final*.86/radius,power*.86/math.max(1.2,u))/(heavy and 34000 or 21000)
 if gas*v<0 then acceleration=5.5 elseif c.shift>0 then acceleration=0 end
 local drag=gas==0 and 2.9 or .12+u*u*.0007
 local nextV=v+acceleration*gas*dt
 c.speed=math.clamp(nextV-math.sign(nextV)*math.min(math.abs(nextV),drag*dt),-6,top)
 local yaw=math.tan(c.steer)*c.speed/length
 c.az=(c.az+math.deg(yaw*dt))%360
 c.roll+=(-math.clamp(yaw*c.speed*.012,-.06,.06)-c.roll)*math.min(1,dt*5)
 local a=math.rad(c.az)
 local dir=V(math.sin(a),0,-math.cos(a))
 local p=c.pos+dir*(c.speed*dt*.23)
 if p.X< -395 or p.X>1580 or p.Z< -1430 or p.Z>470 or Land.y(p.X,p.Z)<-2.5 then c.speed=0 return end
 for _,v2 in ipairs(cars) do if v2~=c and near(p,c.pos,v2.pos) then c.speed=0 return end end
 for _,v2 in ipairs(obstacles) do if near(p,c.pos,v2) then c.speed=0 return end end
 c.pos=p
 c.angle=(c.angle+c.speed*dt/radius)%(math.pi*2)
end
function Drive.step(c,dt,gas,turn,cars)
 local duration=c.heavy and 13 or 9
 c.dep=math.clamp(c.dep+(c.want and dt/duration or -dt/(duration*.8)),0,1)
 c.ready=c.dep>=1
 if c.dep>0 then c.speed=0 c.steer=0 c.roll=0 c.rpm=650 return end
 local n=math.clamp(math.ceil(dt*60),1,100)
 for _=1,n do move(c,dt/n,gas,turn,cars) end
end
return Drive
