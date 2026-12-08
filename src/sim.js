// Physics for the race. No rendering here, so it also runs headless in Node for validation.
import { hashSeed, mulberry32 } from './rng.js';
import { TRACK_W, profileY } from './track.js';

export function quatFromBasis(R, U, T) {
  const m00 = R[0], m10 = R[1], m20 = R[2], m01 = U[0], m11 = U[1], m21 = U[2], m02 = T[0], m12 = T[1], m22 = T[2];
  const tr = m00 + m11 + m22; let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s; }
  return { x, y, z, w };
}
export function qmul(a, b) {
  return { x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z };
}

export const MARBLE_R = 0.5;
export const NAMES = ['루나', '이그니스', '실피', '오로라', '글림', '섀도', '아르카', '피닉스', '노바', '미스트', '룬', '엠버', '프로스트', '베가', '리라', '오닉스', '솔', '세이지', '하울', '에코'];

export function createSim(RAPIER, track, { count = 8, seed = 'X' } = {}) {
  const world = new RAPIER.World({ x: 0, y: -34, z: 0 });
  world.timestep = 1 / 120;
  const S = track.samples;
  const fq = (i) => quatFromBasis(S[i].r, S[i].u, S[i].t);

  // Long tracks: split into ring chunks and only keep colliders near the marbles enabled (cost no longer grows with length).
  const CHUNK = 120, chunked = track.n > 700, parts = [];
  if (!chunked) {
    const tc = RAPIER.ColliderDesc.trimesh(track.vertices, track.indices).setFriction(0.45).setRestitution(0.25);
    world.createCollider(tc);
  } else {
    const Pn = track.P;
    for (let a = 0; a < track.n - 1; a += CHUNK) {
      const b = Math.min(track.n - 1, a + CHUNK + 1), rings = b - a + 1;
      const v = track.vertices.slice(a * Pn * 3, (b + 1) * Pn * 3), ix = [];
      for (let i = 0; i < rings - 1; i++) for (let j = 0; j < Pn - 1; j++) { const p = i * Pn + j, q = p + 1, r = p + Pn, t = r + 1; ix.push(p, r, q, q, r, t); }
      const col = world.createCollider(RAPIER.ColliderDesc.trimesh(v, new Uint32Array(ix)).setFriction(0.45).setRestitution(0.25));
      parts.push({ lo: a, hi: b, col, on: true });
    }
  }

  const MAX = RAPIER.CoefficientCombineRule.Max;
  for (const ob of track.obstacles) {
    const q = fq(ob.i);
    if (ob.kind === 'bumper' || ob.kind === 'post') {
      const cd = RAPIER.ColliderDesc.cylinder(ob.height / 2, ob.radius)
        .setTranslation(ob.pos[0] + S[ob.i].u[0] * ob.height / 2, ob.pos[1] + S[ob.i].u[1] * ob.height / 2, ob.pos[2] + S[ob.i].u[2] * ob.height / 2)
        .setRotation(q).setFriction(0.2);
      if (ob.kind === 'bumper') cd.setRestitution(0.9).setRestitutionCombineRule(MAX); else cd.setRestitution(0.4);
      const oc = world.createCollider(cd); if (chunked) parts.push({ lo: ob.i, hi: ob.i, col: oc, on: true });
    }
  }
  const spinners = [];
  for (const ob of track.obstacles) {
    if (ob.kind !== 'spinner') continue;
    const u = S[ob.i].u, q = fq(ob.i);
    const pos = { x: ob.pos[0] + u[0] * 0.9, y: ob.pos[1] + u[1] * 0.9, z: ob.pos[2] + u[2] * 0.9 };
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y, pos.z).setRotation(q));
    world.createCollider(RAPIER.ColliderDesc.cuboid(ob.len / 2, 0.45, 0.3).setFriction(0.2).setRestitution(0.5), body);
    if (chunked) parts.push({ lo: ob.i, hi: ob.i, body, on: true, spin: true });
    spinners.push({ ob, body, base: q, angle: 0, q, pos });
  }
  // start gate + end wall
  const gi = track.gateIdx;
  const gateQ = fq(gi);
  const gp = S[gi].p, gu = S[gi].u;
  const gate = world.createCollider(RAPIER.ColliderDesc.cuboid(TRACK_W + 0.3, 1.8, 0.2).setTranslation(gp[0] + gu[0] * 1.6, gp[1] + gu[1] * 1.6, gp[2] + gu[2] * 1.6).setRotation(gateQ));
  const ei = track.n - 1, ep = S[ei].p, eu = S[ei].u, et = S[ei].t;
  world.createCollider(RAPIER.ColliderDesc.cuboid(TRACK_W + 0.3, 2.5, 0.4).setTranslation(ep[0] + eu[0] * 2 + et[0] * 0.6, ep[1] + eu[1] * 2 + et[1] * 0.6, ep[2] + eu[2] * 2 + et[2] * 0.6).setRotation(fq(ei)));

  // marbles
  const rng = mulberry32(hashSeed(seed + '|marbles'));
  const order = NAMES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const marbles = [];
  const cols = 4;
  for (let m = 0; m < count; m++) {
    const rating = rng() * 2 - 1;
    const row = Math.floor(m / cols), col = m % cols;
    const idx = gi - 2 - row * 1.3;
    const i0 = Math.floor(idx), s = S[i0];
    const latv = (col - 1.5) * 1.25 + (rng() - 0.5) * 0.15;
    const y = profileY(latv) + MARBLE_R + 0.05;
    const px = s.p[0] + s.r[0] * latv + s.u[0] * y + s.t[0] * (idx - i0);
    const py = s.p[1] + s.r[1] * latv + s.u[1] * y + s.t[1] * (idx - i0);
    const pz = s.p[2] + s.r[2] * latv + s.u[2] * y + s.t[2] * (idx - i0);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(px, py, pz).setCcdEnabled(true).setLinearDamping(0.04 - 0.02 * rating).setAngularDamping(0.05));
    world.createCollider(RAPIER.ColliderDesc.ball(MARBLE_R).setDensity(1).setRestitution(0.3 + 0.08 * rating).setFriction(0.5), body);
    marbles.push({ id: m, name: NAMES[order[m]], nameIdx: order[m], rating, body, idx: i0, progress: i0, finishTime: null, stuckT: 0, rescues: 0, falls: 0 });
  }
  // odds from the ratings (softmax); payout is a virtual-coin multiplier
  const w = marbles.map((m) => Math.exp(0.9 * m.rating));
  const sw = w.reduce((a, b) => a + b, 0);
  marbles.forEach((m, i) => { m.p = w[i] / sw; m.odds = Math.max(1.4, Math.round((0.92 / m.p) * 10) / 10); });

  const sim = { world, marbles, spinners, track, time: 0, started: false, firstFinish: null, done: false, finishOrder: [], acc: 0, rescues: 0, falls: 0 };

  function updateProgress(m) {
    const t = m.body.translation();
    let best = m.idx, bd = Infinity;
    const lo = Math.max(0, m.idx - 4), hi = Math.min(track.n - 1, m.idx + 40);
    for (let i = lo; i <= hi; i++) {
      const p = S[i].p, d = (p[0] - t.x) ** 2 + (p[1] - t.y) ** 2 + (p[2] - t.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    m.idx = best; m.dist = Math.sqrt(bd);
    const s = S[best], f = (t.x - s.p[0]) * s.t[0] + (t.y - s.p[1]) * s.t[1] + (t.z - s.p[2]) * s.t[2];
    m.progress = best + Math.max(-1, Math.min(1, f));
  }
  function teleport(m, idx, boost) {
    const i = Math.max(0, Math.min(track.n - 2, Math.floor(idx))), s = S[i];
    m.body.setTranslation({ x: s.p[0] + s.u[0] * 1.3, y: s.p[1] + s.u[1] * 1.3, z: s.p[2] + s.u[2] * 1.3 }, true);
    m.body.setLinvel({ x: s.t[0] * boost, y: s.t[1] * boost, z: s.t[2] * boost }, true);
    m.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    m.idx = i;
  }
  sim.openGate = () => { if (sim.started) return; sim.started = true; world.removeCollider(gate, false); };
  sim.cheer = (id, power = 1) => {
    const m = marbles[id]; if (!m || m.finishTime != null) return;
    const s = S[m.idx];
    m.body.applyImpulse({ x: s.t[0] * 0.55 * power + s.u[0] * 0.15, y: s.t[1] * 0.55 * power + s.u[1] * 0.15, z: s.t[2] * 0.55 * power + s.u[2] * 0.15 }, true);
  };
  // equal tremor for every marble still racing: small random sideways/up impulse (weak: never throws a marble off the track)
  sim.shake = (power = 0.07) => {
    for (const m of marbles) {
      if (m.finishTime != null) continue; const s = S[m.idx];
      const a = (Math.random() - 0.5) * 2 * power, b = (0.4 + Math.random() * 0.6) * power * 0.6;
      m.body.applyImpulse({ x: s.r[0] * a + s.u[0] * b, y: s.r[1] * a + s.u[1] * b, z: s.r[2] * a + s.u[2] * b }, true);
    }
  };
  let winT = 1;
  function updateWindow(force) {
    if (!chunked) return;
    let lo = 1e9, hi = -1; for (const m of marbles) { if (m.finishTime != null && marbles.some((x) => x.finishTime == null)) continue; lo = Math.min(lo, m.idx); hi = Math.max(hi, m.idx); }
    if (hi < 0) return; lo -= 40; hi += 140;
    for (const p of parts) {
      const want = p.hi >= lo && p.lo <= hi; if (want === p.on && !force) continue; p.on = want;
      if (p.spin) p.body.setEnabled(want); else p.col.setEnabled(want);
    }
  }
  updateWindow(true);
  sim.step = (dt) => {
    winT += dt; if (winT > 0.25) { winT = 0; updateWindow(false); }
    sim.acc += Math.min(dt, 0.1);
    while (sim.acc >= 1 / 120) {
      sim.acc -= 1 / 120;
      for (const sp of spinners) {
        sp.angle += sp.ob.speed / 120;
        const h = sp.angle / 2;
        sp.q = qmul(sp.base, { x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) });
        sp.body.setNextKinematicRotation(sp.q);
      }
      world.step();
      if (sim.started) sim.time += 1 / 120;
    }
    for (const m of marbles) {
      updateProgress(m);
      if (!sim.started) continue;
      if (m.finishTime == null && m.idx >= track.finishIdx) {
        m.finishTime = sim.time; sim.finishOrder.push(m.id);
        if (sim.firstFinish == null) sim.firstFinish = sim.time;
      }
      if (m.finishTime != null) continue;
      const v = m.body.linvel(), sp = Math.hypot(v.x, v.y, v.z), t = m.body.translation();
      if (m.dist > 14 || t.y < S[m.idx].p[1] - 12) { teleport(m, m.idx, 6); m.falls++; sim.falls++; m.stuckT = 0; continue; }
      if (sp < 1.0 && m.idx > track.gateIdx + 1) m.stuckT += dt; else m.stuckT = 0;
      if (m.stuckT > 1.8 && m.stuckT - dt <= 1.8) { const s = S[m.idx]; m.body.applyImpulse({ x: s.t[0] * 2 + s.u[0] * 3, y: s.t[1] * 2 + s.u[1] * 3, z: s.t[2] * 2 + s.u[2] * 3 }, true); }
      if (m.stuckT > 4.5) { teleport(m, m.idx + 4, 6); m.rescues++; sim.rescues++; m.stuckT = 0; }
    }
    const all = marbles.every((m) => m.finishTime != null);
    if (sim.started && (all || (sim.firstFinish != null && sim.time - sim.firstFinish > 18) || sim.time > 170 + Math.max(0, track.n - 380) / 5)) sim.done = true;
  };
  sim.ranking = () => {
    const fin = sim.finishOrder.map((id) => marbles[id]);
    const rest = marbles.filter((m) => m.finishTime == null).sort((a, b) => b.progress - a.progress);
    return [...fin, ...rest];
  };
  return sim;
}
