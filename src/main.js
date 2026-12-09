import '@fontsource/noto-serif-kr/600.css';
import '@fontsource/noto-serif-kr/800.css';
import '@fontsource/noto-color-emoji';
import '@fontsource/unifrakturcook/700.css';
import '@fontsource/cinzel-decorative/700.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { VOX_CFG } from './voxdiorama.js';
import { generateTrack, TRACK_W } from './track.js';
import { buildZoneViews, ZONE_INFO, ZONE_NAMES, zoneIconUrl } from './zonevis.js';
import { createSim, MARBLE_R } from './sim.js';
import { THEMES, THEME_ORDER, gradientTex } from './themes.js';
import { loadAssets } from './assets.js';
import { randomSeed, normalizeSeed } from './rng.js';
import { hashSeed, mulberry32 } from './rng.js';
import { createBreakFx } from './breakfx.js';

const $ = (s) => document.querySelector(s);
const QUALITY = {
  low: { name: '가볍게', pr: 1, aa: false, shadow: false, bloom: false, sm: 0, cell: 18 },
  mid: { name: '보통', pr: 1.5, aa: true, shadow: true, bloom: true, sm: 1024, cell: 13 },
  high: { name: '고화질', pr: 2, aa: true, shadow: true, bloom: true, sm: 2048, cell: 11 },
};
const QKEYS = ['low', 'mid', 'high'];
const STAKES = [0, 50, 100, 250, -1];

// ---------- state ----------
const params = new URLSearchParams(location.search);
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const MAXLEN = 20000, MINLEN = 300;
let zoneSpins = [];
const S = {
  phase: 'menu', // menu | bet | countdown | race | result
  seed: normalizeSeed(params.get('seed')) || '',
  theme: THEME_ORDER.includes(params.get('theme')) ? params.get('theme') : store.get('mcr_theme', 'castle'),
  count: [8, 12, 16, 20].includes(+params.get('n')) ? +params.get('n') : +store.get('mcr_count', 8),
  quality: QKEYS.includes(store.get('mcr_q', '')) ? store.get('mcr_q') : (matchMedia('(pointer:coarse)').matches ? 'mid' : 'high'),
  bg: params.get('bg') === 'hdri' ? 'hdri' : 'vox',
  len: Math.max(0, Math.min(MAXLEN, Math.round(+(params.get('len') ?? store.get('mcr_len', '0'))) || 0)),
  brk: (params.get('brk') ?? store.get('mcr_brk', '1')) !== '0',
  coins: +store.get('mcr_coins', 1000),
  chosen: -1, stake: 0, cam: 'mine', energy: 100, cheers: 3, shakeT: 0, muted: store.get('mcr_muted', '0') === '1',
};
if (!THEME_ORDER.includes(S.theme)) S.theme = 'castle';
if (!(S.coins >= 0)) S.coins = 1000;

