// Visual and sound effects for smashed structures. Purely cosmetic: physics never reads anything from here.
// Assets: fire/smoke puffs from "Explosion particles sprite atlas" (CC0, Kenney art via TheJosh);
// sounds from "75 CC0 breaking / falling / hit sfx" (frances, CC0) and "Chunky Explosion" (looneybits, CC0).
import * as THREE from 'three';

const NDEB = 260, NPUFF = 56;
const GRAV = -30;

export function createBreakFx(scene, BASE, isMuted) {
  const group = new THREE.Group(); scene.add(group);
  // ---- debris (instanced chunks)
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 });
  const deb = new THREE.InstancedMesh(geo, mat, NDEB); deb.frustumCulled = false; deb.castShadow = true;
  const dp = Array.from({ length: NDEB }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < NDEB; i++) { deb.setMatrixAt(i, zero); deb.setColorAt(i, new THREE.Color(0x888888)); }
  group.add(deb);
  let di = 0;
  // ---- puffs (sprites using the atlas)
  const tex = new THREE.TextureLoader().load(BASE + 'fx/explosion_atlas.png'); tex.colorSpace = THREE.SRGBColorSpace;
  const puffs = [];
  for (let i = 0; i < NPUFF; i++) {
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(1 / 3, 1 / 3);
    const sm = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(sm); sp.visible = false; group.add(sp);
    puffs.push({ sp, sm, t, life: 0, max: 1, v: new THREE.Vector3(), s0: 1, s1: 2, a: 1, smoke: false });
  }
  let pi = 0;
  const colorTmp = new THREE.Color();
  function puff(pos, vel, s0, s1, life, smoke, alpha = 1) {
    const p = puffs[pi++ % NPUFF], c = Math.floor(Math.random() * 9);
    p.t.offset.set((c % 3) / 3, (2 - Math.floor(c / 3)) / 3);
    p.sm.blending = smoke ? THREE.NormalBlending : THREE.AdditiveBlending;
    p.sm.color.set(smoke ? 0x3a3835 : 0xffffff); p.sm.rotation = Math.random() * 6.28;
    p.sp.position.copy(pos); p.sp.visible = true; p.v.copy(vel); p.s0 = s0; p.s1 = s1; p.life = p.max = life; p.smoke = smoke; p.a = alpha;
  }
  function chunk(pos, vel, color, size, life) {
    const d = dp[di++ % NDEB]; d.p.copy(pos); d.v.copy(vel); d.life = d.max = life;
    d.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); d.w.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
    const k = size * (0.5 + Math.random() * 0.9); d.s.set(k * (0.6 + Math.random() * 0.8), k * (0.5 + Math.random() * 0.7), k * (0.6 + Math.random() * 0.8));
    deb.setColorAt(di - 1 >= 0 ? (di - 1) % NDEB : 0, colorTmp.copy(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.16));
    deb.instanceColor.needsUpdate = true;
  }
  // ---- sound
  const SND = {}, files = { rock1: 'bfh1_rock_breaking_01.ogg', rock2: 'bfh1_rock_breaking_02.ogg', rock3: 'bfh1_rock_breaking_03.ogg', wood: 'bfh1_wood_breaking_01.ogg', metal1: 'bfh1_metal_hit_01.ogg', metal2: 'bfh1_metal_hit_02.ogg', rockhit: 'bfh1_rock_hit_01.ogg', boom: 'chunky-explosion.mp3' };
  for (const [k, f] of Object.entries(files)) { const a = new Audio(BASE + 'audio/' + f); a.preload = 'auto'; SND[k] = a; }
  let lastHit = 0, lastBrk = 0;
  function play(k, vol, rate) { if (isMuted()) return; const a = SND[k].cloneNode(); a.volume = Math.min(1, vol); a.playbackRate = rate; a.play().catch(() => {}); }

  const _v = new THREE.Vector3(), _p = new THREE.Vector3();
  const api = {
    group,
    // minor hit: chips + spark puff + tick
    hit(pos, dir, pw, color, near) {
      _p.set(pos[0], pos[1], pos[2]);
      const n = 4 + Math.round(pw * 2);
      for (let i = 0; i < n; i++) chunk(_p, _v.set(dir[0] * 6 + (Math.random() - 0.5) * 7, 3 + Math.random() * 6, dir[2] * 6 + (Math.random() - 0.5) * 7), color, 0.14, 0.8 + Math.random() * 0.5);
      puff(_p, _v.set(0, 1, 0), 0.6, 1.8 + pw * 0.4, 0.28, false, 0.9);
      const now = performance.now(); if (near && now - lastHit > 90) { lastHit = now; play(Math.random() < 0.5 ? 'metal1' : 'rockhit', 0.35 + pw * 0.1, 0.9 + Math.random() * 0.3); }
    },
    // smash: lots of shards, fireball, smoke, boom
    smash(pos, dir, kind, colors, near) {
      _p.set(pos[0], pos[1], pos[2]);
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * 6.283, sp = 5 + Math.random() * 11;
        chunk(_p, _v.set(Math.cos(a) * sp + dir[0] * 4, 5 + Math.random() * 12, Math.sin(a) * sp + dir[2] * 4), colors[i % colors.length], 0.22 + Math.random() * 0.22, 1.4 + Math.random() * 1.1);
      }
      for (let i = 0; i < 6; i++) puff(_p, _v.set((Math.random() - 0.5) * 5, 1 + Math.random() * 4, (Math.random() - 0.5) * 5), 1.6, 5.2 + Math.random() * 2.2, 0.55 + Math.random() * 0.25, false, 1);
      for (let i = 0; i < 9; i++) puff(_p, _v.set((Math.random() - 0.5) * 6, 2 + Math.random() * 5, (Math.random() - 0.5) * 6), 1.4, 4.5 + Math.random() * 2.5, 1.0 + Math.random() * 0.6, true, 0.55);
      const now = performance.now();
      if (near && now - lastBrk > 120) { lastBrk = now; const k = kind === 'post' ? 'rock' + (1 + Math.floor(Math.random() * 3)) : kind === 'spinner' ? 'wood' : 'rock' + (1 + Math.floor(Math.random() * 3)); play(k, 0.9, 0.92 + Math.random() * 0.2); play('boom', 0.5, 0.95 + Math.random() * 0.2); }
    },
    update(dt) {
      for (let i = 0; i < NDEB; i++) {
        const d = dp[i]; if (d.life <= 0) continue;
        d.life -= dt; if (d.life <= 0) { deb.setMatrixAt(i, zero); continue; }
        d.v.y += GRAV * dt; d.p.addScaledVector(d.v, dt); d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
        const f = Math.min(1, d.life / (d.max * 0.3)); q.setFromEuler(d.r); one.copy(d.s).multiplyScalar(f);
        m4.compose(d.p, q, one); deb.setMatrixAt(i, m4);
      }
      deb.instanceMatrix.needsUpdate = true;
      for (const p of puffs) {
        if (p.life <= 0) continue;
        p.life -= dt; if (p.life <= 0) { p.sp.visible = false; p.sm.opacity = 0; continue; }
        const u = 1 - p.life / p.max, s = p.s0 + (p.s1 - p.s0) * Math.sqrt(u);
        p.sp.scale.set(s, s, 1); p.sp.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.max(0, 1 - dt * 2.2));
        p.sm.opacity = p.a * (p.smoke ? Math.min(1, u * 6) * (1 - u) : (1 - u) * (1 - u));
      }
    },
    clear() { for (const d of dp) d.life = 0; for (let i = 0; i < NDEB; i++) deb.setMatrixAt(i, zero); deb.instanceMatrix.needsUpdate = true; for (const p of puffs) { p.life = 0; p.sp.visible = false; } },
  };
  return api;
}
