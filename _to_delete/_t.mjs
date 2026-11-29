import { gridPoints, poissonPoints } from './textures.js'
let k=1; const rnd=()=>{k=(k*16807)%2147483647;return k/2147483647}
const frame={x:0,y:0,w:40,h:40}
const env={rnd,noise:()=>0,frame}
const o={spacing:2.2,angle:Math.PI/4,stagger:true}
const a=gridPoints({x:0,y:0,w:13.3,h:40},o,env), b=gridPoints({x:13.3,y:0,w:26.7,h:40},o,env), all=gridPoints(frame,o,env)
console.log('grid split', a.length+b.length, 'whole', all.length)
const p1=poissonPoints({x:0,y:0,w:20,h:40},{minDist:1.5},env), p2=poissonPoints({x:20,y:0,w:20,h:40},{minDist:1.5},env)
const cut=[...p1,...p2]; let bad=0
for(const p of p1)for(const q of p2) if(Math.hypot(p.x-q.x,p.y-q.y)<1.5-1e-9) bad++
console.log('poisson pts', cut.length, 'too-close across border', bad)
console.log('no frame still works', gridPoints({x:0,y:0,w:10,h:10},{spacing:2},{rnd}).length, poissonPoints({x:0,y:0,w:10,h:10},{minDist:1.5},{rnd}).length)