// ---------- renderer ----------
const canvas = $('#c');
let renderer, scene, camera, hemi, sun;
function makeRenderer() {
  const q = QUALITY[S.quality];
  renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr));
  renderer.shadowMap.enabled = q.shadow;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  setupComposer();
  resize(true);
}
let composer, bloom;
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
async function loadEnv() {
  try {
    const hdr = await new RGBELoader().loadAsync(import.meta.env.BASE_URL + 'env/qwantani_late_afternoon_512.hdr');
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; hdr.dispose();
    scene.environmentIntensity = 0.9;
  } catch {}
}
function setupComposer() {
  composer = null;
  const q = QUALITY[S.quality];
  if (!q.bloom) return;
  const w = innerWidth, h = innerHeight, pr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.aa ? 4 : 0 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.55, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
let _rw = 0, _rh = 0;
function resize(force) {
  const w = innerWidth, h = innerHeight;
  if (!force && w === _rw && Math.abs(h - _rh) < 2) return;
  _rw = w; _rh = h;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
scene = new THREE.Scene();
camera = new THREE.PerspectiveCamera(60, 1, 0.3, 700);
hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(40, 80, 30);
scene.add(hemi, sun, sun.target);
makeRenderer();
let _rt = 0; addEventListener('resize', () => { clearTimeout(_rt); _rt = setTimeout(() => resize(), 120); });

// ---------- audio (catalog sounds: Kenney Interface Sounds CC0, music: The Old Tower Inn CC0) ----------
const BASE = import.meta.env.BASE_URL;
const SFX = {};
['tick_002', 'select_002', 'open_002', 'maximize_001', 'confirmation_002', 'error_004'].forEach((n) => { const a = new Audio(BASE + 'audio/' + n + '.ogg'); a.preload = 'auto'; SFX[n] = a; });
function beep(f = 660, d, type) {
  if (S.muted) return;
  let n = 'tick_002';
  if (f === 440) n = 'open_002'; else if (f > 900 && type === 'square') n = 'maximize_001'; else if (f === 784 || f === 1046) n = 'confirmation_002'; else if (type === 'triangle') n = 'select_002';
  const a = SFX[n].cloneNode(); a.volume = 0.6; a.playbackRate = 0.95 + Math.random() * 0.1; a.play().catch(() => {});
}
let bgm;
function startMusic() {
  if (bgm || S.muted) return;
  bgm = new Audio(BASE + 'audio/bgm-old-tower-inn.mp3'); bgm.loop = true; bgm.volume = 0.28; bgm.play().catch(() => { bgm = null; });
}
function toggleSound() {
  S.muted = !S.muted; store.set('mcr_muted', S.muted ? '1' : '0');
  if (S.muted) bgm && bgm.pause(); else if (bgm) bgm.play().catch(() => {}); else startMusic();
  $('#snd i').className = 'ic ' + (S.muted ? 'i-audioOff' : 'i-audioOn');
}
document.addEventListener('pointerdown', () => startMusic(), { once: true });

// ---------- world ----------
let brkFx, obViews = [], track, sim, marbleGroup, themeGroup, marbleMeshes = [], spinnerViews = [], gateGroup, trackMesh, trackGeo;
const marbleGeo = new THREE.SphereGeometry(MARBLE_R, 28, 18);
const GEMS = [
  ['#9b1c2a', 0.18, 0.1], ['#1f5fae', 0.16, 0.1], ['#1f7a4a', 0.2, 0.1], ['#c9a13a', 0.22, 0.9], ['#7a3fa0', 0.18, 0.1],
  ['#b8bcc4', 0.25, 0.95], ['#c4622a', 0.3, 0.7], ['#1d8a8a', 0.16, 0.1], ['#d8cdb4', 0.35, 0.05], ['#4a4f5c', 0.28, 0.9],
  ['#a82f5c', 0.18, 0.1], ['#5c7a2a', 0.3, 0.1], ['#2c3f8a', 0.2, 0.2], ['#8a5a2c', 0.4, 0.05], ['#e0e4ea', 0.2, 0.9],
  ['#6a1f1f', 0.3, 0.6], ['#2f8a6a', 0.2, 0.1], ['#b0802a', 0.3, 0.8], ['#3c3c48', 0.2, 0.3], ['#a04a8a', 0.2, 0.1],
];
const hue = (i) => GEMS[i % GEMS.length][0];
function marbleTex(i, n) {
  const base = new THREE.Color(GEMS[i % GEMS.length][0]); const dark = '#' + base.clone().multiplyScalar(0.3).getHexString(), light = '#' + base.clone().lerp(new THREE.Color('#fff'), 0.55).getHexString();
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, 512, 256);
  for (const cx of [128, 384]) {
    g.lineWidth = 5; g.strokeStyle = light; g.globalAlpha = 0.85; g.beginPath(); g.arc(cx, 128, 56, 0, 7); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(cx, 128, 48, 0, 7); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = dark; g.font = '800 62px "Noto Serif KR",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), cx, 134);
    g.fillStyle = light; g.globalAlpha = 0.6; g.fillText(String(n), cx - 1.5, 132.5); g.globalAlpha = 1;
    g.fillStyle = dark; g.fillText(String(n), cx + 0.5, 134.5);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const texLoader = new THREE.TextureLoader(); const texCache = {};
function trackTex(name) {
  if (texCache[name]) return texCache[name];
  const mk = (f, srgb) => { const t = texLoader.load(BASE + 'tex/' + f + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1, 1); return t; };
  return (texCache[name] = { map: mk(name, true), normalMap: mk(name + '_n', false) });
}
function dispose(obj) {
  obj.traverse((o) => {
    if (o.geometry && o.geometry !== marbleGeo) o.geometry.dispose();
    if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.map?.dispose(); m.dispose(); }); }
  });
}
function buildWorld() {
  if (sim) { sim.world.free(); }
  if (marbleGroup) { scene.remove(marbleGroup); dispose(marbleGroup); }
  track = generateTrack(S.seed, S.len >= MINLEN ? S.len : 0, S.theme);
  sim = createSim(RAPIER, track, { count: S.count, seed: S.seed, destructible: S.brk });
  if (!brkFx) brkFx = createBreakFx(scene, BASE, () => S.muted); brkFx.clear();
  marbleGroup = new THREE.Group(); marbleMeshes = [];
  sim.marbles.forEach((m, i) => {
    const mesh = new THREE.Mesh(marbleGeo, new THREE.MeshPhysicalMaterial({ map: marbleTex(i, i + 1), roughness: GEMS[i % GEMS.length][1], metalness: GEMS[i % GEMS.length][2], clearcoat: GEMS[i % GEMS.length][2] > 0.5 ? 0.2 : 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.2 }));
    mesh.castShadow = true; marbleGroup.add(mesh); marbleMeshes.push(mesh);
  });
  scene.add(marbleGroup);
  buildVisuals(); initFx();
  S.chosen = Math.min(S.chosen, S.count - 1);
}
function frameQuat(i) {
  const s = track.samples[i];
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...s.r), new THREE.Vector3(...s.u), new THREE.Vector3(...s.t));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
const skyCache = {}; let skyIntensity = 0.38;
async function loadSky(file) {
  try {
    if (!skyCache[file]) { const t = await new RGBELoader().loadAsync(import.meta.env.BASE_URL + file); t.mapping = THREE.EquirectangularReflectionMapping; skyCache[file] = t; }
    if (THEMES[S.theme].sky === file) { scene.background = skyCache[file]; scene.backgroundIntensity = skyIntensity; }
  } catch {}
}
function buildVisuals() {
  const th = THEMES[S.theme], q = QUALITY[S.quality];
  if (themeGroup) { scene.remove(themeGroup); dispose(themeGroup); }
  themeGroup = new THREE.Group(); spinnerViews = []; obViews = [];
  const vox = !!th.decorVox && S.bg !== 'hdri';
  const VC = VOX_CFG[th.id] || VOX_CFG.castle;
  scene.background = vox ? gradientTex(VC.sky[0], VC.sky[1]) : gradientTex(th.bg[0], th.bg[1]);
  if (th.sky && !vox) loadSky(th.sky);
  scene.fog = vox ? new THREE.Fog(VC.fog[0], VC.fog[1], VC.fog[2]) : new THREE.Fog(th.fog[0], th.fog[1], th.fog[2]);
  if (vox) { hemi.color.set(VC.hemi[0]); hemi.groundColor.set(VC.hemi[1]); hemi.intensity = VC.hemi[2]; sun.color.set(VC.sun); sun.intensity = th.sun[1]; }
  else { hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2]; sun.color.set(th.sun[0]); sun.intensity = th.sun[1]; }
  sun.castShadow = q.shadow;
  if (q.shadow) { const sc = sun.shadow.camera; sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 220; sun.shadow.mapSize.set(q.sm, q.sm); sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0008; sc.updateProjectionMatrix(); }
  // track mesh
  const n = track.n, P = track.P;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(track.vertices, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(track.vertices.length), 3));
  const uv = new Float32Array(n * P * 2);
  for (let v = 0; v < n * P; v++) { uv[v * 2] = (v % P) / P * 2.2; uv[v * 2 + 1] = Math.floor(v / P) / 5; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(track.indices, 1));
  geo.computeVertexNormals();
  const cols = { t: th.track.map((c) => new THREE.Color(c)), r: th.rim.map((c) => new THREE.Color(c)), l: th.lane.map((c) => new THREE.Color(c)) };
  const black = new THREE.Color('#222'), white = new THREE.Color('#fff'), ca = geo.attributes.color;
  for (let v = 0; v < n * P; v++) {
    const i = Math.floor(v / P), j = v % P, lat = Math.abs(track.lat[v]), band = (i >> 2) & 1;
    let c;
    if (i === track.finishIdx || i === track.finishIdx + 1) c = ((j + (i - track.finishIdx)) & 1) ? black : white;
    else if (i === track.gateIdx || i === track.gateIdx + 1) c = new THREE.Color('#ffffff');
    else if (lat > 0.86) c = cols.r[band];
    else c = Math.abs(lat) < 0.16 ? cols.l[band] : cols.t[band];
    ca.setXYZ(v, c.r, c.g, c.b);
  }
  trackGeo = geo;
  trackMesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, ...trackTex(th.tex), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.82, clearcoat: 0,  side: THREE.DoubleSide, envMapIntensity: 0.9 }));
  trackMesh.receiveShadow = true; trackMesh.castShadow = false;
  themeGroup.add(trackMesh);
  // glossy edge rails
  for (const sx of [-1, 1]) {
    const pts = [];
    for (let i = 0; i < n; i += 2) { const sp = track.samples[i], x = sx * (TRACK_W + 0.1), y = 2.6 + 2.0; pts.push(new THREE.Vector3(sp.p[0] + sp.r[0] * x + sp.u[0] * y, sp.p[1] + sp.r[1] * x + sp.u[1] * y, sp.p[2] + sp.r[2] * x + sp.u[2] * y)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.3, 8, false), new THREE.MeshPhysicalMaterial({ color: th.rim[0], roughness: 0.4, clearcoat: 0.3, metalness: 0.85 }));
    tube.castShadow = true; themeGroup.add(tube);
  }
  // obstacles
  track.obstacles.forEach((ob, oi) => {
    const g = th.obstacle(ob.kind, ob); obViews[oi] = g;
    g.position.set(...ob.pos); g.quaternion.copy(frameQuat(ob.i));
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    if (ob.kind === 'spinner') {
      const u = track.samples[ob.i].u; g.position.set(ob.pos[0] + u[0] * 0.9, ob.pos[1] + u[1] * 0.9, ob.pos[2] + u[2] * 0.9);
      spinnerViews.push({ g, bar: g.userData.bar });
    }
    themeGroup.add(g);
  });
  { const zv = buildZoneViews(track, th.id); zoneSpins = zv.spins; themeGroup.add(zv.group); }
  // start gate + finish gantry
  const gs = track.samples[track.gateIdx], gq = frameQuat(track.gateIdx);
  gateGroup = new THREE.Group(); gateGroup.position.set(gs.p[0] + gs.u[0] * 0.2, gs.p[1] + gs.u[1] * 0.2, gs.p[2] + gs.u[2] * 0.2); gateGroup.quaternion.copy(gq);
  const gbar = new THREE.Mesh(new THREE.BoxGeometry(TRACK_W * 2 + 0.6, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: th.rim[0], roughness: 0.5 }));
  gbar.position.y = 1.5; gateGroup.add(gbar);
  themeGroup.add(gateGroup);
  const fs = track.samples[track.finishIdx], fq = frameQuat(track.finishIdx);
  const fg = new THREE.Group(); fg.position.set(...fs.p); fg.quaternion.copy(fq);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 7, 10), new THREE.MeshStandardMaterial({ color: th.rim[0] })); p.position.set(sx * (TRACK_W + 0.4), 3.5, 0); fg.add(p); }
  const bc = document.createElement('canvas'); bc.width = 512; bc.height = 128; const bg = bc.getContext('2d');
  bg.fillStyle = '#fff'; bg.fillRect(0, 0, 512, 128); bg.fillStyle = '#222';
  for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) if ((x + y) & 1) bg.fillRect(x * 32, y * 32, 32, 32);
  bg.fillStyle = 'rgba(255,255,255,.88)'; bg.fillRect(120, 30, 272, 68); bg.fillStyle = '#c2185b'; bg.font = 'bold 56px system-ui,sans-serif'; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText('FINISH', 256, 66);
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(new THREE.BoxGeometry((TRACK_W + 0.4) * 2, 1.6, 0.4), new THREE.MeshStandardMaterial({ map: bt }));
  banner.position.y = 7; fg.add(banner); themeGroup.add(fg);
  // decoration (seeded so the same seed looks the same)
  themeGroup.add((vox ? th.decorVox : th.decor).call(th, track, mulberry32(hashSeed(S.seed + '|decor')), q));
  scene.add(themeGroup);
}

