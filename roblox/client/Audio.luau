-- Local effects only, using sounds packaged with the Roblox client.
local function sound(name,vol,pitch,loop)
 local a=Instance.new("Sound")
 a.SoundId="rbxasset://sounds/"..name
 a.Volume=vol a.PlaybackSpeed=pitch a.Looped=loop or false
 a.Parent=game:GetService("SoundService")
 return a
end
local launch=sound("Rocket whoosh 01.wav",.45,.86)
local blast=sound("impact_water.mp3",.7,.55)
local ping=sound("electronicpingshort.wav",.22,1.3)
local motor=sound("action_swim.mp3",.12,.55,true)
local lastShot,lastBlast,lastTarget
return {update=function(s,mute,volume)
 launch.Volume=.45*volume blast.Volume=.7*volume ping.Volume=.22*volume motor.Volume=.12*volume
 local shot=s.shots[#s.shots]
 local hit=s.effects[#s.effects]
 if not mute then
  if shot and shot~=lastShot and shot.age<.4 then launch:Play() end
  if hit and hit~=lastBlast then blast:Play() end
  if s.target and s.target~=lastTarget then ping:Play() end
 end
 local speed=math.abs(s.cars[s.car].speed)
 if not mute and speed>1 then
  motor.PlaybackSpeed=.5+speed*.015
  if not motor.IsPlaying then motor:Play() end
 elseif motor.IsPlaying then motor:Stop() end
 lastShot,lastBlast,lastTarget=shot,hit,s.target
end}
