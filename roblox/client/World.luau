local Horizon=require(script.Parent.Horizon)
local Sim=require(script.Parent.Simulation)
local L=game:GetService("Lighting")
local V,C,A=Vector3.new,CFrame.new,CFrame.Angles
local rgb=Color3.fromRGB
local dark,olive,green,steel,glass,light,amber=rgb(31,37,38),rgb(89,98,65),rgb(61,76,55),rgb(157,163,150),rgb(33,62,78),rgb(236,232,205),rgb(255,162,62)
local metal,neon=Enum.Material.Metal,Enum.Material.Neon
local W={}
local Land=require(script.Parent.Land)
local folder=Instance.new("Folder",workspace)
folder.Name="Coast"
local function part(root,size,cf,color,mat,shape)
 local p=Instance.new("Part")
 p.Anchored=true p.CanCollide=false p.CanTouch=false p.CanQuery=false
 p.Size=size p.CFrame=cf p.Color=color p.Material=mat or Enum.Material.SmoothPlastic
 if shape then p.Shape=shape end
 p.Parent=root
 return p
end
local flat={}
local function box(x,y,z,w,h,d,color,mat)
 local p=part(folder,V(w,h,d),C(x,y,z),color,mat)
 if y>=-2 and y<.4 then table.insert(flat,p) end
 return p
end
local function model(name)
 local m=Instance.new("Model",folder) m.Name=name return m
end
local function truck(heavy)
 local m=model(heavy and "Віз" or "Щит")
 local function b(x,y,z,w,h,d,col,mat)
  return part(m,V(w,h,d),C(x,y,z),col,mat or metal)
 end
 m.PrimaryPart=b(0,1.8,0,4.6,1.1,15,green)
 b(0,2.1,-6,4.8,2.8,3.8,olive)
 b(0,3.46,-6,4.95,.25,4,green)
 b(0,2.75,-7.94,4.25,1,.12,glass)
 b(0,2.75,-8.04,.13,1,.1,olive)
 b(0,1.55,-7.96,2.6,.85,.12,dark)
 for j=1,4 do b(0,1.12+j*.18,-8.04,2.6,.07,.09,steel) end
 b(0,.95,-8,5,.32,.4,green)
 b(0,2.94,-3,4.4,1.4,1.8,green)
 for _,i in ipairs({-1,1}) do
  b(i*1.91,1.5,-8,.66,.38,.12,light,neon)
  b(i*2.43,2.72,-6,.12,.97,2.6,glass)
  b(i*2.8,2.85,-7.5,.3,.62,.24,dark)
  b(i*2.42,2.33,1,.22,.2,13,olive)
  b(i*1.95,1.65,7.56,.62,.25,.14,rgb(228,63,38),neon)
  for _,z in ipairs({-5.9,-2.88,3.2,6}) do
   part(m,V(1,2.38,2.38),C(i*2.08,1.2,z),dark,Enum.Material.Rubber,Enum.PartType.Cylinder)
   part(m,V(.22,1.25,1.25),C(i*2.59,1.2,z),olive,metal,Enum.PartType.Cylinder)
  end
 end
 b(-2,5,-2,.08,4,.08,dark)
 local rack=model("Rack")
 rack.PrimaryPart=part(rack,V(4,.42,10),C(),green,metal)
 for i=1,(heavy and 2 or 4) do
  local x=heavy and (i-1.5)*2 or ((i-1)%2-.5)*1.8
  local y=heavy and 1.25 or (.98+math.floor((i-1)/2)*1.64)
  local r=heavy and 1.98 or 1.54
  for _,j in ipairs({0,-4.9,4.9,-2.8,2.8}) do
   local width=j==0 and r or r+.12
   part(rack,V(j==0 and 10 or .3,width,width),C(x,y,j)*A(0,math.pi/2,0),j==0 and olive or green,metal,Enum.PartType.Cylinder)
  end
 end
 return {body=m,rack=rack}
