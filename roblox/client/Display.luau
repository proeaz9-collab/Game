local D=require(script.Parent.Data)
local Sim=require(script.Parent.Simulation)
local Guide=require(script.Parent.Guide)
local art=require(script.Parent.Artwork)
local ui={options={3,4,3,2,2},best={},scores={},range=3}
local gui=Instance.new("ScreenGui")
gui.ZIndexBehavior=Enum.ZIndexBehavior.Sibling
gui.Name="ShieldHUD" gui.IgnoreGuiInset=true gui.ResetOnSpawn=false gui.DisplayOrder=10
gui.Parent=game.Players.LocalPlayer:WaitForChild("PlayerGui")
local rgb,o=Color3.fromRGB,UDim2.fromOffset
local ink,paper,dim,slate,line,btn,blue,red,green,orange=rgb(16,24,28),rgb(230,235,234),rgb(163,176,180),rgb(24,34,38),rgb(50,64,69),rgb(38,53,60),rgb(125,180,211),rgb(232,116,90),rgb(140,191,143),rgb(216,181,102)
local function obj(kind,root,x,y,w,h,c)
 local p=Instance.new(kind)
 p.Position=o(x,y) p.Size=o(w,h) p.BorderSizePixel=0
 p.BackgroundColor3=c or ink p.BackgroundTransparency=c and 0 or 1
 p.Parent=root
 return p
end
local function box(...) return obj("Frame",...) end
local function txt(root,x,y,w,h,msg,size,color,bold,align,action)
 local t=obj(action and "TextButton" or "TextLabel",root,x,y,w,h)
 t.Text=msg t.TextSize=size or 16 t.TextColor3=color or paper
 t.Font=bold and Enum.Font.RobotoCondensed or Enum.Font.Roboto
 t.TextXAlignment=align or Enum.TextXAlignment.Left
 if action then
  t.Selectable=false
  t.Activated:Connect(function() if ui.dispatch then ui.dispatch(action) end end)
 end
 return t
end
local mid,right=Enum.TextXAlignment.Center,Enum.TextXAlignment.Right
local function button(root,x,y,w,h,msg,action,sz)
 local t=txt(root,x,y,w,h,msg,sz or 16,paper,false,mid,action)
 t.BackgroundColor3=btn t.BackgroundTransparency=0
 local edge=Instance.new("UIStroke",t)
 edge.ApplyStrokeMode=Enum.ApplyStrokeMode.Border edge.Color=line
 Instance.new("UICorner",t).CornerRadius=UDim.new(0,3)
 return t
end
local function style(t,on)
 t.BackgroundColor3=on and paper or btn t.TextColor3=on and ink or paper
end
local base=box(gui,0,0,1280,720)
base.AnchorPoint=Vector2.new(.5,.5) base.Position=UDim2.fromScale(.5,.5)
local scale=Instance.new("UIScale",base)
function ui.size(size) scale.Scale=math.min(size.X/1280,size.Y/720) end
local home=box(base,0,0,1280,720)
local sky=obj("ImageLabel",home,0,0,1280,720)
art(sky,"Backdrop")
function ui.backdrop(t)
 sky.ImageTransparency=math.clamp((t-7)/2,0,1)
end
local shade=box(home,0,0,1280,720,rgb(10,16,19))
local grad=Instance.new("UIGradient",shade)
grad.Transparency=NumberSequence.new({NumberSequenceKeypoint.new(0,.12),NumberSequenceKeypoint.new(.34,.32),NumberSequenceKeypoint.new(.66,.94),NumberSequenceKeypoint.new(1,.94)})
txt(home,51,42,480,60,"Щит над морем",50,paper,true)
local lead=txt(home,52,93,392,65,"Симулятор протиповітряної оборони. Радар, оптико-електронна станція, пускові на колесах і двадцять секунд на рішення.",17)
lead.TextWrapped=true
local rows={}
for i=1,9 do
 local m=D.MISSIONS[i]
 local y=168+(i-1)*44
 box(home,51,y,390,1,line)
 local p=button(home,51,y,390,44,"","pick"..i)
 local n=txt(p,12,0,260,44,m and m.name or "Нескінченна вахта",21,paper,true)
 local sub=txt(p,248,0,130,44,m and m.sub or "без кінця",15,dim,false,right)
 rows[i]={p,n,sub}
end
local nav={}
for i,v in ipairs({{"Редактор місій",51,585,126},{"Довідник",183,585,98},{"Налаштування",286,585,144},{"Керування",51,631,102},{"Про гру",162,631,90}}) do
 local b=button(home,v[2],v[3],v[4],36,v[1],"page"..i,16)
 b.BackgroundTransparency=.76 nav[i]=b
