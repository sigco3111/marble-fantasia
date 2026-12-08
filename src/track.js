// Seeded procedural marble track. Pure data, no rendering or physics here.
// Same seed string -> exactly the same track.
import { hashSeed, mulberry32 } from './rng.js';

export const TRACK_W = 4.5;   // half width of the half-pipe
export const TRACK_H = 2.6;   // wall height at the edge
const PROFILE_N = 17;
export const ZONE_WEIGHTS = {
  castle: [['boost', 2], ['mud', 2], ['gate', 1], ['turntable', 1], ['jump', 1], ['magnet', 1], ['wind', 1], ['teleport', 1]],
  forest: [['mud', 3], ['wind', 2], ['jump', 2], ['boost', 1], ['magnet', 1], ['oil', 1], ['gate', 1], ['teleport', 1]],
  crystal: [['ice', 3], ['magnet', 2], ['teleport', 2], ['boost', 1], ['jump', 1], ['turntable', 1], ['wind', 1]],
  dragon: [['boost', 2], ['oil', 3], ['wind', 2], ['jump', 1], ['turntable', 1], ['magnet', 1], ['gate', 1], ['mud', 1]],
};

export function profileY(x) {
  return TRACK_H * Math.pow(Math.min(1, Math.abs(x) / TRACK_W), 2.4);
}

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function build(seed, attempt, len, theme) {
  const rng = mulberry32(hashSeed(seed + '#' + attempt));
  const segs = [{ type: 'start', len: 24, k: 0, s: 0.07 }];
  let total = 24, last = 'start', dir = rng() < 0.5 ? 1 : -1;
  const target0 = 270 + rng() * 90, target = len > 0 ? len : target0;
  while (total < target) {
    const r = rng();
    let type = r < 0.2 ? 'straight' : r < 0.46 ? 'curve' : r < 0.64 ? 'scurve' : r < 0.82 ? 'helix' : 'drop';
    if (type === last && (type === 'helix' || type === 'drop')) type = 'straight';
    dir *= rng() < 0.6 ? -1 : 1;
    if (type === 'straight') segs.push({ type, len: 18 + rng() * 14, k: 0, s: 0.16 + rng() * 0.08 });
    else if (type === 'curve') segs.push({ type, len: 30 + rng() * 16, k: dir * (0.028 + rng() * 0.025), s: 0.17 + rng() * 0.07 });
    else if (type === 'scurve') {
      const k = 0.04 + rng() * 0.03, s = 0.18 + rng() * 0.05;
      segs.push({ type, len: 22 + rng() * 8, k: dir * k, s }, { type, len: 22 + rng() * 8, k: -dir * k, s });
    } else if (type === 'helix') {
      const k = 0.085 + rng() * 0.03;
      segs.push({ type, len: ((2 * Math.PI) / k) * (0.9 + rng() * 0.5), k: dir * k, s: 0.2 + rng() * 0.07 });
    } else segs.push({ type, len: 14 + rng() * 6, k: 0, s: 0.42 + rng() * 0.15 });
    total += segs[segs.length - 1].len;
    last = type;
  }
  segs.push({ type: 'finish', len: 28, k: 0, s: 0.05 });

  // integrate a smooth centreline
  const samples = [];
  let psi = 0, kf = 0, sf = 0.07;
  let px = 0, py = 0, pz = 0;
  const alpha = 1 - Math.exp(-1 / 5);
  for (const sg of segs) {
    const n = Math.round(sg.len);
    for (let j = 0; j < n; j++) {
      kf += (sg.k - kf) * alpha;
      sf += (sg.s - sf) * alpha;
      samples.push({ p: [px, py, pz], k: kf, type: sg.type });
      psi += kf;
      px += Math.sin(psi); pz += Math.cos(psi); py -= sf;
    }
  }
  const n = samples.length;
  // reject tracks that cross themselves too closely
  for (let i = 0; i < n; i++) {
    for (let j = i + 26; j < n; j++) {
      const a = samples[i].p, b = samples[j].p;
      if (Math.abs(a[1] - b[1]) < 7 && Math.hypot(a[0] - b[0], a[2] - b[2]) < 10) return null;
    }
  }
  // frames
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)].p, b = samples[Math.min(n - 1, i + 1)].p;
    const T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    let R = norm(cross([0, 1, 0], T));
    let U = cross(T, R);
    const bank = Math.max(-0.5, Math.min(0.5, samples[i].k * 5));
    const c = Math.cos(bank), s = Math.sin(bank);
    const U2 = [U[0] * c + R[0] * s, U[1] * c + R[1] * s, U[2] * c + R[2] * s];
    const R2 = [R[0] * c - U[0] * s, R[1] * c - U[1] * s, R[2] * c - U[2] * s];
    samples[i].t = T; samples[i].r = R2; samples[i].u = U2;
  }
  // swept half-pipe mesh
  const prof = [];
  prof.push([-TRACK_W - 0.1, TRACK_H + 2.0]);
  for (let j = 0; j < PROFILE_N; j++) { const x = -TRACK_W + (2 * TRACK_W * j) / (PROFILE_N - 1); prof.push([x, profileY(x)]); }
  prof.push([TRACK_W + 0.1, TRACK_H + 2.0]);
  const P = prof.length;
  const vertices = new Float32Array(n * P * 3);
  const lat = new Float32Array(n * P);
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    for (let j = 0; j < P; j++) {
      const [x, y] = prof[j];
      const o = (i * P + j) * 3;
      vertices[o] = s.p[0] + s.r[0] * x + s.u[0] * y;
      vertices[o + 1] = s.p[1] + s.r[1] * x + s.u[1] * y;
      vertices[o + 2] = s.p[2] + s.r[2] * x + s.u[2] * y;
      lat[i * P + j] = x / TRACK_W;
    }
  }
  const indices = new Uint32Array((n - 1) * (P - 1) * 6);
  let q = 0;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < P - 1; j++) {
      const a = i * P + j, b = a + 1, c = a + P, d = c + 1;
      indices[q++] = a; indices[q++] = c; indices[q++] = b;
      indices[q++] = b; indices[q++] = c; indices[q++] = d;
    }
  }
  // obstacles (logic only; visuals come from the theme)
  const obstacles = [];
  const place = (i, latv) => {
    const s = samples[i];
    const y = profileY(latv);
    return [s.p[0] + s.r[0] * latv + s.u[0] * y, s.p[1] + s.r[1] * latv + s.u[1] * y, s.p[2] + s.r[2] * latv + s.u[2] * y];
  };
  for (let i = 44; i < n - 36; i += Math.round(17 + rng() * 12)) {
    const helix = samples[i].type === 'helix';
    const r = rng();
    if (r < 0.34 || helix) {
      const cnt = helix ? 1 : 3;
      let sg = rng() < 0.5 ? 1 : -1;
      for (let c = 0; c < cnt; c++, sg = -sg) {
        const idx = i + c * 5, l = sg * (0.9 + rng() * 1.5);
        obstacles.push({ kind: 'bumper', i: idx, lat: l, pos: place(idx, l), radius: 0.5, height: 1.4 });
      }
    } else if (r < 0.64) {
      obstacles.push({ kind: 'spinner', i, lat: 0, pos: place(i, 0), len: 4.4, speed: (rng() < 0.5 ? -1 : 1) * (1.4 + rng() * 0.9) });
    } else if (r < 0.84) {
      const mid = rng() < 0.5, pl = mid ? 3.3 : 3.1, pr = mid ? 0.5 : 0.6;
      for (const l of [-pl, pl]) obstacles.push({ kind: 'post', i, lat: l, pos: place(i, l), radius: pr, height: 1.5 });
      if (mid) obstacles.push({ kind: 'post', i: i + 5, lat: 0, pos: place(i + 5, 0), radius: 0.45, height: 1.5 });
    } else {
      for (const l of [-2.0, 2.0]) { const idx = i + (l < 0 ? 0 : 4); obstacles.push({ kind: 'bumper', i: idx, lat: l, pos: place(idx, l), radius: 0.5, height: 1.4 }); }
    }
  }
  // special zones (own rng so the classic obstacle layout above is unchanged). Pure data; sim applies the forces, main draws the decals.
  const zones = [];
  const zr = mulberry32(hashSeed(seed + '#zones' + attempt + '|' + (theme || 'castle')));
  const W = ZONE_WEIGHTS[theme] || ZONE_WEIGHTS.castle, WS = W.reduce((a, b) => a + b[1], 0);
  const pick = (r) => { let x = r * WS; for (const [k, w] of W) { x -= w; if (x <= 0) return k; } return W[0][0]; };
  const sgn = () => (zr() < 0.5 ? -1 : 1);
  const LEN = { boost: 8, mud: 10, oil: 10, ice: 13, jump: 4, wind: 15, magnet: 11, turntable: 9, teleport: 20, gate: 2 };
  for (let i = 52 + Math.floor(zr() * 8); i < n - 64;) {
    const kind = pick(zr()), L = LEN[kind];
    if (i + L > n - 60 || obstacles.some((o) => o.i >= i - 3 && o.i <= i + L + 3)) { i += 3; continue; }
    if (kind === 'gate') { for (const l of [-1.5, 1.5]) obstacles.push({ kind: 'post', i, lat: l, pos: place(i, l), radius: 0.5, height: 1.5 }); zones.push({ kind: 'gate', i0: i, i1: i, end: i + 2, lat: 0, w: 0 }); i += 14 + Math.floor(zr() * 10); continue; }
    const z = { kind, i0: i, lat: (zr() - 0.5) * 2.4, dir: sgn() };
    if (kind === 'boost') { z.i1 = i + 7; z.w = 1.9; }
    else if (kind === 'mud') { z.i1 = i + 9; z.w = 2.6; }
    else if (kind === 'oil') { z.i1 = i + 9; z.w = 2.4; }
    else if (kind === 'ice') { z.i1 = i + 12; z.w = TRACK_W; z.lat = 0; }
    else if (kind === 'jump') { z.i1 = i + 3; z.w = 2.2; }
    else if (kind === 'wind') { z.i1 = i + 14; z.w = TRACK_W; z.lat = 0; }
    else if (kind === 'magnet') { z.i1 = i + 10; z.w = TRACK_W; z.pi = i + 5; z.lat = (zr() - 0.5) * 2.2; z.pos = place(z.pi, z.lat); }
    else if (kind === 'turntable') { z.i1 = i + 8; z.w = TRACK_W; z.pi = i + 4; z.pos = place(z.pi, z.lat); z.r = 3.2; }
    else { z.i1 = i + 1; z.w = TRACK_W; z.lat = 0; z.to = i + 18; }
    z.end = kind === 'teleport' ? z.to + 2 : z.i1;
    zones.push(z);
    i = z.end + 6 + Math.floor(zr() * 10);
  }
  let minY = Infinity;
  for (const s of samples) minY = Math.min(minY, s.p[1]);
  return { seed, attempt, samples, n, P, vertices, indices, lat, obstacles, zones, gateIdx: 18, finishIdx: n - 14, minY, segs };
}

export function generateTrack(seed, len = 0, theme = 'castle') {
  for (let a = 0; a < 200; a++) { const t = build(seed, a, len, theme); if (t) return t; }
  throw new Error('track generation failed for seed ' + seed);
}