end
local rng=Random.new(77)
local function rand(a,b) return rng:NextNumber(a,b) end
for ix=-3,3 do
 for iz=-3,3 do
  box(ix*1800,-8,iz*1800,1800,9,1800,rgb(44,102,126),Enum.Material.SmoothPlastic)
 end
end
local plain=box(600,-3,0,2040,6,3000,rgb(120,133,75),Enum.Material.Grass)
box(-423,-2,0,28,2,3000,rgb(203,180,132),Enum.Material.Sand)
box(600,-2,1500,2040,2,32,rgb(203,180,132),Enum.Material.Sand)
for i=1,240 do
 box(rand(-3200,-600),-3.45,rand(-3000,1600),rand(.8,2),.04,rand(6,44),rgb(66,128,149))
end
local trees=Instance.new("Folder",folder)
trees.Name="Trees"
for i=1,220 do
 local x,z=rand(-900,2100),rand(-1800,1600)
 if z< -85 or z>310 or x>120 or x< -190 then
  local tree=Instance.new("Model",trees)
  tree.Name="Tree"
  local trunk=part(tree,V(1.6,9,1.6),C(x,4.5,z),rgb(82,67,45),Enum.Material.Wood)
  local crown=part(tree,V(11,9,11),C(x,11,z),i%2==1 and rgb(54,86,48) or rgb(68,96,52),Enum.Material.Grass,Enum.PartType.Ball)
  part(tree,V(7,6,7),C(x+2.2,13.2,z-1.4),rgb(62,92,50),Enum.Material.Grass,Enum.PartType.Ball)
  tree.PrimaryPart=trunk
  crown.Name="Crown"
 end
end
box(47,.11,-135,40,.2,470,rgb(75,81,81),Enum.Material.Concrete)
for i=-18,5 do
 box(47,.23,i*18,1,.05,9,light)
 for _,side in ipairs({-1,1}) do box(47+side*19,.3,i*18,.6,.4,.6,amber,neon) end
end
for _,p in ipairs({{47,46},{-44,177}}) do
 box(p[1],.07,p[2],350,.12,14,rgb(162,145,105),Enum.Material.Ground)
