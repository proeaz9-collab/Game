-- Flat satellite view. Coordinates use east and north in the original scene.
local D=require(script.Parent.Data)
local art=require(script.Parent.Artwork)
local M={e=1500,n=2500,mpp=60}
local o=UDim2.fromOffset
local rgb=Color3.fromRGB
local paper,blue,green,red,gold=rgb(241,245,239),rgb(139,214,255),rgb(149,241,167),rgb(255,131,102),rgb(255,207,105)
local layers,marks,rings={},{},{}
local host,scale,caption,bar,help
local function label(parent,size)
 local b=Instance.new("TextLabel")
 b.BackgroundTransparency=1 b.TextColor3=paper b.TextStrokeTransparency=.08
 b.TextStrokeColor3=rgb(6,13,17) b.TextSize=size b.Font=Enum.Font.Roboto
 b.AnchorPoint=Vector2.new(.5,.5) b.Text="" b.Parent=parent
 return b
end
function M.init(parent,uiScale)
 host=parent scale=uiScale host.ClipsDescendants=true
 for _,k in ipairs({2,1,0,3}) do
  local im=Instance.new("ImageLabel")
  im.AnchorPoint=Vector2.new(.5,.5) im.BackgroundTransparency=1 im.Parent=host
  im.ImageColor3=rgb(182,195,199)
  table.insert(layers,{im=im,key=k,width=({[0]=40960,163840,655360,3000})[k]})
 end
 for i=1,7 do
  local f=Instance.new("Frame")
  f.AnchorPoint=Vector2.new(.5,.5) f.BackgroundTransparency=1 f.Parent=host
  Instance.new("UICorner",f).CornerRadius=UDim.new(1,0)
  local stroke=Instance.new("UIStroke",f)
  stroke.Color=paper stroke.Transparency=.69
  rings[i]=f
 end
 bar=Instance.new("Frame") bar.BorderSizePixel=0 bar.BackgroundColor3=paper bar.Parent=host
 caption=label(host,15) caption.Size=o(122,22)
 help=label(host,14) help.Position=o(442,599) help.Size=o(472,26)
 local north=label(host,18) north.Text="↑ Пн" north.Position=o(651,26) north.Size=o(65,28)
end
local function coords(x)
 if x.site then return math.sin(math.rad(x.az))*x.radius*1000,math.cos(math.rad(x.az))*x.radius*1000 end
 if x.map then return x.map.X,-x.map.Z end
 return x.pos.X/.23,-x.pos.Z/.23
end
function M.area(s,k)
 M.preset=k
 M.e,M.n,M.mpp=1500,2500,9000/254
 if k==3 then
  M.e,M.n=coords(s.cars[s.car]) M.mpp=420/254
 elseif k==1 then
  local a,b,c,d=-9000,9000,-6000,9000
  if not next(s.sites) then a=-90000 d=60000 end
  for _,v in pairs(s.sites) do
   local e,n=coords(v)
   a,b,c,d=math.min(a,e),math.max(b,e),math.min(c,n),math.max(d,n)
  end
  M.e,M.n,M.mpp=(a+b)/2,(c+d)/2,math.max((b-a)/571,(d-c)/508,20)
 elseif k==0 then
  for _,v in ipairs(s.targets) do
   if v.site then M.area(s,1) return end
   if v.contact then
    local e,n=coords(v)
    M.mpp=math.max(M.mpp,math.abs(e-M.e)/301,math.abs(n-M.n)/276)
   end
  end
 end
end
function M.zoom(k)
 M.mpp=math.clamp(M.mpp*k,.8,1500)
end
function M.pan(dx,dy,mouse)
 local step=M.mpp/(mouse and scale.Scale or 1)
 M.e=math.clamp(M.e+dx*step,-327680,327680)
 M.n=math.clamp(M.n-dy*step,-327680,327680)
end
local function xy(e,n)
 return 345.5+(e-M.e)/M.mpp,310-(n-M.n)/M.mpp
