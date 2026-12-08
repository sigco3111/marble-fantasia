// Visuals for the special track zones: flat decals draped on the half-pipe, colour + icon per function (logic lives in sim.js).
import * as THREE from 'three';
import { TRACK_W, profileY } from './track.js';

const MUD = { castle: '#6b4a2b', forest: '#55662c', crystal: '#4a3f7a', dragon: '#4a2a22' };
const OIL = { castle: '#2a1a40', forest: '#2a1a40', crystal: '#1a1a50', dragon: '#2a0f18' };
export const ZONE_NAMES = { boost: '부스터', mud: '진흙', oil: '기름', ice: '얼음', jump: '점프대', wind: '바람', magnet: '자석', turntable: '회전 원판', teleport: '텔레포트', gate: '좁은 문' };
const cache = {};
function cv(w = 128, h = 128) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function chevrons(g, col, n = 2) { g.strokeStyle = col; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round'; for (let k = 0; k < n; k++) { const y = 92 - k * 34; g.beginPath(); g.moveTo(34, y); g.lineTo(64, y - 28); g.lineTo(94, y); g.stroke(); } }
function arrow(g, x, y, a, col, len = 40, wd = 10) { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2 - 8, 0); g.stroke(); g.beginPath(); g.moveTo(len / 2 + 6, 0); g.lineTo(len / 2 - 14, -13); g.lineTo(len / 2 - 14, 13); g.fill(); g.restore(); }
function make(kind, theme, dir) {
  const [c, g] = cv(); const R = 128;
  if (kind === 'boost') { rr(g, 4, 4, 120, 120, 18); g.fillStyle = 'rgba(255,196,0,.92)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff6c0'; g.stroke(); chevrons(g, '#7a3b00'); }
  else if (kind === 'mud') { g.fillStyle = MUD[theme] || MUD.castle; g.globalAlpha = 0.93; g.beginPath(); g.ellipse(64, 64, 58, 56, 0, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.22)'; for (const [x, y, r] of [[40, 44, 9], [78, 36, 6], [88, 78, 11], [46, 86, 7], [64, 62, 5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.strokeStyle = 'rgba(255,230,190,.8)'; g.lineWidth = 5; g.beginPath(); g.ellipse(64, 64, 56, 54, 0, 0, 7); g.stroke(); }
  else if (kind === 'oil') { g.fillStyle = OIL[theme] || OIL.castle; g.globalAlpha = 0.95; g.beginPath(); g.ellipse(64, 64, 58, 56, 0, 0, 7); g.fill(); g.globalAlpha = 1; const gr = g.createLinearGradient(14, 20, 110, 110); gr.addColorStop(0, '#ff5ad2'); gr.addColorStop(0.4, '#5affd8'); gr.addColorStop(0.7, '#ffe45a'); gr.addColorStop(1, '#7a5aff'); g.globalAlpha = 0.55; g.fillStyle = gr; g.beginPath(); g.ellipse(58, 62, 40, 30, -0.5, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(44, 48, 10, 5, -0.5, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; g.beginPath(); g.ellipse(64, 64, 56, 54, 0, 0, 7); g.stroke(); }
  else if (kind === 'ice') { rr(g, 2, 2, 124, 124, 14); g.fillStyle = 'rgba(190,236,255,.78)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 5; for (const [a, b, d, e] of [[20, 30, 70, 20], [60, 70, 110, 52], [14, 100, 80, 84], [88, 104, 118, 110]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); } g.strokeStyle = '#3aa8e8'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 118); }
  else if (kind === 'jump') { g.fillStyle = 'rgba(255,63,164,.95)'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 20); g.lineTo(100, 64); g.lineTo(76, 64); g.lineTo(76, 104); g.lineTo(52, 104); g.lineTo(52, 64); g.lineTo(28, 64); g.closePath(); g.fill(); }
  else if (kind === 'wind') { rr(g, 2, 2, 124, 124, 12); g.fillStyle = 'rgba(120,214,255,.5)'; g.fill(); const a = dir > 0 ? 0 : Math.PI; for (const y of [34, 64, 94]) arrow(g, 64, y, a, '#ffffff', 84, 8); }
  else if (kind === 'magnet') { const att = dir > 0; g.fillStyle = att ? 'rgba(58,123,255,.88)' : 'rgba(255,74,74,.88)'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; arrow(g, 64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34, att ? a + Math.PI : a, '#fff', 30, 7); } g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill(); }
  else if (kind === 'turntable') { g.fillStyle = 'rgba(70,70,96,.95)'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#ffd25a'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; for (const a0 of [0, 2.1, 4.2]) { g.beginPath(); g.arc(64, 64, 32, a0, a0 + 1.3); g.stroke(); const ea = a0 + 1.3; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64 + Math.cos(ea) * 32 + Math.cos(ea + 1.57) * 12, 64 + Math.sin(ea) * 32 + Math.sin(ea + 1.57) * 12); g.lineTo(64 + Math.cos(ea) * 32 - Math.cos(ea + 1.57) * 12, 64 + Math.sin(ea) * 32 - Math.sin(ea + 1.57) * 12); g.lineTo(64 + Math.cos(ea) * 44 + Math.cos(ea - 1.57) * 0, 64 + Math.sin(ea) * 44); g.fill(); } }
  else if (kind === 'teleport') { rr(g, 2, 2, 124, 124, 14); g.fillStyle = 'rgba(120,50,220,.78)'; g.fill(); g.strokeStyle = '#e0b8ff'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.stroke(); g.beginPath(); g.arc(64, 64, 28, 0.4, 5.6); g.stroke(); g.beginPath(); g.arc(64, 64, 12, 1, 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const tex = (kind, theme, dir, fresh) => { const k = kind + theme + (dir > 0 ? '+' : '-'); if (fresh) return make(kind, theme, dir); return cache[k] ||= make(kind, theme, dir); };

export function buildZoneViews(track, theme) {
  const group = new THREE.Group(), spins = [], portals = [], S = track.samples;
  const LIM = TRACK_W - 0.35;
  function strip(i0, i1, l0, l1, map, repeatV, flipU) {
    const nL = 6, nI = i1 - i0 + 1, P = [], UV = [], I = [];
    for (let a = 0; a < nI; a++) for (let b = 0; b <= nL; b++) {
      const s = S[Math.max(0, Math.min(track.n - 1, i0 + a))], l = l0 + (l1 - l0) * b / nL, y = profileY(l) + 0.045;
      P.push(s.p[0] + s.r[0] * l + s.u[0] * y, s.p[1] + s.r[1] * l + s.u[1] * y, s.p[2] + s.r[2] * l + s.u[2] * y);
      UV.push(flipU ? 1 - b / nL : b / nL, a / Math.max(1, nI - 1) * repeatV);
    }
    for (let a = 0; a < nI - 1; a++) for (let b = 0; b < nL; b++) { const p = a * (nL + 1) + b; I.push(p, p + nL + 1, p + 1, p + 1, p + nL + 1, p + nL + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, fog: true }));
    m.renderOrder = 2; group.add(m); return m;
  }
  for (const z of track.zones || []) {
    if (z.kind === 'gate') continue;
    const l0 = Math.max(-LIM, z.lat - z.w), l1 = Math.min(LIM, z.lat + z.w);
    if (z.kind === 'magnet' || z.kind === 'turntable') {
      const r = z.kind === 'magnet' ? 2.4 : z.r, t = tex(z.kind, theme, z.dir, z.kind === 'turntable');
      if (z.kind === 'turntable') { t.center.set(0.5, 0.5); spins.push({ t, dir: z.dir }); }
      strip(Math.round(z.pi - r), Math.round(z.pi + r), Math.max(-LIM, z.lat - r), Math.min(LIM, z.lat + r), t, 1, false);
    } else if (z.kind === 'teleport') {
      strip(z.i0, z.i0 + 1, -LIM, LIM, tex('teleport', theme, 1), 1, false);
      for (const [i, col] of [[z.i0, '#b66bff'], [z.to, '#5be8ff']]) {
        const s = S[i], ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.22, 10, 36), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: 0.3 }));
        ring.position.set(s.p[0] + s.u[0] * 2.0, s.p[1] + s.u[1] * 2.0, s.p[2] + s.u[2] * 2.0);
        const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(...s.r), new THREE.Vector3(...s.u), new THREE.Vector3(...s.t)); ring.quaternion.setFromRotationMatrix(m4);
        group.add(ring); portals.push(ring);
      }
    } else {
      const len = z.i1 - z.i0 + 1, rep = z.kind === 'ice' || z.kind === 'wind' ? Math.max(1, Math.round(len / 5)) : z.kind === 'mud' || z.kind === 'oil' ? 1 : Math.max(1, Math.round(len / (z.w * 2)));
      strip(z.i0, z.i1 + 1, l0, l1, tex(z.kind, theme, z.dir), rep, z.kind === 'wind' && false);
    }
  }
  return { group, spins, portals };
}

export const ZONE_INFO = [
  ['boost', '앞으로 확 밀어 줘요'], ['mud', '속도가 줄어요'], ['oil', '살짝 빨라지고 잘 미끄러져요'], ['ice', '미끄러운 얼음 길, 조금 빨라져요'],
  ['jump', '위로 튀어 올라요'], ['wind', '옆으로 밀려요 (화살표 방향)'], ['magnet', '파랑은 끌어당기고 빨강은 밀어내요'],
  ['turntable', '돌아가는 판, 구슬이 휘감겨요'], ['teleport', '보라 링에 들어가면 앞쪽 청록 링으로 순간이동'], ['gate', '좁은 문, 두 기둥 사이로 지나가요'],
];
export function zoneIconUrl(kind, theme = 'castle', dir = 1) {
  if (kind === 'gate') { const [c, g] = cv(); g.fillStyle = '#d9c7a0'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#7a5a30'; g.fillRect(14, 16, 26, 96); g.fillRect(88, 16, 26, 96); arrow(g, 64, 64, 0, '#7a5a30', 30, 8); return c.toDataURL(); }
  const t = make(kind, theme, dir); return t.image.toDataURL();
}
