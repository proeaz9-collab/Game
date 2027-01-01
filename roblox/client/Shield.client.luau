local UIS=game:GetService("UserInputService")
local Run=game:GetService("RunService")
local D=require(script.Parent.Data)
local S=require(script.Parent.Simulation)
local W=require(script.Parent.World)
local Sound=require(script.Parent.Audio)
local Map=require(script.Parent.Map)
local UI=require(script.Parent.Display)
local V=Vector3.new
local choices={1,2,1,1}
local difficulty={D.DIFFICULTY.easy,D.DIFFICULTY.normal,D.DIFFICULTY.hard}
local weather={"dawn","morning","clear","sunset","night","storm"}
local times={"Світанок","Ранок","День","Захід","Ніч","Негода"}
local Editor=require(script.Parent.Editor)
local views={"ПАНОРАМА","ОПТИКА","ПОЗИЦІЯ","МАШИНА","КАБІНА","РАКЕТА","ЦІЛЬ","З ВИСОТИ","МІСТО","ВІЛЬНА КАМЕРА","КІНО"}
local cameraKeys={2,1,9,6,7,10,11,4}
local free=V(0,80,135)
local menuTime=0
local row,menu,pad=1,true,UIS.GamepadEnabled
local paused,big,thermal,zoom=1,false,false,1
local dialog,index=nil,1
local rateIndex=1
local mode,yaw,pitch=1,0,0
local stick,look=Vector2.zero,Vector2.zero
local held={}
pcall(function() game:GetService("StarterGui"):SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList,false) end)
local s=S.new(D.MISSIONS[1],difficulty[2])
local function mission()
 local i=choices[1]
 if i<=8 then return D.MISSIONS[i] end
 if i==10 then return Editor.make() end
 return {id="endless",name="Нескінченна вахта",sub="Виживання",brief="Відбивайте дедалі більші хвилі. Після кожного нальоту надходить поповнення ракет.",env=D.WEATHER.clear,ammo={berkut=12,sokil=28,stozhar=2,perel=1},sites=D.MISSIONS[4].sites,waves={}}
end
local function refresh()
 local m=mission()
 local labels={ "Місія  "..choices[1].." / 10",difficulty[choices[2]].name,choices[3]==1 and "Час за сценарієм" or times[choices[3]-1],({"Темп ×1","Темп ×2","Темп ×4"})[choices[4]] }
 if m.id=="custom" then
  for i,value in pairs(Editor.labels()) do labels[i]=value end
 end
 UI.menu(m,labels,row,choices[1])
 W.weather(m.env)
end
local function start()
 local m=mission()
 s=S.new(m,difficulty[choices[2]])
 W.weather(m.id~="custom" and choices[3]>1 and D.WEATHER[weather[choices[3]-1]] or m.env)
 menu=false paused=false big=false thermal=false zoom=1
 yaw=0 pitch=0 mode=m.drive and 4 or 2
 rateIndex=m.id=="custom" and 1 or choices[4]
 s.tip=1 s.hold=false s.moved=0 s.picked=false
 print("Shield / "..m.id)
end
local function view(n)
 mode=n yaw=0 pitch=0 zoom=1