// ---------- UI ----------
function saveCoins() { store.set('mcr_coins', String(S.coins)); $('#coinN').textContent = S.coins; }
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 1800); }
function show(id) {
  for (const s of ['menu', 'bet', 'hud', 'result']) $('#' + s).classList.toggle('hidden', s !== id);
  $('#coins').classList.toggle('hidden', id === 'hud' || id === 'bet');
}
function chips(el, items, cur, fn) {
  el.innerHTML = items.map((it) => `<button class="chip ${it.key == cur ? 'on' : ''}" data-k="${it.key}">${it.label}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('.chip'); if (b) fn(b.dataset.k); };
}
function estTime(L) { const s = Math.round((L || 315) / 6.6); return s < 90 ? `약 ${s}초` : `약 ${Math.round(s / 60)}분`; }
function renderLen() { store.set('mcr_len', String(S.len >= MINLEN ? S.len : 0)); const lc = $('#lenChips'); if (lc && !lc.dataset.b) { lc.dataset.b = 1; chips(lc, [{ key: 0, label: '기본' }, { key: 1000, label: '1000m' }, { key: 3000, label: '3000m' }, { key: 10000, label: '10000m' }], S.len >= MINLEN ? S.len : 0, (k) => { S.len = k; $('#lenIn').value = k || ''; renderLen(); }); }
  if (lc) [...lc.children].forEach((b, i) => b.classList.toggle('on', [0, 1000, 3000, 10000][i] === (S.len >= MINLEN ? S.len : 0)));
  const e = $('#lenNote'); if (e) e.textContent = (S.len >= MINLEN ? `${S.len}m` : '기본 약 270~360m') + ' · 예상 ' + estTime(S.len >= MINLEN ? S.len : 315); }
$('#lenIn').oninput = (e) => { const v = Math.round(+e.target.value); S.len = v >= MINLEN ? Math.min(MAXLEN, v) : 0; renderLen(); };
$('#lenIn').onchange = (e) => { const v = Math.round(+e.target.value); if (v && v < MINLEN) { e.target.value = MINLEN; S.len = MINLEN; toast(`최소 ${MINLEN}m`); } if (v > MAXLEN) { e.target.value = MAXLEN; S.len = MAXLEN; toast(`최대 ${MAXLEN}m`); } renderLen(); };
function renderMenu() {
  renderLen();
  chips($('#themeChips'), THEME_ORDER.map((k) => ({ key: k, label: `${THEMES[k].name}<small>${THEMES[k].desc}</small>` })), S.theme, (k) => { S.theme = k; store.set('mcr_theme', k); buildVisuals(); renderMenu(); });
  chips($('#countChips'), [8, 12, 16, 20].map((n) => ({ key: n, label: n + '마리' })), S.count, (k) => { S.count = +k; store.set('mcr_count', k); renderMenu(); });
  chips($('#brkChips'), [{ key: 1, label: '켜기<small>부딪치면 부서져요</small>' }, { key: 0, label: '끄기' }], S.brk ? 1 : 0, (k) => { S.brk = +k === 1; store.set('mcr_brk', S.brk ? '1' : '0'); renderMenu(); });
  chips($('#qualChips'), QKEYS.map((k) => ({ key: k, label: QUALITY[k].name })), S.quality, (k) => setQuality(k));
}
function setQuality(k) { S.quality = k; store.set('mcr_q', k); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[k].pr)); renderer.shadowMap.enabled = QUALITY[k].shadow; setupComposer(); resize(true); if (themeGroup) buildVisuals(); renderMenu(); }
function renderBet() {
  $('#seedTag').innerHTML = `시드 ${S.seed} · ${S.len >= MINLEN ? S.len + 'm' : '기본 길이'}${S.brk ? '' : ' · 파괴 끔'}<small>눌러서 시드·길이 바꾸기</small>`;
  $('#cards').innerHTML = sim.marbles.map((m, i) => `<div class="card ${S.chosen === i ? 'on' : ''}" data-i="${i}"><div class="dot" style="--c:${hue(i)}">${i + 1}</div><span class="nm">${m.name}</span><em>x${m.odds.toFixed(1)}</em></div>`).join('');
  const sts = STAKES.filter((s) => s <= S.coins || s === -1 || s === 0);
  if (S.stake > S.coins) S.stake = 0;
  $('#stakes').innerHTML = STAKES.map((s) => { const v = s === -1 ? S.coins : s; const dis = s !== 0 && v > S.coins; return `<button class="chip ${S.stake === v && (s !== -1 || S.stake === S.coins) ? 'on' : ''}" data-s="${s}" ${dis ? 'disabled' : ''}>${s === 0 ? '응원만' : s === -1 ? '올인' : s}</button>`; }).join('');
  updateBetInfo();
}
function updateBetInfo() {
  const m = sim.marbles[S.chosen];
  $('#betInfo').textContent = `보유 ${S.coins}G · ` + (m ? (S.stake > 0 ? `우승 시 +${Math.round(S.stake * m.odds)}G` : '응원만') : '구슬을 눌러 선택');
  $('#startBtn').disabled = S.chosen < 0;
  $('#startBtn').textContent = S.chosen < 0 ? '구슬을 먼저 고르세요' : '레이스 시작';
}
$('#cards').onclick = (e) => { const c = e.target.closest('.card'); if (!c) return; S.chosen = +c.dataset.i; renderBet(); beep(520, 0.06, 'triangle'); };
$('#stakes').onclick = (e) => {
  const b = e.target.closest('.chip'); if (!b || b.disabled) return;
  const s = +b.dataset.s; S.stake = s === -1 ? S.coins : s; if (S.stake > S.coins) S.stake = 0; renderBet();
};
$('#camRow').onclick = (e) => { const b = e.target.closest('[data-cam]'); if (b) { S.cam = b.dataset.cam; markCam(); } };
function markCam() { document.querySelectorAll('#camRow .ibtn').forEach((b) => b.classList.toggle('on', b.dataset.cam === S.cam)); }
function openGuide() {
  const l = $('#gList'); if (!l.dataset.b) { l.dataset.b = 1; l.innerHTML = ZONE_INFO.map(([k, d]) => `<div class="g"><img src="${zoneIconUrl(k, S.theme, k === 'magnet' ? 1 : 1)}" alt=""><div><b>${ZONE_NAMES[k]}</b>${d}</div></div>`).join(''); }
  $('#guide').classList.remove('hidden'); store.set('mcr_guide', '1');
}
$('#guide').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.id === 'guide') $('#guide').classList.add('hidden'); });
function shareUrl() { return `${location.origin}${location.pathname}?seed=${encodeURIComponent(S.seed)}&theme=${S.theme}&n=${S.count}${S.len >= MINLEN ? "&len=" + S.len : ""}${S.brk ? '' : '&brk=0'}&go=1`; }
async function share() {
  const url = shareUrl(), text = `마블 시티 러시 시드 ${S.seed}`;
  try { if (navigator.share) { await navigator.share({ title: '마블 시티 러시', text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); } catch { prompt('링크', url); }
}
function setUrl() { try { history.replaceState(null, '', `?seed=${encodeURIComponent(S.seed)}&theme=${S.theme}&n=${S.count}${S.len >= MINLEN ? '&len=' + S.len : ''}${S.brk ? '' : '&brk=0'}`); } catch {} }

const acts = {
  analysis() { openAnalysis(); },
  snd() { toggleSound(); },
  dice() { $('#seed').value = randomSeed(); beep(700, 0.06, 'triangle'); },
  toBet() {
    const typed = normalizeSeed($('#seed').value);
    S.seed = typed || randomSeed(); $('#seed').value = S.seed;
    S.chosen = -1; S.stake = 0;
    buildWorld(); setUrl(); renderBet(); show('bet'); S.phase = 'bet'; flyT = 0; flyInit = false; beep(600, 0.08, 'triangle'); if (store.get('mcr_guide', '') !== '1') setTimeout(openGuide, 600);
  },
  guide() { openGuide(); },
  toMenu() { S.phase = 'menu'; show('menu'); renderMenu(); },
  theme() { const k = THEME_ORDER[(THEME_ORDER.indexOf(S.theme) + 1) % THEME_ORDER.length]; S.theme = k; store.set('mcr_theme', k); buildWorld(); setUrl(); toast(THEMES[k].name); },
  share,
  start() { if (S.chosen < 0) return; beginCountdown(); },
  cheer() { doCheer(); },
  quit() { S.phase = 'bet'; buildWorld(); renderBet(); show("bet"); flyT = 0; flyInit = false; $('#mark').classList.add('hidden'); },
  again() { S.phase = 'bet'; buildWorld(); renderBet(); show("bet"); flyT = 0; flyInit = false; },
  newTrack() { S.seed = randomSeed(); $('#seed').value = S.seed; S.chosen = -1; S.stake = 0; buildWorld(); setUrl(); renderBet(); show('bet'); S.phase = 'bet'; flyT = 0; },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && acts[b.dataset.act]) acts[b.dataset.act](); });
document.addEventListener('touchend', (e) => { const t = e.target; if (t && t.tagName === 'INPUT' && document.activeElement !== t) setTimeout(() => t.focus(), 0); }, { passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
$('#seed').value = S.seed;

// ---------- race flow ----------
let countT = 0, lastCount = 0, flyT = 0, raceStartTime = 0, bet = null, gateOpenT = -1;
function beginCountdown() {
  const m = sim.marbles[S.chosen];
  bet = { id: S.chosen, stake: S.stake, odds: m.odds };
  if (bet.stake > 0) { S.coins -= bet.stake; saveCoins(); }
  S.phase = 'countdown'; countT = 3.2; lastCount = 4; S.energy = 100; S.cheers = 3; S.shakeT = 0; $('.cheerTxt').textContent = '응원 3/3'; $('#cheer').classList.remove('off'); $('#cheerBar').style.transform = 'scaleX(1)'; S.cam = 'mine';
  show('hud'); markCam(); buildRankDom(); $('#count').classList.remove('hidden');
}
function startRace() { recInit(); lastLead = -1; lastFinal = false; leadT = 0; sim.openGate(); gateOpenT = 0; S.phase = 'race'; beep(990, 0.35, 'square', 0.08); $('#count').textContent = 'GO!'; setTimeout(() => $('#count').classList.add('hidden'), 700); }
function doCheer() {
  if (S.phase !== 'race' || bet == null) return;
  if (S.cheers <= 0) { toast('응원 횟수를 모두 사용했어요'); return; }
  S.cheers--; $('.cheerTxt').textContent = '응원 ' + S.cheers + '/3'; $('#cheer').classList.toggle('off', S.cheers <= 0);
  $('#cheerBar').style.transform = `scaleX(${S.cheers / 3})`;
  beep(392, 0.08, 'triangle', 0.07); setTimeout(() => beep(523, 0.08, 'triangle', 0.07), 70); setTimeout(() => beep(784, 0.16, 'triangle', 0.07), 140);
  S.shakeT = 0.3; sim.shake(0.9); // equal weak tremor for every marble + a short, small camera tremor
  beep(880 + Math.random() * 200, 0.08, 'triangle', 0.07);
  const btn = $('#cheer').getBoundingClientRect();
  for (let i = 0; i < 3; i++) {
    const e = document.createElement('div'); e.className = 'fx'; e.textContent = ['✦', '✧', '✦', '❖'][Math.floor(Math.random() * 4)];
    e.style.left = btn.left + btn.width / 2 + (Math.random() - 0.5) * 60 + 'px'; e.style.top = btn.top + 'px'; e.style.setProperty('--dx', (Math.random() - 0.5) * 80 + 'px');
    $('#fx').appendChild(e); setTimeout(() => e.remove(), 1000);
  }
}
addEventListener('keydown', (e) => { if (e.code === 'Space' && S.phase === 'race') { e.preventDefault(); doCheer(); } });

function buildRankDom() {
  $('#progDots').innerHTML = sim.marbles.map((m, i) => `<b id="pd${i}" style="--c:${hue(i)}"></b>`).join('');
}
let rankT = 0;
// reference-only live odds shown during the race (payout still uses the odds locked at betting)
function calcLiveOdds() {
  const fi = track.finishIdx, ex = sim.marbles.map((mm) => Math.exp(((mm.finishTime != null ? 1 : mm.progress / fi) * 9) + (mm.rating || 0) * 0.5)), sum = ex.reduce((a, b) => a + b, 0);
  return ex.map((e) => Math.min(99, Math.max(1.1, 0.92 * sum / e)));
}
let lastLead = -1, lastFinal = false, leadT = 0;
function commentary(r, fi) {
  const lead = r[0]; leadT += 0.2;
  if (lastLead !== -1 && lead.id !== lastLead && leadT > 2.5 && lead.finishTime == null) { leadT = 0; toast(`${lead.name} 선두 교체!`); beep(660, 0.08, 'triangle'); setTimeout(() => beep(880, 0.1, 'triangle'), 90); }
  lastLead = lead.id;
  if (!lastFinal && lead.progress > fi * 0.85 && lead.finishTime == null) { lastFinal = true; toast('결승선이 코앞이에요!'); beep(523, 0.1, 'square', 0.05); }
}
function updateRankDom() {
  const r = sim.ranking(), me = bet ? bet.id : -1;
  const liveOdds = calcLiveOdds(); commentary(r, track.finishIdx);
  const shown = r.slice(0, 5).map((m, k) => ({ m, k }));
  if (me >= 0 && !shown.find((x) => x.m.id === me)) shown.push({ m: sim.marbles[me], k: r.indexOf(sim.marbles[me]) });
  $('#rank').innerHTML = shown.map(({ m, k }) => `<div class="rk ${m.id === me ? 'me' : ''}"><span class="n">${k + 1}</span><span class="d" style="--c:${hue(m.id)}"></span>${m.name}<span class="od">x${liveOdds[m.id].toFixed(1)}</span></div>`).join('');
  sim.marbles.forEach((m, i) => { const d = document.getElementById('pd' + i); if (d) d.style.left = Math.min(100, Math.max(0, (m.progress / track.finishIdx) * 100)) + '%'; });
}
// ---------- race recorder + analysis graph ----------
const SEC = 10; let rec = null;
function recInit() { rec = { t: 0, ranks: [], times: [], secT: sim.marbles.map(() => new Array(SEC + 1).fill(null)) }; }
function recStep(dt) {
  if (!rec) return; rec.t += dt;
  const fi = track.finishIdx;
  sim.marbles.forEach((mm, i) => { const s = Math.min(SEC, Math.floor(mm.progress / fi * SEC)); for (let k = 1; k <= s; k++) if (rec.secT[i][k] == null) rec.secT[i][k] = sim.time; });
  if (rec.t > 1.0) { rec.t = 0; const r = sim.ranking(); const row = new Array(sim.marbles.length); r.forEach((mm, k) => { row[mm.id] = k + 1; }); rec.ranks.push(row); rec.times.push(sim.time); }
}
function drawAnalysis(tab) {
  const cv = $('#anCv'), dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
  const me = bet ? bet.id : -1, n = sim.marbles.length, px = 38, py = 14, pw = W - px - 10, ph = H - py - 24;
  g.font = '11px system-ui,sans-serif'; g.fillStyle = '#5a4630'; g.strokeStyle = 'rgba(90,70,48,.25)'; g.lineWidth = 1;
  const line = (arr, col, w) => { g.beginPath(); arr.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  if (tab === 'rank') {
    g.lineJoin = 'round'; const T = rec.ranks.length; if (T < 2) { g.fillText('기록이 부족해요', px, py + 20); return; }
    for (let r = 1; r <= n; r += n > 12 ? 4 : 2) { const y = py + (r - 1) / (n - 1) * ph; g.strokeStyle = 'rgba(90,70,48,.2)'; g.beginPath(); g.moveTo(px, y); g.lineTo(px + pw, y); g.stroke(); g.fillStyle = '#5a4630'; g.fillText(r + '위', 2, y + 4); }
    const order = sim.marbles.map((_, i) => i).sort((a, b) => (a === me) - (b === me));
    order.forEach((i) => line(rec.ranks.map((row, k) => [px + k / (T - 1) * pw, py + (row[i] - 1) / (n - 1) * ph]), hue(i), i === me ? 3.5 : 1.4));
    g.fillStyle = '#5a4630'; g.fillText('0s', px, H - 6); g.fillText(rec.times[T - 1].toFixed(0) + 's', px + pw - 22, H - 6);
  } else if (tab === 'speed') {
    const fi = track.finishIdx, len = track.samples[fi].s != null ? track.samples[fi].s : fi, sp = sim.marbles.map((mm, i) => { const a = []; for (let k = 1; k <= SEC; k++) { const t1 = rec.secT[i][k], t0 = k === 1 ? sim.startTime ?? 0 : rec.secT[i][k - 1]; a.push(t1 != null && t0 != null && t1 > t0 ? (fi / SEC) / (t1 - t0) : null); } return a; });
    let mx = 1; sp.forEach((a) => a.forEach((v) => { if (v) mx = Math.max(mx, v); }));
    for (let k = 0; k <= 4; k++) { const y = py + k / 4 * ph; g.strokeStyle = 'rgba(90,70,48,.2)'; g.beginPath(); g.moveTo(px, y); g.lineTo(px + pw, y); g.stroke(); g.fillStyle = '#5a4630'; g.fillText((mx * (1 - k / 4)).toFixed(0), 4, y + 4); }
    const order = sim.marbles.map((_, i) => i).sort((a, b) => (a === me) - (b === me));
    order.forEach((i) => { const pts = []; sp[i].forEach((v, k) => { if (v != null) pts.push([px + k / (SEC - 1) * pw, py + (1 - v / mx) * ph]); }); if (pts.length > 1) line(pts, hue(i), i === me ? 3.5 : 1.2); });
    g.fillStyle = '#5a4630'; for (let k = 0; k < SEC; k += 3) g.fillText((k + 1) + '구간', Math.min(px + k / (SEC - 1) * pw - 8, W - 34), H - 6); g.fillText('속도(칸/초)', px + pw - 60, py + 10);
  } else {
    const r = sim.ranking(), mx = Math.max(...sim.marbles.map((x) => x.odds));
    const rowH = Math.min(22, (H - 8) / n); g.font = '12px system-ui,sans-serif';
    r.forEach((mm, k) => { const y = 4 + k * rowH; g.fillStyle = hue(mm.id); g.fillRect(4, y + 3, 10, rowH - 6); g.fillStyle = mm.id === me ? '#a02020' : '#3a2a18'; g.fillText(`${k + 1}위 ${mm.name}`, 20, y + rowH * 0.68); const bw = (W - 200) * (mm.odds / mx); g.fillStyle = 'rgba(194,120,40,.55)'; g.fillRect(130, y + 4, Math.max(2, bw), rowH - 8); g.fillStyle = '#3a2a18'; g.fillText('x' + mm.odds.toFixed(1), 134 + bw, y + rowH * 0.68); });
    g.fillStyle = '#5a4630'; g.fillText('배당', 130, H - 4);
  }
}
let anTab = 'rank';
function openAnalysis() { $('#analysis').classList.remove('hidden'); { const me = bet ? bet.id : -1, r = sim.ranking(), mm = sim.marbles[me]; $('#anNote').textContent = anTab === 'odds' && mm ? `내 구슬 ${mm.name}: ${r.indexOf(mm) + 1}위, 배당 x${mm.odds.toFixed(1)}` + (bet.stake > 0 ? (r[0].id === me ? `, 손익 +${Math.round(bet.stake * mm.odds) - bet.stake}G` : `, 손익 -${bet.stake}G`) : '') : anTab === 'rank' ? '굵은 선이 내 구슬 (위로 갈수록 앞서요)' : anTab === 'speed' ? '굵은 선이 내 구슬, 구간별 평균 속도' : ''; }
  $('#anTabs').querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === anTab)); requestAnimationFrame(() => drawAnalysis(anTab)); }
$('#anTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { anTab = b.dataset.t; openAnalysis(); } };
$('#analysis').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.id === 'analysis') $('#analysis').classList.add('hidden'); });
function showResult() {
  S.phase = 'result';
  const r = sim.ranking(), win = r[0], me = bet.id;
  const myRank = r.findIndex((m) => m.id === me) + 1;
  let line = '';
  if (bet.stake > 0) {
    if (win.id === me) { const pay = Math.round(bet.stake * bet.odds); S.coins += pay; line = `적중! +${pay}G (베팅 ${bet.stake})`; confetti(); }
    if (win.id === me) { /* 3D burst at the finish */ }
    else line = `아쉬워요… -${bet.stake}G`;
  } else line = win.id === me ? '응원한 구슬이 우승했어요!' : `응원한 구슬은 ${myRank}위`;
  if (S.coins < 20) { S.coins += 300; line += '  (보급 +300G)'; }
  saveCoins();
  { const fp = track.samples[track.finishIdx].p; confetti3D(fp); }
  $('#rTitle').textContent = `${win.name} 우승`;
  $('#rBet').textContent = line;
  $('#board').innerHTML = r.map((m, k) => `<div class="brow ${m.id === me ? 'me' : ''}"><span class="n">${k + 1}</span><span class="d" style="--c:${hue(m.id)}"></span><span class="nm">${m.name}${m.id === me ? ' (내 구슬)' : ''}</span><span class="t">${m.finishTime != null ? m.finishTime.toFixed(2) + 's' : '미완주'}</span></div>`).join('');
  $('#analysis').classList.add('hidden'); show('result'); $('#mark').classList.add('hidden'); beep(784, 0.2, 'triangle'); setTimeout(() => beep(1046, 0.3, 'triangle'), 180);
}
function confetti() {
  for (let i = 0; i < 40; i++) {
    const e = document.createElement('div'); e.className = 'fx'; e.textContent = ['🎉', '✨', 'G', '⭐'][i % 4];
    e.style.left = Math.random() * 100 + '%'; e.style.top = 60 + Math.random() * 30 + '%'; e.style.setProperty('--dx', (Math.random() - 0.5) * 120 + 'px');
    e.style.animationDelay = Math.random() * 0.4 + 's'; $('#fx').appendChild(e); setTimeout(() => e.remove(), 1600);
  }
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let camInit = false, flyInit = false, fadeWrap = false;
function sampleAt(f) {
  const i = Math.max(0, Math.min(track.n - 2, Math.floor(f))), a = track.samples[i], b = track.samples[i + 1], t = f - i;
  return { p: a.p.map((v, k) => v + (b.p[k] - v) * t), t: a.t };
}
S.zoom = 1;
const ZMIN = 0.55, ZMAX = 2.4;
function setZoom(z) { S.zoom = Math.max(ZMIN, Math.min(ZMAX, z)); }
document.querySelector('.zoomRow').onclick = (e) => { const b = e.target.closest('[data-zoom]'); if (b) setZoom(S.zoom * (b.dataset.zoom === '1' ? 0.85 : 1.18)); };
const cvs = document.getElementById('c'), ptrs = new Map(); let pinch0 = 0, zoom0 = 1;
cvs.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(S.zoom * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
cvs.addEventListener('pointerdown', (e) => { ptrs.set(e.pointerId, e); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); zoom0 = S.zoom; } });
cvs.addEventListener('pointermove', (e) => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e); if (ptrs.size === 2 && pinch0 > 0) { const [a, b] = [...ptrs.values()]; setZoom(zoom0 * pinch0 / Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)); } });
const upP = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = 0; };
cvs.addEventListener('pointerup', upP); cvs.addEventListener('pointercancel', upP);
function followMarble(m, dt, dist, height, ahead) {
  dist *= S.zoom; height *= S.zoom;
  const t = m.body.translation(), s = track.samples[m.idx];
  tmp.set(t.x, t.y, t.z);
  const want = tmp2.set(t.x - s.t[0] * dist, t.y - s.t[1] * dist + height, t.z - s.t[2] * dist);
  const k = 1 - Math.exp(-dt * 5);
  camPos.lerp(want, camInit ? k : 1);
  const look = new THREE.Vector3(t.x + s.t[0] * ahead, t.y + s.t[1] * ahead + 0.3, t.z + s.t[2] * ahead);
  camLook.lerp(look, camInit ? 1 - Math.exp(-dt * 7) : 1);
  camInit = true;
}
let orbitA = 0;
function updateCamera(dt) {
  if (S.phase === 'result' && sim && sim.done) {
    // victory orbit around the winner (confetti is spawned at the finish line)
    const w = sim.ranking()[0], t = w.body.translation(); orbitA = (orbitA || 0) + dt * 0.45;
    tmp2.set(t.x + Math.cos(orbitA) * 9, t.y + 4.5, t.z + Math.sin(orbitA) * 9); tmp.set(t.x, t.y + 2.2, t.z);
    camPos.lerp(tmp2, 1 - Math.exp(-dt * 2.5)); camLook.lerp(tmp, 1 - Math.exp(-dt * 4)); camInit = false; flyInit = true;
  } else if (S.phase === 'menu' || S.phase === 'bet' || S.phase === 'result') {
    // slow, smoothed fly-over behind overlays (fast/unsmoothed motion looked like screen shake on phones)
    if (!fadeWrap) { flyT += dt * 3.5; const lim = track.n - 30; if (flyT > lim) { fadeWrap = true; canvas.style.transition = 'opacity .35s'; canvas.style.opacity = '0'; setTimeout(() => { flyT = 0; flyInit = false; canvas.style.opacity = '1'; fadeWrap = false; }, 420); } }
    const a = sampleAt(flyT), b = sampleAt(flyT + 14), up = 7;
    tmp2.set(a.p[0] - a.t[0] * 12, a.p[1] - a.t[1] * 12 + up, a.p[2] - a.t[2] * 12);
    tmp.set(b.p[0], b.p[1] + 1, b.p[2]);
    if (!flyInit) { camPos.copy(tmp2); camLook.copy(tmp); flyInit = true; }
    else { camPos.lerp(tmp2, 1 - Math.exp(-dt * 2.5)); camLook.lerp(tmp, 1 - Math.exp(-dt * 2)); }
    camInit = false;
  } else {
    flyInit = false;
    const r = sim.ranking(), lead = r[0], mine = sim.marbles[bet.id];
    const portrait = innerWidth / innerHeight < 0.8, k = portrait ? 1.15 : 1;
    if (S.phase === 'countdown') followMarble(mine, dt, 7 * k, 4.2, 6);
    else if (S.cam === 'mine') followMarble(mine, dt, 8.5 * k, 4.8, 7);
    else if (S.cam === 'leader') followMarble(lead, dt, 8.5 * k, 4.8, 7);
    else followMarble(lead, dt, 20 * k, 11, 4);
  }
  let spd = 0;
  if (S.phase === 'race') { const m = S.cam === 'leader' || S.cam === 'wide' ? sim.ranking()[0] : sim.marbles[bet.id]; const v = m.body.linvel(); spd = Math.hypot(v.x, v.y, v.z); }
  const baseFov = innerWidth / innerHeight < 0.8 ? 74 : 60, tf = baseFov + Math.min(14, spd * 0.55);
  camera.fov += (tf - camera.fov) * (1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix();
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (S.shakeT > 0) { S.shakeT = Math.max(0, S.shakeT - dt); const a = 0.6 * (S.shakeT / 0.3), t = performance.now() * 0.05; camera.position.x += Math.sin(t * 1.7) * a; camera.position.y += Math.sin(t * 2.3) * a; camera.position.z += Math.cos(t * 1.3) * a; }
  if (window.__dbgCam) { camera.position.set(...window.__dbgCam.p); camera.lookAt(...window.__dbgCam.l); }
  if (sun.castShadow) { sun.position.set(camLook.x + 30, camLook.y + 60, camLook.z + 20); sun.target.position.copy(camLook); }
}


// ---------- effects: marble trails + collision sparks (additive sprites, tiny cost) ----------
let fxTex; const TRAIL = 20, SPARKS = 160;
let trail, trailPos, trailCol, trailT = 0, trailBase = [], spark, sparkPos, sparkVel, sparkLife, sparkN = 0, prevSpd = [];
function fxSprite() { if (fxTex) return fxTex; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); fxTex = new THREE.CanvasTexture(c); return fxTex; }
// ---------- smashable structures: visuals and sound from sim events ----------
const obCol = new WeakMap();
function obColors(g) { let c = obCol.get(g); if (c) return c; c = []; g.traverse((o) => { if (o.isMesh && o.material && o.material.color && c.length < 4) c.push(o.material.color.clone()); }); if (!c.length) c.push(new THREE.Color(0x8a8a90)); obCol.set(g, c); return c; }
function obHurt(g, f) {
  const each = (fn) => g.traverse((o) => { if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m, i) => fn(o, m, i)); });
  if (!g.userData.own) { g.userData.own = 1; g.traverse((o) => { if (o.isMesh && o.material) { o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); } }); each((o, m) => { m.userData.c0 = m.color ? m.color.clone() : null; }); }
  each((o, m) => { if (m.userData.c0) { m.color.copy(m.userData.c0).multiplyScalar(0.5 + 0.5 * f); if (m.emissive) m.emissive.setRGB(0.55 * (1 - f), 0.12 * (1 - f), 0); } });
  g.userData.pulse = 0.22;
}
function drainBreaks(dt) {
  if (!brkFx) return;
  const ev = sim.events; if (ev && ev.length) {
    const cp = camera.position;
    for (const e of ev.splice(0)) {
      const g = obViews[e.k], dx = e.pos[0] - cp.x, dy = e.pos[1] - cp.y, dz = e.pos[2] - cp.z, d2 = dx * dx + dy * dy + dz * dz;
      if (!g || !(d2 < 170 * 170)) { if (e.t === 'break' && g) g.visible = false; continue; }
      const near = d2 < 55 * 55;
      if (e.t === 'hit') { obHurt(g, e.f); brkFx.hit(e.pos, e.dir, e.pw, obColors(g)[0], near); }
      else { window.__lastBreak = e.pos; window.__lastK = e.k; window.__lastKind = e.kind; window.__nBreak = (window.__nBreak || 0) + 1; g.visible = false; brkFx.smash(e.pos, e.dir, e.kind, obColors(g), near); if (d2 < 45 * 45) { S.shakeT = Math.max(S.shakeT, 0.22); } }
    }
  }
  for (const g of obViews) if (g && g.userData.pulse > 0) { g.userData.pulse = Math.max(0, g.userData.pulse - dt); const k = 1 + Math.sin(g.userData.pulse / 0.22 * Math.PI) * 0.14; g.scale.set(k, 1 / k * 0.5 + 0.5, k); }
  brkFx.update(dt);
}
function initFx() {
  if (trail) { scene.remove(trail, spark); trail.geometry.dispose(); spark.geometry.dispose(); }
  const n = sim.marbles.length;
  trailPos = new Float32Array(n * TRAIL * 3); trailCol = new Float32Array(n * TRAIL * 3); trailBase = sim.marbles.map((_, i) => new THREE.Color(hue(i)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(trailPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  trail = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.7, map: fxSprite(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  trail.frustumCulled = false; scene.add(trail);
  sparkPos = new Float32Array(SPARKS * 3); sparkVel = new Float32Array(SPARKS * 3); sparkLife = new Float32Array(SPARKS); sparkN = 0; prevSpd = new Array(n).fill(0);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  spark = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.45, map: fxSprite(), color: '#ffe3a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  spark.frustumCulled = false; scene.add(spark);
  for (let i = 0; i < SPARKS; i++) sparkPos[i * 3 + 1] = -9999;
  trailT = 0;
}
let conf = null;
function confetti3D(at) {
  if (conf) { scene.remove(conf.p); conf.p.geometry.dispose(); }
  const N = 260, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), cc = new THREE.Color();
  for (let i = 0; i < N; i++) { pos[i * 3] = at[0] + (Math.random() - 0.5) * 8; pos[i * 3 + 1] = at[1] + 6 + Math.random() * 3; pos[i * 3 + 2] = at[2] + (Math.random() - 0.5) * 8; vel[i * 3] = (Math.random() - 0.5) * 6; vel[i * 3 + 1] = 4 + Math.random() * 8; vel[i * 3 + 2] = (Math.random() - 0.5) * 6; cc.setHSL(Math.random(), 0.9, 0.6); col.set([cc.r, cc.g, cc.b], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, map: fxSprite(), transparent: true, depthWrite: false, sizeAttenuation: true, alphaTest: 0.05 })); p.frustumCulled = false; scene.add(p);
  conf = { p, pos, vel, t: 0 };
}
function updateConf(dt) {
  if (!conf) return; conf.t += dt; const { pos, vel } = conf;
  for (let i = 0; i < pos.length / 3; i++) { vel[i * 3 + 1] -= 9 * dt; vel[i * 3] *= 0.99; pos[i * 3] += vel[i * 3] * dt + Math.sin(conf.t * 3 + i) * 0.02; pos[i * 3 + 1] += Math.max(vel[i * 3 + 1], -3) * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; }
  conf.p.geometry.attributes.position.needsUpdate = true;
  if (conf.t > 6) { scene.remove(conf.p); conf.p.geometry.dispose(); conf = null; }
}
function updateFx(dt, racing) {
  updateConf(dt);
  if (!trail) return;
  const n = sim.marbles.length;
  if (racing) {
    trailT += dt;
    if (trailT > 0.04) {
      trailT = 0;
      for (let i = 0; i < n; i++) {
        const o = i * TRAIL * 3; trailPos.copyWithin(o + 3, o, o + (TRAIL - 1) * 3);
        const t = sim.marbles[i].body.translation(); trailPos[o] = t.x; trailPos[o + 1] = t.y + 0.1; trailPos[o + 2] = t.z;
        for (let k = 0; k < TRAIL; k++) { const f = Math.pow(1 - k / TRAIL, 2) * 0.55, c = trailBase[i], b = (o + k * 3); trailCol[b] = c.r * f; trailCol[b + 1] = c.g * f; trailCol[b + 2] = c.b * f; }
      }
      trail.geometry.attributes.position.needsUpdate = true; trail.geometry.attributes.color.needsUpdate = true;
    }
    // collision sparks: a sudden speed drop means the marble hit something
    for (let i = 0; i < n; i++) {
      const v = sim.marbles[i].body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
      if (prevSpd[i] > 5 && sp < prevSpd[i] * 0.72) {
        const t = sim.marbles[i].body.translation();
        for (let k = 0; k < 6; k++) { const j = sparkN++ % SPARKS; sparkPos[j * 3] = t.x; sparkPos[j * 3 + 1] = t.y; sparkPos[j * 3 + 2] = t.z; sparkVel[j * 3] = (Math.random() - 0.5) * 7; sparkVel[j * 3 + 1] = Math.random() * 5 + 1; sparkVel[j * 3 + 2] = (Math.random() - 0.5) * 7; sparkLife[j] = 0.45; }
      }
      prevSpd[i] = sp;
    }
  }
  for (let j = 0; j < SPARKS; j++) {
    if (sparkLife[j] > 0) { sparkLife[j] -= dt; sparkVel[j * 3 + 1] -= 14 * dt; sparkPos[j * 3] += sparkVel[j * 3] * dt; sparkPos[j * 3 + 1] += sparkVel[j * 3 + 1] * dt; sparkPos[j * 3 + 2] += sparkVel[j * 3 + 2] * dt; if (sparkLife[j] <= 0) sparkPos[j * 3 + 1] = -9999; }
  }
  spark.geometry.attributes.position.needsUpdate = true;
}

// ---------- main loop ----------
let last = performance.now(), fpsAcc = 0, fpsN = 0, lowT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!sim) return;
  // adaptive quality: drop one step when it stays under ~28 fps
  if (S.phase !== 'race' || document.hidden) { fpsAcc = 0; fpsN = 0; lowT = 0; } else { fpsAcc += dt; fpsN++; }
  if (fpsAcc > 1) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; lowT = fps < 28 ? lowT + 1 : 0; if (lowT >= 4 && S.quality !== 'low') { setQuality(S.quality === 'high' ? 'mid' : 'low'); toast('화질을 낮춰 부드럽게 맞췄어요'); lowT = 0; } }
  if (S.phase === 'countdown') {
    countT -= dt; const c = Math.ceil(countT - 0.2);
    if (c !== lastCount && c > 0 && c <= 3) { lastCount = c; $('#count').textContent = c; beep(440, 0.12); const el = $('#count'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
    if (countT <= 0.2) startRace();
  }
  sim.step(dt);
  drainBreaks(dt);
  if (S.phase === 'race') {
    recStep(dt);
    $('#timer').textContent = sim.time.toFixed(1);
    rankT += dt; if (rankT > 0.2) { rankT = 0; updateRankDom(); }
    if (sim.done) showResult();
  }
  // gate animation
  if (gateOpenT >= 0 && gateGroup) { gateOpenT += dt; const u = track.samples[track.gateIdx].u; const h = Math.min(1, gateOpenT * 3) * 4; gateGroup.position.set(track.samples[track.gateIdx].p[0] + u[0] * (0.2 + h), track.samples[track.gateIdx].p[1] + u[1] * (0.2 + h), track.samples[track.gateIdx].p[2] + u[2] * (0.2 + h)); }
  // sync meshes
  sim.marbles.forEach((m, i) => { const t = m.body.translation(), q = m.body.rotation(); marbleMeshes[i].position.set(t.x, t.y, t.z); marbleMeshes[i].quaternion.set(q.x, q.y, q.z, q.w); });
  for (const zs of zoneSpins) zs.t.rotation = (performance.now() * 0.0012 * zs.dir) % 6.2832;
  sim.spinners.forEach((sp, i) => { const v = spinnerViews[i]; if (v && !sp.dead) v.bar.rotation.y = sp.angle; });
  updateCamera(dt);
  updateFx(dt, S.phase === 'race');
  // chosen marble marker
  const mk = $('#mark');
  if (S.chosen >= 0 && (S.phase === 'bet' || S.phase === 'countdown' || S.phase === 'race')) {
    const id = bet && S.phase !== 'bet' ? bet.id : S.chosen, t = sim.marbles[id].body.translation();
    tmp.set(t.x, t.y + 1.0, t.z).project(camera);
    if (tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1) { mk.classList.remove('hidden'); mk.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px,${(-tmp.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%)`; }
    else mk.classList.add('hidden');
  } else mk.classList.add('hidden');
  if (composer) composer.render(); else renderer.render(scene, camera);
}

// ---------- boot ----------
(async function boot() {
  await RAPIER.init();
  await loadAssets();
  await loadEnv();
  if (!S.seed) S.seed = randomSeed();
  if (S.len >= MINLEN) $('#lenIn').value = S.len;
  buildWorld();
  $('#seed').value = params.get('seed') ? S.seed : '';
  $('#coinN').textContent = S.coins;
  $('#snd i').className = 'ic ' + (S.muted ? 'i-audioOff' : 'i-audioOn');
  renderMenu();
  $('#loading').remove();
  if (params.get('seed') && params.get('go')) { acts.toBet(); } else { show('menu'); }
  requestAnimationFrame(frame);
  window.__game = { camera, S, get sim() { return sim; }, get track() { return track; }, acts, startRace, ff(n) { for (let i = 0; i < n && !sim.done; i++) { sim.step(1 / 60); recStep(1 / 60); } }, openAnalysis, setTab(t) { anTab = t; } };
})();
