-- Port of js/game/drive.js. Body axes are forward, up and right.
local Land=require(script.Parent.Land)
local Drive={}
local V,A=Vector3.new,CFrame.Angles
local clamp,abs,sign=math.clamp,math.abs,math.sign
local G,H=9.81,1/120
local gears={6.6,4.3,3.05,2.2,1.6,1.18,.88,.68}
local light={ax={3.62,1.72,-2.35,-3.95},steer={1,.62,0,0},R=.66,mass=21000,cg=-.45,y=1.45,
 inertia=V(30000,210000,200000),spring=150000,damp=15500,bar=42000,power=335000,torque=2150,final=6.1,max=24.5,lock=33,up=9,jack={2.6,-4.9}}
local heavy={ax={5.22,3.32,-1.9,-3.45,-5},steer={1,.66,0,0,-.3},R=.74,mass=34000,cg=-.35,y=1.5,
 inertia=V(52000,470000,455000),spring=190000,damp=19500,bar=60000,power=420000,torque=2900,final=7.2,max=22,lock=32,up=13,jack={2.42,-5.98}}
for _,k in ipairs({light,heavy}) do
 k.sag=k.mass*G/(#k.ax*2*k.spring)
 k.base=k.ax[1]-(k.ax[#k.ax]+k.ax[#k.ax-1])/2
end
local obstacles={V(-39,0,94),V(-58,0,81),V(-76,0,99),V(-91,0,113)}
local function near(pos,old,center)
 local r=(pos-center).Magnitude
 return r<6 and r<(old-center).Magnitude
end
local function smooth(a,b,x)
 local t=clamp((x-a)/(b-a),0,1)
 return t*t*(3-2*t)
end
local function height(x,z)
 return Land.y(x*.23,z*.23)/.23
end
function Drive.new(c)
 c.kind=c.heavy and heavy or light
 c.want=c.ready c.dep=c.ready and 1 or 0
 c.steer=0 c.rpm=650 c.gear=1 c.shift=0 c.hold=0 c.roll=0
 c.throttle=0 c.brake=0 c.acc=0 c.odo=0 c.wheels={}
 for i,x in ipairs(c.kind.ax) do
  for _,side in ipairs({-1,1}) do
   table.insert(c.wheels,{x=x,z=1.1*side,i=i,comp=.16,spin=0,st=0,lift=0})
  end
 end
end
local function engine(c,k,v,gas,turn,settle)
 local u=abs(v)
 local throttle,brake=math.max(0,gas),math.max(0,-gas)
 if settle then throttle=0 brake=1
 elseif v<.6 and brake>.05 then c.gear=-1
 elseif v>-.6 and throttle>.05 and c.gear<0 then c.gear=1 end
 local rev=c.gear<0
 if rev then throttle,brake=brake,throttle end
 c.throttle+=(throttle-c.throttle)*H*(throttle>c.throttle and 4 or 9)
 c.brake+=(brake-c.brake)*H*7
 if throttle<.02 and u<.7 then c.brake=math.max(.8,c.brake) end
 local limit=math.min(math.rad(k.lock)/(1+(u/14)^2),math.atan(k.base*3.3/(u*u+.1)))
 local target=turn*limit
 local rate=(sign(target)==sign(c.steer) and abs(target)>abs(c.steer) and .75 or 1.25)*H
 c.steer+=clamp(target-c.steer,-rate,rate)
 local gi=rev and gears[1]*1.05 or gears[c.gear]
 local rp=u/k.R*gi*k.final*60/6.2832
 c.shift=math.max(0,c.shift-H)
 if not rev and c.shift==0 then
  if rp>1650+450*c.throttle and c.gear<8 then c.gear+=1 c.shift=.42 c.hold=.9
  elseif rp<860+330*c.throttle and c.gear>1 and c.hold<=0 then c.gear-=1 c.shift=.34 end
 end
 c.hold-=H
 local want=math.max(650+500*c.throttle*smooth(1.6,0,u),math.min(rp,2350))-(c.shift>0 and 140 or 0)
 c.rpm+=(want-c.rpm)*H*7
 local torque=.55+.45*smooth(550,1150,c.rpm)-.30*smooth(1600,2300,c.rpm)
 local force=math.min(c.throttle*k.torque*torque*gi*k.final*.86/k.R,k.power*.86/math.max(u,1.2))
 if rp>2300 or u>k.max then force*=.05 end
 if rev then force=v< -6 and 0 or -force end
 if settle or c.shift>0 then force=0 end
 return force,not settle and throttle<.02 and u>1 and 9000+2080*gi or 0
end
local function sub(c,gas,turn,settle)
 local k,q,p,v,om=c.kind,c.q,c.p,c.vel,c.om
 local f,u,r=q.RightVector,q.UpVector,-q.LookVector
 local cg=p+f*k.cg+u*k.y
 local F,T=V(0,-k.mass*G,0),Vector3.zero
 local speed=v:Dot(f)
 c.speed=speed
 local drive,drag=engine(c,k,speed,gas,turn,settle)
 local n=#c.wheels
 local m=k.mass/n
 local down=false
 for _,w in ipairs(c.wheels) do
  local pt=p+f*w.x+r*w.z
  local h=pt-u*k.sag
  local g=height(h.X,h.Z)
  w.point=V(pt.X,g,pt.Z)
  w.prev=w.comp
  w.comp=math.max(0,k.sag+(g-pt.Y)/math.max(u.Y,.35))
  w.lift=clamp(w.comp-k.sag,-.17,.26)
  w.st=k.steer[w.i]*c.steer
 end
 for i,w in ipairs(c.wheels) do
  if w.comp<=0 then w.spin+=speed/k.R*H continue end
  down=true
  local opposite=c.wheels[i%2==1 and i+1 or i-1]
  local load=clamp(k.spring*w.comp+900000*math.max(0,w.comp-.4)+k.damp*clamp((w.comp-w.prev)/H,-3,3)+k.bar*(w.comp-opposite.comp),0,k.mass*G*1.2)
  local arm=w.point-cg
  local patch=v+om:Cross(arm)
  local axis=f*math.cos(w.st)+r*math.sin(w.st)
  local normal=c.normal
  axis=(axis-normal*axis:Dot(normal)).Unit
  local side=normal:Cross(axis)
  local vl,vs=patch:Dot(axis),patch:Dot(side)
  local cap=.82*load
  local fx=drive/n-sign(vl)*(math.min(abs(vl)*m/H*.4,load*.011+drag/n)+math.min(abs(vl)*m/H*.45,c.brake*.72*load))
  local fs=-clamp(vs*m/H*.30,-cap,cap)
  local total=math.sqrt(fx*fx+fs*fs)
  local grip=total>cap and cap/total or 1
  w.spin=(w.spin+H*(vl/k.R*(c.brake>.85 and grip<1 and .3 or 1)+(grip<1 and sign(drive)*3 or 0)))%(2*math.pi)
  local force=(axis*fx+side*fs)*grip+normal*load
  F+=force T+=arm:Cross(force)
 end
 v+=(F-v*(4.4*v.Magnitude+60))*(H/k.mass)
 om=(om+q:VectorToWorldSpace(q:VectorToObjectSpace(T)/k.inertia)*H)*(1-H*(down and .35 or .05))
 if settle then v*=V(.9,1,.9) om*=V(1,.9,1) end
 local omega=om.Magnitude
 if omega>1e-7 then q=(CFrame.fromAxisAngle(om/omega,omega*H)*q):Orthonormalize() end
 c.q=q c.om=om c.vel=v
 c.p=cg+v*H-q.RightVector*k.cg-q.UpVector*k.y
 c.odo+=abs(speed)*H
end
local function init(c)
 local p=c.pos/.23
 local y=height(p.X,p.Z)
 local n=V(height(p.X-1,p.Z)-height(p.X+1,p.Z),2,height(p.X,p.Z-1)-height(p.X,p.Z+1)).Unit
 local dir=A(0,math.rad(90-c.az),0).RightVector
 local right=dir:Cross(n).Unit
 c.normal=n c.q=CFrame.fromMatrix(Vector3.zero,n:Cross(right),n,right)
 c.p=V(p.X,y-.02,p.Z) c.vel=Vector3.zero c.om=Vector3.zero
 local distance=c.odo
 for _=1,260 do sub(c,0,0,true) end
 c.odo=distance
 c.terrain=Land.active
end
function Drive.level(c)
 local lo,hi=math.huge,-math.huge
 local cf=A(0,-math.rad(c.az),0)
 for _,x in ipairs(c.kind.jack) do
  for _,z in ipairs({-1.5,1.5}) do
   local p=c.pos/.23+cf:VectorToWorldSpace(V(z,0,-x))
   local y=height(p.X,p.Z)
   lo=math.min(lo,y) hi=math.max(hi,y)
  end
 end
 return hi-lo
end
function Drive.step(c,dt,gas,turn,cars)
 local duration=c.kind.up
 c.dep=clamp(c.dep+(c.want and dt/duration or -dt/(duration*.8)),0,1)
 c.ready=c.dep>=1
 if c.dep>0 then
  c.speed=0 c.steer*=math.exp(-dt*3) c.q=nil c.acc=0 c.throttle=0
  c.rpm+=((c.ready and 700 or 1150)-c.rpm)*math.min(1,dt*3)
  for _,w in ipairs(c.wheels) do w.st=c.kind.steer[w.i]*c.steer w.lift=0 end
  return
 end
 if not c.q then init(c)
 elseif c.terrain~=Land.active then
  -- The terrain can finish loading while the player is already moving.
  c.p+=V(0,height(c.p.X,c.p.Z),0)
  c.terrain=Land.active
 end
 local x,z=c.p.X,c.p.Z
 c.normal=V(height(x-1,z)-height(x+1,z),2,height(x,z-1)-height(x,z+1)).Unit
 c.acc=math.min(c.acc+dt,.25)
 while c.acc>=H do
  c.acc-=H
  sub(c,gas,turn,false)
 end
 local p=V(c.p.X,0,c.p.Z)*.23
 local blocked=p.X< -395 or p.X>1580 or p.Z< -1430 or p.Z>470 or Land.y(p.X,p.Z)<-2.5
 for _,v in ipairs(cars) do if v~=c and near(p,c.pos,v.pos) then blocked=true break end end
 for _,v in ipairs(obstacles) do if near(p,c.pos,v) then blocked=true break end end
 if blocked or not (p.Magnitude<10000) or c.q.UpVector.Y<.45 then
  c.speed=0 c.q=nil c.pose=nil return
 end
 c.pos=p
 c.az=math.deg(math.atan2(c.q.RightVector.X,-c.q.RightVector.Z))%360
 c.pose=c.q*A(0,-math.pi/2,0)
 c.lift=clamp(c.p.Y-height(c.p.X,c.p.Z),-.3,.3)
end
return Drive
