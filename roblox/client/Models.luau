-- Browser MDL1 geometry, baked by bake.py. One editable resource per unique mesh.
local asset=game:GetService("AssetService")
local enc=game:GetService("EncodingService")
local V,C,A=Vector3.new,CFrame.new,CFrame.Angles
local M={cache={},resources={}}
local function compile(k,str)
 local b=enc:DecompressBuffer(enc:Base64Decode(buffer.fromstring(str)),Enum.CompressionAlgorithm.Zstd)
 task.wait()
 local mesh=assert(asset:CreateEditableMesh(),"mesh memory budget")
 local nv,nf=buffer.readu32(b,0),buffer.readu32(b,4)
 local verts,colors,uvs={},{},{}
 local p=8
 local function word()
  local a=buffer.readu16(b,p)
  p+=2
  return a
 end
 local lo,hi=V(1e5,1e5,1e5),V(-1e5,-1e5,-1e5)
 for i=1,nv do
  local pos=k.lo+V(word(),word(),word())*k.size/65535
  lo=lo:Min(pos) hi=hi:Max(pos)
  verts[i-1]=pos
 end
 local center=(lo+hi)*.5
 for i=0,nv-1 do verts[i]=mesh:AddVertex(verts[i]-center) end
 for i=1,nv do uvs[i-1]=mesh:AddUV(Vector2.new(word()/65535,word()/65535)) end
 for j=1,nf do
  local a,d,e,col=word(),word(),word(),word()
  if a~=d and d~=e and a~=e then
   local f=mesh:AddTriangle(verts[a],verts[d],verts[e])
   mesh:SetFaceUVs(f,{uvs[a],uvs[d],uvs[e]})
   if not k.skinImage then
    if not colors[col] then
     colors[col]=mesh:AddColor(Color3.fromRGB(math.floor(col/1024)*8+4,math.floor(col/32)%32*8+4,col%32*8+4),1)
    end
    local c=colors[col]
    mesh:SetFaceColors(f,{c,c,c})
   end
  end
 end
 local fixed=assert(asset:CreateEditableMeshAsync(Content.fromObject(mesh),{FixedSize=true}))
 mesh:Destroy()
 mesh=fixed
 local part=asset:CreateMeshPartAsync(Content.fromObject(mesh))
 part.Anchored=true part.CanCollide=false part.CanTouch=false part.CanQuery=false
 part.Color=Color3.new(1,1,1) part.Material=Enum.Material.SmoothPlastic
 if k.skinImage then part.TextureContent=Content.fromObject(k.skinImage) end
 table.insert(M.resources,mesh)
 return {source=part,center=center}
end
local function load(name,node)
 local id=name.."."..node
 if M.cache[id] then return M.cache[id] end
 local pack=require(script.Parent.Geometry[name])
 local k=pack[node]
 if pack.skin and not pack.skinImage then
  local raw=enc:DecompressBuffer(enc:Base64Decode(buffer.fromstring(pack.skin)),Enum.CompressionAlgorithm.Zstd)
  local side=pack.skinSize or 512
  local pixels=buffer.create(side*side*4)
  for i=0,side*side-1 do
   buffer.writeu8(pixels,i*4,buffer.readu8(raw,i*3))
   buffer.writeu8(pixels,i*4+1,buffer.readu8(raw,i*3+1))
   buffer.writeu8(pixels,i*4+2,buffer.readu8(raw,i*3+2))
   buffer.writeu8(pixels,i*4+3,255)
  end
  local im=assert(asset:CreateEditableImage({Size=Vector2.new(side,side)}))
  im:WritePixelsBuffer(Vector2.zero,im.Size,pixels)
  pack.skinImage=im
  table.insert(M.resources,im)
 end
 k.skinImage=pack.skinImage
 local pieces={pivot=k.pivot}
 for _,str in ipairs(k.blocks) do
  table.insert(pieces,compile(k,str))
 end
 M.cache[id]=pieces
 return pieces
end
local function put(parent,name,node,frame,scale,override)
 local list=load(name,node)
 for _,piece in ipairs(list) do
  local part=piece.source:Clone()
  part.Name=name.."."..node
  part.Size=part.Size*scale
  part.CFrame=frame*C(((override or list.pivot)+piece.center)*scale)
  part.Parent=parent
 end
end
local R=A(0,math.pi/2,0)
local function group(name)
 local model=Instance.new("Model")
 model.Name=name
 local p=Instance.new("Part")
 p.Name="Origin" p.Transparency=1 p.Size=V(.1,.1,.1) p.Anchored=true p.CanCollide=false p.CanQuery=false
 p.CFrame=C() p.Parent=model model.PrimaryPart=p
 return model