end
txt(home,52,679,458,25,"← →  Місія      ↑ ↓  Параметри      Enter / ✕  Почати",14,dim)
local card=box(home,811,151,430,547,ink)
card.BackgroundTransparency=.1
Instance.new("UICorner",card).CornerRadius=UDim.new(0,5)
local name=txt(card,22,13,386,37,"",28,paper,true)
local brief=txt(card,22,57,386,101,"",17)
brief.TextWrapped=true brief.TextYAlignment=Enum.TextYAlignment.Top
local map=obj("ImageLabel",card,22,160,384,192)
local facts={}
for i,key in ipairs({"Очікуємо","Боєкомплект","Платформи","Небо"}) do
 local y=359+(i-1)*24
 txt(card,22,y,100,24,key,14,dim)
 facts[i]=txt(card,112,y,294,24,"",15,paper,false,right)
end
local go=button(card,22,474,198,49,"Заступити на вахту","Return",19)
style(go,true)
local diff=button(card,257,487,151,36,"","change2")
txt(card,257,459,151,24,"Складність",15,dim)
local change=button(home,490,642,273,40,"","change1")
local editor=box(home,485,132,304,493,slate)
txt(editor,14,12,276,42,"Редактор місій",24,paper,true)
local ed={}
for i=1,4 do
 local y=60+(i-1)*61
 button(editor,12,y,35,46,"‹","less"..i,24)
 ed[i]=button(editor,49,y,206,46,"","change"..i)
 button(editor,257,y,35,46,"›","change"..i,24)
end
button(editor,12,313,280,37,"Сторінка  •  R / R1","R")
button(editor,12,357,280,36,"Випадковий наліт  •  Y","Y")
button(editor,12,400,280,36,"Скасувати зміну  •  U","U")
button(editor,12,443,280,36,"До меню","pick1")
local function weather(env)
 return env.cov>.6 and "Негода" or (env.hour<4.8 or env.hour>21) and "Ніч" or env.hour<7 and "Світанок" or env.hour<10.5 and "Ранок" or env.hour>17.8 and "Захід сонця" or "Ясний день"
end
local function fit(t,msg,w,sz)
 t.Text=msg
 t.TextSize=math.clamp(math.floor(w*1.85/math.max(1,utf8.len(msg))),11,sz)
end
function ui.menu(m,values,row,idx)
 home.Visible=true ui.hud.Visible=false ui.pause.Visible=false ui.results.Visible=false
 editor.Visible=idx==10
 for i,r in ipairs(rows) do
  r[1].BackgroundTransparency=i==idx and 0 or .9 r[1].BackgroundColor3=i==idx and paper or ink
  r[2].TextColor3=i==idx and ink or paper r[3].TextColor3=i==idx and line or dim
  if ui.best[i] then r[3].Text=ui.best[i] end
 end
 for i,b in ipairs(ed) do b.Text=values[i] style(b,i==row) end
 name.Text=m.name brief.Text=m.brief
 brief.TextSize=utf8.len(m.brief)>185 and 14 or 17
 diff.Text=values[2] style(diff,row==2) diff.Visible=idx~=10
 change.Visible=idx~=10 and row>2 change.Text="‹   "..values[row].."   ›"
 if ui.pic~=idx then
  if idx<=9 then art(map,"Brief"..idx) else art(map,"Radar3") end
  ui.pic=idx
 end
 local tally,arr,ammo,sites={},{},{},{}
 for _,w in ipairs(m.waves) do tally[w.k]=(tally[w.k] or 0)+(w.n or 1) end
 for _,k in ipairs({"shershen","stryzh","kometa","gadyuka","blysk"}) do
  if tally[k] then table.insert(arr,D.KINDS[k].name.." ×"..tally[k]) end
 end
 for _,k in ipairs(Sim.keys) do if m.ammo[k] then table.insert(ammo,D.SHOTS[k].name.." ×"..m.ammo[k]) end end
 for _,v in ipairs(m.sites or {}) do table.insert(sites,v.name) end
 fit(facts[1],idx==9 and "усі типи цілей" or table.concat(arr,", "),295,15)
 fit(facts[2],table.concat(ammo,", "),295,15)
 facts[3].Text=#sites>0 and table.concat(sites,", ") or "—"
 facts[4].Text=(idx~=10 and values[3]~="Час за сценарієм") and values[3] or weather(m.env)
