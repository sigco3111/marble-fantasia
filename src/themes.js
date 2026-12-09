// Theme = colors + obstacle visuals + decoration. Gameplay and the track generator never read this file,
// so a theme can be swapped at any time (menu, betting screen or after a race) without touching the physics.
import * as THREE from 'three';
import { TRACK_W } from './track.js';
import { PROPS, instProp, tower } from './assets.js';
import { buildVoxDiorama } from './voxdiorama.js';

const C = (h) => new THREE.Color(h);

function gradientTex(top, bottom) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function gridTex(bg, line, size = 256, cells = 4) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, size, size);
  g.fillStyle = line; const w = size / cells / 4;
  for (let i = 0; i < cells; i++) { g.fillRect(i * size / cells - w / 2, 0, w, size); g.fillRect(0, i * size / cells - w / 2, size, w); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o });

function pillars(track, gy, mk, every = 12, radius = 0.4) {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.25, 1, 8);
  const list = [];
  for (let i = 6; i < track.n; i += every) list.push(track.samples[i].p);
  const im = new THREE.InstancedMesh(geo, mk, list.length);
  const d = new THREE.Object3D();
  list.forEach((p, k) => {
    const top = p[1] - 0.15, h = top - gy;
    d.position.set(p[0], gy + h / 2, p[2]); d.scale.set(1, h, 1); d.rotation.set(0, 0, 0); d.updateMatrix(); im.setMatrixAt(k, d.matrix);
  });
  return im;
}
function bounds(track, pad) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const s of track.samples) { x0 = Math.min(x0, s.p[0]); x1 = Math.max(x1, s.p[0]); z0 = Math.min(z0, s.p[2]); z1 = Math.max(z1, s.p[2]); }
  return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
}
// instanced blocks on a grid, kept below the track
function blocks(track, rng, { gy, cell, palette, maxH, clearance, shape }) {
  const b = bounds(track, 60), items = [];
  for (let x = b.x0; x < b.x1; x += cell) {
    for (let z = b.z0; z < b.z1; z += cell) {
      const cx = x + (rng() - 0.5) * cell * 0.3, cz = z + (rng() - 0.5) * cell * 0.3;
      let near = 1e9;
      for (let i = 0; i < track.n; i += 2) {
        const p = track.samples[i].p;
        if (Math.hypot(p[0] - cx, p[2] - cz) < cell * 0.9 + TRACK_W + 2) near = Math.min(near, p[1]);
      }
      let h = 4 + rng() * maxH;
      if (near < 1e8) h = Math.min(h, near - clearance - gy);
      if (h < 3) continue;
      items.push({ cx, cz, h, w: cell * (0.5 + rng() * 0.3), d: cell * (0.5 + rng() * 0.3), col: palette[Math.floor(rng() * palette.length)] });
    }
  }
  const geo = shape === 'round' ? new THREE.CylinderGeometry(0.5, 0.5, 1, 10) : new THREE.BoxGeometry(1, 1, 1);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), items.length);
  const d = new THREE.Object3D();
  items.forEach((it, k) => {
    d.position.set(it.cx, gy + it.h / 2, it.cz); d.scale.set(it.w, it.h, it.d); d.updateMatrix(); im.setMatrixAt(k, d.matrix); im.setColorAt(k, C(it.col));
  });
  return im;
}
function cyl(r, h, color, o) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), mat(color, o)); m.position.y = h / 2; return m; }

