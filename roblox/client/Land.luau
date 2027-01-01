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
function L.y(x,z)
 if not L.active then return 0 end
 local a,b=(x+552)/36.8,(z+966)/36.8
 if a<0 or a>=40 or b<0 or b>=40 then return 0 end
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
return L
