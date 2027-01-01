-- Generate a seamless cube map by sampling one noise field in world space.
local asset=game:GetService("AssetService")
local V=Vector3.new
local H={}
local side=160
local function face(name)
 local im=assert(asset:CreateEditableImage({Size=Vector2.new(side,side)}))
 local bytes=buffer.create(side*side*4)
 for y=0,side-1 do
  if y%64==0 then task.wait() end
  for x=0,side-1 do
   local a,b=x*2/(side-1)-1,1-y*2/(side-1)
   local v=(name=="Front" and V(a,b,-1) or name=="Back" and V(-a,b,1) or name=="Left" and V(-1,b,-a) or name=="Right" and V(1,b,a) or name=="Up" and V(a,1,b) or V(a,-1,-b)).Unit
   local f,amp=0,.94
   local u,z=v.X*1.5/math.max(v.Y,.07),v.Z*1.5/math.max(v.Y,.07)
   for j=1,5 do f+=amp*math.noise(u,z,7.39) u*=2.04 z*=2.04 amp*=.55 end
   local opacity=math.clamp((f+.04)*5.2,0,1)*math.clamp(v.Y*10,0,1)
   local light=math.clamp(.88+f*.14,.55,1)
   local k=math.clamp(v.Y*1.15,0,1)^.62
   local off=(y*side+x)*4
   local function channel(i,base,top,cloud)
    buffer.writeu8(bytes,off+i,math.clamp((base+(top-base)*k)*(1-opacity)+cloud*light*opacity,0,255))
   end
   channel(0,156,34,252) channel(1,186,92,253) channel(2,214,168,255)
   buffer.writeu8(bytes,off+3,255)
  end
 end
 im:WritePixelsBuffer(Vector2.zero,im.Size,bytes)
 return im
end
local function veil(folder)
 local size=384
 local cloud=assert(asset:CreateEditableImage({Size=Vector2.new(size,size)}))
 local bytes=buffer.create(size*size*4)
 for y=0,size-1 do
  if y%48==0 then task.wait() end
  for x=0,size-1 do
   local a,b=2*math.pi*x/size,2*math.pi*y/size
   local u=math.cos(a)*3.4 local v=math.cos(b)*3.4 local z=2*math.sin(a)+1.7*math.sin(b)
   local f,amp=0,1
   for j=1,5 do f+=amp*math.noise(u,v,z) u*=2 v*=2 z*=2 amp*=.5 end
   local off=(y*size+x)*4
   local lum=math.clamp(210+math.noise(u/20,v/20,z/20)*60+f*40,170,255)
   buffer.writeu32(bytes,off,math.floor(lum)*65793)
   buffer.writeu8(bytes,off+3,math.clamp((f+.01)*590,0,250))
  end
 end
 cloud:WritePixelsBuffer(Vector2.zero,cloud.Size,bytes)
 local mesh=assert(asset:CreateEditableMesh())
 local vs,uv={},{}
 for i,v in ipairs({V(-940,0,-940),V(940,0,-940),V(940,0,940),V(-940,0,940)}) do
  vs[i]=mesh:AddVertex(v) uv[i]=mesh:AddUV(Vector2.new(v.X/1880+.5,v.Z/1880+.5))
 end
 for _,q in ipairs({{1,2,3},{1,3,4}}) do
  local a,b,c=table.unpack(q)
  local f=mesh:AddTriangle(vs[a],vs[b],vs[c])
  mesh:SetFaceUVs(f,{uv[a],uv[b],uv[c]})
 end
 local tile=asset:CreateMeshPartAsync(Content.fromObject(mesh))
 tile.Name="Cirrus" tile.Anchored=true tile.CastShadow=false tile.CanCollide=false tile.CanQuery=false tile.Material=Enum.Material.Neon
 tile.TextureContent=Content.fromObject(cloud)
 H.mesh=mesh H.cloud=cloud H.tiles={}
 for x=-2,2 do for z=-2,2 do
  local p=tile:Clone() p.Parent=folder table.insert(H.tiles,{p,V(x*1880,238,z*1880)})
 end end
 tile:Destroy()
end
function H.load(folder)
 local sky=Instance.new("Sky")
 for _,k in ipairs({"Front","Back","Left","Right","Up","Down"}) do
  H[k]=face(k)
  sky["Skybox"..k.."Content"]=Content.fromObject(H[k])
 end
 sky.Parent=game:GetService("Lighting") H.sky=sky
 veil(folder)
end
function H.render(cam,t,env,quality)
 if not H.sky then return end
 H.sky.SkyboxOrientation=V(0,t*.09,0)
 if H.tiles then
  local light=(env.hour>20 or env.hour<5) and Color3.fromRGB(55,63,87) or (env.hour>17 or env.hour<7) and Color3.fromRGB(231,177,124) or Color3.fromRGB(230,232,235)
  for _,q in ipairs(H.tiles) do
   q[1].Position=q[2]+V((t*3)%1880,0,0)
   q[1].Color=light
   q[1].Transparency=quality<2 and 1 or math.clamp(.52-env.cov*.16,.32,.62)
  end
 end
end
return H