export const THEMES = {
  city: {
    id: 'city', num: 3, emoji: '🏙️', name: '마블 시티 러시', desc: '장난감 도시 롤러코스터',
    bg: ['#8fd4ff', '#fff2cf'], fog: ['#dff2ff', 80, 260],
    track: ['#ffd25a', '#ffb347'], rim: ['#ff6b8a', '#ffffff'], lane: ['#fff3c4', '#ffe08a'],
    hemi: ['#ffffff', '#b8d8a8', 1.0], sun: ['#fff6e0', 2.2],
    obstacle(kind, ob) {
      const g = new THREE.Group();
      if (kind === 'bumper') {
        g.add(cyl(ob.radius, ob.height, '#ff5d8f')); const cap = new THREE.Mesh(new THREE.SphereGeometry(ob.radius * 1.02, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ffffff')); cap.position.y = ob.height; g.add(cap);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(ob.radius * 1.02, 0.1, 8, 20), mat('#ffe14d')); ring.rotation.x = Math.PI / 2; ring.position.y = ob.height * 0.45; g.add(ring);
      } else if (kind === 'post') {
        g.add(cyl(ob.radius, ob.height, '#ff9f43')); const top = new THREE.Mesh(new THREE.SphereGeometry(ob.radius * 1.1, 12, 8), mat('#fff')); top.position.y = ob.height; g.add(top);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(ob.radius * 1.03, ob.radius * 1.03, 0.4, 16), mat('#ffffff')); st.position.y = ob.height * 0.5; g.add(st);
      } else if (kind === 'spinner') {
        const bar = new THREE.Group(); const n = 5;
        for (let i = 0; i < n; i++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(ob.len / n, 0.9, 0.6), mat(i % 2 ? '#ffffff' : '#4dc3ff')); seg.position.x = -ob.len / 2 + ob.len / n * (i + 0.5); bar.add(seg); }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), mat('#ff5d8f')); bar.add(hub); g.add(bar); g.userData.bar = bar;
      }
      return g;
    },
    decor(track, rng, q) {
      const g = new THREE.Group(); const gy = track.minY - 34;
      const tex = gridTex('#9ed36a', '#7a8794'); tex.repeat.set(70, 70);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(0, gy, 0); ground.receiveShadow = true; g.add(ground);
      g.add(blocks(track, rng, { gy, cell: q.cell, maxH: 38, clearance: 7, palette: ['#ff9aa2', '#ffb7b2', '#ffdac1', '#e2f0cb', '#b5ead7', '#c7ceea', '#f7d6e0', '#fff1a8', '#a0e7e5'] }));
      g.add(pillars(track, gy, mat('#f4f1ea')));
      return g;
    },
  },
  space: {
    id: 'space', num: 1, emoji: '🚀', name: '코스믹 마블 그랑프리', desc: '우주 서킷',
    bg: ['#04061a', '#2a1856'], fog: ['#120a30', 60, 240],
    track: ['#3fe6ff', '#7a6bff'], rim: ['#ff4fd8', '#fff35c'], lane: ['#1d2a6b', '#25348a'],
    hemi: ['#9db4ff', '#3a1f6b', 1.1], sun: ['#ffd9ff', 1.8],
    obstacle(kind, ob) {
      const g = new THREE.Group();
      if (kind === 'bumper') {
        const s = new THREE.Mesh(new THREE.SphereGeometry(ob.radius * 1.15, 18, 12), mat('#ffef5c', { emissive: '#ff9d00', emissiveIntensity: 0.9 })); s.position.y = ob.height / 2; g.add(s);
        g.add(cyl(ob.radius * 0.5, ob.height * 0.5, '#7a6bff'));
      } else if (kind === 'post') {
        g.add(cyl(ob.radius, ob.height, '#7a6bff', { emissive: '#3a2aff', emissiveIntensity: 0.5 }));
        const r = new THREE.Mesh(new THREE.TorusGeometry(ob.radius * 1.1, 0.1, 8, 20), mat('#3fe6ff', { emissive: '#3fe6ff', emissiveIntensity: 1 })); r.rotation.x = Math.PI / 2; r.position.y = ob.height; g.add(r);
      } else if (kind === 'spinner') {
        const bar = new THREE.Group();
        bar.add(new THREE.Mesh(new THREE.BoxGeometry(ob.len, 0.7, 0.5), mat('#ff4fd8', { emissive: '#ff1fb0', emissiveIntensity: 0.7 })));
        for (const sx of [-1, 1]) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), mat('#fff35c', { emissive: '#fff35c', emissiveIntensity: 0.8 })); o.position.x = sx * ob.len / 2; bar.add(o); }
        g.add(bar); g.userData.bar = bar;
      }
      return g;
    },
    decor(track, rng, q) {
      const g = new THREE.Group(); const b = bounds(track, 120);
      const N = q.cell > 14 ? 700 : 1400, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { pos[i * 3] = b.x0 + rng() * (b.x1 - b.x0); pos[i * 3 + 1] = track.minY - 60 + rng() * 260; pos[i * 3 + 2] = b.z0 + rng() * (b.z1 - b.z0); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: true, fog: false })));
      const cols = ['#ff7eb3', '#7afcff', '#feff9c', '#a78bfa'];
      for (let k = 0; k < 6; k++) {
        const r = 14 + rng() * 26, p = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(cols[k % 4], { roughness: 0.8 }));
        const a = rng() * Math.PI * 2, d = 120 + rng() * 120;
        p.position.set((b.x0 + b.x1) / 2 + Math.cos(a) * d, track.minY - 20 + rng() * 120, (b.z0 + b.z1) / 2 + Math.sin(a) * d); g.add(p);
        if (k % 2 === 0) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.6, r * 0.08, 6, 40), mat('#ffffff', { transparent: true, opacity: 0.6 })); ring.position.copy(p.position); ring.rotation.x = 1.2; g.add(ring); }
      }
      g.add(blocks(track, rng, { gy: track.minY - 50, cell: q.cell * 1.6, maxH: 14, clearance: 14, shape: 'round', palette: ['#5a4b8a', '#46407a', '#6b5ba8'] }));
      g.add(pillars(track, track.minY - 50, mat('#3fe6ff', { emissive: '#1fa8c8', emissiveIntensity: 0.8 }), 20, 0.18));
      return g;
    },
  },
  dungeon: {
    id: 'dungeon', num: 2, emoji: '🏰', name: '구슬 던전 레이스', desc: '횃불 켜진 지하 던전',
    bg: ['#1a0d14', '#4a2a1c'], fog: ['#24120d', 40, 170],
    track: ['#8b7a68', '#756654'], rim: ['#c94b3a', '#d9c7a3'], lane: ['#9a8670', '#85725e'],
    hemi: ['#ffd9a8', '#3a1c14', 0.9], sun: ['#ffb36b', 1.5],
    obstacle(kind, ob) {
      const g = new THREE.Group();
      if (kind === 'bumper') {
        g.add(cyl(ob.radius, ob.height, '#6e6258', { roughness: 0.95 }));
        const c = new THREE.Mesh(new THREE.ConeGeometry(ob.radius * 0.9, 0.9, 10), mat('#c9c2b8', { metalness: 0.4 })); c.position.y = ob.height + 0.4; g.add(c);
      } else if (kind === 'post') {
        g.add(cyl(ob.radius, ob.height, '#5b5048', { roughness: 0.95 }));
        const f = new THREE.Mesh(new THREE.SphereGeometry(ob.radius * 0.7, 10, 8), mat('#ffb347', { emissive: '#ff7a00', emissiveIntensity: 1.2 })); f.position.y = ob.height + 0.3; g.add(f);
      } else if (kind === 'spinner') {
        const bar = new THREE.Group();
        bar.add(new THREE.Mesh(new THREE.BoxGeometry(ob.len, 0.8, 0.55), mat('#7a4b27', { roughness: 0.9 })));
        for (let i = -2; i <= 2; i++) { if (!i) continue; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 6), mat('#cfcfd6', { metalness: 0.6 })); sp.position.set(i * ob.len / 5, 0.7, 0); bar.add(sp); }
        g.add(bar); g.userData.bar = bar;
      }
      return g;
    },
    decor(track, rng, q) {
      const g = new THREE.Group(); const gy = track.minY - 30;
      const tex = gridTex('#2b1b16', '#1a0f0c', 256, 2); tex.repeat.set(60, 60);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(0, gy, 0); g.add(ground);
      g.add(blocks(track, rng, { gy, cell: q.cell, maxH: 30, clearance: 8, palette: ['#5b4a3e', '#4e4038', '#6a5849', '#3f342d'] }));
      g.add(pillars(track, gy, mat('#7a6a5a', { roughness: 0.95 }), 10, 0.7));
      const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff7a00', emissiveIntensity: 1.5 }), Math.ceil(track.n / 14) * 2);
      const d = new THREE.Object3D(); let k = 0;
      for (let i = 4; i < track.n; i += 14) for (const sx of [-1, 1]) {
        const s = track.samples[i], x = sx * (TRACK_W + 0.6);
        d.position.set(s.p[0] + s.r[0] * x + s.u[0] * 5.2, s.p[1] + s.r[1] * x + s.u[1] * 5.2, s.p[2] + s.r[2] * x + s.u[2] * 5.2); d.updateMatrix(); fl.setMatrixAt(k++, d.matrix);
      }
      g.add(fl);
      return g;
    },
  },
};