end
local used=0
local function mark(x,y,s,color,size,action,angle)
 if x<0 or y<0 or x>691 or y>620 then return end
 used+=1
 local row=marks[used]
 if not row then
  row={icon=label(host,17)}
  local tap=Instance.new("TextButton")
  tap.BackgroundTransparency=1 tap.Text="" tap.Size=o(30,30) tap.AnchorPoint=Vector2.new(.5,.5)
  tap.Selectable=false tap.Parent=host
  tap.Activated:Connect(function() if row.action then M.dispatch(row.action) end end)
  row.tap=tap marks[used]=row
 end
 local b=row.icon
 b.Visible=true b.Position=o(x,y) b.Size=o(210,26) b.Text=s b.TextColor3=color
 b.TextSize=size or 16 b.Rotation=angle or 0
 row.tap.Visible=action~=nil row.tap.Position=b.Position row.action=action
end
function M.draw(s,pad)
 local m=M.mpp
 for _,layer in ipairs(layers) do
  local w=layer.width/m
  local x,y=xy(0,layer.key==3 and -200 or 0)
  local b=layer.im
  b.Visible=w>=75 and w<32000 and math.abs(x-346)<346+w/2 and math.abs(y-310)<310+w/2
  if b.Visible then
   if not layer.loaded then art(b,"Atlas"..layer.key) layer.loaded=true end
   b.Position=o(x,y) b.Size=o(w,w)
  end
 end
 local step=100000
 for _,v in ipairs({100,200,500,1000,2000,5000,10000,20000,50000,100000,200000}) do
  if v/m>=72 then step=v break end
 end
 local r=step/m
 local a,b=xy(-170,-410)
 used=0
 for i,f in ipairs(rings) do
  f.Visible=i*r<950
  f.Position=o(a,b) f.Size=o(i*r*2,i*r*2)
 end
 bar.Position=o(18,601) bar.Size=o(r,3)
 caption.Position=o(18+r/2,585)
 caption.Text=step>=1000 and (step/1000).." км" or step.." м"
 help.Text=pad and "L1 / R1  район     ← →  масштаб     ○  закрити" or "Перетягніть мапу   •   Колесо миші змінює масштаб"
 local occupied={}
 local function note(x,y,str,color)
  x=math.clamp(x,70,621)
  for _,dy in ipairs({0,-21,21,-42,42,63,-63}) do
   local py=y+dy
   local free=py>16 and py<571
   for _,p in ipairs(occupied) do
    if math.abs(x-p[1])<130 and math.abs(py-p[2])<20 then free=false break end
   end
   if free then table.insert(occupied,{x,py}) mark(x,py,str,color,15) return end
  end
 end
 for _,key in ipairs({"center","port","power","oil","field","battery"}) do
  local p=D.PLACES[key]
  local x,y=xy(p.e,p.n)
  if x>0 and x<691 and y>0 and y<620 then
   local color=s.hp[key]>60 and green or s.hp[key]>0 and gold or red
   mark(x,y,"□",color,23)
   if m<90 or key=="center" then
    note(x+((key=="center" or key=="battery") and -77 or 77),y,p.name.."  "..math.round(s.hp[key]).."%",color)
   end
  end
 end
 if s.lesson==1 then
  local x,y=xy(s.goal.X/.23,-s.goal.Z/.23)
  mark(x,y,"◎",gold,25)
  if x>0 and x<691 then note(x,y-20,"Позиція",gold) end
 end
 for i,v in ipairs(s.cars) do
  if m<9 or s.car==i then
   local x,y=xy(coords(v))
   mark(x,y,"▲",s.car==i and paper or blue,18,"car"..i,v.az)
   if m<9 and x>0 and x<691 then note(x,y+20,i<=4 and "ПУ-"..i or "Віз-"..(i-4),blue) end
  end
 end
 for i,v in ipairs(s.targets) do
  if v.site or v.contact then
   for _,p in ipairs(v.history or {}) do
    if typeof(p)=="Vector3" then
     local x,y=xy(p.X*1000,-p.Z*1000)
     mark(x,y,"·",red,15)
    end
   end
   local x,y=xy(coords(v))
   mark(x,y,v.site and "◆" or "●",red,19,"target"..i)
   if s.target==v then mark(x,y,"[     ]",paper,20) end
   if x>0 and x<691 and y>0 and y<620 then note(x,y-21,v.name,red) end
  end
 end
 for i=used+1,#marks do marks[i].icon.Visible=false marks[i].tap.Visible=false end
end
return M