end
local overlay=box(base,0,0,1280,720,ink) overlay.BackgroundTransparency=.22 overlay.Visible=false overlay.Active=true
local page=box(overlay,302,93,676,534,slate)
local heading=txt(page,26,17,625,48,"",32,paper,true)
local body=txt(page,26,82,624,330,"",20)
body.TextWrapped=true body.TextYAlignment=Enum.TextYAlignment.Top
local fields={}
for i=1,5 do fields[i]=button(page,26,82+(i-1)*66,624,52,"","setting"..i,18) end
local back=button(page,26,454,130,48,"До меню","Backspace")
local prev=button(page,355,454,130,48,"‹  Назад","Left")
local nextPage=button(page,494,454,156,48,"Далі  ›","Right")
local entries=table.clone(Guide.park)
for _,k in ipairs({"shershen","stryzh","kometa","gadyuka","blysk","blip"}) do table.insert(entries,D.KINDS[k]) end
for _,k in ipairs(Sim.keys) do table.insert(entries,D.SHOTS[k]) end
local options={{"Якість графіки","Низька","Середня","Висока","Ультра"},{"Гучність","0 %","25 %","50 %","75 %","100 %"},{"Чутливість миші","50 %","75 %","100 %","125 %","150 %"},{"Підписи цілей","Вимкнено","Увімкнено"},{"Тремтіння камери","Вимкнено","Увімкнено"}}
local Models=require(script.Parent.Models)
local viewport=obj("ViewportFrame",page,26,77,624,194,ink)
viewport.Ambient=rgb(215,224,230)
viewport.LightColor=rgb(255,238,210)
viewport.LightDirection=Vector3.new(-.4,-1,-.5)
local camera=Instance.new("Camera",viewport)
camera.FieldOfView=26 viewport.CurrentCamera=camera
local sample,focus,distance,selected,angle
local function clearSample()
 if sample then sample:Destroy() sample=nil end
 selected=nil
end
function ui.spin(dt,ready)
 if not overlay.Visible or not viewport.Visible or not ready or not selected then return end
 if not sample then
  sample=Models.exhibit(selected)
  if not sample then return end
  sample.Parent=viewport
  local frame,size=sample:GetBoundingBox()
  focus=frame.Position
  distance=math.max(size.Y*1.15,size.Magnitude*.39)*2.7
  angle=1.03
 end
 angle+=dt*.29
 camera.CFrame=CFrame.lookAt(focus+Vector3.new(math.sin(angle),.29,math.cos(angle))*distance,focus)