end
local function chassis(body,heavy)
 local base=heavy and "heavy" or "truck"
 put(body,base,"body",R,1.5)
 put(body,base,"jacks",R,1.5)
 for _,z in ipairs(heavy and {5.22,3.32,-1.90,-3.45,-5} or {3.62,1.72,-2.35,-3.95}) do
  for _,side in ipairs({-1,1}) do
   local f=R*C(V(z,heavy and .74 or .66,1.10*side)*1.5)*A(0,side==1 and math.pi or 0,0)
   put(body,"truck","wheel",f,heavy and 1.68 or 1.5,V())
  end
 end
end
function M.vehicle(i)
 local heavy=i>4
 local body,rack=group("Chassis"),group("Lift")
 chassis(body,heavy)
 if not heavy then put(body,"launcher","body",R,1.5) end
 local top=heavy and "heavy" or "launcher"
 local pivot=load(top,"erect").pivot
 put(rack,top,"erect",R,1.5,V())
 if not heavy then
  for j=0,3 do
   local delta=V(j>=2 and -.82 or 0,0,j%2==1 and -.81 or 0)
   put(rack,top,"cap0",R*C((delta-pivot)*1.5),1.5)
  end
 else
  local f=R*C((V(-6.77,5.2,0)-pivot)*1.5)*A(0,0,math.pi/2)
  put(rack,"strike",i==5 and "stozhar" or "pereb",f,1.5,V())
  if i==6 then put(rack,"strike","perel",f*C(4.125,0,0),1.5,V()) end
 end
 return {body=body,rack=rack,hinge=R:VectorToWorldSpace(pivot*1.5)}
end
function M.cabin()
 local cab=group("Interior")
 for _,n in ipairs({"body","steer","cover","btn"}) do put(cab,"cabin",n,R,1.5) end
 return cab
end
function M.base(folder)
 for _,q in ipairs({{"radar",-170,-410,150},{"eos",-252,-352,60},{"cmd",-330,-430,118},{"support",-395,-490,100}}) do
  local body=group(q[1])
  chassis(body,false)
  put(body,q[1],"body",R,1.5)
  local cf=C(q[2]*.23,0,-q[3]*.23)*A(0,-math.rad(q[4]),0)
  if q[1]=="radar" then
   local ant=group("Radar")
   put(ant,"radar","ant",R,1.5,V())
   M.ant=ant M.post=cf*R*C(load("radar","ant").pivot*1.5)
   ant.Parent=folder
  elseif q[1]=="eos" then
   for _,n in ipairs({"yaw","pitch"}) do put(body,"eos",n,R,1.5) end
  end
  body:PivotTo(cf) body.Parent=folder
 end
 for _,q in ipairs({{"tent",-88,94},{"tent",-98,104},{"gen",-69,89},{"cont",-79,120},{"light",-39,89},{"crates",-92,112}}) do
  put(folder,"props",q[1],C(q[2],0,q[3]),1.5,V())
 end
end
function M.preload()
 for _,n in ipairs({"shershen","stryzh","kometa","gadyuka","blysk","berkut","sokil","blip"}) do load("missiles",n) end
 for _,n in ipairs({"body","ant"}) do load("barge",n) end
end
function M.actor(x)
 local k=x.key or x.k
 local node=k=="perel" and "pereb" or k
 local source=x.site and "barge" or (k=="perel" or k=="stozhar") and "strike" or "missiles"
 if x.site then node="body" end
 if not M.cache[source.."."..node] then return end
 local m=group(node)
 put(m,source,node,R,1.5,V())
 if x.site then put(m,"barge","ant",R,1.5) end
 if k=="perel" then put(m,"strike","perel",R*C(4.125,0,0),1.5,V()) end
 return m
end
-- Reuse the loaded meshes. The catalogue must not consume another mesh budget.
function M.exhibit(i)
 if i<=2 then
  local truck=M.vehicle(i==1 and 1 or 5)
  truck.rack:PivotTo(C(truck.hinge)*A(-1.32,0,0))
  truck.rack.Parent=truck.body
  return truck.body
 elseif i<=5 then
  local key=({"radar","eos","cmd"})[i-2]
  local vehicle=group(key)
  chassis(vehicle,false)
  put(vehicle,key,"body",R,1.5)
  if i==3 then put(vehicle,"radar","ant",R,1.5)
  elseif i==4 then
   put(vehicle,"eos","yaw",R,1.5)
   put(vehicle,"eos","pitch",R,1.5)
  end
  return vehicle
 end
 local key=({"barge","shershen","stryzh","kometa","gadyuka","blysk","blip","berkut","sokil","stozhar","perel"})[i-5]
 return M.actor({site=i==6,k=key})
end
return M