// ---------- fantasy realms ----------
function spots(track, rng, n, clear, pad = 70) {
  const b = bounds(track, pad), out = []; let tries = 0;
  while (out.length < n && tries < n * 8) {
    tries++; const x = b.x0 + rng() * (b.x1 - b.x0), z = b.z0 + rng() * (b.z1 - b.z0); let ok = true;
    for (let i = 0; i < track.n; i += 3) { const p = track.samples[i].p; if (Math.hypot(p[0] - x, p[2] - z) < clear) { ok = false; break; } }
    if (ok) out.push({ x, z, k: rng(), k2: rng(), k3: rng() });
  }
  return out;
}
function inst(list, geo, material, fn) {
  const im = new THREE.InstancedMesh(geo, material, Math.max(1, list.length)); const d = new THREE.Object3D();
  list.forEach((s, i) => { d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); const col = fn(s, d); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (col) im.setColorAt(i, C(col)); });
  im.count = list.length; return im;
}
let moteTex;
function getMoteTex() { if (moteTex) return moteTex; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return (moteTex = new THREE.CanvasTexture(c)); }
function motes(track, rng, n, color, size, spread = 14) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const s = track.samples[Math.floor(rng() * track.n)].p; pos[i * 3] = s[0] + (rng() - 0.5) * spread * 2; pos[i * 3 + 1] = s[1] + (rng() - 0.3) * spread; pos[i * 3 + 2] = s[2] + (rng() - 0.5) * spread * 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, map: getMoteTex(), alphaTest: 0.01, size: size * 0.7, sizeAttenuation: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
}
const glow = (color, i = 1.4) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i, roughness: 0.35 });
const cone = (r, h, color, o, seg = 8) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), typeof color === 'string' ? mat(color, o) : color); m.position.y = h / 2; return m; };
function groundPlane(gy, material) { const g = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), material); g.rotation.x = -Math.PI / 2; g.position.y = gy; g.receiveShadow = true; return g; }
const nz = (n) => Math.max(40, Math.round(42000 / (n * n)));