end
local function input(k)
 local arg=tonumber(k:match("(%d+)$"))
 if dialog then
  if k=="Backspace" or k=="ButtonB" or k=="Return" or k=="ButtonA" then dialog=nil
  elseif k=="Tab" or k=="ButtonL1" then dialog=(dialog-1)%4+2 index=1
  elseif k=="DPadUp" or k=="Up" then index=(index+3)%5+1
  elseif k=="DPadDown" or k=="Down" then index=index%5+1
  elseif k:match("^setting") then index=arg UI.dialog(dialog,index,1) return
  elseif k=="Left" or k=="DPadLeft" or k=="Right" or k=="DPadRight" then
   local d=(k=="Left" or k=="DPadLeft") and -1 or 1
   if dialog==2 then index+=d else UI.dialog(dialog,index,d) return end
  end
  UI.dialog(dialog,index) return
 end
 if menu then
  if k:match("^page") and arg==1 then k="pick10" end
  if k=="ButtonL1" or k=="Tab" or k:match("^page") then
   dialog=arg or 2 index=1 UI.dialog(dialog,index) return
  elseif k:match("^pick") then
   choices[1]=tonumber(k:sub(5)) row=1 Editor.page=1 choices[3]=1 choices[4]=1 refresh() return
  elseif k:match("^change") or k:match("^less") then
   row=k=="change1" and choices[1]~=10 and row or arg
   k=k:match("^less") and "Left" or "Right"
  end
  if k=="Return" or k=="ButtonA" then start() return end
  if choices[1]==10 and k=="ButtonB" then input("pick1") return end
  if choices[1]==10 and (k=="Y" or k=="ButtonY") then Editor.random() refresh() return end
  if choices[1]==10 and (k=="U" or k=="ButtonX") then Editor.undo() refresh() return end
  if choices[1]==10 and (k=="R" or k=="ButtonR1") then Editor.page=Editor.page%4+1 row=1 end
  if k=="Up" or k=="DPadUp" or k=="W" then row=(row+2)%4+1 end
  if k=="Down" or k=="DPadDown" or k=="S" then row=row%4+1 end
  local left=k=="Left" or k=="DPadLeft" or k=="A"
  if left or k=="Right" or k=="DPadRight" or k=="D" then
   if choices[1]==10 and (Editor.page>1 or row>2) then
    Editor.change(row,left and -1 or 1)
    refresh() return
   end
   local counts={10,3,7,3}
   choices[row]=(choices[row]-1+(left and -1 or 1))%counts[row]+1
   if row==1 then Editor.page=1 choices[3]=1 choices[4]=1 end
  end
  refresh() return
 end
 if k=="restart" then start() return end
 if k=="resume" then
  if s.done then
   if choices[1]<=8 then choices[1]+=1 choices[3]=1 choices[4]=1 end
   start()
  else paused=false end
  return
 end
 if k=="Backspace" or ((paused or s.done) and k=="ButtonB") then
  menu=true menuTime=0 s=S.new(D.MISSIONS[1],difficulty[2]) refresh() return
 end
 if s.done then
  if k=="Return" or k=="ButtonA" then input("resume")
  elseif k=="ButtonX" or k=="R" then start() end
  return
 end
 if k=="Space" or k=="ButtonR3" or (paused and k=="ButtonA") then paused=not paused return end
 if k:match("^rate") then rateIndex=arg paused=false return end
 if paused then return end
 if k=="M" or k=="F10" or k=="DPadDown" then
  big=not big
  if big then Map.area(s,0) end
  return
 end
 if big then
  if k=="ButtonB" then big=false return end
  if k=="ButtonR1" or k=="ButtonL1" then Map.area(s,(Map.preset+(k=="ButtonL1" and 1 or 0))%3+1) return end
  if k=="DPadLeft" or k=="DPadRight" then Map.zoom(k=="DPadLeft" and 1.5 or 1/1.5) return end
 end
 if k:match("^target") or k:match("^dot") then
  local id=k:match("^dot") and UI.dots[arg] or arg
  if s.targets[id] then s:select(s.targets[id]) s.picked=true end
  return
 elseif k:match("^car") then s.car=arg s.weapon=s.cars[arg].type view(4) big=false return
 elseif k:match("^ctl") then
  if big then
   if arg<=3 then Map.area(s,arg) elseif arg==6 then big=false else Map.zoom(arg==4 and 1.5 or 1/1.5) end
   return
  elseif mode==4 or mode==5 then
   if arg<=2 then s.car=(s.car+(arg==1 and 4 or 0))%6+1 s.weapon=s.cars[s.car].type return end
   k=({"","","E","V","L","F"})[arg]
  else
   if arg<=3 then zoom=arg==2 and 1 or math.clamp(zoom*(arg==1 and .5 or 2),1,16) return end
   k=({"","","","V","B","Hold"})[arg]
  end
 end
 if k=="K" or (held.ButtonR1 and k=="ButtonL1") then s.skipTips=true return end
 if k=="L" then local c=s.cars[s.car] c.lamps=not c.lamps return end
 if k=="B" then s.black=not s.black return end
 if k=="Hold" then s.hold=not s.hold return end
 if k=="LeftBracket" or k=="RightBracket" then UI.range=math.clamp(UI.range+(k=="LeftBracket" and -1 or 1),1,4) return end
 local num=({One=1,Two=2,Three=3,Four=4})[k]
 local fn=tonumber(k:match("^F([1-8])$"))
 if fn then big=false view(cameraKeys[fn])
 elseif k=="Equal" or k=="Minus" then rateIndex=math.clamp(rateIndex+(k=="Equal" and 1 or -1),1,3)
 elseif k=="Q" and (mode==4 or mode==5) then s.car=s.car%6+1 s.weapon=s.cars[s.car].type
 elseif num then s:fire(num)
 elseif k=="Q" or k=="ButtonL1" then view(mode%11+1)
 elseif k=="N" or k=="ButtonR1" then s:next() s.picked=true
 elseif k=="H" or k=="ButtonL2" and not s.target then s:skip()
 elseif k=="C" or k=="ButtonY" then s:toggle()
 elseif k=="X" or k=="ButtonX" then view(2) s.picked=true s.hold=true big=false
 elseif k=="Z" or k=="ButtonL2" then zoom=zoom>=8 and 1 or zoom*2
 elseif k=="G" or k=="ButtonL3" then s.auto=not s.auto
 elseif k=="V" or k=="ButtonB" then
  if mode==4 or mode==5 then view(mode==4 and 5 or 4) else thermal=not thermal end
 elseif k=="E" or k=="ButtonA" then s:deploy()
 elseif k=="Tab" or k=="T" or k=="DPadUp" then s.car=s.car%6+1 view(4) s.weapon=s.cars[s.car].type
 elseif k=="DPadLeft" or k=="DPadRight" then s.weapon=(s.weapon+(k=="DPadLeft" and 2 or 0))%4+1
 elseif k=="F" and mode==10 then return
 elseif (k=="Return" and (mode==4 or mode==5)) or k=="F" or k=="ButtonR2" then local own=k=="F" or mode==4 or mode==5 s:fire(own and s.cars[s.car].type or s.weapon,own) end
