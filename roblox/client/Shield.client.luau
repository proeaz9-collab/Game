local UIS=game:GetService("UserInputService")
local Run=game:GetService("RunService")
local D=require(script.Parent.Data)
local S=require(script.Parent.Simulation)
local W=require(script.Parent.World)
local Sound=require(script.Parent.Audio)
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
local row,menu,pad=1,true,UIS.GamepadEnabled
local paused,big,thermal,zoom=false,false,false,false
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
 W.weather({hour=10.6,cov=.38})
end
local function start()
 local m=mission()
 s=S.new(m,difficulty[choices[2]])
 W.weather(m.id~="custom" and choices[3]>1 and D.WEATHER[weather[choices[3]-1]] or m.env)
 menu=false paused=false big=false thermal=false zoom=false
 yaw=0 pitch=0 mode=m.drive and 4 or 1
 print("Shield / "..m.id)
end
local function view(n)
 mode=n yaw=0 pitch=0 zoom=false
end
local function input(k)
 if menu then
  if k=="Return" or k=="ButtonA" then start() return end
  if choices[1]==10 and (k=="R" or k=="ButtonR1") then Editor.page=Editor.page%3+1 row=1 end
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
 if k=="Backspace" or ((paused or s.done) and k=="ButtonB") then
  menu=true s=S.new(D.MISSIONS[1],difficulty[2]) refresh() return
 end
 if s.done then if k=="Return" or k=="ButtonA" then start() end return end
 if k=="Space" or k=="ButtonR3" or (paused and k=="ButtonA") then paused=not paused return end
 if paused then return end
 local num=({One=1,Two=2,Three=3,Four=4})[k]
 local fn=tonumber(k:match("^F([1-8])$"))
 if fn then view(cameraKeys[fn])
 elseif k=="F10" then big=not big
 elseif k=="Equal" or k=="Minus" then choices[4]=math.clamp(choices[4]+(k=="Equal" and 1 or -1),1,3)
 elseif k=="Q" and (mode==4 or mode==5) then s.car=s.car%6+1 s.weapon=s.cars[s.car].type
 elseif num then s:fire(num)
 elseif k=="Q" or k=="ButtonL1" then view(mode%11+1)
 elseif k=="N" or k=="ButtonR1" then s:next()
 elseif k=="H" or k=="ButtonL2" and not s.target then s:skip()
 elseif k=="C" or k=="ButtonY" then s:toggle()
 elseif k=="X" or k=="ButtonX" then view(2)
 elseif k=="Z" or k=="ButtonL2" then zoom=not zoom
 elseif k=="M" or k=="DPadDown" then big=not big
 elseif k=="G" or k=="ButtonL3" then s.auto=not s.auto
 elseif k=="V" or k=="ButtonB" then
  if mode==4 or mode==5 then view(mode==4 and 5 or 4) else thermal=not thermal end
 elseif k=="E" or k=="ButtonA" then s:deploy()
 elseif k=="Tab" or k=="T" or k=="DPadUp" then s.car=s.car%6+1 view(4) s.weapon=s.cars[s.car].type
 elseif k=="DPadLeft" or k=="DPadRight" then s.weapon=(s.weapon+(k=="DPadLeft" and 2 or 0))%4+1
 elseif k=="F" and mode==10 then return
 elseif (k=="Return" and (mode==4 or mode==5)) or k=="F" or k=="ButtonR2" then local own=k=="F" or mode==4 or mode==5 s:fire(own and s.cars[s.car].type or s.weapon,own) end
end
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
 if i.UserInputType==Enum.UserInputType.MouseWheel then zoom=i.Position.Z>0 end
 if i.UserInputType.Name:match("Gamepad") then pad=true end
 local v=Vector2.new(i.Position.X,i.Position.Y)
 if v.Magnitude<.16 then v=Vector2.zero end
 if i.KeyCode.Name=="Thumbstick1" then stick=v end
 if i.KeyCode.Name=="Thumbstick2" then look=v end
 if i.UserInputType==Enum.UserInputType.MouseMovement and UIS:IsMouseButtonPressed(Enum.UserInputType.MouseButton2) then
  yaw-=i.Delta.X*.005 pitch=math.clamp(pitch-i.Delta.Y*.005,-1.1,1.1)
 end
