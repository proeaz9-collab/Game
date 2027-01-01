local D=require(script.Parent.Data)
local Sim=require(script.Parent.Simulation)
local gui=Instance.new("ScreenGui")
gui.Name="ShieldHUD" gui.IgnoreGuiInset=true gui.ResetOnSpawn=false gui.DisplayOrder=10
gui.Parent=game.Players.LocalPlayer:WaitForChild("PlayerGui")
local rgb,o=Color3.fromRGB,UDim2.fromOffset
local navy,blue,muted,white,gold,aqua,red=rgb(10,22,31),rgb(22,44,54),rgb(162,185,193),rgb(244,248,244),rgb(255,188,78),rgb(87,228,199),rgb(255,113,92)
local function panel(parent,x,y,w,h,color,alpha)
 local p=Instance.new("Frame")
 p.Position=o(x,y) p.Size=o(w,h) p.BackgroundColor3=color or navy
 p.BackgroundTransparency=alpha or 0 p.BorderSizePixel=0 p.Parent=parent
 return p
end
local function text(parent,x,y,w,h,sz,col,str,center,bold)
 local l=Instance.new("TextLabel")
 l.Position=o(x,y) l.Size=o(w,h) l.BackgroundTransparency=1 l.BorderSizePixel=0
 l.Text=str or "" l.TextSize=sz l.TextColor3=col or white
 l.Font=bold and Enum.Font.GothamBold or Enum.Font.GothamMedium
 l.TextXAlignment=center and Enum.TextXAlignment.Center or Enum.TextXAlignment.Left
 l.Parent=parent return l
end
local base=panel(gui,0,0,1280,720,navy,1)
base.AnchorPoint=Vector2.new(.5,.5) base.Position=UDim2.fromScale(.5,.5)
local scale=Instance.new("UIScale",base)
local ui={}
function ui.size(size)
 scale.Scale=math.min(size.X/1280,size.Y/720)
end
local menu=panel(base,0,0,514,720,navy,.035)
panel(menu,0,0,514,6,gold)
text(menu,40,60,410,22,15,aqua,"КОМАНДНИЙ ПУНКТ     /     01")
text(menu,38,88,460,56,44,white,"ЩИТ НАД МОРЕМ",false,true)
local mission=text(menu,40,165,440,38,27,gold,"",false,true)
local subtitle=text(menu,40,207,430,25,16,muted)
local brief=text(menu,40,244,428,149,19,white)
brief.TextWrapped=true brief.TextYAlignment=Enum.TextYAlignment.Top
local rows={}
for i=1,4 do
 local p=panel(menu,38,397+(i-1)*52,434,46,blue)
 rows[i]=text(p,12,0,410,46,18,white,"",true,true)
end
text(menu,40,618,445,24,15,muted,"↑ ↓   Рядок      ← →   Змінити      •      D-pad")
text(menu,40,650,445,24,16,white,"Enter  /  ✕     Почати вахту")
local hud=panel(base,0,0,1280,720,navy,1)
local cab=panel(hud,0,0,1280,720,navy,1)
local frame=rgb(23,27,28)
panel(cab,0,0,1280,48,frame)
panel(cab,0,490,1280,230,frame)
panel(cab,0,472,1280,22,navy)
for _,i in ipairs({0,1}) do
 local pillar=panel(cab,i==0 and 65 or 1155,-25,60,565,frame)
 pillar.Rotation=i==0 and -17 or 17
end
panel(cab,866,25,34,460,frame).Rotation=8
panel(cab,334,432,290,7,frame).Rotation=-3
panel(cab,445,450,295,6,frame).Rotation=11
local dash=panel(cab,460,377,360,87,navy,.06)
local speed=text(dash,0,2,360,45,28,aqua,"",true,true)
local dial=text(dash,0,48,360,30,16,muted,"",true)
local title=panel(hud,30,58,345,74,navy,.1)
local name=text(title,16,6,326,32,22,white,"",false,true)
local stats=text(title,16,39,325,26,15,aqua)
local camera=text(hud,403,59,474,33,17,white,"",true,true)
camera.BackgroundTransparency=.18 camera.BackgroundColor3=navy
local right=panel(hud,910,58,340,158,navy,.07)
local target=text(right,14,8,310,34,23,gold,"",false,true)
local dest=text(right,14,44,310,26,16,white)
local status=text(right,14,74,310,25,16,aqua)
local meter=panel(right,14,104,310,5,blue)
local bar=panel(meter,0,0,1,5,aqua)
local vehicle=text(right,14,116,320,31,16,white)
local reticle=text(hud,614,336,52,48,32,white,"+",true)
local marker=text(hud,0,0,150,35,18,gold,"",true,true)
marker.TextStrokeTransparency=.3
local hint=text(hud,303,463,674,60,18,white,"",true,true)
hint.TextWrapped=true hint.BackgroundColor3=navy hint.BackgroundTransparency=.12
local guns={}
for i=1,4 do
 local p=panel(hud,304+(i-1)*236,542,228,56,navy,.08)
 guns[i]=text(p,4,0,220,56,17,white,"",true,true)
