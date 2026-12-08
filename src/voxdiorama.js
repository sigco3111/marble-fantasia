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

export function buildVoxDiorama(track, rng, b, spots, opts = {}) {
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
  const strata = ['#6a5a48', '#7d6a52', '#58493a', '#8a7658', '#4a3a30', '#74644e'].map((c) => new THREE.Color(c));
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
    grass.setColorAt(i, col.setHSL(0.28 + n * 0.04 + rng() * 0.01, 0.62, 0.17 + n * 0.06 + rng() * 0.03));
  });
  bodies.forEach((c, i) => {
    const top = c.h - 0.8, bot = c.bot; d.position.set(c.x, bot, c.z); d.scale.set(cell, Math.max(0.1, top - bot), cell); d.updateMatrix(); dirt.setMatrixAt(i, d.matrix);
    dirt.setColorAt(i, col.copy(strata[Math.abs(Math.round(c.x / cell) * 3 + Math.round(c.z / cell) * 5) % 6]));
  });
  dirt.count = bodies.length;
  grass.receiveShadow = dirt.receiveShadow = true; g.add(grass, dirt);
  g.userData.hAt = hAt;
  // water: a flat voxel sea with a lighter shore ring
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#3f9ad8', roughness: 0.35, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(cx, waterY + 0.5, cz); sea.receiveShadow = true; g.add(sea);
  // voxel clouds: clusters of white cubes
  const cl = []; for (let i = 0; i < 36; i++) { const a = rng() * 6.28, r = 60 + rng() * 520, bx = cx + Math.cos(a) * r, bz = cz + Math.sin(a) * r, by = track.minY + 10 + rng() * 150, k = 3 + Math.floor(rng() * 5); for (let j = 0; j < k; j++) cl.push([bx + (j - k / 2) * 11 + rng() * 6, by + rng() * 6, bz + (rng() - 0.5) * 16, 9 + rng() * 9]); }
  const clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.55, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95 }), cl.length);
  cl.forEach((c, i) => { d.position.set(c[0], c[1], c[2]); d.scale.set(c[3] * 1.4, c[3], c[3]); d.updateMatrix(); clouds.setMatrixAt(i, d.matrix); });
  g.add(clouds);
  // props (async, from the .vox pack)
  loadData().then(() => {
    const place = (ids, list, scale, yaw = true) => {
      const per = {}; list.forEach((s, i) => { const id = ids[i % ids.length]; (per[id] ||= []).push(s); });
      for (const [id, arr] of Object.entries(per)) {
        const im = new THREE.InstancedMesh(voxGeo(id), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), arr.length);
        arr.forEach((s, i) => { const h = hAt(s.x, s.z); d.position.set(s.x, (h == null ? gy : h) - 0.3, s.z); d.rotation.set(0, yaw ? Math.floor(s.k3 * 4) * Math.PI / 2 : 0, 0); const k = scale * (0.85 + s.k * 0.35); d.scale.setScalar(k); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
        im.castShadow = true; im.receiveShadow = true; g.add(im);
      }
    };
    const on = (n, clear) => spots(track, rng, n, clear).filter((s) => hAt(s.x, s.z) != null);
    const vill = on(3, 30).map((s) => [s.x, s.z]);
    const around = (n, r, mn) => { const o = []; for (let i = 0; i < n; i++) { const v = vill[i % Math.max(1, vill.length)] || [cx, cz], a = rng() * 6.28, rr = mn + rng() * r; const s = { x: v[0] + Math.cos(a) * rr, z: v[1] + Math.sin(a) * rr, k: rng(), k2: rng(), k3: rng() }; if (hAt(s.x, s.z) != null) o.push(s); } return o; };
    place([332, 333, 334, 332, 333], on(110, 14), 0.62);
    place([358, 357], on(70, 12), 0.6);
    place([2, 3, 2, 3], around(16, 22, 6), 0.75);
    place([177, 253, 255, 217, 207], around(9, 26, 8), 0.75);
    place([283, 285, 259], around(24, 28, 4), 0.5);
    place([153], around(6, 18, 6), 0.8);
    place([10, 11], on(6, 10).map((s) => ({ ...s, x: cx + (s.x - cx) * 1.5, z: cz + (s.z - cz) * 1.5 })), 0.9);
  });
  return g;
}
