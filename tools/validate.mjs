import RAPIER from '@dimforge/rapier3d-compat';
import { generateTrack } from '../src/track.js';
import { createSim } from '../src/sim.js';
await RAPIER.init();
const n = Number(process.argv[2] || 20), count = Number(process.argv[3] || 20);
let bad = 0;
for (let k = 0; k < n; k++) {
  const seed = 'T' + k;
  const t0 = Date.now();
  const tr = generateTrack(seed);
  const sim = createSim(RAPIER, tr, { count, seed });
  sim.openGate();
  while (!sim.done) sim.step(1 / 60);
  const fin = sim.marbles.filter((m) => m.finishTime != null).length;
  const first = sim.firstFinish?.toFixed(1);
  const ok = sim.firstFinish != null && sim.firstFinish < 70 && sim.firstFinish > 22;
  if (!ok) bad++;
  console.log(seed, 'att', tr.attempt, 'len', tr.n, 'obs', tr.obstacles.length, 'fin', fin + '/' + count, 'first', first, 'simT', sim.time.toFixed(1), 'rescues', sim.rescues, 'falls', sim.falls, ok ? 'OK' : 'BAD', (Date.now() - t0) + 'ms');
}
console.log('bad', bad, '/', n);