end
local keys=panel(hud,304,606,936,65,navy,.08)
local help=text(keys,10,0,916,65,16,muted,"",true)
help.TextWrapped=true
local radar=panel(hud,30,416,250,255,navy,.06)
local map=panel(radar,10,30,230,215,blue,.4)
map.ClipsDescendants=true
local radarTitle=text(radar,10,2,228,25,15,aqua,"РАДАР     /     ПН ↑")
for i=1,7 do
 for _,vert in ipairs({true,false}) do
  local line=panel(map,0,0,1,1,aqua,.84)
  line.Position=UDim2.fromScale(vert and i/8 or 0,vert and 0 or i/8)
  line.Size=vert and UDim2.new(0,1,1,0) or UDim2.new(1,0,0,1)
 end
end
for i=1,3 do
 local ring=panel(map,0,0,1,1,blue,1)
 ring.AnchorPoint=Vector2.new(.5,.5) ring.Position=UDim2.fromScale(.5,.5)
 ring.Size=UDim2.fromScale(.3*i,.3*i)
 Instance.new("UICorner",ring).CornerRadius=UDim.new(1,0)
 local stroke=Instance.new("UIStroke",ring) stroke.Color=aqua stroke.Transparency=.66
end
local sweep=panel(map,0,0,2,1,aqua,.25)
sweep.AnchorPoint=Vector2.new(.5,1)
sweep.Position=UDim2.fromScale(.5,.5)
sweep.Size=UDim2.new(0,2,.45,0)
local blips={}
local used=0
local function dot(x,z,col,str,size)
 used+=1
 local b=blips[used]
 if not b then b=text(map,0,0,146,24,15,col,"",true,true) b.AnchorPoint=Vector2.new(.5,.5) blips[used]=b end
 b.Position=UDim2.fromScale(.5+x/6800,.5+z/6800)
 b.Visible=true b.TextColor3=col b.Text=str b.TextSize=size or 15
end
local credit=text(menu,40,686,460,26,12,muted,"Copernicus Sentinel 2023 · EOX · Mapzen · © OpenStreetMap")
local readout=text(hud,392,614,496,44,19,aqua,"",true,true)
readout.BackgroundColor3=navy readout.BackgroundTransparency=.1
local pause=panel(base,368,232,544,246,navy,.015)
panel(pause,0,0,544,5,gold)
local result=text(pause,0,26,544,56,32,gold,"",true,true)
local summary=text(pause,0,94,544,43,18,white,"",true)
local resume=text(pause,0,162,544,48,17,aqua,"",true)
function ui.menu(m,values,row,idx)
 menu.Visible=true hud.Visible=false pause.Visible=false
 mission.Text=m.name
 subtitle.Text=string.format("%02d  /  10      •      %s",idx,m.sub)
 brief.Text=m.brief
 for i,l in ipairs(rows) do
  l.Text="‹     "..values[i].."     ›"
  l.Parent.BackgroundColor3=i==row and gold or blue
  l.TextColor3=i==row and navy or white
 end
end
local function radarUpdate(s,big)
 local w=big and 576 or 250
 radar.Position=big and o(352,84) or o(30,416)
 radar.Size=o(w,w+5) map.Size=o(w-20,w-35)
 local a=math.rad(s.sweep or 0)
 sweep.AnchorPoint=Vector2.new(.5,.5)
 sweep.Rotation=s.sweep or 0
 sweep.Position=UDim2.fromScale(.5+.225*math.sin(a),.5-.225*math.cos(a))
 radarTitle.Text=s.jam and "РАДАР  /  ПЕРЕШКОДИ" or "РАДАР     /     ПН ↑"
 used=0
 dot(0,0,aqua,"+",22)
 for _,k in ipairs(Sim.places) do
  local p=Sim.locations[k]
  dot(p.X,p.Z,s.hp[k]<75 and red or aqua,big and tostring(s.hp[k]) or "▪",big and 13 or 10)
 end
 for _,x in ipairs(s.targets) do
  local sel=x==s.target
  dot(x.pos.X,x.pos.Z,sel and gold or red,sel and "[•]" or (x.site and "■" or "●"),sel and 21 or 15)

 end
 if s.jam then
  for j=1,10 do dot(math.sin(j*35+math.floor(s.t*4))*3000,math.cos(j*8)*3100,muted,"·") end
 end
 for i=used+1,#blips do blips[i].Visible=false end