const castle = {
  id: 'castle', emoji: '🏰', name: '왕국의 성', desc: '노을 지는 왕국과 성탑',
  bg: ['#2a2a78', '#f6a86a'], fog: ['#9a8a6e', 150, 820], sky: 'env/aarfontein_sunrise_1k.hdr',
  track: ['#cfc8bb', '#c6bfb2'], rim: ['#44444c', '#4c4c55'], lane: ['#d6cfc2', '#cdc6b9'], tex: 's178',
  hemi: ['#ffd9b0', '#4a3a6a', 1.0], sun: ['#ffc88a', 2.6],
  obstacle(kind, ob) {
    const g = new THREE.Group();
    if (kind === 'bumper') {
      g.add(cyl(ob.radius, ob.height * 0.8, '#8d8aa0', { roughness: 0.8 })); const o = new THREE.Mesh(new THREE.SphereGeometry(ob.radius * 0.85, 16, 12), glow('#6fb6ff', 1.6)); o.position.y = ob.height * 0.8 + ob.radius * 0.6; g.add(o);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ob.radius * 1.02, 0.09, 8, 20), mat('#ffd25a', { metalness: 0.7, roughness: 0.3 })); ring.rotation.x = Math.PI / 2; ring.position.y = ob.height * 0.5; g.add(ring);
    } else if (kind === 'post') {
      g.add(cyl(ob.radius, ob.height, '#f1e8d6', { roughness: 0.5 }));
      for (const y of [0.25, ob.height - 0.25]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(ob.radius * 1.2, ob.radius * 1.2, 0.35, 16), mat('#ffd25a', { metalness: 0.8, roughness: 0.25 })); r.position.y = y; g.add(r); }
    } else if (kind === 'spinner') {
      const bar = new THREE.Group();
      bar.add(new THREE.Mesh(new THREE.BoxGeometry(ob.len, 0.5, 0.4), mat('#cfd6e4', { metalness: 0.85, roughness: 0.2 })));
      for (const sx of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 4), mat('#e8f0ff', { metalness: 0.9, roughness: 0.15 })); t.rotation.z = -sx * Math.PI / 2; t.position.x = sx * (ob.len / 2 + 0.2); bar.add(t); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.9, 16), mat('#ffd25a', { metalness: 0.8, roughness: 0.25 })); bar.add(hub); g.add(bar); g.userData.bar = bar;
    }
    return g;
  },
  decor(track, rng, q) {
    const g = new THREE.Group(); const gy = track.minY - 34;
    g.add(groundPlane(gy, new THREE.MeshStandardMaterial({ color: '#4c5a8a', roughness: 1 })));
    const sp = spots(track, rng, Math.round(nz(q.cell) * 0.55), 16);
    g.add(inst(sp, new THREE.CylinderGeometry(0.5, 0.58, 1, 10).translate(0, 0.5, 0), mat('#a8a2c0', { roughness: 0.9 }), (s, d) => { const r = 4 + s.k * 4, h = 18 + s.k2 * 34; d.position.set(s.x, gy, s.z); d.scale.set(r * 2, h, r * 2); return '#' + new THREE.Color().setHSL(0.68, 0.18, 0.55 + s.k3 * 0.2).getHexString(); }));
    g.add(inst(sp, new THREE.ConeGeometry(0.62, 1, 10).translate(0, 0.5, 0), mat('#c0392b', { roughness: 0.6 }), (s, d) => { const r = 4 + s.k * 4, h = 18 + s.k2 * 34; d.position.set(s.x, gy + h, s.z); d.scale.set(r * 2, r * 2.4, r * 2); return s.k3 < 0.5 ? '#b5313f' : '#2f5fb0'; }));
    g.add(inst(sp, new THREE.SphereGeometry(0.5, 8, 6), glow('#ffd25a', 1.2), (s, d) => { const r = 4 + s.k * 4, h = 18 + s.k2 * 34; d.position.set(s.x, gy + h + r * 2.4, s.z); d.scale.set(0.9, 0.9, 0.9); }));
    g.add(pillars(track, gy, mat('#cbc4de', { roughness: 0.7 }), 12, 0.5));
    g.add(motes(track, rng, 260, '#ffe6a8', 0.5, 16));
    return g;
  },
};
const forest = {
  id: 'forest', emoji: '🌲', name: '마법 숲', desc: '반딧불이 빛나는 마법 숲',
  bg: ['#0c2433', '#7fe0b0'], fog: ['#2d7a62', 50, 230],
  track: ['#c9b79a', '#bfad90'], rim: ['#4a3724', '#54402b'], lane: ['#d0bea2', '#c6b498'], tex: 's165',
  hemi: ['#c4ffe0', '#1d3a2a', 1.05], sun: ['#e4ffd6', 2.0],
  obstacle(kind, ob) {
    const g = new THREE.Group();
    if (kind === 'bumper') {
      g.add(cyl(ob.radius * 0.4, ob.height * 0.7, '#f3ead2', { roughness: 0.7 }));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(ob.radius * 1.35, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e63a4f', { roughness: 0.35 })); cap.position.y = ob.height * 0.65; g.add(cap);
      for (let i = 0; i < 6; i++) { const a = i * 1.05, dot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), mat('#fff')); dot.position.set(Math.cos(a) * ob.radius * 0.8, ob.height * 0.65 + ob.radius * (0.7 + (i % 2) * 0.1), Math.sin(a) * ob.radius * 0.8); g.add(dot); }
    } else if (kind === 'post') {
      g.add(cyl(ob.radius, ob.height, '#6b4a2b', { roughness: 0.95 }));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(ob.radius * 1.12, ob.radius * 1.12, 0.25, 16), mat('#4ee38a', { emissive: '#1f9a58', emissiveIntensity: 0.5 })); top.position.y = ob.height; g.add(top);
      const v = new THREE.Mesh(new THREE.TorusGeometry(ob.radius * 1.03, 0.08, 6, 14), mat('#3fb86a')); v.rotation.x = Math.PI / 2; v.position.y = ob.height * 0.5; g.add(v);
    } else if (kind === 'spinner') {
      const bar = new THREE.Group();
      bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, ob.len, 10).rotateZ(Math.PI / 2), mat('#7a4f2b', { roughness: 0.95 })));
      for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), glow('#6dff9a', 0.8)); l.scale.set(1, 0.5, 1); l.position.x = sx * ob.len / 2; bar.add(l); }
      bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 14), mat('#4ee38a', { emissive: '#1f9a58', emissiveIntensity: 0.6 }))); g.add(bar); g.userData.bar = bar;
    }
    return g;
  },
  decor(track, rng, q) {
    const g = new THREE.Group(); const gy = track.minY - 30;
    g.add(groundPlane(gy, new THREE.MeshStandardMaterial({ color: '#1f5a3c', roughness: 1 })));
    const sp = spots(track, rng, nz(q.cell) + 40, 14);
    const th = (s) => 22 + s.k * 40;
    g.add(inst(sp, new THREE.CylinderGeometry(0.38, 0.5, 1, 8).translate(0, 0.5, 0), mat('#5b3d24', { roughness: 1 }), (s, d) => { d.position.set(s.x, gy, s.z); d.scale.set(3 + s.k2 * 2, th(s) * 0.6, 3 + s.k2 * 2); }));
    for (let L = 0; L < 3; L++) g.add(inst(sp, new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0), mat('#ffffff', { roughness: 0.8 }), (s, d) => { const h = th(s), r = (9 + s.k2 * 6) * (1 - L * 0.22); d.position.set(s.x, gy + h * (0.28 + L * 0.2), s.z); d.scale.set(r, h * 0.42, r); return '#' + new THREE.Color().setHSL(0.36 + s.k3 * 0.08, 0.55, 0.22 + L * 0.06 + s.k3 * 0.06).getHexString(); }));
    const sp2 = spots(track, rng, Math.round(nz(q.cell) * 0.7), 10);
    g.add(inst(sp2, new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glow('#ff6ad5', 1.3), (s, d) => { const r = 1.5 + s.k * 3; d.position.set(s.x, gy, s.z); d.scale.set(r, r * 0.9, r); return s.k3 < 0.5 ? '#ff6ad5' : '#6de3ff'; }));
    g.add(pillars(track, gy, mat('#5b3d24', { roughness: 1 }), 12, 0.55));
    g.add(motes(track, rng, 420, '#d8ff8a', 0.45, 18));
    return g;
  },
};
const crystal = {
  id: 'crystal', emoji: '💎', name: '수정 동굴', desc: '빛나는 수정으로 가득한 동굴',
  bg: ['#08051f', '#3b1f7c'], fog: ['#1d1052', 40, 210],
  track: ['#b4bcd2', '#abb4cb'], rim: ['#3e4866', '#46526f'], lane: ['#bcc4da', '#b3bbd2'], tex: 's159',
  hemi: ['#b49bff', '#1b0f4a', 1.1], sun: ['#9ff3ff', 2.0],
  obstacle(kind, ob) {
    const g = new THREE.Group();
    const cols = ['#4ff0ff', '#ff6ad5', '#9d7bff'];
    if (kind === 'bumper') {
      [[0, 0, 1.0, 0], [0.38, 0.2, 0.7, 0.3], [-0.3, -0.25, 0.6, -0.35]].forEach(([x, z, k, t], i) => { const c = cone(ob.radius * 0.7 * k, ob.height * 1.2 * k, glow(cols[i], 1.2), null, 6); c.position.set(x * ob.radius, 0, z * ob.radius); c.rotation.z = t; g.add(c); });
    } else if (kind === 'post') {
      g.add(cyl(ob.radius, ob.height, '#5b4ac8', { emissive: '#3a2aa8', emissiveIntensity: 0.6, roughness: 0.2 }));
      const t = cone(ob.radius, 0.9, glow('#4ff0ff', 1.5), null, 6); t.position.y = ob.height + 0.45; g.add(t);
    } else if (kind === 'spinner') {
      const bar = new THREE.Group();
      bar.add(new THREE.Mesh(new THREE.BoxGeometry(ob.len, 0.45, 0.45), glow('#9d7bff', 1.0)));
      for (const sx of [-1, 1]) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), glow(sx > 0 ? '#4ff0ff' : '#ff6ad5', 1.5)); o.position.x = sx * ob.len / 2; bar.add(o); }
      g.add(bar); g.userData.bar = bar;
    }
    return g;
  },
  decor(track, rng, q) {
    const g = new THREE.Group(); const gy = track.minY - 30;
    g.add(groundPlane(gy, new THREE.MeshStandardMaterial({ color: '#150c3a', roughness: 0.25, metalness: 0.4 })));
    const sp = spots(track, rng, nz(q.cell) + 60, 12);
    g.add(inst(sp, new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#6a5aff', emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.2 }), (s, d) => { const h = 8 + s.k * 40, r = 1.6 + s.k2 * 3; d.position.set(s.x, gy, s.z); d.scale.set(r, h, r); d.rotation.set((s.k3 - 0.5) * 0.4, s.k * 6, 0); return ['#7ee8ff', '#ff8be0', '#a58bff', '#6fffd0'][Math.floor(s.k3 * 4) % 4]; }));
    const hang = spots(track, rng, Math.round(nz(q.cell) * 0.5), 12);
    g.add(inst(hang, new THREE.ConeGeometry(1, 1, 6).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#6a5aff', emissiveIntensity: 0.55, roughness: 0.15 }), (s, d) => { const h = 6 + s.k * 24, r = 1.2 + s.k2 * 2; d.position.set(s.x, track.minY + 40 + s.k3 * 40, s.z); d.scale.set(r, h, r); return ['#7ee8ff', '#ff8be0', '#a58bff'][Math.floor(s.k3 * 3) % 3]; }));
    g.add(pillars(track, gy, glow('#5b4ac8', 0.6), 12, 0.4));
    g.add(motes(track, rng, 520, '#9ff3ff', 0.5, 18));
    return g;
  },
};
const dragon = {
  id: 'dragon', emoji: '🐉', name: '용의 동굴', desc: '용암이 흐르는 화염 동굴',
  bg: ['#12060a', '#8a2410'], fog: ['#3a0e08', 40, 200],
  track: ['#cdb8ae', '#c4afa5'], rim: ['#4a2a22', '#563228'], lane: ['#d4bfb5', '#cbb6ac'], tex: 's188',
  hemi: ['#ff9a5a', '#2a0a08', 1.0], sun: ['#ff8a3a', 2.4],
  obstacle(kind, ob) {
    const g = new THREE.Group();
    if (kind === 'bumper') {
      const c = cone(ob.radius * 1.2, ob.height * 1.25, '#2c2428', { roughness: 0.9 }, 7); g.add(c);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ob.radius * 0.85, 0.1, 8, 18), glow('#ff7a1f', 2.0)); ring.rotation.x = Math.PI / 2; ring.position.y = ob.height * 0.35; g.add(ring);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glow('#ffcf3a', 2.2)); tip.position.y = ob.height * 1.22; g.add(tip);
    } else if (kind === 'post') {
      g.add(cyl(ob.radius, ob.height, '#e8dcc0', { roughness: 0.6 })); const h = cone(ob.radius * 1.05, 1.1, '#cbbd9e', { roughness: 0.6 }, 10); h.position.y = ob.height; g.add(h);
      const e = new THREE.Mesh(new THREE.TorusGeometry(ob.radius * 1.02, 0.08, 6, 14), glow('#ff7a1f', 1.4)); e.rotation.x = Math.PI / 2; e.position.y = ob.height * 0.4; g.add(e);
    } else if (kind === 'spinner') {
      const bar = new THREE.Group();
      bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, ob.len, 8).rotateZ(Math.PI / 2), mat('#e8dcc0', { roughness: 0.6 })));
      for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), glow('#ff7a1f', 2.0)); f.position.x = sx * ob.len / 2; bar.add(f); const c = cone(0.35, 1.0, '#e8dcc0', null, 6); c.position.set(sx * (ob.len / 2 - 0.9), 0.4, 0); bar.add(c); }
      g.add(bar); g.userData.bar = bar;
    }
    return g;
  },
  decor(track, rng, q) {
    const g = new THREE.Group(); const gy = track.minY - 30;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#ff5a0a'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(${200 + Math.random() * 55},${Math.random() * 120},0,${0.35 + Math.random() * 0.4})`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 22, 0, 7); x.fill(); }
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(30,8,4,.7)'; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 16, 0, 7); x.fill(); }
    const lt = new THREE.CanvasTexture(c); lt.colorSpace = THREE.SRGBColorSpace; lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.set(24, 24);
    g.add(groundPlane(gy, new THREE.MeshBasicMaterial({ map: lt, color: '#ffb070' })));
    const sp = spots(track, rng, nz(q.cell) + 30, 13);
    g.add(inst(sp, new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), mat('#2a2226', { roughness: 0.95 }), (s, d) => { const h = 12 + s.k * 50, r = 3 + s.k2 * 5; d.position.set(s.x, gy, s.z); d.scale.set(r, h, r); d.rotation.set(0, s.k3 * 6, 0); return '#' + new THREE.Color().setHSL(0.02, 0.1, 0.1 + s.k3 * 0.08).getHexString(); }));
    g.add(inst(sp.slice(0, Math.round(sp.length * 0.5)), new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), glow('#ff7a1f', 1.6), (s, d) => { const h = 12 + s.k * 50, r = 3 + s.k2 * 5; d.position.set(s.x, gy + h * 0.88, s.z); d.scale.set(r * 0.16, h * 0.14, r * 0.16); d.rotation.set(0, 0, 0); }));
    g.add(pillars(track, gy, mat('#2c2428', { roughness: 0.95 }), 10, 0.6));
    g.add(motes(track, rng, 460, '#ff9a3a', 0.5, 16));
    return g;
  },
};

