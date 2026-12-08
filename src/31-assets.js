// Loads catalog models (all CC0: Kenney Nature Kit, Kenney Castle Kit) and turns them into instanced props.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';

const base = import.meta.env.BASE_URL;
export const PROPS = {}; if (typeof window !== "undefined") window.__PROPS = PROPS;
const NATURE = ['tree_oak', 'tree_oak_dark', 'tree_detailed_dark', 'tree_pineRoundA', 'tree_pineRoundC', 'tree_pineTallA', 'tree_fat', 'tree_cone_dark', 'mushroom_red', 'mushroom_redGroup', 'mushroom_redTall', 'mushroom_tanGroup', 'rock_largeA', 'rock_largeB', 'rock_largeC', 'rock_tallA', 'rock_tallB', 'rock_tallC', 'rock_tallD', 'stone_tallA', 'stone_tallB', 'stone_largeA', 'statue_obelisk', 'statue_column', 'statue_ring', 'log_large', 'log', 'plant_bushLarge', 'plant_bush', 'flower_purpleA', 'flower_redA', 'cliff_rock'];
const CASTLE = ['towerSquareBase', 'towerSquareMid', 'towerSquareMidWindows', 'towerSquareTopRoofHigh', 'towerSquareTopRoof', 'towerSquareArch', 'wall', 'wallCorner', 'wallPillar', 'flagBlue', 'flagBlueWide', 'flagBannerLong', 'bridge', 'siegeCatapult', 'siegeTrebuchet'];

export async function loadAssets(onProgress) {
  const gl = new GLTFLoader();
  const jobs = [];
  for (const n of NATURE) jobs.push(gl.loadAsync(`${base}models/nature/${n}.glb`).then((g) => { PROPS[n] = g.scene; }).catch(() => {}));
  for (const n of CASTLE) {
    jobs.push((async () => {
      try {
        const mtl = await new MTLLoader().setPath(`${base}models/castle/`).loadAsync(n + '.mtl'); mtl.preload();
        PROPS[n] = await new OBJLoader().setMaterials(mtl).setPath(`${base}models/castle/`).loadAsync(n + '.obj');
      } catch {}
    })());
  }
  let done = 0; jobs.forEach((j) => j.then(() => onProgress && onProgress(++done / jobs.length)));
  await Promise.all(jobs);
  for (const k of Object.keys(PROPS)) {
    PROPS[k].updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(PROPS[k]); PROPS[k].userData.box = b; PROPS[k].userData.h = b.max.y - b.min.y;
    PROPS[k].traverse((o) => { if (o.isMesh && o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m.shininess !== undefined) { /* OBJ phong -> keep */ } }); } });
  }
}

// One InstancedMesh per sub-mesh of the prop. fn(s, d) positions the dummy and may return a tint colour.
export function instProp(name, list, fn, { castShadow = false } = {}) {
  const proto = PROPS[name], g = new THREE.Group();
  if (!proto || !list.length) return g;
  const root = new THREE.Matrix4(), d = new THREE.Object3D(), m = new THREE.Matrix4();
  const placements = list.map((s) => { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); const col = fn(s, d); d.updateMatrix(); return { mat: d.matrix.clone(), col }; });
  proto.traverse((o) => {
    if (!o.isMesh) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const im = new THREE.InstancedMesh(o.geometry, mat, list.length);
    placements.forEach((p, i) => { m.multiplyMatrices(p.mat, o.matrixWorld); im.setMatrixAt(i, m); if (p.col) im.setColorAt(i, new THREE.Color(p.col)); });
    im.castShadow = castShadow; im.frustumCulled = false; g.add(im);
  });
  return g;
}
// stack castle tower pieces (base, mids, roof) at a spot; scale s
export function tower(spot, gy, s, levels, roof = 'towerSquareTopRoofHigh') {
  const parts = ['towerSquareBase'], out = [];
  for (let i = 0; i < levels; i++) parts.push(i % 2 ? 'towerSquareMidWindows' : 'towerSquareMid');
  parts.push(roof);
  let y = gy;
  const g = new THREE.Group();
  for (const p of parts) {
    const proto = PROPS[p]; if (!proto) continue;
    const c = proto.clone(true); const b = proto.userData.box;
    c.position.set(spot.x, y - b.min.y * s, spot.z); c.scale.setScalar(s); g.add(c); y += proto.userData.h * s;
  }
  return g;
}
