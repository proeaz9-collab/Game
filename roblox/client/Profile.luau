-- Rebuild only the known fields. Scores are personal, never used as currency or rankings.
local function number(v,a,b)
 assert(type(v)=="number" and v%1==0 and v>=a and v<=b)
 return v
end
local function array(t,limits)
 local out={}
 for i,max in ipairs(limits) do out[i]=number(t[i],max<0 and 0 or 1,math.abs(max)) end
 return out
end
local function clean(t)
 local e=t.editor
 local rows={}
 for i=1,number(#e[1],1,12) do rows[i]=array(e[1][i],{5,10,6,-600,-359,-3}) end
 local out={options=array(t.options,{4,5,5,2,2}),editor={rows,number(e[2],1,#rows),number(e[3],1,6),number(e[4],0,3),array(e[5],{-99,-99,-99,-99})},results={}}
 for i=1,10 do
  local r=t.results[tostring(i)]
  if r then
   assert(table.find({"А+","А","Б","В","Г"},r[2]))
   out.results[tostring(i)]={number(r[1],0,1000000000),r[2]}
  end
 end
 return out
end
return function(t)
 local ok,data=pcall(clean,t)
 if ok then return data end
end