end)
local function axis(a,b) return (held[a] and 1 or 0)-(held[b] and 1 or 0) end
refresh()
local elapsed=0
Run:BindToRenderStep("Shield",Enum.RenderPriority.Camera.Value+1,function(dt)
 local cam=workspace.CurrentCamera
 if not cam then return end
 cam.CameraType=Enum.CameraType.Scriptable
 UI.size(cam.ViewportSize)
 dt=math.min(dt,.1)
 elapsed+=dt
 if not menu and not paused and not s.done then
  yaw-=look.X*dt*2 pitch=math.clamp(pitch+look.Y*dt,-1.1,1.1)
  s.optical=mode==2
  local rate=s.m.id=="custom" and 1 or 2^(choices[4]-1)
  local gas=math.clamp(axis("W","S")+stick.Y,-1,1)
  local turn=math.clamp(axis("D","A")+stick.X,-1,1)
  if mode==10 then
   local delta=CFrame.Angles(pitch,yaw,0):VectorToWorldSpace(V(turn,axis("R","F"),-gas))
   local pt=free+delta*dt*(held.LeftShift and 240 or 60)
   free=V(pt.X,math.max(3,pt.Y),pt.Z)
   gas=0 turn=0
  end
  for j=1,rate do s:step(dt,gas,turn) end
 end
 Sound.update(s,menu or paused or s.done~=nil)
 W.render(s,thermal and not menu,mode==5 and not menu)
 local c=s.cars[s.car]
 local p=c.pos
 local eye,focus=p+V(50,32,60),p+V(0,3,0)
 local x=s.target
 local fov=60
 if menu then
  eye=p+V(8+math.sin(elapsed*.15)*2,7,-28) focus=p+V(9,6,0) fov=40
 elseif mode==1 then eye=p+V(36,17,24) focus=p+V(-12,0,-8)
 elseif mode==2 then eye=V(-56,16,81) focus=x and x.pos or V(-850,25,-350) fov=14
 elseif mode==3 then eye=V(-39,27,94) focus=p
 elseif mode==4 then eye=c.cf:PointToWorldSpace(V(0,10,23)) focus=c.cf:PointToWorldSpace(V(0,2,-9))
 elseif mode==5 then eye=c.cf:PointToWorldSpace(W.cab and V(-.93,3.75,c.heavy and -8.4 or -6) or V(-1,3.6,-8.3)) focus=eye+c.cf.LookVector*40-V(0,6,0) fov=76
 elseif mode==6 and #s.shots>0 then
  local a=s.shots[#s.shots] eye=a.pos-(a.dir or V(0,0,-1))*24+V(4,4,0) focus=a.pos
 elseif mode==7 and x then eye=x.pos+(x.site and V(88,55,107) or V(18,10,26)) focus=x.pos
 elseif mode==8 then eye=V(0,380,160) focus=V(0,0,0)
 elseif mode==9 then eye=V(530,103,-555) focus=V(688,31,-977)
 elseif mode==10 then eye=free focus=eye+V(0,0,-1)
 elseif mode==11 then
  local actor=s.shots[#s.shots] or x
  focus=actor and actor.pos or p+V(0,5,0)
  eye=focus+S.polar(s.t*7,actor and actor.site and 152 or actor and 32 or 44)+V(0,actor and actor.site and 60 or 11,0)
  fov=44
 end
 cam.FieldOfView=not menu and zoom and fov*.4 or fov
 cam.CFrame=CFrame.lookAt(eye,focus)*(menu and CFrame.new() or CFrame.Angles(pitch,yaw,0))
 cam.Focus=CFrame.new(focus)
 if not menu then UI.game(s,cam,views[mode],big,paused,pad,thermal,W.cab~=nil) end
end)