// ---- catalog-model decoration (Kenney Nature Kit + Castle Kit, CC0) layered over the procedural base ----
const pickBy = (arr, k) => arr[Math.floor(k * arr.length) % arr.length];
function scaled(name, h, g) { const pr = PROPS[name]; if (!pr) return false; const c = pr.clone(true), k = h / pr.userData.h; c.scale.setScalar(k); c.position.y = -pr.userData.box.min.y * k; g.add(c); return true; }
const _cb = castle.obstacle, _fb = forest.obstacle;
castle.obstacle = function (kind, ob) {
  const g = _cb.call(this, kind, ob), sh = (o) => o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  if (kind === 'post') { const h = new THREE.Group(); if (scaled('statue_column', ob.height * 1.05, h)) { sh(h); return h; } }
  // castle variety (visual only, physics unchanged): boulders and catapults as bumpers, a rolling log as the spinner bar
  if (kind === 'bumper' && ob.i % 2) { const h = new THREE.Group(); if (scaled('siegeCatapult', ob.height * 1.7, h)) { sh(h); return h; } } // no boulders: they read as floating land chunks
  if (kind === 'spinner' && false) { // log bar disabled: peach block read as a land chunk
    const pr = PROPS.log_large; if (pr) {
      const bar = new THREE.Group(), c = pr.clone(true), b = pr.userData.box, ex = b.max.x - b.min.x, ez = b.max.z - b.min.z, along = Math.max(ex, ez), k = ob.len / along;
      c.scale.setScalar(k); const w = new THREE.Group(); w.add(c); c.position.set(-(b.min.x + b.max.x) / 2 * k, -(b.min.y + b.max.y) / 2 * k, -(b.min.z + b.max.z) / 2 * k); if (ez > ex) w.rotation.y = Math.PI / 2;
      bar.add(w); const g2 = new THREE.Group(); g2.add(bar); g2.userData.bar = bar; sh(g2); return g2;
    }
  }
  return g;
};
forest.obstacle = function (kind, ob) { const g = _fb.call(this, kind, ob); if (kind === 'bumper') { const h = new THREE.Group(); if (scaled('mushroom_redTall', ob.height * 1.5, h)) { h.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return h; } } if (kind === 'post') { const h = new THREE.Group(); if (scaled('log_large', ob.height * 1.0, h)) { h.children[0].rotation.x = Math.PI / 2; return g; } } return g; };