end
UI.dispatch=input
Map.dispatch=input
UIS.InputBegan:Connect(function(i,processed)
 if UIS:GetFocusedTextBox() then return end
 local k=i.KeyCode.Name
 if processed and k~="Tab" and not i.UserInputType.Name:match("Gamepad") then return end
 pad=i.UserInputType.Name:match("Gamepad")~=nil
 held[k]=true
 input(k)
end)
UIS.InputEnded:Connect(function(i)
 held[i.KeyCode.Name]=nil
 if i.KeyCode.Name=="Thumbstick1" then stick=Vector2.zero end
 if i.KeyCode.Name=="Thumbstick2" then look=Vector2.zero end
end)
UIS.WindowFocusReleased:Connect(function() held={} stick=Vector2.zero look=Vector2.zero end)
UIS.InputChanged:Connect(function(i)
 if big and not menu and not paused then
  if i.UserInputType==Enum.UserInputType.MouseWheel then Map.zoom(i.Position.Z>0 and 1/1.25 or 1.25) return end
  if i.UserInputType==Enum.UserInputType.MouseMovement then
   if UIS:IsMouseButtonPressed(Enum.UserInputType.MouseButton1) or UIS:IsMouseButtonPressed(Enum.UserInputType.MouseButton2) then Map.pan(-i.Delta.X,-i.Delta.Y,true) end
   return
  end
 end
 if i.UserInputType==Enum.UserInputType.MouseWheel then zoom=math.clamp(zoom*(i.Position.Z>0 and 2 or .5),1,16) end
 if i.UserInputType.Name:match("Gamepad") then pad=true end
 local v=Vector2.new(i.Position.X,i.Position.Y)
 if v.Magnitude<.16 then v=Vector2.zero end
 if i.KeyCode.Name=="Thumbstick1" then stick=v end
 if i.KeyCode.Name=="Thumbstick2" then look=v end
 if i.UserInputType==Enum.UserInputType.MouseMovement and (UIS:IsMouseButtonPressed(Enum.UserInputType.MouseButton2) or UIS:IsMouseButtonPressed(Enum.UserInputType.MouseButton1)) then
  local speed=.00125*(UI.options[3]+1)/zoom
  s.moved+=i.Delta.Magnitude
  yaw-=i.Delta.X*speed pitch=math.clamp(pitch-i.Delta.Y*speed,-1.1,1.1)
 end
end)
local function axis(a,b) return (held[a] and 1 or 0)-(held[b] and 1 or 0) end
refresh()
local records={}
if game.GameId~=0 and not game:GetService("RunService"):IsStudio() then
 task.spawn(function()
  local remote=game:GetService("ReplicatedStorage"):WaitForChild("ShieldProfile",30)
  if not remote then return end
  local http=game:GetService("HttpService")
  local function snapshot()
   return {options=UI.options,editor=Editor.export(),results=records}
  end
  local before=http:JSONEncode(snapshot())
  remote.OnClientEvent:Once(function(data)
   local untouched=before==http:JSONEncode(snapshot())
   if data then
    if untouched then UI.options=data.options Editor.restore(data.editor) end
    for key,r in pairs(data.results) do
     local i=tonumber(key)
     if not UI.scores[i] or r[1]>UI.scores[i] then
      records[key]=r UI.scores[i]=r[1]
      UI.best[i]=i==9 and ("Рекорд "..r[1]) or ("Оцінка "..r[2])
     end
    end
    if menu then refresh() end
   end
   local last=untouched and http:JSONEncode(snapshot()) or ""
   while task.wait(.6) do
    local v=snapshot()
    local encoded=http:JSONEncode(v)
    if encoded~=last then remote:FireServer(v) last=encoded end
   end
  end)
  remote:FireServer()
 end)
