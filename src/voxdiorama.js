// Voxel diorama background (castle pilot). Pieces: Medieval Theme Voxels (FuzzyManStudios, CC0) loaded from public/vox/medieval.json.
// Terrain / water / clouds are plain instanced cubes (voxel style). Kept separate from the HDRI background so either can be used.
import * as THREE from 'three';
let DATA = null, geoCache = {};
async function loadData() {
  if (DATA) return DATA;
  const j = await (await fetch(import.meta.env.BASE_URL + 'vox/medieval.json')).json();
  const pal = j.pal.map((h) => new THREE.Color().setRGB(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255, THREE.SRGBColorSpace));
  const m = {};
  for (const [id, o] of Object.entries(j.m)) { const bin = atob(o.v), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); m[id] = { s: o.s, v: u }; }
  DATA = { pal, m }; return DATA;
}
const FACES = [
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]]],
];
// vox is z-up: voxel (x,y,z) -> three (x, z, -y). Face-culled mesh, vertex colours, centred on x/z, bottom at y=0.
function voxGeo(id) {
  if (geoCache[id]) return geoCache[id];
  const { pal, m } = DATA, o = m[id], [sx, sy, sz] = o.s, n = o.v.length / 4;
  const occ = new Map(); for (let i = 0; i < n; i++) occ.set(o.v[i * 4] + o.v[i * 4 + 1] * 256 + o.v[i * 4 + 2] * 65536, o.v[i * 4 + 3]);
  const has = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && occ.has(x + y * 256 + z * 65536);
  const P = [], C = [], N = [], I = []; let vi = 0;
  for (let i = 0; i < n; i++) {
    const x = o.v[i * 4], y = o.v[i * 4 + 1], z = o.v[i * 4 + 2], c = pal[o.v[i * 4 + 3] - 1];
    for (const [d, q] of FACES) {
      if (has(x + d[0], y + d[1], z + d[2])) continue;
      const sh = d[2] === 1 ? 1 : d[2] === -1 ? 0.55 : d[0] !== 0 ? 0.82 : 0.9;
      for (const v of q) { const X = x + v[0] - sx / 2, Y = z + v[2], Z = -(y + v[1] - sy / 2); P.push(X, Y, Z); C.push(c.r * sh, c.g * sh, c.b * sh); N.push(d[0], d[2], -d[1]); }
      I.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  return (geoCache[id] = g);
}
export function disposeVoxCache() { /* geometries are shared across rebuilds; kept for the session */ }

export const VOX_CFG = {
  castle: { sky: ['#4f9de6', '#d9efff'], fog: ['#cfe6f7', 260, 1100], hemi: ['#e4f1ff', '#8fa86a', 0.95], sun: '#fff1d6', grass: [0.28, 0.62, 0.17], strata: ['#6a5a48', '#7d6a52', '#58493a', '#8a7658', '#4a3a30', '#74644e'], water: '#3f9ad8', cloud: '#ffffff', waterEmis: 0 },
  forest: { sky: ['#6fa889', '#e3f1c9'], fog: ['#c3dcc0', 200, 900], hemi: ['#dff0d8', '#4f7a45', 0.95], sun: '#fff0c8', grass: [0.31, 0.6, 0.15], strata: ['#4f4636', '#5f523c', '#3f382c', '#6b5c40', '#3a3026', '#58503a'], water: '#3a8f8a', cloud: '#f2fff0', waterEmis: 0 },
  crystal: { sky: ['#150c38', '#7a58c8'], fog: ['#4a3a86', 160, 800], hemi: ['#a99aff', '#2b2a6a', 0.9], sun: '#b8c8ff', grass: [0.64, 0.5, 0.16], strata: ['#3f3a74', '#4c4688', '#2f2c5c', '#5a5496', '#26244c', '#463f80'], water: '#3a2aa8', cloud: '#cdbdff', waterEmis: 0.25 },
  dragon: { sky: ['#240c10', '#c4502a'], fog: ['#5a2a24', 160, 800], hemi: ['#ff9a70', '#3a1410', 0.9], sun: '#ffb070', grass: [0.03, 0.3, 0.09], strata: ['#3a2a28', '#4a3430', '#2a1e1c', '#5a3e36', '#241a18', '#463228'], water: '#ff5a14', cloud: '#7a4a40', waterEmis: 1.4 },
};
const PROPS_CFG = {
  castle: null,
  forest: { trees: [[332, 333, 334, 329, 330, 35], 170, 0.62, null], small: [[33, 246, 134, 337, 339], 90, 0.6, null], vill: [[173, 174, 283], 10, 0.7, null] },
  crystal: { trees: [[35, 35, 102, 63, 64], 110, 0.7, '#9d8cff'], small: [[246, 102, 304, 360], 70, 0.8, '#7fe8ff'], vill: [[361, 304, 302], 8, 0.8, '#b79cff'] },
  dragon: { trees: [[35, 183, 188, 190], 110, 0.7, '#7a5048'], small: [[246, 304, 302, 191], 70, 0.8, '#a04a38'], vill: [[361, 173, 304, 174], 10, 0.9, '#9a5a48'] },
};
export function buildVoxDiorama(track, rng, b, spots, opts = {}) {
  const C0 = VOX_CFG[opts.theme] || VOX_CFG.castle, PC = PROPS_CFG[opts.theme] || null;
  const g = new THREE.Group(), gy = track.minY - 34;
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, rx = (b.x1 - b.x0) / 2 + 40, rz = (b.z1 - b.z0) / 2 + 40;
  const cell = Math.max(4, Math.ceil(Math.max(rx, rz) / 80)); // keeps long tracks to a bounded number of terrain columns
  const waterY = gy - 7;
  // height field: stepped island with a soft edge
  const ph = rng() * 100;
  const hAt = (x, z) => {
    const u = (x - cx) / rx, w = (z - cz) / rz, d = Math.hypot(u, w) + Math.sin(x * 0.045 + ph) * 0.06 + Math.cos(z * 0.05 + ph) * 0.06;
    if (d > 1) return null;
    const bump = Math.sin(x * 0.03 + ph) * Math.cos(z * 0.027) * 0.5 + 0.5;
    return gy + Math.floor(bump * 3) * 2 - (d > 0.92 ? 2 : 0);
  };
  const cols = [], cmap = new Map(), key = (x, z) => Math.round((x - cx) / cell) + ',' + Math.round((z - cz) / cell);
  for (let x = cx - rx - cell; x < cx + rx + cell; x += cell) for (let z = cz - rz - cell; z < cz + rz + cell; z += cell) { const h = hAt(x, z); if (h != null) { const c = { x, z, h }; cols.push(c); cmap.set(key(x, z), c); } }
  const strata = C0.strata.map((c) => new THREE.Color(c));
  const caps = [], bodies = [];
  for (const c of cols) {
    let lo = c.h; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cmap.get(key(c.x + dx * cell, c.z + dz * cell)); lo = Math.min(lo, n ? n.h : waterY); }
    c.bot = Math.min(lo, c.h - 0.8); caps.push(c); if (c.bot < c.h - 0.8 - 0.01 || lo < c.h) bodies.push(c);
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const grass = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 1 }), caps.length);
  const dirt = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 1 }), Math.max(1, bodies.length));
  const d = new THREE.Object3D(), col = new THREE.Color();
  caps.forEach((c, i) => {
    d.rotation.set(0, 0, 0); d.position.set(c.x, c.h - 0.8, c.z); d.scale.set(cell, 0.8, cell); d.updateMatrix(); grass.setMatrixAt(i, d.matrix);
    const n = Math.sin(c.x * 0.11 + ph) * Math.cos(c.z * 0.09) * 0.5 + 0.5;
    grass.setColorAt(i, col.setHSL(C0.grass[0] + n * 0.04 + rng() * 0.01, C0.grass[1], C0.grass[2] + n * 0.06 + rng() * 0.03));
  });
  bodies.forEach((c, i) => {
    const top = c.h - 0.8, bot = c.bot; d.position.set(c.x, bot, c.z); d.scale.set(cell, Math.max(0.1, top - bot), cell); d.updateMatrix(); dirt.setMatrixAt(i, d.matrix);
    dirt.setColorAt(i, col.copy(strata[Math.abs(Math.round(c.x / cell) * 3 + Math.round(c.z / cell) * 5) % 6]));
  });
  dirt.count = bodies.length;
  grass.receiveShadow = dirt.receiveShadow = true; g.add(grass, dirt);
  g.userData.hAt = hAt;
  // water: a flat voxel sea with a lighter shore ring
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: C0.water, roughness: 0.35, metalness: 0.1, emissive: C0.water, emissiveIntensity: C0.waterEmis }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(cx, waterY + 0.5, cz); sea.receiveShadow = true; g.add(sea);
  // voxel clouds: clusters of white cubes
  const cl = []; for (let i = 0; i < 36; i++) { const a = rng() * 6.28, r = 60 + rng() * 520, bx = cx + Math.cos(a) * r, bz = cz + Math.sin(a) * r, by = track.minY + 10 + rng() * 150, k = 3 + Math.floor(rng() * 5); for (let j = 0; j < k; j++) cl.push([bx + (j - k / 2) * 11 + rng() * 6, by + rng() * 6, bz + (rng() - 0.5) * 16, 9 + rng() * 9]); }
  // keep every cloud block well clear of the track so nothing floats across it
  for (let q = cl.length - 1; q >= 0; q--) { const c = cl[q], clr = 26 + c[3] * 1.4; let hit = false; for (let i = 0; i < track.n; i += 2) { const p = track.samples[i].p; if ((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2 < clr * clr) { hit = true; break; } } if (hit) cl.splice(q, 1); }
  const clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.55, 1), new THREE.MeshBasicMaterial({ color: C0.cloud, transparent: true, opacity: 0.95 }), cl.length);
  cl.forEach((c, i) => { d.position.set(c[0], c[1], c[2]); d.scale.set(c[3] * 1.4, c[3], c[3]); d.updateMatrix(); clouds.setMatrixAt(i, d.matrix); });
  g.add(clouds);
  // spatial grid of track samples: props must never reach up into or beside the track
  const GC = 24, grid = new Map();
  for (let i = 0; i < track.n; i += 2) { const p = track.samples[i].p, k = Math.floor(p[0] / GC) + ',' + Math.floor(p[2] / GC); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
  const blocks = (x, y0, y1, z, rad) => { const r = Math.ceil(rad / GC); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const l = grid.get((Math.floor(x / GC) + a) + ',' + (Math.floor(z / GC) + b)); if (!l) continue; for (const p of l) { if ((p[0] - x) ** 2 + (p[2] - z) ** 2 < rad * rad && p[1] + 3 > y0 - 6 && p[1] - 8 < y1) return true; } } return false; };
  // props (async, from the .vox pack)
  loadData().then(() => {
    const place = (ids, list, scale, yaw = true, tint = null) => {
      const per = {}; list.forEach((s, i) => { const id = ids[i % ids.length]; const gg = voxGeo(id); if (!gg.boundingBox) gg.computeBoundingBox(); const bb = gg.boundingBox, k = scale * (0.85 + s.k * 0.35), hh = (hAt(s.x, s.z) ?? gy) - 0.3; if (blocks(s.x, hh, hh + bb.max.y * k, s.z, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * k * 0.6 + 6)) return; (per[id] ||= []).push(s); });
      for (const [id, arr] of Object.entries(per)) {
        const im = new THREE.InstancedMesh(voxGeo(id), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, color: tint || '#ffffff' }), arr.length);
        arr.forEach((s, i) => { const h = hAt(s.x, s.z); d.position.set(s.x, (h == null ? gy : h) - 0.3, s.z); d.rotation.set(0, yaw ? Math.floor(s.k3 * 4) * Math.PI / 2 : 0, 0); const k = scale * (0.85 + s.k * 0.35); d.scale.setScalar(k); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
        im.castShadow = true; im.receiveShadow = true; g.add(im);
      }
    };
    const on = (n, clear) => spots(track, rng, n, clear).filter((s) => hAt(s.x, s.z) != null);
    const vill = on(3, 30).map((s) => [s.x, s.z]);
    const around = (n, r, mn) => { const o = []; for (let i = 0; i < n; i++) { const v = vill[i % Math.max(1, vill.length)] || [cx, cz], a = rng() * 6.28, rr = mn + rng() * r; const s = { x: v[0] + Math.cos(a) * rr, z: v[1] + Math.sin(a) * rr, k: rng(), k2: rng(), k3: rng() }; if (hAt(s.x, s.z) != null) o.push(s); } return o; };
    if (PC) {
      place(PC.trees[0], on(PC.trees[1], 14), PC.trees[2], true, PC.trees[3]);
      place(PC.small[0], on(PC.small[1], 12), PC.small[2], true, PC.small[3]);
      place(PC.vill[0], around(PC.vill[1] * 2, 26, 6), PC.vill[2], true, PC.vill[3]);
      return;
    }
    place([332, 333, 334, 332, 333], on(110, 14), 0.62);
    place([358, 357], on(70, 12), 0.6);
    place([2, 3, 2, 3], around(16, 22, 6), 0.75);
    place([177, 253, 255, 217, 207], around(9, 26, 8), 0.75);
    place([283, 285, 259], around(24, 28, 4), 0.5);
    place([153], around(6, 18, 6), 0.8);
      });
  return g;
}