end
function ui.dialog(id,index,step)
 clearSample()
 viewport.Visible=id==2
 body.Position=o(26,id==2 and 284 or 82)
 body.Size=o(624,id==2 and 162 or 330)
 body.TextSize=id==2 and 17 or 20
 overlay.Visible=id~=nil
 if not id then return end
 heading.Text=nav[id].Text
 prev.Visible=id==2 nextPage.Visible=id==2 body.Visible=id~=3
 for i,b in ipairs(fields) do
  b.Visible=id==3
  if id==3 and i==index and step then ui.options[i]=(ui.options[i]-1+step)%(#options[i]-1)+1 end
  b.Text=options[i][1].."      ‹   "..options[i][ui.options[i]+1].."   ›" style(b,i==index)
 end
 if id==2 then
  local j=(index-1)%#entries+1
  selected=j
  local e=entries[j]
  body.Text=string.format("%02d / %02d     %s     •     %s\n\n%s",j,#entries,e.name,e.cls or "Техніка",e.info or "")
 elseif id==4 then
  body.Text="F1  ОЕС      F2  Техніка      F3  Місто      F4  Ракета\nF5  Ціль      F6  Вільна      F7  Кіно      F8  Машина\n\nN / R1   Наступна ціль       X / □   Навести ОЕС\nC / △   Супровід     1–4 / R2   Пуск     ← →   Вибір ракети\nWASD / лівий стік   Рух       E / ✕   Розгорнути\nT / ↑   Машина     V / ○   Кабіна або тепловізор\nQ / L1   Камера     M / ↓   Мапа     G / L3   Авторозрахунок\nКоліщатко / L2   Зум      Пробіл / R3   Пауза\nBackspace / ○ на паузі   Меню\n\nУ меню клавіша Tab або L1 відкриває додаткові сторінки."
 elseif id==5 then
  body.Text="Ракети, машини, радар, платформи та назви місць вигадані. Політ спрощено, швидкості й шанси підібрано для гри.\n\nЩит над морем · Адаптація для Roblox\n\nЗнімки Copernicus Sentinel 2023, Sentinel-2 cloudless 2016, EOX IT Services GmbH, CC BY 4.0. Висоти Terrain Tiles, Mapzen та AWS Open Data. Дані © учасників OpenStreetMap, ODbL. Повні умови наведено у licenses/DATA.md."
 end
end
local hud=box(base,0,0,1280,720)
ui.hud=hud
local bar=box(hud,0,0,1280,48,slate)
button(bar,9,6,65,36,"Меню","Space")
local clock=txt(bar,81,0,54,48,"",18,paper,true)
local taskName=txt(bar,138,0,117,48,"",13,dim)
local rates={}
for i,r in ipairs({"Пауза","1×","2×","4×"}) do
 rates[i]=button(bar,i==1 and 259 or 325+(i-2)*42,6,i==1 and 64 or 40,36,r,i==1 and "Space" or "rate"..(i-1),15)
end
local tabs={}
local cx=465
for i,a in ipairs({{"ОЕС","F1",2,52},{"Машина","F8",4,78},{"Техніка","F2",1,78},{"Місто","F3",9,65},{"Ракета","F4",6,73},{"Ціль","F5",7,56},{"Вільна","F6",10,73},{"Кіно","F7",11,58},{"Мапа","M",12,65}}) do
 tabs[a[3]]=button(bar,cx,6,a[4]-1,36,a[1],a[2],15)
 cx+=a[4]
end
local score=txt(bar,1068,0,202,48,"",15,dim,false,right)
local left=box(hud,0,48,320,672,slate)
local radar=box(left,0,0,320,390,rgb(12,20,24))
local disc=obj("ImageLabel",radar,20,54,280,280)
local function ring(n)
 local r=box(disc,140-n,140-n,n*2,n*2)
 Instance.new("UICorner",r).CornerRadius=UDim.new(1,0)
 local edge=Instance.new("UIStroke",r) edge.Color=dim edge.Transparency=.67
end
for i=1,4 do ring(i*35) end
for i=0,3 do
 local line=box(disc,140,0,1,280,dim) line.BackgroundTransparency=.76 line.Rotation=i*45
end
local rays={}
for i=1,14 do
 local v=box(disc,140,70,i==1 and 2 or 5,140,blue)
 v.AnchorPoint=Vector2.new(.5,.5) v.BackgroundTransparency=i==1 and .3 or .85+i*.01 rays[i]=v
end
for _,q in ipairs({{"Пн",160,40},{"Пд",160,346},{"Зх",9,194},{"Сх",310,194}}) do txt(radar,q[2]-10,q[3]-10,20,20,q[1],13,dim,false,mid) end
local scaleText=txt(radar,12,355,165,30,"",15)
button(radar,274,302,36,36,"+","LeftBracket")
button(radar,274,344,36,36,"−","RightBracket")
local markerPool={}
local cur=txt(left,12,398,300,32,"",19,paper,true)
local metrics={}
for i,n in ipairs({"Дальність","Висота","Швидкість","Удар за"}) do
 local x,y=12+(i-1)%2*160,429+math.floor((i-1)/2)*23
 txt(left,x,y,78,22,n,14,dim)
 metrics[i]=txt(left,x+64,y,76,22,"",14,paper,false,right)
end
local status=txt(left,12,477,292,26,"",15,dim)
local progress=box(box(left,12,505,296,5,line),0,0,0,5,blue)
local lock=button(left,12,522,144,42,"Супровід","C")
button(left,164,522,144,42,"Навести ОЕС","X")
local weapons={}
local side=box(hud,1011,48,269,672,slate)
txt(side,12,7,200,30,"Цілі",19,paper,true)
local empty=txt(side,12,42,240,32,"Небо чисте",16,dim)
local list=obj("ScrollingFrame",side,8,42,253,144)
list.ScrollBarThickness=4 list.CanvasSize=o(0,0)
local targets={}
box(side,0,190,269,1,line)
txt(side,12,193,111,41,"Пускові",19,paper,true)
local auto=button(side,117,198,140,33,"Авторозрахунок","G",15)
local cars={}
for i=1,6 do
 local b=button(side,11,236+(i-1)*26,246,25,"","car"..i,14)
 b.TextXAlignment=Enum.TextXAlignment.Left b.BackgroundTransparency=.72
 cars[i]=b
end
local stock=txt(side,11,393,250,25,"",13,dim)
local places={}
local protected=txt(side,12,420,247,30,"Об’єкти під захистом",18,paper,true)
for i,k in ipairs({"center","port","power","oil","field","battery"}) do
 local p=box(side,12,454+(i-1)*27,245,26)
 txt(p,0,0,119,26,D.PLACES[k].name,14)
 local meter=box(box(p,121,10,65,5,line),0,0,65,5,green)
 local hp=txt(p,189,0,56,26,"",14,paper,false,right)
 places[k]={p,meter,hp,i-1}
end
for i,key in ipairs(Sim.keys) do
 weapons[i]=button(i<3 and left or side,i<3 and 12+(i-1)*152 or 10+(i-3)*126,i<3 and 575 or 423,i<3 and 144 or 121,43,"",({"One","Two","Three","Four"})[i],15)
end
local help=txt(left,12,624,298,43,"",14,dim)
help.TextWrapped=true
local center=box(hud,320,48,691,620)
local control=box(hud,320,668,691,52,slate)
local ctl={}
for i=1,6 do ctl[i]=button(control,8+(i-1)*113,7,109,38,"","ctl"..i,14) end
local reticle=box(center,346,310,1,1)
local function mark(x,y,w,h)
 local r=box(reticle,x,y,w,h,paper)
 r.BackgroundTransparency=.12
end
-- Sight from js/ui/overlay.js: broken cross, then corner brackets.
mark(-118,-1,78,2) mark(40,-1,78,2) mark(-1,-92,2,58) mark(-1,34,2,58)
local scan=box(center,0,0,691,620)
scan.BackgroundTransparency=1
scan.Name="Scan"
scan.Visible=false
for y=0,619,4 do
 local line=box(scan,0,y,691,1,rgb(8,14,18))
 line.BackgroundTransparency=.94
end
for _,sx in ipairs({-1,1}) do
 for _,sy in ipairs({-1,1}) do
  local x=sx<0 and -186 or 168
  local y=sy<0 and -136 or 118
  mark(x,sy<0 and y or y+16,18,2)
  mark(sx<0 and x or x+16,y,2,18)
 end
end
-- Two 270-degree gauges, gear, distance and indicator lamps from js/ui/dash.js.
local dial=box(center,89,437,513,178,rgb(7,11,13))
Instance.new("UICorner",dial).CornerRadius=UDim.new(0,9)
local function gauge(cx,maximum,count,unit)
 local function point(i,d)
  local a=135+270*i/count
  return cx+math.cos(math.rad(a))*d,88+math.sin(math.rad(a))*d,a
 end
 for i=0,count do
  local major=i%(count/5)==0
  local x,y,a=point(i,major and 71 or 74)
  local mark=box(dial,x,y,major and 13 or 7,major and 3 or 2,maximum==25 and i>=22 and red or major and paper or dim)
  mark.AnchorPoint=Vector2.new(.5,.5) mark.Rotation=a
  if major then
   local px,py=point(i,54)
   txt(dial,px-17,py-10,34,20,tostring(math.round(i*maximum/count)),15,paper,false,mid)
  end
 end
 txt(dial,cx-55,126,110,23,unit,14,dim,false,mid)
 local needle=box(dial,cx,88,70,3,rgb(240,105,63))
 needle.AnchorPoint=Vector2.new(.5,.5)
 local hub=box(dial,cx-6,82,12,12,line)
 Instance.new("UICorner",hub).CornerRadius=UDim.new(1,0)
 return function(value)
  local x,y,a=point(math.clamp(value/maximum,0,1.03)*count,26)
  needle.Position=o(x,y) needle.Rotation=a
 end
end
local speed=gauge(89,100,20,"км/год")
local rpm=gauge(424,25,25,"× 100 об/хв")
local gear=txt(dial,190,5,133,51,"",42,paper,true,mid)
local odo=txt(dial,185,55,143,23,"",16,dim,false,mid)
local readout=txt(dial,170,80,173,24,"",16,blue,true,mid)
local lights={}
for i,label in ipairs({"ФАРИ","ОПОРИ","РАМА","ГАЛЬМА"}) do
 local field=txt(dial,186+72*((i-1)%2),110+29*math.floor((i-1)/2),68,25,label,13,paper,true,mid)
 field.BackgroundTransparency=0
 Instance.new("UICorner",field).CornerRadius=UDim.new(0,4)
 lights[i]=field
end
local info=txt(center,14,515,270,83,"",16)
info.TextStrokeTransparency=.35
local title=txt(center,14,6,660,30,"",17,paper,false,mid)
title.TextStrokeTransparency=.35
local cue=txt(center,20,458,651,58,"",17,paper,false,mid)
cue.TextWrapped=true cue.BackgroundColor3=ink cue.BackgroundTransparency=.22
local marker=txt(hud,0,0,170,32,"",17,orange,true,mid) marker.TextStrokeTransparency=.2
local tutorial=box(center,65,386,561,120,paper)
Instance.new("UICorner",tutorial).CornerRadius=UDim.new(0,5)
local instruction=txt(tutorial,15,9,531,68,"",18,ink)
instruction.TextWrapped=true
local step=txt(tutorial,15,80,282,31,"",14,line)
local skip=button(tutorial,354,78,192,33,"Пропустити навчання","K",15)
style(skip,true)
local full=box(center,0,0,691,620,ink)
local Map=require(script.Parent.Map)
Map.init(full,scale)
local pause=box(base,363,208,554,300,slate)
ui.pause=pause
local result=txt(pause,0,22,554,55,"",32,paper,true,mid)
local details=txt(pause,0,87,554,46,"",18,dim,false,mid)
local resume=button(pause,25,159,504,49,"Продовжити","resume",18) style(resume,true)
button(pause,25,221,236,45,"Почати спочатку","restart",17)
button(pause,270,221,259,45,"До головного меню","Backspace",17)
local shade=box(base,0,0,1280,720,rgb(5,11,15))
shade.BackgroundTransparency=.43 shade.Active=true shade.Visible=false ui.results=shade
local card=box(shade,391,47,498,626,slate)
Instance.new("UICorner",card).CornerRadius=UDim.new(0,9)
local grade=txt(card,26,12,446,80,"",75,paper,true)
local heading=txt(card,26,92,450,40,"",29,paper,true)
local summary=txt(card,26,132,450,44,"",16,dim)
summary.TextWrapped=true
local totals,health={},{}
for i=1,7 do
 local y=185+(i-1)*25
 totals[i]={txt(card,26,y,286,25,"",17,dim),txt(card,308,y,164,25,"",17,paper,false,right)}
end
box(card,26,369,446,1,line)
for i,k in ipairs({"center","port","power","oil","field","battery"}) do
 local y=380+(i-1)*26
 txt(card,26,y,180,26,D.PLACES[k].name,16)
 local meter=box(box(card,206,y+10,196,6,line),0,0,196,6,green)
 health[k]={meter,txt(card,405,y,67,26,"",16,paper,false,right)}
end
local backBtn=button(card,26,559,109,45,"До меню","Backspace",16)
local again=button(card,144,559,109,45,"Ще раз","restart",16)
local nextBtn=button(card,262,559,210,45,"Наступна місія","resume",16)
style(nextBtn,true)
local function report(s,pad)
 local endless=s.m.id=="endless"
 local nextMission=not endless and s.m.id~="custom"
 local n=#(s.m.sites or {})
 local left=s.m.goal=="sites" and n-s.sunk or 0
 grade.Text=endless and tostring(s.score) or s.grade
 heading.Text=endless and "Вахту завершено" or s.done=="Дрон прорвався" and s.done or s.win and (s.m.goal=="sites" and "Платформи на дні" or math.round(s.integrity*100)>98 and "Небо втримано" or "Місто вистояло") or left>0 and s.integrity>.55 and "Платформи ще стріляють" or "Оборону прорвано"
 local difficulty=({["Легко"]="легко",["Нормально"]="нормально",["Складно"]="складно"})[s.d.name] or s.d.name
 summary.Text=endless and ("Витримано нальотів: "..s.round..(s.newBest and ". Це новий рекорд" or ". Рекорд: "..(ui.scores[9] or 0))) or s.m.name..", складність «"..difficulty.."»"..(s.wasAuto and ", працював авторозрахунок" or "")
 local stats={{"Знищено цілей",s.airKills.." з "..(endless and s.airKills+s.hits or s.total)},{"Прорвалося",s.hits},{"Випущено ракет",s.fired}}
 if n>0 then
  table.insert(stats,{"Потоплено платформ",s.sunk..(endless and "" or " з "..n)})
  table.insert(stats,{"Ударних пусків",s.strikes})
 end
 table.insert(stats,{"Збито хибних міток",s.wasted})
 table.insert(stats,{"Очки",s.score})
 for i,row in ipairs(totals) do
  local value=stats[i]
  row[1].Text=value and value[1] or "" row[2].Text=value and tostring(value[2]) or ""
 end
 for k,row in pairs(health) do
  local hp=math.round(s.hp[k])
  row[1].Size=o(hp*1.96,6) row[1].BackgroundColor3=hp>60 and green or hp>0 and orange or red
  row[2].Text=hp.." %"
 end
 backBtn.Text=pad and "○  До меню" or "До меню"
 again.Text=(pad and (nextMission and "□  " or "✕  ") or "").."Ще раз"
 again.Size=o(nextMission and 109 or 328,45)
 style(again,not nextMission)
 nextBtn.Visible=nextMission
 nextBtn.Text=(pad and "✕  " or "")..(s.m.id=="storm" and "Нескінченна вахта" or "Наступна місія")
end
local function plot(s,big)
 local range=({20,60,150,300})[ui.range]
 if ui.drawn~=ui.range then
  art(disc,"Radar"..ui.range) disc.Visible=true
  ui.drawn=ui.range
 end
 local used=0
 scaleText.Text=range.." км"..(s.jam and " • Перешкоди" or "")
 for i,v in ipairs(rays) do
  local t=(s.sweep or 0)-2*(i-1)
  v.Position=o(140+70*math.sin(math.rad(t)),140-70*math.cos(math.rad(t))) v.Rotation=t
 end
 local function dot(x,z,col,str,id)
  if x*x+z*z>range*range then return end
  do
   used+=1
   local b=markerPool[used]
   if not b then
    b=txt(disc,0,0,32,27,"",18,paper,true,mid,"dot"..used)
    b.AnchorPoint=Vector2.new(.5,.5) markerPool[used]=b
   end
   b.Position=UDim2.fromScale(.5+x/(2*range),.5+z/(2*range))
   b.TextColor3=col b.Text=str b.Visible=true ui.dots[used]=id
  end
 end
 dot(0,0,blue,"+",0)
 for i,x in ipairs(s.targets) do
  local a=x.pos
  local f=type(x.echo)=="number" and x.echo or 0
  local km=x.site and x.radius or (x.radius or 20)*(1-f)
  local unit=a.Magnitude>0 and a.Unit or Vector3.zero
  local finish=x.to and D.PLACES[x.to]
  local px=math.sin(math.rad(x.az or 0))*km+(finish and finish.e*f/1000 or 0)
  local pz=-math.cos(math.rad(x.az or 0))*km-(finish and finish.n*f/1000 or 0)
  if x.map and x.echo then px=x.echo.X pz=x.echo.Z end
  if x.k=="blip" then px=unit.X*km pz=unit.Z*km end
  if x.site or (x.contact and s.t-x.contact<9) then
   if finish and x.history then
    for j=1,#x.history-1,3 do
     local past=x.history[j]
     if x.map then dot(past.X,past.Z,dim,"·",i) continue end
     local r=(x.radius or 0)*(1-past)
     dot(math.sin(math.rad(x.az))*r+finish.e*past/1000,-math.cos(math.rad(x.az))*r-finish.n*past/1000,dim,"·",i)
    end
   end
   dot(px,pz,x==s.target and orange or red,x==s.target and "[•]" or x.site and "■" or "●",i)
  end
 end
 for i=used+1,#markerPool do markerPool[i].Visible=false end
end
ui.dots={}
function ui.game(s,cam,mode,big,paused,pad,thermal,zoom,rate)
 home.Visible=false hud.Visible=mode~=11 or big or paused or s.done~=nil full.Visible=big
 shade.Visible=s.done~=nil
 pause.Visible=paused and not s.done
 if shade.Visible then report(s,pad) end
 if pause.Visible then
  result.Text=s.done and (s.done.."   "..(s.grade or "")) or "Пауза"
  details.Text=string.format("Знищено  %d     •     Пропущено  %d     •     %d очок",s.kills,s.hits,s.score)
  resume.Text=s.done and "Наступна місія" or "Продовжити"
 end
 clock.Text=string.format("%d:%02d",math.floor(s.t/60),math.floor(s.t%60))
 taskName.Text=s.m.name
 for k,v in pairs(tabs) do style(v,big and k==12 or not big and (k==mode or mode==5 and k==4)) end
 for i,v in ipairs(rates) do style(v,paused and i==1 or not paused and i==rate+1) end
 local integrity=0
 local sea=s.m.sites and #s.m.sites>0
 for k,row in pairs(places) do
  local value=s.hp[k]
  integrity+=value
  row[1].Position=o(12,454+(sea and 16 or 0)+row[4]*27)
  row[2].Size=o(.65*value,5) row[2].BackgroundColor3=value<50 and red or green
  row[3].Text=math.round(value).." %"
 end
 protected.Visible=not sea
 score.Text="Цілість  "..math.round(integrity/6).." %    Очки  "..s.score
 local x=s.target
 local c=s.cars[s.car]
 local car=mode==4 or mode==5
 local target=x and not x.site
 cur.Text=x and x.name or "Ціль не вибрано"
 metrics[1].Text=x and string.format("%.1f км",x.map and Vector3.new(x.map.X,0,x.map.Z).Magnitude/1000 or (x.radius or 0)*(x.site and 1 or (1-x.age/x.duration))) or "–"
 metrics[2].Text=target and math.round(x.map and x.map.Y or x.pos.Y/.23).." м" or "–"
 metrics[3].Text=target and math.round(x.speed or D.KINDS[x.k].speed or (x.radius or 0)*1000/x.duration).." м/с" or "–"
 metrics[4].Text=target and math.ceil(x.duration-x.age).." с" or "–"
 status.Text=x and x.site and ("Влучань треба   "..x.hp) or s.tracking and "Супровід    "..math.floor(100*s.lock).." %" or "Супровід вимкнено"
 progress.Size=o(296*s.lock,5)
 style(lock,s.tracking) style(auto,s.auto)
 for i,k in ipairs(Sim.keys) do
  local b=weapons[i]
  b.Visible=i<3 or sea
  b.Text=D.SHOTS[k].name.."\n"..(s.ammo[k] or 0).." шт."
  local active=x and (x.site and i>2 or not x.site and s.lock>=.25 and i<=2)
  b.BackgroundColor3=active and rgb(181,68,45) or btn
  b.TextColor3=pad and s.weapon==i and orange or paper
 end
 local reserves={s.ammo.berkut or 0,s.ammo.sokil or 0}
 for i,v in ipairs(s.cars) do
  local t=cars[i]
  if i<=4 then reserves[v.type]-=v.loaded end
  local ready=v.dep>0 and v.dep<1 and (math.round(v.dep*100).."%") or v.reload and (math.ceil(v.reload-s.t).." с") or not v.ready and "рух" or string.rep("▮",v.loaded)..string.rep("▯",(v.heavy and 1 or 4)-v.loaded)
  t.Text=string.format("  %s      %s      %s",i>4 and "Віз-"..(i-4) or "ПУ-"..i,D.SHOTS[Sim.keys[v.type]].name,ready)
  t.TextColor3=s.car==i and blue or paper
 end
 stock.Text=string.format("Запас   Беркут-Д %d,  Сокіл-М %d",reserves[1],reserves[2])
 empty.Visible=#s.targets==0 list.CanvasSize=o(0,#s.targets*35)
 for i,v in ipairs(s.targets) do
  if not targets[i] then targets[i]=button(list,1,1+(i-1)*35,243,33,"","target"..i,15) end
  local b=targets[i]
  b.Visible=true b.Text=v.name.."     "..(v.site and ("Платформа  "..v.hp) or math.ceil(v.duration-v.age).." с")..(v.locked and "   +" or "")
  style(b,x==v)
 end
 for i=#s.targets+1,#targets do targets[i].Visible=false end
 local labels=car and {"‹ ПУ", "ПУ "..s.car.."  ›",c.want and "Скласти" or "Розгорнути",mode==4 and "Кабіна" or "Назовні","Фари","Пуск"} or {"−","×"..zoom,"+","Тепловізор","Чорне тепло","Тримати ціль"}
 if big then labels={"Море","Місто","Позиція","−","+","Закрити"} end
 for i,b in ipairs(ctl) do b.Text=labels[i] style(b,not big and (car and i==5 and c.lamps or not car and (i==4 and thermal or i==5 and s.black or i==6 and s.hold))) end
 reticle.Visible=mode==2 and not big
 scan.Visible=reticle.Visible
 local v=cam.CFrame.LookVector
 info.Text=car and string.format("%03d°    %d км/год\n%s    ×%d",c.az%360,math.abs(c.speed)*3.6,D.SHOTS[Sim.keys[c.type]].name,c.loaded) or mode==2 and string.format("АЗ  %05.1f°    КМ  %.1f°\nПОЛЕ   %.1f°    ×%d\n%s",math.deg(math.atan2(v.X,-v.Z))%360,math.deg(math.asin(v.Y)),cam.FieldOfView,zoom,thermal and "ІЧ" or "ДЕНЬ") or ""
 dial.Visible=mode==5 and not big
 if dial.Visible then
  info.Text=""
  speed(math.abs(c.speed)*3.6)
  rpm(c.rpm/100)
  gear.Text=c.dep>0 and "P" or c.gear<0 and "R" or "D"..c.gear
  odo.Text=string.format("%.1f км",c.odo/1000)
  readout.Text=string.format("%d км/год   •   %03d°",math.round(math.abs(c.speed)*3.6),math.round(c.az)%360)
  for i,field in ipairs(lights) do
   local on=({c.lamps,c.dep>0,c.dep>.26,c.brake>.3})[i]
   field.TextColor3=on and ink or dim
   field.BackgroundColor3=on and (i==1 and green or i==4 and red or orange) or slate
  end
 end
 cue.Position=o(20,dial.Visible and 370 or 458)
 title.Text=s.untilTime>s.t and s.msg or ""
 help.Text=pad and "R1 ціль   □ ОЕС   △ супровід   R2 пуск\nL1 вид   ↑ машина   ↓ мапа   R3 пауза" or "N ціль   X ОЕС   C супровід   1–4 пуск\nT машина   E розгорнути   H до хвилі"
 local point=x and x.pos
 cue.Visible=s.lesson==1
 if s.lesson==1 then
  point=s.goal local d=point-c.pos
  cue.Text=string.format("ПУ-3    •    курс %03d°    •    %d м",math.deg(math.atan2(d.X,-d.Z))%360,d.Magnitude/.23)
 end
 marker.Visible=false
 if point and not big and ui.options[4]==2 then
  local p,ok=cam:WorldToViewportPoint(point)
  local px=(p.X-cam.ViewportSize.X/2)/scale.Scale+640
  local py=(p.Y-cam.ViewportSize.Y/2)/scale.Scale+360
  if ok and px>348 and px<980 and py>74 and py<631 then
   marker.Position=o(px-85,py-16) marker.Text=s.lesson==1 and "↓ ПОЗИЦІЯ" or "[      ]" marker.Visible=true
  end
 end
 local lesson=Guide[s.m.id]
 tutorial.Visible=lesson~=nil and not s.skipTips and not big and not s.done
 if tutorial.Visible then
  local j=s.tip or 1
  instruction.Text=lesson[j] or ""
  step.Text=j.." з "..#lesson.."     •     K / R1 + L1"
  tutorial.Position=o(65,dial.Visible and 40 or s.lesson==1 and 316 or 386)
 end
 if big then Map.draw(s,pad) end
 plot(s,big)
end
return ui