end
local function tips()
 if s.skipTips then return false end
 local count=s.kills+s.hits
 local c=s.cars[s.car]
 if s.m.tutorial then
  if count>=3 then s.tip=12
  elseif count>=2 then s.tip=11
  elseif count>=1 then s.tip=10
  elseif #s.shots>0 then s.tip=(mode==6 or s.tip==9) and 9 or 8
  elseif s.tracking and s.lock>.7 then s.tip=7
  elseif s.hold and thermal and zoom>2 then s.tip=6
  elseif s.hold then s.tip=5
  elseif s.picked and s.target then s.tip=4
  elseif zoom>1 or s.target then s.tip=3
  elseif s.moved>50 then s.tip=2 end
  if count>0 and not s.target then s:skip() end
  return s.tip<=2 and not s.auto
 elseif s.m.drive then
  local site=s.sites.a
  if s.lesson==1 then s.tip=(s.goal-c.pos).Magnitude<5.52 and 3 or (math.abs(c.speed)>1 or s.tip==2) and 2 or 1
  elseif s.lesson==2 then s.tip=#s.shots>0 and 5 or 4
  elseif site.dead then s.tip=10
  elseif site.hp==1 then s.tip=9
  elseif #s.shots>0 then s.tip=8
  elseif c.heavy then s.tip=7 else s.tip=6 end
 end
 return false
