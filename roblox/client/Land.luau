-- Adapted from assets/terrain/c0, h0 and assets/tex/site. Attribution in licenses/DATA.md.
local E=game:GetService("EncodingService")
local A=game:GetService("AssetService")
local V,U=Vector3.new,Vector2.new
local L={}
local AIR,CX,CZ=1472,184,-230
local function decode(name)
 return E:DecompressBuffer(E:Base64Decode(buffer.fromstring(require(script.Parent.Geometry[name]))),Enum.CompressionAlgorithm.Zstd)
end
local function sample(raw,grid,offset,u,v)
 if u<0 or v<0 or u>1 or v>1 then return nil end
 local x,z=u*(grid-1),v*(grid-1)
 local i,j=math.min(grid-2,math.floor(x)),math.min(grid-2,math.floor(z))
 local fu,fv=x-i,z-j
 local function h(dx,dz)
  local n=buffer.readu8(raw,offset+(j+dz)*grid+i+dx)
  if n==0 then return -5 end
  return math.max(-3,(n-5)*.23)
 end
 if fu+fv<1 then return h(0,0)*(1-fu-fv)+h(1,0)*fu+h(0,1)*fv end
 return h(1,1)*(fu+fv-1)+h(1,0)*(1-fv)+h(0,1)*(1-fu)
end
local function airUV(x,z)
 return (x-(CX-AIR/2))/AIR,(z-(CZ-AIR/2))/AIR
end
local function regionUV(x,z)
 local span=AIR*3
 return (x-(CX-span/2))/span,(z-(CZ-span/2))/span
end
function L.y(x,z)
 if not L.active then return 0 end
 local u,v=airUV(x,z)
 local h=sample(L.raw,L.grid,4,u,v)
 if h then return h end
 if not L.region then return 0 end
 u,v=regionUV(x,z)
 return sample(L.region,L.regionGrid,4,u,v) or 0
end
local function paint(raw,grid,tex)
 local pixels=buffer.create(tex*tex*4)
 local src=4+grid*grid
 for i=0,tex*tex-1 do
  local k=src+i*3
  buffer.writeu8(pixels,i*4,buffer.readu8(raw,k))
  buffer.writeu8(pixels,i*4+1,buffer.readu8(raw,k+1))
  buffer.writeu8(pixels,i*4+2,buffer.readu8(raw,k+2))
  buffer.writeu8(pixels,i*4+3,255)
 end
 local im=assert(A:CreateEditableImage({Size=U(tex,tex)}))
 im:WritePixelsBuffer(U(),U(tex,tex),pixels)
 return im
end
local function surface(parent,name,raw,grid,offset,u0,v0,u1,v1,steps,cx,cz,span,image,atlas)
 local mesh=assert(A:CreateEditableMesh())
 local vertices,uv={},{}
 local function tri(a,b,c)
  mesh:SetFaceUVs(mesh:AddTriangle(vertices[a],vertices[b],vertices[c]),{uv[a],uv[b],uv[c]})
 end
 for j=0,steps do
  for i=0,steps do
   local n=j*(steps+1)+i
   local lu,lv=i/steps,j/steps
   local u,v=u0+(u1-u0)*lu,v0+(v1-v0)*lv
   vertices[n]=mesh:AddVertex(V((lu-0.5)*span,sample(raw,grid,offset,u,v) or -5,(lv-0.5)*span))
   uv[n]=mesh:AddUV(atlas and U(u,v) or U(lu,lv))
   if i>0 and j>0 then
    local w=steps+1
    tri(n-w-1,n-1,n-w)
    tri(n-1,n,n-w)
   end
  end
 end
 local fixed=A:CreateEditableMeshAsync(Content.fromObject(mesh),{FixedSize=true})
 if fixed then mesh:Destroy() mesh=fixed end
 local part=A:CreateMeshPartAsync(Content.fromObject(mesh))
 part.Anchored=true part.CanCollide=false part.CanQuery=false
 part.TextureContent=Content.fromObject(image)
 part.Color=Color3.new(1,1,1)
 part.Material=Enum.Material.SmoothPlastic
 part.CFrame=CFrame.new(cx,0,cz)
 part.Name=name
 part.Parent=parent
 return mesh,part
end
function L.load(parent)
 local b=decode("Coast")
 L.raw=b
 L.grid=buffer.readu16(b,0)
 local tex=buffer.readu16(b,2)
 local im=paint(b,L.grid,tex)
 L.mesh=surface(parent,"Airfield",b,L.grid,4,0,0,1,1,L.grid-1,CX,CZ,AIR,im,false)
 L.image=im
 L.active=true
end
function L.expand(parent)
 local b=decode("Region")
 L.region=b
 L.regionGrid=buffer.readu16(b,0)
 local tex=buffer.readu16(b,2)
 local im=paint(b,L.regionGrid,tex)
 local tiles={}
 L.ring={image=im,tiles=tiles}
 local steps=16
 for z=-1,1 do
  for x=-1,1 do
   if z==0 and x==0 then continue end
   local u0,v0=(x+1)/3,(z+1)/3
   local mesh,part=surface(parent,"CoastTile",b,L.regionGrid,4,u0,v0,u0+1/3,v0+1/3,steps,CX+x*AIR,CZ+z*AIR,AIR,im,true)
   table.insert(tiles,{mesh=mesh,part=part})
  end
 end
end
return L
