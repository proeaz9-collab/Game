local D=require(script.Parent.Data)
local E={page=1}
local types={"shershen","stryzh","kometa","gadyuka","blysk"}
local places={"center","port","power","oil","field","battery"}
local skies={"clear","morning","sunset","night","dawn","storm"}
local labels={"День","Ранок","Захід","Ніч","Світанок","Негода"}
local rows={{1,4,2,5,290,0},{2,2,5,55,310,0}}
local index,sky,platforms=1,1,0
local history={}
local ammo={32,48,6,4}
local function snapshot()
 local copy={}
 for i,r in ipairs(rows) do copy[i]=table.clone(r) end
 table.insert(history,{copy,index,sky,platforms,table.clone(ammo)})
 if #history>30 then table.remove(history,1) end
end
function E.undo()
 if #history>0 then rows,index,sky,platforms,ammo=table.unpack(table.remove(history)) end
end
function E.random()
 snapshot()
 rows={} index=1
 for _,w in ipairs(require(script.Parent.Raids)(math.random(5,16),5,{})) do
  table.insert(rows,{table.find(types,w.k),w.n,table.find(places,w.to),math.round(w.t),w.az,0})
 end
end
function E.change(row,step)
 snapshot()
 if E.page==4 then ammo[row]=math.clamp(ammo[row]+step,0,99) return end
 local w=rows[index]
 local function cycle(v,n) return (v-1+step)%n+1 end
 if E.page==1 then
  if row==3 then w[1]=cycle(w[1],5) else w[2]=cycle(w[2],10) end
 elseif E.page==2 then
  if row==1 then index=cycle(index,#rows)
  elseif row==2 then
   if step>0 and #rows<12 then
    local a=table.clone(w) a[4]=math.min(600,w[4]+30) table.insert(rows,a) index=#rows
   elseif step<0 and #rows>1 then table.remove(rows,index) index=math.min(index,#rows) end
  elseif row==3 then w[3]=cycle(w[3],6) else w[4]=math.clamp(w[4]+step*5,0,600) end
 else
  if row==1 then w[5]=(w[5]+step*5)%360
  elseif row==2 then w[6]=(w[6]+step)%(platforms+1)
  elseif row==3 then sky=cycle(sky,6)
  else platforms=(platforms+step)%4 end
 end
end
function E.labels()
 local w=rows[index]
 if E.page==2 then return {"Хвиля "..index.." / "..#rows,"Видалити   |   Додати",D.PLACES[places[w[3]]].name,"Початок  "..w[4].." с"} end
 if E.page==4 then return {"Беркут-Д ×"..ammo[1],"Сокіл-М ×"..ammo[2],"Стожар ×"..ammo[3],"Перелесник ×"..ammo[4]} end
 if E.page==3 then return {"Напрям  "..w[5].."°","Платформа  "..math.min(platforms,w[6]),labels[sky],"Платформ  "..platforms} end
 return {nil,nil,D.KINDS[types[w[1]]].name,"У групі  "..w[2]}
end
function E.make()
 local m={id="custom",name="Власна місія",sub="Редактор  "..E.page.." / 4",brief="R або R1 — наступна сторінка. Налаштуйте хвилі, об’єкти, час, погоду й платформи. На другій сторінці натисніть → для додавання хвилі або ← для видалення. Платформа 0 означає старт у повітрі.",env=D.WEATHER[skies[sky]],ammo={berkut=ammo[1],sokil=ammo[2],stozhar=ammo[3],perel=ammo[4]},waves={},sites={}}
 for i=1,platforms do table.insert(m.sites,D.MISSIONS[5].sites[i]) end
 for _,r in ipairs(rows) do
  local site=m.sites[math.min(platforms,r[6])]
  local w={k=types[r[1]],t=r[4],n=r[2],to=places[r[3]],az=site and site.az or r[5],r=site and site.r or ({12,55,250,250,255})[r[1]],gap=5,from=site and site.k,T=({nil,nil,160,160,135})[r[1]],blips=r[1]==4 and 3 or nil}
  table.insert(m.waves,w)
 end
 return m
end
function E.export()
 local copy={}
 for i,r in ipairs(rows) do copy[i]=table.clone(r) end
 return {copy,index,sky,platforms,table.clone(ammo)}
end
function E.restore(t)
 rows,index,sky,platforms,ammo=table.unpack(t)
 history={}
end
return E