end
local elapsed=0
Run:BindToRenderStep("Shield",Enum.RenderPriority.Camera.Value+1,function(dt)
 local cam=workspace.CurrentCamera
 if not cam then return end
 cam.CameraType=Enum.CameraType.Scriptable
 UI.size(cam.ViewportSize)
 UI.spin(dt,W.loaded)
 dt=math.min(dt,.1)
 elapsed+=dt
 if menu then
  menuTime+=dt
  UI.backdrop(menuTime)
  s.t+=dt
 end
 if not menu and not paused and not s.done then
  if big then Map.pan(look.X*dt*320,-look.Y*dt*320) else
  yaw-=look.X*dt*2 pitch=math.clamp(pitch+look.Y*dt,-1.1,1.1)
  s.moved+=look.Magnitude*dt*340
  end
  s.optical=mode==2 and s.hold
  local rate=tips() and 0 or 2^(rateIndex-1)
  local gas=math.clamp(axis("W","S")+stick.Y,-1,1)
  local turn=math.clamp(axis("D","A")+stick.X,-1,1)
  if big then gas=0 turn=0
  elseif mode==10 then
   local delta=CFrame.Angles(pitch,yaw,0):VectorToWorldSpace(V(turn,axis("R","F"),-gas))
   local pt=free+delta*dt*(held.LeftShift and 240 or 60)
   free=V(pt.X,math.max(3,pt.Y),pt.Z)
   gas=0 turn=0
  end
  for j=1,rate do s:step(dt,gas,turn) end
 end
 Sound.update(s,menu or paused or s.done~=nil,(UI.options[2]-1)/4)
 W.options=UI.options
 W.render(s,thermal and not menu,mode==5 and not menu)
 local c=s.cars[s.car]
 local p=c.cf.Position
 local eye,focus=p+V(50,32,60),p+V(0,3,0)
 local x=s.target
 local fov=60
 if menu then
  local t=menuTime%36
  local vehicle=s.cars[math.floor(t/12)*2+1]
  local a=(t%12)*.12-.6
  eye=vehicle.pos+V(17*math.sin(a),5+2*math.sin(a),-22*math.cos(a))
  focus=vehicle.pos+V(-1,5,0)
  fov=42
 elseif mode==1 then eye=p+V(36,17,24) focus=p+V(-12,0,-8)
 elseif mode==2 then eye=V(-56,16,81) focus=s.hold and x and x.pos or V(-850,176,-540) fov=28
 elseif mode==3 then eye=V(-39,27,94) focus=p
 elseif mode==4 then eye=c.cf:PointToWorldSpace(V(0,10,23)) focus=c.cf:PointToWorldSpace(V(0,2,-9))
 elseif mode==5 then eye=c.cf:PointToWorldSpace(W.cab and V(-.93,3.75,c.heavy and -8.4 or -6) or V(-1,3.6,-8.3)) focus=eye+c.cf.LookVector*40-V(0,6,0) fov=76
 elseif mode==6 and #s.shots>0 then
  local a=s.shots[#s.shots] eye=a.pos-(a.dir or V(0,0,-1))*24+V(4,4,0) focus=a.pos
 elseif mode==7 and x then eye=x.pos+(x.site and V(88,55,107) or V(18,10,26)) focus=x.pos
 elseif mode==8 then eye=V(0,380,160) focus=V(0,0,0)
 elseif mode==9 then eye=V(477,138,-613) focus=V(628,4,-781) fov=44
 elseif mode==10 then eye=free focus=eye+V(0,0,-1)
 elseif mode==11 then
  local actor=s.shots[#s.shots] or x
  focus=actor and actor.pos or p+V(0,5,0)
  eye=focus+S.polar(s.t*7,actor and actor.site and 152 or actor and 32 or 44)+V(0,actor and actor.site and 60 or 11,0)
  fov=44
 end
 cam.FieldOfView=math.max(1,menu and fov or fov/zoom)
 if UI.options[5]==2 and not menu and not paused and #s.effects>0 then eye+=V(0,math.sin(elapsed*65)*.12,0) end
 cam.CFrame=CFrame.lookAt(eye,focus)*(menu and CFrame.new() or CFrame.Angles(pitch,yaw,0))
 cam.Focus=CFrame.new(focus)
 if not menu then
  if s.done and not s.recorded then
   s.recorded=true
   if choices[1]~=10 and (not UI.scores[choices[1]] or UI.scores[choices[1]]<s.score) then
    s.newBest=true
    UI.scores[choices[1]]=s.score
    records[tostring(choices[1])]={s.score,s.grade or "Г"}
    UI.best[choices[1]]=choices[1]==9 and ("Рекорд "..s.score) or ("Оцінка "..(s.grade or "Г"))
   end
  end
  UI.game(s,cam,mode,big,paused,pad,thermal,zoom,rateIndex)
 end
end)
