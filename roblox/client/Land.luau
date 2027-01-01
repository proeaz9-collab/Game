-- Adapted from assets/terrain/c0, h0 and assets/tex/site. Attribution in licenses/DATA.md.
local E=game:GetService("EncodingService")
local A=game:GetService("AssetService")
local V,U=Vector3.new,Vector2.new
local L={}
local function height(i,j)
 local h=buffer.readu8(L.raw,j*41+i)
 if h==0 then return -5 end
 return math.max(-3,(h-5)*.23)
end
local function regionalHeight(b,i,j)
 local h=buffer.readu8(b,j*61+i)
 if h==0 then return -5 end
 return (h-5)*.23
end
function L.y(x,z)
 if not L.active then return 0 end
 local a,b=(x+552)/36.8,(z+966)/36.8
 if a<0 or a>=40 or b<0 or b>=40 then
  if not L.region then return 0 end
  a,b=10+a/4,10+b/4
  if a<0 or a>=30 or b<0 or b>=30 then return 0 end
  local i,j=math.floor(a),math.floor(b)
  local u,v=a-i,b-j
  local function h(dx,dz) return regionalHeight(L.region,2*(i+dx),2*(j+dz)) end
  if u+v<1 then return h(0,0)*(1-u-v)+h(1,0)*u+h(0,1)*v end
  return h(1,1)*(u+v-1)+h(1,0)*(1-v)+h(0,1)*(1-u)
 end
 local i,j=math.floor(a),math.floor(b)
 local u,v=a-i,b-j
 local h=height(i,j)
 if u+v<1 then return h*(1-u-v)+height(i+1,j)*u+height(i,j+1)*v end
 return height(i+1,j+1)*(u+v-1)+height(i+1,j)*(1-v)+height(i,j+1)*(1-u)
end
function L.load(parent)
 local b=E:DecompressBuffer(E:Base64Decode(buffer.fromstring(require(script.Parent.Geometry.Coast))),Enum.CompressionAlgorithm.Zstd)
 L.raw=b
 local pixels=buffer.create(512*512*4)
 local colors={}
 for i=0,95 do
  local k=1681+3*i
  colors[i]=buffer.readu8(b,k)+256*buffer.readu8(b,k+1)+65536*buffer.readu8(b,k+2)+4278190080
 end
 for i=0,512*512-1 do buffer.writeu32(pixels,4*i,colors[buffer.readu8(b,1969+i)]) end
 local im=assert(A:CreateEditableImage({Size=U(512,512)}))
 im:WritePixelsBuffer(U(),U(512,512),pixels)
 local mesh=assert(A:CreateEditableMesh())
 local vertices,uv={},{}
 local function tri(a,b,c)
  local face=mesh:AddTriangle(vertices[a],vertices[b],vertices[c])
  mesh:SetFaceUVs(face,{uv[a],uv[b],uv[c]})
 end
 for j=0,40 do
  for i=0,40 do
   local n=j*41+i
   vertices[n]=mesh:AddVertex(V((i-20)*36.8,height(i,j),(j-20)*36.8))
   uv[n]=mesh:AddUV(U(i/40,j/40))
   if i>0 and j>0 then tri(n-42,n-1,n-41) tri(n-1,n,n-41) end
  end
 end
 local fixed=A:CreateEditableMeshAsync(Content.fromObject(mesh),{FixedSize=true})
 if fixed then mesh:Destroy() mesh=fixed end
 local surface=A:CreateMeshPartAsync(Content.fromObject(mesh))
 surface.Anchored=true surface.CanCollide=false surface.CanQuery=false
 surface.TextureContent=Content.fromObject(im)
 surface.Color=Color3.new(1,1,1)
 surface.CFrame=CFrame.new(184,0,-230)
 surface.Name="Airfield"
 surface.Parent=parent
 L.mesh=mesh L.image=im L.active=true
end
function L.expand(parent)
 local b=E:DecompressBuffer(E:Base64Decode(buffer.fromstring(require(script.Parent.Geometry.Region))),Enum.CompressionAlgorithm.Zstd)
 local pixels=buffer.create(256*256*4)
 local colors={}
 for i=0,63 do
  local k=3721+3*i
  colors[i]=buffer.readu8(b,k)+256*buffer.readu8(b,k+1)+65536*buffer.readu8(b,k+2)+4278190080
 end
 for i=0,256*256-1 do buffer.writeu32(pixels,4*i,colors[buffer.readu8(b,3913+i)]) end
 local im=assert(A:CreateEditableImage({Size=U(256,256)}))
 im:WritePixelsBuffer(U(),U(256,256),pixels)
 local tiles={}
 L.ring={image=im,tiles=tiles}
 for z=-1,1 do
  for x=-1,1 do
   if z==0 and x==0 then continue end
   local mesh=assert(A:CreateEditableMesh())
   local v,uv={},{}
   local function tri(i,j,k)
    mesh:SetFaceUVs(mesh:AddTriangle(v[i],v[j],v[k]),{uv[i],uv[j],uv[k]})
   end
   for j=0,10 do
    for i=0,10 do
     local n=j*11+i
     local a,c=2*i+(x+1)*20,2*j+(z+1)*20
     v[n]=mesh:AddVertex(V((i-5)*147.2,regionalHeight(b,a,c),(j-5)*147.2))
     uv[n]=mesh:AddUV(U(a/60,c/60))
     if i>0 and j>0 then tri(n-12,n-1,n-11) tri(n-1,n,n-11) end
    end
   end
   local fixed=assert(A:CreateEditableMeshAsync(Content.fromObject(mesh),{FixedSize=true}))
   mesh:Destroy()
   local surface=A:CreateMeshPartAsync(Content.fromObject(fixed))
   surface.Anchored=true surface.CanCollide=false surface.CanQuery=false
   surface.TextureContent=Content.fromObject(im)
   surface.Color=Color3.new(1,1,1)
   surface.CFrame=CFrame.new(184+x*1472,0,-230+z*1472)
   surface.Name="CoastTile"
   table.insert(tiles,{mesh=fixed,part=surface})
  end
 end
 L.region=b
 for _,tile in ipairs(tiles) do tile.part.Parent=parent end
end
return L
