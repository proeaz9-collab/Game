local E=game:GetService("EncodingService")
local A=game:GetService("AssetService")
local cache={}
local function decode(name)
 local raw=E:DecompressBuffer(E:Base64Decode(buffer.fromstring(require(script.Parent.Pictures[name]))),Enum.CompressionAlgorithm.Zstd)
 local w,h=buffer.readu16(raw,0),buffer.readu16(raw,2)
 local colors={}
 for i=0,255 do
  local k=4+i*3
  colors[i]=buffer.readu8(raw,k)+256*buffer.readu8(raw,k+1)+65536*buffer.readu8(raw,k+2)+4278190080
 end
 local pixels=buffer.create(w*h*4)
 for i=0,w*h-1 do buffer.writeu32(pixels,4*i,colors[buffer.readu8(raw,772+i)]) end
 local size=Vector2.new(w,h)
 local im=assert(A:CreateEditableImage({Size=size}))
 im:WritePixelsBuffer(Vector2.zero,size,pixels)
 cache[name]=im
 return im
end
return function(label,name)
 local ok,err=pcall(function()
  label.ImageContent=Content.fromObject(cache[name] or decode(name))
 end)
 if not ok then warn("Artwork unavailable",name,err) end
 label.Visible=ok
end
