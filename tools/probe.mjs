import RAPIER from '@dimforge/rapier3d-compat';
import { generateTrack } from '../src/track.js';
import { createSim } from '../src/sim.js';
await RAPIER.init();
const seed=process.argv[2]||'T0';
const tr=generateTrack(seed); const sim=createSim(RAPIER,tr,{count:1,seed}); sim.openGate();
let nxt=0;
while(!sim.done){ sim.step(1/60); if(sim.time>=nxt){nxt+=3; const m=sim.marbles[0]; const v=m.body.linvel(); const o=tr.obstacles.filter(o=>o.i>=m.idx-3&&o.i<=m.idx+6).map(o=>o.kind[0]).join('');
 console.log(sim.time.toFixed(0), 'idx',m.idx, tr.samples[m.idx].type, 'sp',Math.hypot(v.x,v.y,v.z).toFixed(1), 'ang', (()=>{const a=m.body.angvel();return Math.hypot(a.x,a.y,a.z).toFixed(1)})(), o);} }