end
function ui.game(s,cam,mode,big,paused,pad,thermal,interior)
 menu.Visible=false hud.Visible=mode~="КІНО" or paused or s.done~=nil
 pause.Visible=paused or s.done~=nil
 if pause.Visible then
  result.Text=s.done and (s.done.."   "..(s.grade or "")) or "Пауза"
  summary.Text=string.format("Знищено  %d     •     Пропущено  %d     •     %d очок",s.kills,s.hits,s.score)
  resume.Text=(s.done and "Enter / ✕   Заново" or "Пробіл / ✕   Далі").."       Backspace / ○   Меню"
 end
 name.Text=s.m.name
 stats.Text=string.format("%02d:%02d     /     %d оч.     /     %s",math.floor(s.t/60),math.floor(s.t%60),s.score,s.auto and "АВТО" or "РУЧНИЙ")
 camera.Text=mode..(thermal and "   /   ТЕПЛОВІЗОР" or "")
 local x=s.target
 local c=s.cars[s.car]
 local cockpit=mode=="КАБІНА" and interior
 readout.Visible=cockpit
 readout.Text=string.format("%03d км/год    /    %03d°    /    %s  ×%d",math.abs(c.speed)*1.7,math.floor(c.az%360),D.SHOTS[Sim.keys[c.type]].name,c.loaded)
 keys.Visible=not cockpit
 for _,l in ipairs(guns) do l.Parent.Visible=not cockpit end
 cab.Visible=mode=="КАБІНА" and not interior
 speed.Text=string.format("%03d  км/год      %03d°",math.abs(c.speed)*1.7,math.floor(c.az%360))
 dial.Text=(c.ready and "P" or c.speed<0 and "R" or "D").."     /     "..D.SHOTS[Sim.keys[s.weapon]].name.."    ×"..(s.ammo[Sim.keys[s.weapon]] or 0)
 target.Text=x and x.name or "Пошук цілей"
 dest.Text=x and (x.site and ("Платформа   •   "..x.hp.." HP") or D.PLACES[x.to].name.."   /   "..math.ceil(x.duration-x.age).." с") or "Сектор під наглядом"
 status.Text=s.tracking and ("Супровід    "..math.floor(100*s.lock).."%") or "Супровід вимкнено"
 bar.Size=o(310*s.lock,5)
 vehicle.Text=string.format("%s %02d   /   %s   /   %03d°",c.heavy and "Віз" or "Щит",s.car,c.ready and "Розгорнуто" or "Рух",math.floor(c.az%360))
 if c.reload then vehicle.Text="Перезаряджання    "..math.max(0,math.ceil(c.reload-s.t)).." с" end
 local msg=s.untilTime>s.t and s.msg or nil
 if not x and #s.queueList>0 and not msg then msg="H / L2    До наступної хвилі" end
 local point=x and x.pos
 if s.lesson==1 then
  point=s.goal
  local delta=s.goal-c.pos
  msg=string.format("Машина 03   •   курс %03d°   •   %d м   •   зупиніться й розгорніть",math.deg(math.atan2(delta.X,-delta.Z))%360,delta.Magnitude/.23)
 elseif s.lesson==2 then msg="Супровід C або △   •   Сокіл-М   /   F або R2"
 elseif s.lesson==3 then msg="Оберіть «Віз» 05 або 06 та вдарте по платформі"
 elseif s.m.tutorial and not msg then
  msg=not x and "H / L2    До наступної хвилі" or not s.tracking and "X / □   Оптика       C / △   Супровід" or "Супровід від 25% та виконайте пуск  •  1, 2 / R2"
 end
 hint.Visible=msg~=nil and not big hint.Text=msg or ""
 marker.Visible=false
 if point and not big then
  local p,ok=cam:WorldToViewportPoint(point)
  if ok then
   marker.Position=o(p.X/scale.Scale-(cam.ViewportSize.X/scale.Scale-1280)/2-75,p.Y/scale.Scale-(cam.ViewportSize.Y/scale.Scale-720)/2-18)
   marker.Text=s.lesson==1 and "↓ ПОЗИЦІЯ" or "[        ]"
   marker.Visible=true
  end
 end
 for i,l in ipairs(guns) do
  local k=Sim.keys[i]
  l.Text=i.."   "..D.SHOTS[k].name.."   ×"..(s.ammo[k] or 0)
  l.Parent.BackgroundColor3=s.weapon==i and gold or navy
  l.TextColor3=s.weapon==i and navy or white
 end
 help.Text=pad and "R1 ціль    L1 камера    □ оптика    △ супровід    ← → ракета    R2 пуск    L2 зум\n↑ машина    ↓ мапа    ✕ розгорнути    ○ вид    L3 авто    R3 пауза" or "N ціль    X оптика    C супровід    1–4 пуск    M мапа    F1–F8 камери    V вид    G авто    Пробіл пауза\nWASD рух    T машина    E розгорнути    F пуск з машини    Z зум    Backspace меню"
 radarUpdate(s,big)
end
return ui
