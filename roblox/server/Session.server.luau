game:GetService("Players").CharacterAutoLoads=false
-- A local place must never write to the live game during testing.
if game.GameId==0 or game:GetService("RunService"):IsStudio() then return end
local players=game:GetService("Players")
local check=require(game:GetService("StarterPlayer").StarterPlayerScripts.Profile)
local db=game:GetService("DataStoreService"):GetDataStore("ShieldProfile1")
local remote=Instance.new("RemoteEvent")
remote.Name="ShieldProfile"
local active={}
local function flush(p,state)
 if state.writing or not state.dirty then return end
 state.writing=true
 local data=state.data
 local ok,err=pcall(function()
  db:UpdateAsync(tostring(p.UserId),function(previous)
   local nextData=check(data)
   local old=check(previous)
   if old then
    for k,r in pairs(old.results) do
     if not nextData.results[k] or r[1]>nextData.results[k][1] then nextData.results[k]=r end
    end
   end
   return nextData
  end)
 end)
 if ok and state.data==data then state.dirty=false end
 if not ok then warn("Shield save",err) end
 state.writing=false
end
remote.OnServerEvent:Connect(function(p,packet)
 local state=active[p]
 if not state then
  if packet~=nil then return end
  state={} active[p]=state
  for attempt=1,3 do
   local ok,v=pcall(function() return db:GetAsync(tostring(p.UserId)) end)
   if active[p]~=state then return end
   if ok then
    state.data=check(v)
    if v~=nil and not state.data then warn("Unknown Shield profile") return end
    state.loaded=true
    remote:FireClient(p,state.data or false)
    return
   end
   task.wait(attempt*2)
  end
  warn("Shield profile unavailable")
 elseif state.loaded and os.clock()>=(state.next or 0) then
  state.next=os.clock()+.2
  local data=check(packet)
  if data then state.data=data state.dirty=true end
 end
end)
remote.Parent=game:GetService("ReplicatedStorage")
local function close(p)
 local state=active[p]
 if not state or state.closing then return end
 state.closing=true
 while state.writing do task.wait() end
 flush(p,state)
 if state.dirty then task.wait(2) flush(p,state) end
 active[p]=nil
end
players.PlayerRemoving:Connect(close)
game:BindToClose(function()
 for p in pairs(active) do task.spawn(close,p) end
 while next(active) do task.wait() end
end)
while task.wait(30) do
 for p,state in pairs(active) do if not state.closing then task.spawn(flush,p,state) end end
end
