import RAPIER from '@dimforge/rapier3d-compat';
import { generateTrack } from '../src/track.js';
import { createSim } from '../src/sim.js';
await RAPIER.init();
const seed=process.argv[2]||'T0';
const tr=generateTrack(seed); const sim=createSim(RAPIER,tr,{count:20,seed}); sim.openGate();
let nxt=20;
while(!sim.done){ sim.step(1/60); if(sim.time>=nxt){nxt+=20; console.log('t',sim.time.toFixed(0)); for(const m of sim.marbles.filter(m=>m.finishTime==null)){const v=m.body.linvel();const o=tr.obstacles.filter(o=>o.i>=m.idx-3&&o.i<=m.idx+6).map(o=>o.kind[0]+o.lat.toFixed(1)).join(',');console.log(' m',m.id,'idx',m.idx,'sp',Math.hypot(v.x,v.y,v.z).toFixed(2),'stuckT',m.stuckT.toFixed(1),'dist',m.dist.toFixed(1),o);}}}