let _grass;
function grassMat() {
  if (!_grass) {
    const L = new THREE.TextureLoader(), B = import.meta.env.BASE_URL;
    const t = (f, srgb) => { const x = L.load(B + 'tex/' + f); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(320, 320); x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
    _grass = new THREE.MeshStandardMaterial({ map: t('leafy_grass_diff.webp', true), normalMap: t('leafy_grass_nor.webp', false), color: '#8fa866', roughness: 1 });
  }
  return _grass;
}
const castleBase = castle.decor, forestBase = forest.decor, dragonBase = dragon.decor, crystalBase = crystal.decor;
castle.decor = function (track, rng, q) {
  const g = new THREE.Group(); const gy = track.minY - 34;
  { const gm = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), grassMat()); gm.rotation.x = -Math.PI / 2; gm.position.y = gy; gm.receiveShadow = true; g.add(gm); }
  // far mountain ring (Kenney Nature Kit cliffs/rocks, CC0) so the horizon is a landscape instead of an empty plane
  { const b = bounds(track, 0), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2 + 150;
    const ring = []; const N = 46; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 + rng() * 0.12, r = R + rng() * 70; ring.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, k: rng(), k2: rng(), k3: rng() }); }
    const mt = ['cliff_rock', 'rock_tallA', 'rock_tallC', 'rock_largeB'];
    mt.forEach((n, i) => g.add(instProp(n, ring.filter((_, k) => k % mt.length === i), (s, d) => { d.position.set(s.x, gy - 4, s.z); d.scale.setScalar(26 + s.k * 40); d.rotation.y = s.k3 * 6; return s.k2 < 0.5 ? '#7d7690' : '#8f8277'; })));
    const far = []; for (let i = 0; i < 7; i++) { const a = rng() * Math.PI * 2, r = R + 20 + rng() * 50; far.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, k: rng(), k2: rng(), k3: rng() }); }
    far.forEach((s) => g.add(tower(s, gy, 1.5 + s.k * 0.8, 4 + Math.floor(s.k2 * 3), 'towerSquareTopRoofHigh')));
  }
  const sp = spots(track, rng, Math.round(nz(q.cell) * 0.12) + 6, 20);
  sp.forEach((s) => { if (!s) return; const lv = 2 + Math.floor(s.k * 4), sc = 0.5 + s.k2 * 0.35; const t = tower(s, gy, sc, lv, s.k3 < 0.5 ? 'towerSquareTopRoofHigh' : 'towerSquareTopRoof'); g.add(t); });
  const walls = spots(track, rng, Math.round(nz(q.cell) * 0.2), 18);
  g.add(instProp('wall', walls, (s, d) => { d.position.set(s.x, gy, s.z); const k = 0.45 + s.k * 0.25; d.scale.setScalar(k); d.rotation.y = Math.floor(s.k2 * 4) * Math.PI / 2; }));
  const trees = spots(track, rng, nz(q.cell), 15);
  for (const [i, n] of ['tree_oak', 'tree_detailed_dark', 'tree_fat'].entries()) g.add(instProp(n, trees.filter((_, k) => k % 3 === i), (s, d) => { d.position.set(s.x, gy, s.z); d.scale.setScalar(8 + s.k * 7); d.rotation.y = s.k3 * 6; return s.k2 < 0.5 ? '#8fbf5a' : '#b9c46a'; }));
  g.add(instProp('cliff_rock', spots(track, rng, 30, 20), (s, d) => { d.position.set(s.x, gy - 2, s.z); d.scale.setScalar(16 + s.k * 14); d.rotation.y = s.k3 * 6; }));
  g.add(pillars(track, gy, mat('#cfc8bc', { roughness: 0.8 }), 12, 0.5));
  g.add(motes(track, rng, 240, '#ffe6a8', 0.5, 16));
  return g;
};
castle.decorVox = function (track, rng, q) {
  const g = buildVoxDiorama(track, rng, bounds(track, 60), spots, { theme: 'castle' });
  { const hA = g.userData.hAt, sp = spots(track, rng, 14, 20).filter((s) => hA(s.x, s.z) != null);
    sp.slice(0, 5).forEach((s) => { const t = tower({ x: s.x, z: s.z, k: s.k, k2: s.k2, k3: s.k3 }, hA(s.x, s.z) - 0.3, 0.55, 2 + Math.floor(s.k * 3), s.k3 < 0.5 ? 'towerSquareTopRoofHigh' : 'towerSquareTopRoof'); g.add(t); });
    g.add(instProp('wall', sp.slice(5), (s, d) => { d.position.set(s.x, hA(s.x, s.z) - 0.3, s.z); d.scale.setScalar(0.5 + s.k * 0.2); d.rotation.y = Math.floor(s.k2 * 4) * Math.PI / 2; })); }
  g.add(motes(track, rng, 160, '#fff3c4', 0.5, 16));
  return g;
};
forest.decor = function (track, rng, q) {
  const g = new THREE.Group(); const gy = track.minY - 30;
  g.add(groundPlane(gy, new THREE.MeshStandardMaterial({ color: '#245c3a', roughness: 1 })));
  const trees = spots(track, rng, nz(q.cell) + 60, 14);
  const names = ['tree_oak_dark', 'tree_detailed_dark', 'tree_pineRoundA', 'tree_pineRoundC', 'tree_pineTallA', 'tree_fat', 'tree_cone_dark'];
  names.forEach((n, i) => g.add(instProp(n, trees.filter((_, k) => k % names.length === i), (s, d) => { d.position.set(s.x, gy, s.z); d.scale.setScalar(10 + s.k * 10); d.rotation.y = s.k3 * 6; })));
  const shrooms = spots(track, rng, Math.round(nz(q.cell) * 0.5), 10);
  ['mushroom_redGroup', 'mushroom_redTall', 'mushroom_tanGroup'].forEach((n, i) => g.add(instProp(n, shrooms.filter((_, k) => k % 3 === i), (s, d) => { d.position.set(s.x, gy, s.z); d.scale.setScalar(16 + s.k * 16); d.rotation.y = s.k3 * 6; })));
  const small = spots(track, rng, Math.round(nz(q.cell) * 0.6), 9);
  ['log_large', 'plant_bushLarge', 'rock_largeA', 'flower_purpleA'].forEach((n, i) => g.add(instProp(n, small.filter((_, k) => k % 4 === i), (s, d) => { d.position.set(s.x, gy, s.z); d.scale.setScalar(5 + s.k * 5); d.rotation.y = s.k3 * 6; })));
  g.add(pillars(track, gy, mat('#5b3d24', { roughness: 1 }), 12, 0.55));
  g.add(motes(track, rng, 420, '#d8ff8a', 0.45, 18));
  return g;
};
dragon.decor = function (track, rng, q) {
  const g = dragonBase.call(this, track, rng, q); const gy = track.minY - 30;
  const rocks = spots(track, rng, Math.round(nz(q.cell) * 0.7), 14);
  ['rock_tallA', 'rock_tallB', 'rock_tallC', 'rock_tallD', 'stone_tallA', 'rock_largeB'].forEach((n, i) => g.add(instProp(n, rocks.filter((_, k) => k % 6 === i), (s, d) => { d.position.set(s.x, gy - 1, s.z); d.scale.setScalar(9 + s.k * 14); d.rotation.y = s.k3 * 6; return '#6a4a40'; })));
  g.add(instProp('cliff_rock', spots(track, rng, 24, 22), (s, d) => { d.position.set(s.x, gy - 2, s.z); d.scale.setScalar(18 + s.k * 16); d.rotation.y = s.k3 * 6; return '#5a3a34'; }));
  return g;
};
crystal.decor = function (track, rng, q) {
  const g = crystalBase.call(this, track, rng, q); const gy = track.minY - 30;
  const rocks = spots(track, rng, Math.round(nz(q.cell) * 0.5), 14);
  ['rock_tallA', 'rock_tallC', 'rock_largeA', 'stone_tallB'].forEach((n, i) => g.add(instProp(n, rocks.filter((_, k) => k % 4 === i), (s, d) => { d.position.set(s.x, gy - 1, s.z); d.scale.setScalar(8 + s.k * 12); d.rotation.y = s.k3 * 6; return '#6b5fb8'; })));
  return g;
};

for (const [k, th] of Object.entries({ forest, crystal, dragon })) th.decorVox = function (track, rng, q) { const g = buildVoxDiorama(track, rng, bounds(track, 60), spots, { theme: k }); g.add(motes(track, rng, 160, k === 'crystal' ? '#bfa8ff' : k === 'dragon' ? '#ff9a50' : '#d8ff8a', 0.5, 16)); return g; };
THEMES.castle = castle; THEMES.forest = forest; THEMES.crystal = crystal; THEMES.dragon = dragon;
delete THEMES.dungeon;
export const THEME_ORDER = ['castle', 'forest', 'crystal', 'dragon'];
export { gradientTex };
