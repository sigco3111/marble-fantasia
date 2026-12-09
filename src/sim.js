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

export function createSim(RAPIER, track, { count = 8, seed = 'X', destructible = true } = {}) {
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
  // durability (structures except floor pads can be smashed by repeated hard hits)
  const HP = { bumper: 4, post: 5, spinner: 7 }, durs = [], durAt = new Map();
  const addDur = (k, ob, col, body, part) => { if (!destructible) return; const d = { k, ob, hp: HP[ob.kind], max: HP[ob.kind], col, body, part, alive: true, cd: 0 }; durs.push(d); (durAt.get(ob.i) || durAt.set(ob.i, []).get(ob.i)).push(d); };
  const obIdx = new Map(track.obstacles.map((o, k) => [o, k]));
  for (const ob of track.obstacles) {
    const q = fq(ob.i);
    if (ob.kind === 'bumper' || ob.kind === 'post') {
      const cd = RAPIER.ColliderDesc.cylinder(ob.height / 2, ob.radius)
        .setTranslation(ob.pos[0] + S[ob.i].u[0] * ob.height / 2, ob.pos[1] + S[ob.i].u[1] * ob.height / 2, ob.pos[2] + S[ob.i].u[2] * ob.height / 2)
        .setRotation(q).setFriction(0.2);
      if (ob.kind === 'bumper') cd.setRestitution(0.9).setRestitutionCombineRule(MAX); else cd.setRestitution(0.4);
      const oc = world.createCollider(cd); const pt = { lo: ob.i, hi: ob.i, col: oc, on: true }; if (chunked) parts.push(pt); addDur(obIdx.get(ob), ob, oc, null, pt);
    }
  }
  const spinners = [];
  for (const ob of track.obstacles) {
    if (ob.kind !== 'spinner') continue;
    const u = S[ob.i].u, q = fq(ob.i);
    const pos = { x: ob.pos[0] + u[0] * 0.9, y: ob.pos[1] + u[1] * 0.9, z: ob.pos[2] + u[2] * 0.9 };
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y, pos.z).setRotation(q));
    world.createCollider(RAPIER.ColliderDesc.cuboid(ob.len / 2, 0.45, 0.3).setFriction(0.2).setRestitution(0.5), body);
    const pt = { lo: ob.i, hi: ob.i, body, on: true, spin: true }; if (chunked) parts.push(pt);
    const sp = { ob, body, base: q, angle: 0, q, pos, dead: false }; spinners.push(sp); addDur(obIdx.get(ob), ob, null, body, pt); if (destructible) durs[durs.length - 1].sp = sp;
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
    marbles.push({ id: m, name: NAMES[order[m]], nameIdx: order[m], rating, body, idx: i0, progress: i0, finishTime: null, stuckT: 0, rescues: 0, falls: 0, zi: i0, cd: 0 });
  }
  // odds from the ratings (softmax); payout is a virtual-coin multiplier
  const w = marbles.map((m) => Math.exp(0.9 * m.rating));
  const sw = w.reduce((a, b) => a + b, 0);
  marbles.forEach((m, i) => { m.p = w[i] / sw; m.odds = Math.max(1.4, Math.round((0.92 / m.p) * 10) / 10); });

  // special zones: forces are applied inside the fixed 1/120 substep from the marble's own position, so results do not depend on frame rate
  const zonesAt = new Map();
  for (const z of track.zones || []) for (let i = z.i0; i <= z.i1; i++) { if (!zonesAt.has(i)) zonesAt.set(i, []); zonesAt.get(i).push(z); }
  const MASS = 0.5236, H = 1 / 120;
  function zoneStep(m) {
    const b = m.body, t = b.translation();
    let bi = m.zi, bd = Infinity;
    for (let i = Math.max(0, m.zi - 2); i <= Math.min(track.n - 1, m.zi + 6); i++) { const p = S[i].p, d = (p[0] - t.x) ** 2 + (p[1] - t.y) ** 2 + (p[2] - t.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    m.zi = bi; if (m.cd > 0) m.cd -= H;
    const zs = zonesAt.get(bi); if (!zs || bd > 36) return;
    const s = S[bi], lat = (t.x - s.p[0]) * s.r[0] + (t.y - s.p[1]) * s.r[1] + (t.z - s.p[2]) * s.r[2];
    const v = b.linvel(), sp = v.x * s.t[0] + v.y * s.t[1] + v.z * s.t[2];
    const imp = (d, a) => b.applyImpulse({ x: d[0] * a * MASS * H, y: d[1] * a * MASS * H, z: d[2] * a * MASS * H }, true);
    for (const z of zs) {
      const k = z.kind;
      if (k === 'boost') { if (Math.abs(lat - z.lat) < z.w && sp < 26) imp(s.t, 16); }
      else if (k === 'mud') { if (Math.abs(lat - z.lat) < z.w) { const f = 1 - 1.4 * H; b.setLinvel({ x: v.x * f, y: v.y * f, z: v.z * f }, true); } }
      else if (k === 'oil') { if (Math.abs(lat - z.lat) < z.w && sp < 24) { imp(s.t, 7); const w = b.angvel(); b.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true); } }
      else if (k === 'ice') { if (sp < 24) imp(s.t, 4); const w = b.angvel(); b.setAngvel({ x: w.x * 0.92, y: w.y * 0.92, z: w.z * 0.92 }, true); }
      else if (k === 'jump') { if (Math.abs(lat - z.lat) < z.w && m.cd <= 0) { m.cd = 1.2; b.applyImpulse({ x: (s.u[0] * 9 + s.t[0] * 1.5) * MASS, y: (s.u[1] * 9 + s.t[1] * 1.5) * MASS, z: (s.u[2] * 9 + s.t[2] * 1.5) * MASS }, true); } }
      else if (k === 'wind') imp(s.r, 9 * z.dir);
      else if (k === 'magnet') { const dx = z.pos[0] - t.x, dy = z.pos[1] - t.y, dz = z.pos[2] - t.z, d = Math.hypot(dx, dy, dz); if (d < 5 && d > 0.3) imp([dx / d, dy / d, dz / d], 11 * z.dir * (1 - d / 5)); }
      else if (k === 'turntable') { const dx = t.x - z.pos[0], dy = t.y - z.pos[1], dz = t.z - z.pos[2], d = Math.hypot(dx, dy, dz); if (d < z.r) { const c = [s.u[1] * dz - s.u[2] * dy, s.u[2] * dx - s.u[0] * dz, s.u[0] * dy - s.u[1] * dx]; const l = Math.hypot(c[0], c[1], c[2]) || 1; imp([c[0] / l, c[1] / l, c[2] / l], 11 * z.dir); } }
      else if (k === 'teleport') { if (m.cd <= 0 && bi <= z.i0 + 1) { m.cd = 2; const e = S[z.to], pl = Math.max(-3.2, Math.min(3.2, lat)), y = profileY(pl) + 0.9, spd = Math.max(8, sp * 0.95); b.setTranslation({ x: e.p[0] + e.r[0] * pl + e.u[0] * y, y: e.p[1] + e.r[1] * pl + e.u[1] * y, z: e.p[2] + e.r[2] * pl + e.u[2] * y }, true); b.setLinvel({ x: e.t[0] * spd, y: e.t[1] * spd, z: e.t[2] * spd }, true); m.zi = z.to; return; }}
    }
  }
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
  sim.shake = (power = 0.9) => {
    for (const m of marbles) {
      if (m.finishTime != null) continue; const s = S[m.idx];
      const a = (Math.random() - 0.5) * 2 * power, b = (0.4 + Math.random() * 0.6) * Math.min(power, 0.35) * 0.6;
      m.body.applyImpulse({ x: s.r[0] * a + s.u[0] * b, y: s.r[1] * a + s.u[1] * b, z: s.r[2] * a + s.u[2] * b }, true);
    }
  };
  sim.durs = durs; sim.events = [];
  const emit = (e) => { sim.events.push(e); if (sim.events.length > 300) sim.events.splice(0, 100); };
  // deterministic hit detection from marble state in the fixed substep (no render-time input)
  function durStep(m) {
    const t = m.body.translation(), v = m.body.linvel(), i0 = m.idx, R = MARBLE_R;
    for (let i = i0 - 8; i <= i0 + 10; i++) {
      const l = durAt.get(i); if (!l) continue;
      for (const d of l) {
        if (!d.alive || d.cd > 0) continue;
        const ob = d.ob; let hit = 0, nx = 0, ny = 0, nz = 0, pw = 0;
        if (ob.kind === 'spinner') {
          const sp = d.sp, q = sp.q, dx = t.x - sp.pos.x, dy = t.y - sp.pos.y, dz = t.z - sp.pos.z;
          // rotate by inverse quaternion
          const qx = -q.x, qy = -q.y, qz = -q.z, qw = q.w, tx = 2 * (qy * dz - qz * dy), ty = 2 * (qz * dx - qx * dz), tz = 2 * (qx * dy - qy * dx);
          const lx = dx + qw * tx + (qy * tz - qz * ty), ly = dy + qw * ty + (qz * tx - qx * tz), lz = dz + qw * tz + (qx * ty - qy * tx);
          if (Math.abs(lx) < ob.len / 2 + R && Math.abs(ly) < 0.45 + R + 0.05 && Math.abs(lz) < 0.3 + R + 0.06) { hit = 1; pw = Math.min(2, 1 + Math.abs(ob.speed) * Math.abs(lx) / 8); nx = v.x; ny = v.y; nz = v.z; }
        } else {
          const u = S[ob.i].u, dx = t.x - ob.pos[0], dy = t.y - ob.pos[1], dz = t.z - ob.pos[2], h = dx * u[0] + dy * u[1] + dz * u[2];
          const rx = dx - h * u[0], ry = dy - h * u[1], rz = dz - h * u[2], dist = Math.hypot(rx, ry, rz);
          if (h > -R && h < ob.height + R && dist < ob.radius + R + 0.06 && dist > 1e-4) {
            const vn = -(v.x * rx + v.y * ry + v.z * rz) / dist;
            if (vn > 1.8) { hit = 1; pw = vn > 8 ? 2.5 : vn > 4.5 ? 1.6 : 1; nx = rx; ny = ry; nz = rz; }
          }
        }
        if (!hit) continue;
        d.cd = ob.kind === 'spinner' ? 0.4 : 0.22; d.hp -= pw;
        const pos = [t.x, t.y, t.z], L = Math.hypot(nx, ny, nz) || 1, dir = [nx / L, ny / L, nz / L];
        if (d.hp > 0) { emit({ t: 'hit', k: d.k, pos, dir, f: d.hp / d.max, pw }); continue; }
        d.alive = false; d.part.dead = true;
        if (d.col) world.removeCollider(d.col, true); else { d.body.setEnabled(false); d.sp.dead = true; }
        sim.broken = (sim.broken || 0) + 1; m.smashed = (m.smashed || 0) + 1;
        const hh = ob.kind === 'spinner' ? 0 : ob.height * 0.5, bp = ob.kind === 'spinner' ? [d.sp.pos.x, d.sp.pos.y, d.sp.pos.z] : [ob.pos[0] + S[ob.i].u[0] * hh, ob.pos[1] + S[ob.i].u[1] * hh, ob.pos[2] + S[ob.i].u[2] * hh];
        emit({ t: 'break', k: d.k, pos: bp, dir, kind: ob.kind, by: m.id });
      }
    }
  }
  let winT = 1;
  function updateWindow(force) {
    if (!chunked) return;
    let lo = 1e9, hi = -1; for (const m of marbles) { if (m.finishTime != null && marbles.some((x) => x.finishTime == null)) continue; lo = Math.min(lo, m.idx); hi = Math.max(hi, m.idx); }
    if (hi < 0) return; lo -= 40; hi += 140;
    for (const p of parts) {
      if (p.dead) continue; const want = p.hi >= lo && p.lo <= hi; if (want === p.on && !force) continue; p.on = want;
      if (p.spin) p.body.setEnabled(want); else p.col.setEnabled(want);
    }
  }
  updateWindow(true);
  sim.step = (dt) => {
    winT += dt; if (winT > 0.25) { winT = 0; updateWindow(false); }
    sim.acc += Math.min(dt, 0.1);
    while (sim.acc >= 1 / 120) {
      sim.acc -= 1 / 120;
      for (const d of durs) if (d.cd > 0) d.cd -= 1 / 120;
      for (const sp of spinners) {
        if (sp.dead) continue; sp.angle += sp.ob.speed / 120;
        const h = sp.angle / 2;
        sp.q = qmul(sp.base, { x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) });
        sp.body.setNextKinematicRotation(sp.q);
      }
      if (sim.started) for (const m of marbles) if (m.finishTime == null) { zoneStep(m); if (durs.length) durStep(m); }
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
