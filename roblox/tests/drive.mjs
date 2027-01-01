// Reference from the browser simulation on flat dry ground.
import {Vehicle} from '../../js/game/drive.js'
const world={height:()=>0,ground:(e,n,o)=>Object.assign(o,{h:0,nx:0,ny:1,nz:0,soft:0,grip:1}),near:()=>[]}
console.log('return {')
for(const kind of ['shchyt','viz']){
 const v=new Vehicle(kind,world,0,0,0)
 console.log('{')
 for(const [frames,gas,turn] of [[120,1,0],[240,1,0],[120,1,.5],[120,.5,-.35],[60,0,0],[240,-1,0],[180,-1,.3],[120,1,0]]){
  v.input={steer:turn,gas:Math.max(gas,0),brake:Math.max(-gas,0)}
  for(let i=0;i<frames;i++)v.update(1/120)
  console.log('{'+[frames,gas,turn,v.e,v.n,v.az,v.speed,v.gear,v.rpm].map(a=>+a.toFixed(5)).join(',')+'},')
 }
 console.log('},')
}
console.log('}')