end
local road=V(-93,0,132)
local strip=part(folder,V(14,.12,road.Magnitude),CFrame.lookAt(V(2,.1,111),V(-44,.1,177)),rgb(162,145,105),Enum.Material.Ground)
-- Footprints and roads from the same CTY1 archive as the WebGL scene.
local function city()
 local codec=game:GetService("EncodingService")
 local data=codec:DecompressBuffer(codec:Base64Decode(buffer.fromstring(require(script.Parent.Geometry.City))),Enum.CompressionAlgorithm.Zstd)
 local buildings=buffer.readu16(data,0)
 local group=Instance.new("Folder",folder)
 group.Name="City"
 local walls={rgb(204,196,178),rgb(201,178,135),rgb(189,145,89),rgb(163,97,66),rgb(191,148,128),rgb(145,143,138),rgb(133,158,171),rgb(145,161,125),rgb(97,48,33)}
 local roofs={rgb(122,48,32),rgb(138,68,40),rgb(92,94,96),rgb(48,68,52),rgb(46,58,82),rgb(148,142,132)}
 local facade
 do
  local ok,im=pcall(function()
   local side=128
   local image=game:GetService("AssetService"):CreateEditableImage({Size=Vector2.new(side,side)})
   local bytes=buffer.create(side*side*4)
   for y=0,side-1 do
    for x=0,side-1 do
     local col,row=x%32,y%32
     local window=col>=6 and col<=25 and row>=6 and row<=24
     local frame=window and (col<=8 or col>=23 or row<=8 or row>=22 or col==15 or col==16)
     local k=(y*side+x)*4
     local r,g,b=206,198,184
     if window then r,g,b=frame and 176 or 36,frame and 174 or 48,frame and 166 or 58 end
     if row<2 or row>29 then r,g,b=r*.78,g*.78,b*.78 end
     buffer.writeu8(bytes,k,r) buffer.writeu8(bytes,k+1,g) buffer.writeu8(bytes,k+2,b) buffer.writeu8(bytes,k+3,255)
    end
   end
   image:WritePixelsBuffer(Vector2.zero,image.Size,bytes)
   return image
  end)
  if ok then facade=im else warn("Facade fallback",im) end
 end
 local function clad(body,seed)
  if not facade then return end
  local ok,err=pcall(function()
   for _,face in ipairs({Enum.NormalId.Front,Enum.NormalId.Back,Enum.NormalId.Left,Enum.NormalId.Right}) do
    local tex=Instance.new("Texture")
    tex.Face=face
    tex.ColorMapContent=Content.fromObject(facade)
    tex.StudsPerTileU=11.6
    tex.StudsPerTileV=12.4
    tex.Color3=walls[seed%9+1]
    tex.Parent=body
   end
  end)
  if not ok then facade=nil warn("Facade fallback",err) end
 end
 local function pitch(cf,w,d,h,color)
  local rise=math.min(3.4,math.min(w,d)*.28)
  local long,short=math.max(w,d),math.min(w,d)
  local along=w>=d
  local span=math.sqrt((short*.5)^2+rise*rise)
  local tilt=math.atan2(rise,short*.5)
  for _,side in ipairs({-1,1}) do
   local slab
   if along then
    slab=part(group,V(long+.4,.22,span),cf*C(0,h+rise*.5,side*short*.25)*A(side*tilt,0,0),color,Enum.Material.Slate)
   else
    slab=part(group,V(span,.22,long+.4),cf*C(side*short*.25,h+rise*.5,0)*A(0,0,-side*tilt),color,Enum.Material.Slate)
   end
   slab.Name="Roof"
  end
  for _,side in ipairs({-1,1}) do
   local hip
   if along then
    hip=part(group,V(span,.22,short*.72),cf*C(side*long*.28,h+rise*.42,0)*A(0,0,-side*tilt),color,Enum.Material.Slate)
   else
    hip=part(group,V(short*.72,.22,span),cf*C(0,h+rise*.42,side*long*.28)*A(side*tilt,0,0),color,Enum.Material.Slate)
   end
   hip.Name="Roof"
  end
 end
 for i=0,(buffer.len(data)-2)/13-1 do
  local b=2+i*13
  local x,z=buffer.readi16(data,b)*.0575,buffer.readi16(data,b+2)*.0575
  local w,d,h=buffer.readu16(data,b+4)*.023,buffer.readu16(data,b+6)*.023,buffer.readu16(data,b+8)*.023
  local angle=buffer.readi16(data,b+10)*.0001
  local seed=buffer.readu8(data,b+12)
  local y=Land.y(x,z)
  if y> -3.5 then
   local cf=C(x,y,z)*A(0,angle,0)
   if i<buildings then
    local wall=walls[seed%9+1]
    local glass=h>22 and seed%3==0
    local body=part(group,V(w,h+1,d),cf*C(0,h/2-.5,0),glass and rgb(46,78,96) or wall,glass and Enum.Material.Glass or Enum.Material.Concrete)
    if glass then body.Transparency=.18 else clad(body,seed) end
    if h<16 and math.min(w,d)>4 then
     pitch(cf,w,d,h,roofs[seed%6+1])
    else
     part(group,V(w+.4,.28,d+.4),cf*C(0,h+.05,0),glass and rgb(58,64,70) or roofs[seed%6+1],Enum.Material.Slate)
     if h>16 then part(group,V(w*.55,1.1,d*.55),cf*C(0,h+.7,0),glass and rgb(52,70,82) or wall,Enum.Material.Concrete) end
    end
   else
    local a,c=(cf*C(-w/2,0,0)).Position,(cf*C(w/2,0,0)).Position
    local dy1,dy2=Land.y(a.X,a.Z),Land.y(c.X,c.Z)
    local surface=cf*C(0,(dy1+dy2)/2-y+.036,0)*A(0,0,math.atan2(dy2-dy1,w))
    part(group,V(w,.07,d),surface,rgb(98,98,90),Enum.Material.Concrete)
   end
  end
  if i%200==199 then task.wait() end
 end
 print("City ready",#group:GetChildren())
end
for i=1,4 do
 box(-290,5,i*39-70,32,10,20,green,metal)
 box(-290,10,i*39-70,34,1,22,steel,metal)
 box(-273.9,4,i*39-70,.2,8,13,dark)
end
local mast=box(-39,9,94,2,18,2,dark,metal)

local dish=box(-39,19,94,17,7,1,green,metal)
local M=require(script.Parent.Models)
local cars={}
for i=1,6 do cars[i]=truck(i>4) end
task.spawn(function()
 local ok,err=pcall(function()
  for i=1,6 do
   local v=M.vehicle(i)
   cars[i].body:Destroy() cars[i].rack:Destroy()
   v.body.Parent=folder v.rack.Parent=folder
   cars[i]=v
   if i==1 then W.cab=M.cabin() W.cab.Parent=folder end
  end
  M.base(folder)
  M.preload()
  W.loaded=true
  print("MDL1 ready",#M.resources)
  Land.load(folder)
  print("Coast ready")
  plain:Destroy() strip:Destroy()
  for _,p in ipairs(flat) do p:Destroy() end
  local extended,why=pcall(Land.expand,folder)
  if not extended then
  warn("Region fallback",why)
  box(1270,-3,0,700,6,3000,rgb(120,133,75),Enum.Material.Grass)
  box(200,-3,-1233,1440,6,534,rgb(120,133,75),Enum.Material.Grass)
  box(200,-3,1003,1440,6,994,rgb(120,133,75),Enum.Material.Grass)
  else print("Region ready",#Land.ring.tiles) end
  task.spawn(function() local built,reason=pcall(Horizon.load,folder) if not built then warn("Sky fallback",reason) else print("Sky ready") end end)
  for _,child in ipairs(folder:GetChildren()) do
   if child:IsA("BasePart") and child.Name=="Part" and child.Position.Y>=1 and child.Size.X<90 then
    local dy=Land.y(child.Position.X,child.Position.Z)
    if dy<=-3.5 then child:Destroy() else child.Position+=V(0,dy,0) end
   end
  end
  for _,tree in ipairs(trees:GetChildren()) do
   local root=tree.PrimaryPart
   if root then
    local dy=Land.y(root.Position.X,root.Position.Z)
    if dy<=-3.5 then tree:Destroy() else tree:PivotTo(tree:GetPivot()+V(0,dy,0)) end
   end
  end
 end)
 if not ok then warn("MDL1 fallback",err) end
 city()
end)
local headlights={}
for i=1,6 do
 local source=box(0,-20,0,.1,.1,.1,light)
 source.Transparency=1
 local lamp=Instance.new("SpotLight",source)
 lamp.Range=60 lamp.Brightness=5 lamp.Angle=72 lamp.Enabled=false
 headlights[i]=source
end
local cc=Instance.new("ColorCorrectionEffect",L)
local clouds=Instance.new("Clouds",workspace.Terrain)
clouds.Density=.72 clouds.Cover=.48
local atmosphere=Instance.new("Atmosphere",L)
atmosphere.Density=.12 atmosphere.Offset=.18 atmosphere.Haze=.08 atmosphere.Glare=.04
atmosphere.Color=rgb(168,196,222) atmosphere.Decay=rgb(78,118,158)
L.Brightness=2.05 L.GlobalShadows=true L.OutdoorAmbient=rgb(118,132,146)
L.FogStart=3200 L.FogEnd=11000
L.EnvironmentDiffuseScale=.7 L.EnvironmentSpecularScale=.4
local goal=part(folder,V(.25,11,11),C(0,-30,0),rgb(65,255,192),neon,Enum.PartType.Cylinder)
goal.Transparency=.33
local objects={}
local function item(x)
 local original=W.loaded and (x.site or x.start) and M.actor(x)
 x.provisional=not W.loaded and (x.site or x.start~=nil)
 local m=original or model(x.name or "Flight")
 if original then
  m.Parent=folder
  if x.target then
   part(m,V(.6,.6,3),C(0,0,5.45),amber,neon)
   local trail=Instance.new("Smoke",m.PrimaryPart)
   trail.Size=3 trail.Opacity=.5 trail.RiseVelocity=2
  end
 elseif x.site then
  m.PrimaryPart=part(m,V(43,8,86),C(),dark,metal)
  part(m,V(38,3,80),C(0,5,0),steel,metal)
  part(m,V(23,19,21),C(0,15,-24),green,metal)
  for i=-1,1 do part(m,V(7,26,7),C(i*10,18,11),olive,metal) end
 elseif x.start then
  local col=x.target and light or rgb(160,166,161)
  m.PrimaryPart=part(m,V(1.1,1.1,8),C(),col,metal)
  part(m,V(.74,.74,1.7),C(0,0,-4.75),dark,metal)
  part(m,V(x.low and 9 or 3,.18,1.8),C(0,0,2.2),col,metal)
  part(m,V(.18,2,1.6),C(0,.55,2.5),green)
  if x.target or not x.low then
   part(m,V(.9,.9,4),C(0,0,5.8),amber,neon)
   local smoke=Instance.new("Smoke",m.PrimaryPart)
   smoke.Size=3 smoke.Opacity=.45 smoke.RiseVelocity=2
  end
 else
  m.PrimaryPart=part(m,V(1,1,1),C(),amber,neon,Enum.PartType.Ball)
  local flash=Instance.new("PointLight",m.PrimaryPart)
  flash.Color=amber flash.Range=55
  local plume=part(m,V(1,1,1),C(),dark,Enum.Material.SmoothPlastic,Enum.PartType.Ball)
  plume.Name="Plume"
 end
 objects[x]=m
 return m
end
function W.weather(env)
 W.env=env
 L.ClockTime=env.hour
 L.Ambient=rgb(98,105,122)
 L.OutdoorAmbient=(env.hour>18 or env.hour<6) and rgb(108,120,142) or rgb(132,142,148)
 clouds.Cover=env.cov
 L.FogColor=env.hour<5 and rgb(45,57,79) or rgb(195,206,209)
end
function W.render(s,thermal,inside)
 Horizon.render(workspace.CurrentCamera,s.t,W.env,W.options[1])
 if M.ant then
  mast.Transparency=1 dish.Transparency=1
  M.ant:PivotTo(M.post*A(0,s.t*1.5,0))
 end
 goal.CFrame=C(s.lesson==1 and (s.goal+V(0,.4,0)) or V(0,-30,0))*A(0,0,math.pi/2)
 if W.options then
  L.GlobalShadows=W.options[1]>=2
  clouds.Enabled=W.options[1]>=3
  L.FogEnd=({1900,3000,5200,9200})[W.options[1]]
 end
 cc.Saturation=thermal and -1 or .08
 cc.Contrast=thermal and (s.black and .32 or .6) or .06
 cc.Brightness=thermal and (s.black and .24 or .08) or 0
 dish.CFrame=C(-39,19,94)*A(0,s.t*1.5,0)
 for i,c in ipairs(s.cars) do
  local level=A(0,-math.rad(c.az),0)
  local flat=math.clamp(c.dep/.28,0,1)
  flat=flat*flat*(3-2*flat)
  local cf=C(c.pos+V(0,Land.y(c.pos.X,c.pos.Z)+((c.lift or 0)*(1-flat)+.015*flat)*1.5,0))*(c.pose or level):Lerp(level,flat)
  c.cf=cf
  headlights[i].CFrame=cf*C(0,1.8,c.heavy and -11 or -8.6)
  headlights[i].SpotLight.Enabled=c.lamps==true
  local v=cars[i]
  local hide=inside and i==s.car and W.cab~=nil
  local f=math.clamp((c.dep-.24)/.76,0,1)
  f=f*f*(3-2*f)
  if v.hidden~=hide or v.last~=cf or v.r~=c.dep then
   v.hidden=hide
   if v.hinge then
    v.body:PivotTo(hide and C(0,-250,0) or cf)
    v.rack:PivotTo(cf*C(v.hinge)*A((f-1)*math.pi/2,0,0))
   else
   v.body:PivotTo(cf*C(0,1.8,0))
   v.rack:PivotTo(cf*C(0,3,7)*A(f*1.13,0,0)*C(0,0,-5))
   end
   v.last=cf v.r=c.dep
   if v.hinge and not hide then
    if not v.wheels then
     v.wheels={}
     for _,part in ipairs(v.body:GetChildren()) do
      if part.Name=="truck.wheel" then
       local offset=cf:ToObjectSpace(part.CFrame)
       local dist,index=math.huge,1
       for j,w in ipairs(c.wheels) do
        local d=(offset.Position-V(w.z,c.kind.R,-w.x)*1.5).Magnitude
        if d<dist then dist=d index=j end
       end
       table.insert(v.wheels,{part,offset,index})
      end
     end
    end
    for _,wheel in ipairs(v.wheels) do
     local offset=wheel[2]
     local state=c.wheels[wheel[3]]
     wheel[1].CFrame=cf*C(offset.Position+V(0,state.lift*1.5,0))*A(0,-state.st,0)*A(-state.spin,0,0)*offset.Rotation
    end
   end
  end
 end
 if W.cab then
  local c=s.cars[s.car]
  local origin=inside and c.cf*C(0,0,c.heavy and -2.4 or 0) or C(0,-200,0)
  W.cab:PivotTo(origin)
  if inside then
   if not W.steering then
    W.steering={}
    local center=C(-.93,2.85,-6.57)
    for _,part in ipairs(W.cab:GetChildren()) do
     if part.Name=="cabin.steer" then table.insert(W.steering,{part,(origin*center):ToObjectSpace(part.CFrame)}) end
    end
   end
   local rot=CFrame.fromAxisAngle(V(0,.84,.54).Unit,-c.steer*8)
   for _,w in ipairs(W.steering) do w[1].CFrame=origin*C(-.93,2.85,-6.57)*rot*w[2] end
  end
 end
 local live={}
 for _,list in ipairs({s.targets,s.shots,s.effects}) do
  for _,x in ipairs(list) do
   live[x]=true
   if W.loaded and x.provisional and objects[x] then
    objects[x]:Destroy()
    objects[x]=nil x.tint=nil
   end
   local m=objects[x] or item(x)
   local delta=x.pos-(x.prev or x.pos)
   if delta.Magnitude>.001 then x.dir=delta.Unit end
   x.prev=x.pos
   if x.start then
    local dir=x.dir or V(0,0,-1)
    m:PivotTo(CFrame.lookAt(x.pos,x.pos+dir))
    if thermal and not x.tint then
     local glow=Instance.new("Highlight")
     glow.DepthMode=Enum.HighlightDepthMode.Occluded glow.OutlineTransparency=1 glow.FillTransparency=.08
     glow.Adornee=m glow.Parent=m x.tint=glow
    end
    if x.tint then x.tint.Enabled=thermal x.tint.FillColor=s.black and Color3.new(0,0,0) or Color3.new(1,1,1) end
   else
    m:PivotTo(C(x.pos-(x.site and V(0,6,0) or V())))
    if not x.site then
     local f=math.min(1,x.age*1.9)
     m.PrimaryPart.Size=V(1,1,1)*(1+32*math.sqrt(f))
     m.PrimaryPart.Transparency=f*f
     m.PrimaryPart.Color=light:Lerp(rgb(251,88,25),f)
     m.PrimaryPart.PointLight.Brightness=7*(1-f)^3
     local g=x.age
     m.Plume.Size=V(32,25,32)*g+V(1,1,1)
     m.Plume.CFrame=C(x.pos+V(g*5,g*12,0))
     m.Plume.Transparency=1-.58*math.sin(math.pi*g)
    end
   end
  end
 end
 for x,m in pairs(objects) do if not live[x] then m:Destroy() objects[x]=nil x.tint=nil end end
end
return W
