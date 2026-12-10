// Loads the .glb models and normalises them to game units.
// Every model has a primitive fallback, so the game still runs if a file is missing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
const loader = new GLTFLoader().setDRACOLoader(draco);

/**
 * Wrap `obj` in a group, optionally turn its long axis to Z, scale it uniformly so
 * `dim` equals `size`, and move it so it sits on y=0 centred on x/z.
 */
export function fit(obj, { dim = 'y', size = 1, alongZ = false, alongX = false } = {}) {
  let box = new THREE.Box3().setFromObject(obj);
  let s = box.getSize(new THREE.Vector3());
  if ((alongZ && s.x > s.z) || (alongX && s.z > s.x)) {
    obj.rotation.y += Math.PI / 2;
    obj.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(obj);
    s = box.getSize(new THREE.Vector3());
  }
  const k = size / (s[dim] || 1);
  obj.scale.multiplyScalar(k);
  obj.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.x -= c.x;
  obj.position.z -= c.z;
  obj.position.y -= box.min.y;
  const g = new THREE.Group();
  g.add(obj);
  g.userData.size = box.getSize(new THREE.Vector3());
  return g;
}

function prep(root, { shadows = false } = {}) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = shadows;
      o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        // many source models are exported fully metallic, which renders black without an env map
        if ('metalness' in m) m.metalness = Math.min(m.metalness, 0.3);
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      }
    }
  });
  return root;
}

async function load(url) {
  try {
    const gltf = await loader.loadAsync(url);
    return gltf;
  } catch (e) {
    console.warn('Model failed, using fallback:', url, e);
    return null;
  }
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

function fallbackTrain() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 15), mat(0x3a7bd5, { metalness: 0.2 }));
  body.position.y = 1.5;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.3, 15.05), mat(0xffd23f));
  stripe.position.y = 1.4;
  g.add(body, stripe);
  return g;
}
function fallbackBarrier() {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2, 0.35, 0.2), mat(0xff5a36));
  bar.position.y = 0.85;
  for (const x of [-0.8, 0.8]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.12), mat(0xeeeeee));
    leg.position.set(x, 0.5, 0);
    g.add(leg);
  }
  g.add(bar);
  return g;
}
function fallbackCoin() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 24), mat(0xffcc33, { metalness: 0.6, roughness: 0.3 }));
  m.rotation.x = Math.PI / 2;
  return m;
}
function fallbackTrack() {
  const g = new THREE.Group();
  for (const x of [-0.6, 0.6]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 16), mat(0x888888, { metalness: 0.5 }));
    rail.position.set(x, 0.15, 0);
    g.add(rail);
  }
  for (let z = -7.5; z <= 7.5; z += 1) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.25), mat(0x5b4030));
    tie.position.set(0, 0.05, z);
    g.add(tie);
  }
  return g;
}
function fallbackBuilding() {
  return new THREE.Mesh(new THREE.BoxGeometry(6, 12, 6), mat(0x45506a));
}
function fallbackIcon(color) {
  return new THREE.Mesh(new THREE.OctahedronGeometry(0.45), mat(color, { emissive: color, emissiveIntensity: 0.4 }));
}

/** Load every model. Returns normalised templates to clone. */
export async function loadAssets(onProgress = () => {}) {
  const names = ['runner', 'train', 'barrier', 'coin', 'track', 'heart', 'magnet', 'building1', 'building2'];
  let done = 0;
  const raw = {};
  await Promise.all(names.map(async (n) => {
    raw[n] = await load(`models/${n}.glb`);
    onProgress(++done / names.length);
  }));

  const scene = (n) => (raw[n] ? prep(raw[n].scene) : null);

  return {
    runnerGltf: raw.runner,
    train: fit(scene('train') || fallbackTrain(), { dim: 'x', size: 2.3, alongZ: true }),
    barrier: fit(scene('barrier') || fallbackBarrier(), { dim: 'x', size: 2.1, alongX: true }),
    coin: fit(scene('coin') || fallbackCoin(), { dim: 'y', size: 0.7 }),
    track: fit(scene('track') || fallbackTrack(), { dim: 'x', size: 2.5, alongZ: true }),
    heart: fit(scene('heart') || fallbackIcon(0xff3b6b), { dim: 'y', size: 0.9 }),
    magnet: fit(scene('magnet') || fallbackIcon(0x4fc3ff), { dim: 'x', size: 0.9 }),
    buildings: [
      fit(scene('building1') || fallbackBuilding(), { dim: 'y', size: 11 }),
      fit(scene('building2') || fallbackBuilding(), { dim: 'y', size: 18 }),
    ],
  };
}
