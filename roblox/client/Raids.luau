-- Port of js/game/raids.js and App.reinforce.
local cost={.8,1.4,2.2,3.2,3.8}
local kinds={"shershen","stryzh","kometa","gadyuka","blysk"}
local reach={12,55,250,250,255}
local flight={0,0,160,160,135}
local places={"center","port","power","oil","field"}
local function pick(a) return a[math.random(#a)] end
return function(power,t,sites)
 local pool=power<3 and 2 or power<5 and 3 or 5
 local left=power
 local out={}
 while left>.7 and #out<9 do
  local max=pool
  while max>1 and cost[max]>left+.4 do max-=1 end
  local i=math.random(max)
  local n=i==1 and math.min(6,2+math.floor(math.random()*left)) or i==2 and math.min(4,1+math.floor(math.random()*left/2)) or (math.random()<left/14 and 2 or 1)
  left-=cost[i]*n*(i==1 and .5 or 1)
  local w={k=kinds[i],t=t,n=n,gap=5,az=math.random(262,380)%360,r=reach[i]+math.random()*6,to=pick(places),sp=i==1 and 800 or 260}
  if i>2 then
   w.T=flight[i]+math.random()*14
   if i==4 then w.blips=3 end
   if #sites>0 and math.random()<.7 then
    local site=pick(sites)
    w.from=site.k w.az=site.az w.r=site.radius
   end
  end
  table.insert(out,w)
  t+=14+math.random()*22
 end
 return out
end
