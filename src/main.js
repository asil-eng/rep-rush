// Rep Rush: an endless runner you control with your body.
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { Runner } from './runner.js';
import { MotionEngine, TUNING } from './pose.js';
import { Workout, MODES, modeOpt } from './fitness.js';
import { Sound } from './audio.js';

const sound = new Sound();

const LANE_W = 2.6;
const SPAWN_Z = -140;
const DESPAWN_Z = 25;
const JUMP_V = 9.2, GRAVITY = 26;
const AIR_TIME = (2 * JUMP_V) / GRAVITY;
const CUE_LAG = 0.15; // camera + detection delay, in seconds
const cueMat = new THREE.MeshBasicMaterial({ color: 0xc6ff3d, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
const cueGeo = new THREE.PlaneGeometry(2.3, 0.35);
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------------------------------------------------------------- renderer & scene
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const HORIZON = 0xf6a37a;
scene.background = (() => {
  const c = document.createElement('canvas'); c.width = 2; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#1b1f4b'); grd.addColorStop(0.55, '#6b4c8a'); grd.addColorStop(1, '#f6a37a');
  g.fillStyle = grd; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
scene.fog = new THREE.Fog(HORIZON, 45, 150);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
camera.position.set(0, 3.8, 7);

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a3550, 1.3));
const sun = new THREE.DirectionalLight(0xffe2c0, 2.4);
sun.position.set(-6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
scene.add(sun, sun.target);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- static ground
const groundMat = new THREE.MeshStandardMaterial({ color: 0x3a3442, roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 400), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.z = -150; ground.receiveShadow = true;
scene.add(ground);
const bed = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 3 + 1, 400), new THREE.MeshStandardMaterial({ color: 0x5c5250, roughness: 1 }));
bed.rotation.x = -Math.PI / 2; bed.position.set(0, 0.01, -150); bed.receiveShadow = true;
scene.add(bed);
for (const s of [-1, 1]) {
  const walk = new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 400), new THREE.MeshStandardMaterial({ color: 0x8d8a99, roughness: 0.9 }));
  walk.position.set(s * (LANE_W * 1.5 + 2), 0.15, -150);
  walk.receiveShadow = true;
  scene.add(walk);
}

// ---------------------------------------------------------------- labels (coach cues above obstacles)
const labelCache = {};
function label(text, color) {
  if (!labelCache[text]) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 80;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,12,24,.75)'; g.beginPath(); g.roundRect(4, 4, 248, 72, 36); g.fill();
    g.font = '800 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.fillText(text, 128, 42);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    labelCache[text] = new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false });
  }
  const s = new THREE.Sprite(labelCache[text]);
  s.scale.set(1.9, 0.6, 1);
  return s;
}

// ---------------------------------------------------------------- game state
let A = null;           // loaded assets
let runner = null;
let engine = null;      // MotionEngine (camera mode)
let workout = null;
let mode = 'cardio', minutes = 3, control = 'camera';
let state = 'loading';  // loading | menu | calibrate | countdown | play | paused | summary
let countdown = 0;

const world = new THREE.Group();
scene.add(world);
const tiles = [], buildings = [], objects = [];

const P = {}; // player
function resetPlayer() {
  Object.assign(P, {
    lane: 0, x: 0, y: 0, vy: 0, airborne: false, squatting: false, keySquat: 0,
    shield: 0, sprint: 0, magnet: 0, double: 0, stumble: 0, jackCharge: 0,
    speed: 0, distance: 0, coins: 0, points: 0, streak: 0, bestStreak: 0, cleared: 0, hits: 0,
    kneeKeys: 0, sinceDrop: 0,
    reaching: false, keyReach: 0, bend: 0, keyBend: 0, keyBendDir: 0, punchSide: 'L', slamCombo: 0,
  });
}
resetPlayer();

let distToRow = 40;
let lastPattern = '', samePattern = 0;
let shake = 0;

// ---------------------------------------------------------------- world building
function buildWorld() {
  // rails: tiles per lane, recycled as they pass the camera
  const L = A.track.userData.size.z;
  const n = Math.ceil((DESPAWN_Z - SPAWN_Z + 30) / L) + 1;
  for (const lane of [-1, 0, 1]) {
    for (let i = 0; i < n; i++) {
      const t = A.track.clone();
      t.position.set(lane * LANE_W, 0.02, DESPAWN_Z - i * L);
      t.userData.len = L; t.userData.count = n;
      world.add(t); tiles.push(t);
    }
  }
  // buildings on both sides
  for (const side of [-1, 1]) {
    let z = DESPAWN_Z;
    while (z > SPAWN_Z - 40) {
      const tpl = pick(A.buildings);
      const b = tpl.clone();
      const sz = tpl.userData.size;
      const k = rand(0.8, 1.25);
      b.scale.setScalar(k);
      b.rotation.y = pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
      const half = (Math.max(sz.x, sz.z) * k) / 2;
      b.position.set(side * (LANE_W * 1.5 + 4 + half + rand(0, 3)), 0, z - half);
      b.userData = { half, side };
      z -= half * 2 + rand(1, 5);
      world.add(b); buildings.push(b);
    }
  }
  // shield bubble
  P.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 16), new THREE.MeshBasicMaterial({ color: 0x38e1ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
  P.bubble.position.y = 1;
  P.bubble.visible = false;
}

function scrollWorld(d) {
  for (const t of tiles) {
    t.position.z += d;
    if (t.position.z - t.userData.len / 2 > DESPAWN_Z) t.position.z -= t.userData.len * t.userData.count;
  }
  for (const side of [-1, 1]) {
    const row = buildings.filter((b) => b.userData.side === side);
    for (const b of row) b.position.z += d;
    for (const b of row) {
      if (b.position.z - b.userData.half > DESPAWN_Z + 10) {
        const far = Math.min(...row.map((o) => o.position.z - o.userData.half));
        b.position.z = far - b.userData.half - rand(1, 5);
      }
    }
  }
  for (const o of objects) o.mesh.position.z += d;
}

const debris = [];
function clearObjects() {
  for (const d of debris) world.remove(d.mesh);
  debris.length = 0;
  for (const o of objects) world.remove(o.mesh);
  objects.length = 0;
}

// ---------------------------------------------------------------- spawning
function add(type, lane, mesh, extra = {}) {
  mesh.position.x = lane * LANE_W;
  if (mesh.position.z === 0) mesh.position.z = SPAWN_Z;
  world.add(mesh);
  const o = { type, lane, mesh, done: false, len: 0.6, ...extra };
  objects.push(o);
  return o;
}

function lowBarrier(lane) {
  const g = new THREE.Group();
  g.add(A.barrier.clone());
  const l = label('JUMP', '#c6ff3d'); l.position.y = 2.1; g.add(l);
  // glowing line on the ground: jump when it reaches your feet
  const cue = new THREE.Mesh(cueGeo, cueMat);
  cue.rotation.x = -Math.PI / 2;
  cue.position.y = 0.06;
  g.add(cue);
  return add('low', lane, g, { cue });
}
function highBarrier(lane) {
  const g = new THREE.Group();
  const bar = A.barrier.clone();
  bar.position.y = 1.55;
  g.add(bar);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12), poleMat);
    pole.position.set(s * 1.1, 1.15, 0);
    g.add(pole);
  }
  const l = label('SQUAT', '#38e1ff'); l.position.y = 3.0; g.add(l);
  return add('high', lane, g);
}
function train(lane) {
  const m = A.train.clone();
  const len = A.train.userData.size.z;
  m.position.z = SPAWN_Z - len / 2;
  const l = label('STEP', '#ffb03d'); l.position.set(0, A.train.userData.size.y + 0.8, len / 2 - 1); m.add(l);
  return add('train', lane, m, { len });
}
function coin(lane, z, y = 0.5) {
  const c = A.coin.clone();
  c.position.set(lane * LANE_W, y, SPAWN_Z - z);
  world.add(c);
  objects.push({ type: 'coin', lane, mesh: c, done: false, len: 0.5 });
}
function coinLine(lane, n, y = 0.5, start = 0) {
  for (let i = 0; i < n; i++) coin(lane, start + i * 2.4, y);
}
function powerup(lane) {
  const kind = Math.random() < 0.5 ? 'heart' : 'magnet';
  const m = (kind === 'heart' ? A.heart : A.magnet).clone();
  m.position.set(lane * LANE_W, 0.9, SPAWN_Z);
  world.add(m);
  objects.push({ type: kind, lane, mesh: m, done: false, len: 0.8 });
}

// crates (punch), rings (reach), hanging signs (side bend)
const crateMat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b5773e'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#8a5528';
  for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 4);
  g.strokeStyle = '#6b3f1b'; g.lineWidth = 10; g.strokeRect(5, 5, 118, 118);
  g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 120); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
})();
const crateGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
const crateHotMat = crateMat.clone();
crateHotMat.emissive = new THREE.Color(0xff5d8f);
crateHotMat.emissiveIntensity = 0.55;
/** How close (metres ahead) a crate must be to be punched: about half a second away, at least 3 m. */
const punchRange = () => Math.max(3, P.speed * 0.5);
const debrisGeo = new THREE.BoxGeometry(0.35, 0.35, 0.12);
const shardGeo = new THREE.TetrahedronGeometry(0.18);
const ringMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x7a5a00, metalness: 0.4, roughness: 0.3 });
const ringGeo = new THREE.TorusGeometry(0.42, 0.08, 10, 28);
const signMat = new THREE.MeshStandardMaterial({ color: 0x38e1ff, emissive: 0x0a3a46, roughness: 0.5 });
const gantryMat = new THREE.MeshStandardMaterial({ color: 0x4a4f63, roughness: 0.7 });

function crate(lane) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(crateGeo, crateMat);
  box.position.y = 0.75;
  box.castShadow = true;
  g.add(box);
  const l = label('PUNCH', '#ff5d8f'); l.position.y = 2.2; g.add(l);
  return add('crate', lane, g, { len: 1.5 });
}
const crystalMat = new THREE.MeshStandardMaterial({ color: 0xd46bff, emissive: 0x5a1a80, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.92 });
const crystalGeo = new THREE.OctahedronGeometry(0.55);
const crystalHotMat = crystalMat.clone();
crystalHotMat.emissive = new THREE.Color(0xff9bff);
crystalHotMat.emissiveIntensity = 0.9;
function crystal(lane, dz, withLabel) {
  const m = new THREE.Mesh(crystalGeo, crystalMat);
  m.scale.set(1, 1.4, 1);
  m.position.set(lane * LANE_W, 2.6, SPAWN_Z - dz);
  if (withLabel) { const l = label('SLAM', '#d46bff'); l.position.y = 0.8; m.add(l); }
  world.add(m);
  objects.push({ type: 'crystal', lane, mesh: m, done: false, len: 0.6 });
}
function ring(lane, dz, withLabel) {
  const m = new THREE.Mesh(ringGeo, ringMat);
  m.position.set(lane * LANE_W, 2.45, SPAWN_Z - dz);
  if (withLabel) { const l = label('REACH', '#ffd23f'); l.position.y = 0.9; m.add(l); }
  world.add(m);
  objects.push({ type: 'ring', lane, mesh: m, done: false, len: 0.3 });
}
/** Overhead gantry with a sign hanging on one side of every lane: lean the other way. */
function signGate(side) {
  const g = new THREE.Group();
  const span = LANE_W * 3 + 1.6;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.25, 0.25), gantryMat);
  beam.position.y = 3.3;
  g.add(beam);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 0.25), gantryMat);
    post.position.set(s * span / 2, 1.7, 0);
    g.add(post);
  }
  for (const lane of [-1, 0, 1]) {
    const x = lane * LANE_W + side * 0.55;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.25, 0.1), signMat);
    sign.position.set(x, 1.6, 0);
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, 0.04), gantryMat);
    chain.position.set(x, 2.75, 0);
    g.add(sign, chain);
  }
  const l = label(side > 0 ? '◀ LEAN' : 'LEAN ▶', '#38e1ff');
  l.position.y = 4.0;
  g.add(l);
  g.position.z = SPAWN_Z;
  world.add(g);
  // one logical obstacle per lane so collisions use the usual lane test
  for (const lane of [-1, 0, 1]) {
    const marker = new THREE.Object3D();
    marker.position.set(lane * LANE_W, 0, SPAWN_Z);
    world.add(marker);
    objects.push({ type: 'sign', lane, mesh: marker, need: -side, done: false, len: 0.3 });
  }
  objects.push({ type: 'deco', lane: 0, mesh: g, done: true, len: 0.3 });
}

let sincePowerup = 0;
let lastMoveNag = 0;
const mult = () => (P.double > 0 ? 2 : 1) * modeOpt(mode).scoreMult;
function spawnRow() {
  const M = modeOpt(mode);
  const progress = workout ? Math.min(1, workout.time / workout.duration) : 0;
  const gap = (27 - 8 * progress) * M.gapScale;
  const at = (o, dz) => { o.mesh.position.z = SPAWN_Z - dz; return o; }; // place further down the track

  // weighted pick, avoid the same pattern 3x in a row
  let pat;
  do {
    const total = Object.values(M.patterns).reduce((a, b) => a + b, 0);
    let r = Math.random() * total, acc = 0;
    for (const [k, w] of Object.entries(M.patterns)) { acc += w; if (r <= acc) { pat = k; break; } }
    pat ||= Object.keys(M.patterns)[0];
  } while (pat === lastPattern && samePattern >= 2 && Object.keys(M.patterns).length > 1);
  samePattern = pat === lastPattern ? samePattern + 1 : 0;
  lastPattern = pat;

  const lanes = [-1, 0, 1];
  let extra = 0;
  if (pat === 'jumpWall') {
    lanes.forEach(lowBarrier);
    const l = pick(lanes);
    for (let i = -2; i <= 2; i++) coin(l, i * 1.6 - 0.0, 1.0 + 1.2 * (1 - (i * i) / 4) + 0.4);
  } else if (pat === 'duckWall') {
    lanes.forEach(highBarrier);
    coinLine(pick(lanes), 3, 0.5, -2.4);
  } else if (pat === 'trains') {
    const n = Math.random() < 0.45 ? 2 : 1;
    const blocked = [...lanes].sort(() => Math.random() - 0.5).slice(0, n);
    blocked.forEach(train);
    const free = lanes.filter((l) => !blocked.includes(l));
    const len = A.train.userData.size.z;
    coinLine(pick(free), Math.floor(len / 2.4), 0.5);
    extra = len;
  } else if (pat === 'punchRow') {
    lanes.forEach(crate);
  } else if (pat === 'ringRow') {
    const l = pick(lanes);
    for (let i = 0; i < 5; i++) ring(l, i * 2.6, i === 0);
    coinLine(pick(lanes.filter((x) => x !== l)), 5, 0.5);
    extra = 8;
  } else if (pat === 'slamRow') {
    // three waves of crystals overhead: slam each one, 3 in a row = combo bonus
    const d = Math.max(9, P.speed * 0.9);
    for (let w = 0; w < 3; w++) lanes.forEach((l) => crystal(l, w * d, w === 0));
    extra = d * 2;
  } else if (pat === 'bendGate') {
    signGate(Math.random() < 0.5 ? -1 : 1);
  } else if (pat === 'combo') {
    // jump wall, then a squat wall right after landing
    const d = Math.max(12, P.speed * (AIR_TIME + 0.25));
    lanes.forEach(lowBarrier);
    lanes.forEach((l) => at(highBarrier(l), d));
    extra = d;
  } else if (pat === 'doubleJump') {
    // two jump walls back to back
    const d = Math.max(14, P.speed * (AIR_TIME + 0.45));
    lanes.forEach(lowBarrier);
    lanes.forEach((l) => at(lowBarrier(l), d));
    extra = d;
  } else if (pat === 'burpee') {
    // squat under, then jump straight away: a burpee. Bonus if both are cleared cleanly.
    const d = Math.max(11, P.speed * 0.85);
    const row = { left: 6, hit: false, burpee: true };
    lanes.forEach((l) => { const o = highBarrier(l); o.row = row; });
    lanes.forEach((l) => { const o = at(lowBarrier(l), d); o.row = row; });
    extra = d;
  } else { // mixed
    const t = pick(lanes);
    train(t);
    lanes.filter((l) => l !== t).forEach((l) => (M.noJump || Math.random() < 0.5 ? highBarrier(l) : lowBarrier(l)));
    extra = A.train.userData.size.z * 0.5;
  }

  sincePowerup += 1;
  if (sincePowerup > 7 && Math.random() < 0.35 * M.powerupRate) {
    sincePowerup = 0;
    // place it in the gap after this row
    const l = pick(lanes);
    const m = objects.length;
    powerup(l);
    objects[m].mesh.position.z = SPAWN_Z - (gap + extra) / 2 - 4;
  }
  return gap + extra;
}

/** Fill the visible track with rows so the action starts right after GO. */
function prefillTrack() {
  let z = -45; // front of the first row: reached ~3 s after GO
  while (z > SPAWN_Z) {
    const n = objects.length;
    const len = spawnRow();
    for (let i = n; i < objects.length; i++) objects[i].mesh.position.z += z - SPAWN_Z;
    z -= len;
  }
  distToRow = SPAWN_Z - z; // the next row spawns when that point scrolls to the spawn line
}

// ---------------------------------------------------------------- player actions
function doJump() {
  if (state !== 'play' || P.airborne) return;
  P.airborne = true;
  P.vy = JUMP_V;
  toast('Jump!', 'lime');
  sound.play('jump');
}
function setLane(l) {
  if (state !== 'play') return;
  const next = Math.max(-1, Math.min(1, l));
  if (next !== P.lane) sound.play('swish');
  P.lane = next;
}
function chargeJack() {
  if (state !== 'play') return;
  P.jackCharge = Math.min(3, P.jackCharge + 1);
  if (P.jackCharge >= 3 && P.shield <= 0) {
    P.jackCharge = 0;
    P.shield = modeOpt(mode).shieldTime;
    toast('Shield up!', 'cyan');
    sound.play('shield');
  }
}
function startSprint() {
  if (state !== 'play') return;
  P.sprint = 4;
  toast('SPRINT!', 'lime');
  sound.play('power');
}
function addRep(type, good) {
  if (state !== 'play') return;
  workout.rep(type, { good });
  const pts = (type === 'squat' && good ? 15 : 8) * mult();
  P.points += pts;
  bump(type);
  if (type === 'jack' || type === 'highKnee') sound.play('rep');
  if (type === 'squat') toast(good ? 'Perfect squat!' : 'Squat counted. Go deeper!', good ? 'lime' : 'amber');
}

function punch(side) {
  if (state !== 'play') return;
  runner.punch(side);
  sound.play('swish');
  // smash the nearest crate in your lane that is within reach
  let best = null, tooFar = false;
  for (const o of objects) {
    if (o.type !== 'crate' || o.done || Math.abs(o.mesh.position.x - P.x) > 1.3) continue;
    const z = o.mesh.position.z;
    if (z > -punchRange() && z < 1.5) { if (!best || z > best.mesh.position.z) best = o; }
    else if (z <= -punchRange() && z > -25) tooFar = true;
  }
  if (!best) { if (tooFar) toast('Too far! Wait till it glows', 'amber'); return; }
  best.done = true;
  const pos = best.mesh.position.clone();
  world.remove(best.mesh);
  objects.splice(objects.indexOf(best), 1);
  for (let i = 0; i < 8; i++) {
    const piece = new THREE.Mesh(debrisGeo, crateMat);
    piece.position.copy(pos).add(new THREE.Vector3(rand(-0.5, 0.5), rand(0.3, 1.3), rand(-0.4, 0.4)));
    world.add(piece);
    debris.push({ mesh: piece, t: 0.9, v: new THREE.Vector3(rand(-4, 4), rand(3, 7), rand(-6, -1)) });
  }
  P.points += 20 * mult();
  P.cleared++; P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
  toast('SMASH! +20', 'pink');
  sound.play('smash');
}

function slam(deep) {
  if (state !== 'play') return;
  runner.slam();
  let best = null;
  for (const o of objects) {
    if (o.type !== 'crystal' || o.done) continue;
    const z = o.mesh.position.z;
    if (Math.abs(o.mesh.position.x - P.x) < 1.3 && z > -punchRange() - 1 && z < 2 && (!best || z > best.mesh.position.z)) best = o;
  }
  if (!best) { sound.play('swish'); if (MODES[mode].practice === 'slam') toast('Slam counted! Wait till a crystal glows', 'amber'); return; }
  if (modeOpt(mode).slamSquat && control === 'camera' && !deep) { toast('Slam into a squat!', 'amber'); sound.play('tip'); return; }
  best.done = true;
  const pos = best.mesh.position.clone();
  world.remove(best.mesh);
  objects.splice(objects.indexOf(best), 1);
  for (let i = 0; i < 10; i++) {
    const piece = new THREE.Mesh(shardGeo, crystalMat);
    piece.position.copy(pos);
    world.add(piece);
    debris.push({ mesh: piece, t: 0.8, v: new THREE.Vector3(rand(-5, 5), rand(-2, 5), rand(-5, 2)) });
  }
  P.points += 30 * mult();
  P.slamCombo++;
  shake = Math.max(shake, 0.2);
  sound.play('slam');
  if (P.slamCombo >= 3) {
    P.slamCombo = 0;
    P.points += 50 * mult();
    toast('SLAM COMBO! +80', 'pink');
    sound.play('power');
  } else {
    toast('SLAM! +30', 'pink');
  }
}

function crash() {
  if (MODES[mode].practice) { toast('Missed! Wait till it glows', 'amber'); sound.play('tip'); return; }
  if (P.sprint > 0) return; // sprint smashes through
  if (P.shield > 0) { P.shield = 0; toast('Shield saved you!', 'cyan'); sound.play('shield'); return; }
  P.hits++;
  P.stumble = 1.3;
  P.streak = 0;
  P.points = Math.max(0, P.points - 40);
  shake = 0.45;
  runner.hit();
  toast('Ouch! Keep moving!', 'red');
  sound.play('crash');
  flash();
}

// ---------------------------------------------------------------- update
function update(dt, now) {
  const M = MODES[mode];
  const progress = Math.min(1, workout.time / workout.duration);
  const MO = modeOpt(mode);
  let target = M.speed * (1 + MO.speedRamp * progress);
  // Beast Mode: stop moving and you slow down
  if (MO.keepMoving && engine && control === 'camera') {
    if (engine.intensity < 0.18) {
      target *= 0.8;
      if (now - lastMoveNag > 5000) { lastMoveNag = now; toast('Keep moving!', 'amber'); }
    }
  }
  if (P.stumble > 0) target *= 0.45;
  if (P.sprint > 0) target *= 1.55;
  P.speed += (target - P.speed) * Math.min(1, dt * 3);
  sound.setDrive(P.speed / M.speed, P.sprint > 0 ? 1 : Math.min(0.6, progress));
  const d = P.speed * dt;
  P.distance += d;

  const intensity = engine && control === 'camera' ? engine.intensity : 0.45;
  workout.tick(dt, intensity);

  // timers
  for (const k of ['shield', 'sprint', 'magnet', 'double', 'stumble', 'keySquat', 'keyReach', 'keyBend']) P[k] = Math.max(0, P[k] - dt);
  const cam = engine && control === 'camera';
  P.squatting = (cam && engine.squatting) || P.keySquat > 0;
  P.reaching = (cam && engine.reaching) || P.keyReach > 0;
  P.bend = P.keyBend > 0 ? P.keyBendDir : cam ? engine.bend : 0;
  for (let i = debris.length - 1; i >= 0; i--) {
    const b = debris[i];
    b.t -= dt;
    b.v.y -= 20 * dt;
    b.mesh.position.addScaledVector(b.v, dt);
    b.mesh.rotation.x += dt * 8; b.mesh.rotation.y += dt * 6;
    if (b.t <= 0) { world.remove(b.mesh); debris.splice(i, 1); }
  }

  // vertical
  if (P.airborne) {
    P.vy -= GRAVITY * dt;
    P.y += P.vy * dt;
    if (P.y <= 0) { P.y = 0; P.vy = 0; P.airborne = false; }
  }
  // lateral
  const tx = P.lane * LANE_W;
  const prevX = P.x;
  P.x += (tx - P.x) * Math.min(1, dt * 12);

  scrollWorld(d);
  for (const b of debris) b.mesh.position.z += d;
  distToRow -= d;
  if (distToRow <= 0) distToRow += spawnRow();

  // objects
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    const m = o.mesh;
    const z = m.position.z;
    if (o.type === 'crate' && !o.done) {
      const hot = z > -punchRange() && Math.abs(m.position.x - P.x) < 1.3;
      const box = m.children[0];
      box.material = hot ? crateHotMat : crateMat;
      box.scale.setScalar(hot ? 1 + 0.05 * Math.sin(now / 60) : 1);
    }
    if (o.type === 'crystal') {
      const hot = !o.done && z > -punchRange() - 1 && Math.abs(m.position.x - P.x) < 1.3;
      m.material = hot ? crystalHotMat : crystalMat;
      m.rotation.y += dt * (hot ? 6 : 1.5);
      m.position.y = 2.6 + Math.sin(now / 300 + z) * 0.12;
      if (!o.done && z > 2) { // passed by: only a crystal in your own lane breaks the combo
        o.done = true;
        if (Math.abs(m.position.x - P.x) < 1.3) P.slamCombo = 0;
      }
    } else if (o.type === 'ring') {
      m.rotation.y += dt * 2;
      if (!o.done && Math.abs(z) < 1 && Math.abs(m.position.x - P.x) < 1.1 && (P.reaching || P.y > 0.9)) {
        o.done = true;
        world.remove(m);
        objects.splice(i, 1);
        P.points += 15 * mult();
        sound.play('coin');
        toast('Reach! +15', 'amber');
        continue;
      }
    } else if (o.type === 'coin' || o.type === 'heart' || o.type === 'magnet') {
      m.rotation.y += dt * 3;
      if (P.magnet > 0 && o.type === 'coin' && z > -30 && z < 1) {
        m.position.x += (P.x - m.position.x) * Math.min(1, dt * 8);
        m.position.y += (P.y + 1 - m.position.y) * Math.min(1, dt * 8);
      }
      const top = P.y + (P.squatting ? 1.2 : 2.0);
      if (!o.done && Math.abs(z) < 0.9 && Math.abs(m.position.x - P.x) < 1.0 && m.position.y > P.y - 0.4 && m.position.y < top) {
        o.done = true;
        world.remove(m);
        objects.splice(i, 1);
        if (o.type === 'coin') { P.coins++; P.points += 10 * mult(); sound.play('coin'); }
        else if (o.type === 'heart') { P.double = 10; toast('Cardio Heart: double points!', 'pink'); sound.play('power'); }
        else { P.magnet = 8; toast('Coin magnet!', 'cyan'); sound.play('power'); }
        continue;
      }
    } else if (!o.done) {
      if (o.cue) {
        // keep the line where a jump should start at the current speed
        o.cue.position.z = P.speed * (AIR_TIME / 2 + CUE_LAG);
        o.cue.visible = !P.airborne;
        if (!o.cued && Math.abs(m.position.x - P.x) < 1.3 && -z / Math.max(P.speed, 1) < 0.9 + AIR_TIME / 2) {
          o.cued = true;
          if (!P.airborne) toast('JUMP NOW!', 'lime');
        }
      }
      const front = z + o.len / 2, back = z - o.len / 2;
      if (back > 0.7) {
        o.done = true; P.cleared++; P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
        P.points += 5 * mult();
        if (o.row && --o.row.left === 0 && !o.row.hit) {
          P.points += 50 * mult();
          toast('Burpee! +50', 'lime');
          sound.play('power');
        }
      } else if (front > -0.35 && back < 0.35 && Math.abs(m.position.x - P.x) < 1.1) {
        const shallow = o.type === 'high' && P.squatting && modeOpt(mode).strictSquat &&
          engine && control === 'camera' && engine.squatting && engine.squatMax < 0.38;
        const hit = o.type === 'train' || o.type === 'crate' || (o.type === 'low' && P.y < 0.45) ||
          (o.type === 'high' && !P.squatting) || shallow || (o.type === 'sign' && P.bend !== o.need);
        if (hit && o.type === 'sign') toast(o.need < 0 ? 'Lean left!' : 'Lean right!', 'amber');
        if (hit) {
          if (o.row) o.row.hit = true;
          if (shallow) toast('Deeper!', 'amber');
          o.done = true;
          if (o.type === 'train') m.traverse((c) => { if (c.material) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = 0.35; } });
          crash();
        }
      }
    }
    if (z - o.len / 2 > DESPAWN_Z) { world.remove(m); objects.splice(i, 1); }
  }

  P.points += d * 0.5 * mult();
  cueMat.opacity = 0.55 + 0.35 * Math.sin(now / 90);

  // character
  runner.object.position.x = P.x;
  runner.update({ dt, speed: P.speed, airborne: P.airborne, y: P.y, squatting: P.squatting, sprint: P.sprint > 0,
    lean: (P.x - prevX) / Math.max(dt, 1e-3) / 20, reach: P.reaching, bend: P.bend });
  P.bubble.visible = P.shield > 0;
  P.bubble.position.x = P.x;
  P.bubble.position.y = P.y + 1;
  P.bubble.material.opacity = 0.16 + 0.08 * Math.sin(now / 150);

  if (workout.done) finish();
}

function updateCamera(dt) {
  const tx = (runner ? runner.object.position.x : 0) * 0.55;
  camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 5);
  camera.position.y = 3.8 + (P.y || 0) * 0.25;
  camera.position.z = 7;
  const fov = P.sprint > 0 ? 74 : 62;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
  }
  camera.lookAt(camera.position.x * 0.6, 1.3, -10);
  sun.position.set(camera.position.x - 6, 14, 8);
  sun.target.position.set(camera.position.x, 0, -2);
}

// ---------------------------------------------------------------- UI helpers
let toastTimer = 0;
function toast(text, tone = 'lime') {
  const el = $('toast');
  el.textContent = text;
  el.className = `toast show ${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), 1300);
}
function flash() {
  const el = $('flash');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
function bump(type) {
  const el = document.querySelector(`[data-rep="${type}"]`);
  if (!el) return;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  $('hud').hidden = !['play', 'paused'].includes(state);
}
function placeCam(wrapId) {
  const v = $('cam');
  if (v.parentElement.id === wrapId) return;
  $(wrapId).prepend(v); // moving a <video> pauses it, so restart playback
  v.play().catch(() => {});
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let hudT = 0;
function updateHud(dt) {
  hudT += dt;
  if (hudT < 0.1) return;
  hudT = 0;
  $('h-time').textContent = fmt(workout.remaining);
  $('h-score').textContent = Math.floor(P.points).toLocaleString();
  $('h-coins').textContent = P.coins;
  $('h-kcal').textContent = workout.kcal.toFixed(1);
  for (const [k, v] of Object.entries(workout.reps)) {
    const el = document.querySelector(`[data-rep="${k}"] b`);
    if (el) el.textContent = v;
  }
  const inten = control === 'camera' && engine ? engine.intensity : 0.45;
  $('h-intensity').style.width = `${Math.round(inten * 100)}%`;
  $('h-intensity-label').textContent = inten > 0.66 ? 'On fire' : inten > 0.33 ? 'Working' : 'Warm-up';
  $('h-shield').style.width = `${P.shield > 0 ? 100 : (P.jackCharge / 3) * 100}%`;
  $('h-shield-label').textContent = P.shield > 0 ? `Shield ${Math.ceil(P.shield)}s` : `${MODES[mode].noJump ? 'Arm raises' : 'Jacks'} ${P.jackCharge}/3`;
  const lifts = engine ? engine.lifts.length : P.kneeKeys;
  $('h-sprint').style.width = `${P.sprint > 0 ? 100 : Math.min(100, (lifts / 6) * 100)}%`;
  $('h-sprint-label').textContent = P.sprint > 0 ? 'Sprinting!' : `High knees ${lifts}/6`;
  // practice modes: live readout of why a move did or didn't count
  const tick = (v) => (v ? '✓' : '✗');
  if (MODES[mode].practice === 'slam' && engine && control === 'camera') {
    const d = engine.slamDbg;
    const hit = d && d.lastHit && performance.now() - d.lastHit < 700;
    $('punch-dbg').innerHTML = !d ? '<div>Waiting for pose…</div>' : `<div class="${hit ? 'hit' : ''}"><b>Slam</b> ${hit ? 'SLAM!' : ''}
      <span class="${d.up ? 'ok' : 'no'}">${tick(d.up)} 1. both hands above head</span>
      <span class="${d.close ? 'ok' : 'no'}">${tick(d.close)} hands together</span>
      <span class="${d.armedUp ? 'ok' : 'no'}">${tick(d.armedUp)} 2. slam within ${(TUNING.slamWindow / 1000).toFixed(1)} s</span>
      <span class="${d.peak >= TUNING.slamSpeed ? 'ok' : 'no'}">down speed ${(d.peak || 0).toFixed(1)} / ${TUNING.slamSpeed}</span>
      <span class="${d.below ? 'ok' : 'no'}">${tick(d.below)} 3. hands below chest</span>
      <small>${d.hits} counted</small></div>`;
  } else if (MODES[mode].practice === 'punch' && engine && control === 'camera') {
    const need = TUNING.punchGain;
    const row = (name, d) => {
      if (!d || !d.visible) return `<div><b>${name}</b> <span class="no">hand not visible</span></div>`;
      const hit = d.lastHit && performance.now() - d.lastHit < 600;
      return `<div class="${hit ? 'hit' : ''}"><b>${name}</b> ${hit ? 'PUNCH!' : ''}
        <span class="${d.best >= need ? 'ok' : 'no'}">power ${d.best.toFixed(2)} / ${need}</span>
        <span class="${d.ext >= TUNING.punchReach ? 'ok' : 'no'}">reach ${d.ext.toFixed(2)} / ${TUNING.punchReach}</span>
        <span class="${d.atHeight ? 'ok' : 'no'}">${tick(d.atHeight)} chest to head height</span>
        <span class="${d.armed ? 'ok' : 'no'}">${tick(d.armed)} ready (hand pulled back)</span>
        <small>${d.hits} counted</small></div>`;
    };
    $('punch-dbg').innerHTML = row('Left', engine.punchDbg[0]) + row('Right', engine.punchDbg[1]);
  }
  const fx = [];
  if (P.double > 0) fx.push(`x2 ${Math.ceil(P.double)}s`);
  if (P.magnet > 0) fx.push(`Magnet ${Math.ceil(P.magnet)}s`);
  $('h-fx').textContent = fx.join(' · ');
}

// ---------------------------------------------------------------- flow
function startWorkout() {
  const weight = Math.max(30, Math.min(200, Number($('weight').value) || 65));
  localStorage.setItem('reprush.weight', weight);
  workout = new Workout({ weightKg: weight, mode, minutes });
  resetPlayer();
  clearObjects();
  prefillTrack();
  placeCam('mini-wrap');
  $('mini-wrap').hidden = control !== 'camera';
  sincePowerup = 0;
  if (engine) { engine.armsOnly = !!MODES[mode].noJump; engine.lane = 0; }
  document.body.classList.toggle('low-impact', !!MODES[mode].noJump);
  $('punch-dbg').hidden = !(MODES[mode].practice && control === 'camera');
  state = 'countdown';
  countdown = 3.99;
  sound.unlock();
  sound.play('beep');
  show('countdown');
}

async function goCalibrate() {
  state = 'calibrate';
  show('calibrate');
  placeCam('cal-wrap');
  $('cal-status').textContent = 'Starting camera…';
  $('cal-ring').style.setProperty('--p', 0);
  if (!engine) {
    try {
      const e = new MotionEngine($('cam'));
      $('cal-status').textContent = 'Loading body tracking…';
      await e.init();
      bindEngine(e);
      engine = e;
    } catch (err) {
      console.error(err);
      $('cal-status').textContent = 'Camera or body tracking failed to start. Check camera permission, or play with the keyboard.';
      $('cal-keyboard').hidden = false;
      return;
    }
  }
  engine.base = null;
  engine.reset();
  $('cal-status').textContent = 'Step back until your whole body (head to knees) is in view, then stand still.';
}

function bindEngine(e) {
  e.on('lane', (l) => setLane(l))
    .on('jump', doJump)
    .on('rep', ({ type, good }) => addRep(type, good))
    .on('tip', (t) => { if (state === 'play') { toast(t, 'amber'); sound.play('tip'); } })
    .on('squat', (down) => { if (down && state === 'play') sound.play('squat'); })
    .on('jack', chargeJack)
    .on('sprint', startSprint)
    .on('punch', punch)
    .on('slam', ({ deep }) => slam(deep))
    .on('pause', togglePause)
    .on('lost', () => state === 'play' && toast('Step back into view', 'amber'));
}

function togglePause() {
  if (state === 'play') { state = 'paused'; show('paused'); sound.stopMusic(); }
  else if (state === 'paused') { state = 'play'; show(null); sound.startMusic(); }
}

function finish() {
  state = 'summary';
  sound.stopMusic();
  sound.play('complete');
  P.bubble.visible = false;
  const score = Math.floor(P.points);
  const { isBest, prev } = workout.saveBest(score);
  const r = workout.reps;
  $('s-score').textContent = score.toLocaleString();
  $('s-best').textContent = isBest ? (prev ? 'New personal best!' : 'First run saved as your best') : `Best: ${prev.score.toLocaleString()}`;
  $('s-kcal').textContent = Math.round(workout.kcal);
  $('s-time').textContent = fmt(workout.time);
  $('s-reps').textContent = workout.totalReps;
  $('s-squat').textContent = r.squat;
  $('s-jump').textContent = r.jump;
  $('s-side').textContent = r.sidestep;
  $('s-knee').textContent = r.highKnee;
  $('s-jack').textContent = r.jack;
  $('s-form').textContent = workout.formScore === null ? '–' : `${workout.formScore}%`;
  $('s-intensity').textContent = `${Math.round(workout.avgIntensity * 100)}%`;
  $('s-streak').textContent = P.bestStreak;
  $('s-coins').textContent = P.coins;
  $('s-hits').textContent = P.hits;
  $('s-punch').textContent = r.punch;
  $('s-reach').textContent = r.reach;
  $('s-bend').textContent = r.bend;
  $('s-slam').textContent = r.slam;
  show('summary');
}

// ---------------------------------------------------------------- input: keyboard (always available as backup)
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'm' && e.target.tagName !== 'INPUT') return toggleMute();
  if ((k === 'p' || k === 'escape') && ['play', 'paused'].includes(state)) return togglePause();
  if (state !== 'play') return;
  if (k === 'arrowleft' || k === 'a') { setLane(P.lane - 1); addRep('sidestep'); }
  else if (k === 'arrowright' || k === 'd') { setLane(P.lane + 1); addRep('sidestep'); }
  else if (k === 'arrowup' || k === 'w' || k === ' ') { if (!P.airborne) addRep('jump'); doJump(); }
  else if (k === 'arrowdown' || k === 's') { if (P.keySquat <= 0) sound.play('squat'); P.keySquat = 0.8; addRep('squat', true); }
  else if (k === 'j') { addRep('jack'); chargeJack(); }
  else if (k === 'x') { addRep('slam'); slam(true); }
  else if (k === 'f') { P.punchSide = P.punchSide === 'L' ? 'R' : 'L'; addRep('punch'); punch(P.punchSide); }
  else if (k === 'r') { if (P.keyReach <= 0) addRep('reach'); P.keyReach = 0.9; }
  else if (k === 'q' || k === 'e') { if (P.keyBend <= 0) addRep('bend'); P.keyBend = 0.9; P.keyBendDir = k === 'q' ? -1 : 1; }
  else if (k === 'h') {
    addRep('highKnee');
    P.kneeKeys++;
    if (P.kneeKeys >= 6) { P.kneeKeys = 0; startSprint(); }
  }
  e.preventDefault();
});

// ---------------------------------------------------------------- menu wiring
function selectButtons(groupId, attr, onPick) {
  const group = $(groupId);
  group.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    group.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    onPick(b.dataset[attr]);
  });
}
selectButtons('mode-pick', 'mode', (v) => { mode = v; $('beast-warn').hidden = v !== 'beast'; });
selectButtons('time-pick', 'min', (v) => (minutes = Number(v)));
selectButtons('control-pick', 'control', (v) => (control = v));
$('weight').value = localStorage.getItem('reprush.weight') || 65;

function toggleMute() {
  const m = sound.toggleMute();
  $('mute').textContent = m ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(!m));
}
$('mute').onclick = () => { sound.unlock(); toggleMute(); };
$('mute').textContent = sound.muted ? 'Sound off' : 'Sound on';
$('mute').setAttribute('aria-pressed', String(!sound.muted));
$('volume').value = sound.volume;
$('volume').oninput = (e) => { sound.unlock(); sound.setVolume(Number(e.target.value)); };
// browsers only allow audio after a user gesture
addEventListener('pointerdown', () => sound.unlock());
addEventListener('keydown', () => sound.unlock());

$('start').onclick = () => (control === 'camera' ? goCalibrate() : startWorkout());
$('cal-keyboard').onclick = () => { control = 'keyboard'; startWorkout(); };
$('cal-back').onclick = () => { state = 'menu'; show('menu'); };
$('resume').onclick = togglePause;
$('quit').onclick = () => finish();
$('again').onclick = () => (control === 'camera' && engine ? startWorkout() : control === 'camera' ? goCalibrate() : startWorkout());
$('menu-btn').onclick = () => { clearObjects(); state = 'menu'; show('menu'); };

// ---------------------------------------------------------------- main loop
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (engine && control === 'camera') {
    const fresh = engine.poll(now);
    if (fresh) {
      if (state === 'calibrate') {
        const p = engine.calibrate();
        $('cal-ring').style.setProperty('--p', p);
        $('cal-status').textContent = engine.bodyVisible()
          ? (p > 0 ? 'Hold still…' : 'Great, now stand still')
          : 'Step back until your whole body (head to knees) is in view.';
        if (p >= 1) startWorkout();
      } else if (['play', 'paused', 'countdown'].includes(state)) {
        engine.detect(now);
      }
    }
    const big = state === 'calibrate';
    const cv = big ? $('cal-skel') : $('hud-skel');
    engine.draw(cv.getContext('2d'), cv.width, cv.height);
  }

  if (!A) return;

  if (state === 'countdown') {
    const before = Math.floor(countdown);
    countdown -= dt;
    $('count').textContent = countdown > 1 ? Math.floor(countdown) : 'GO!';
    if (Math.floor(countdown) !== before) sound.play(countdown > 1 ? 'beep' : 'go');
    if (countdown <= 0.3) {
      state = 'play';
      show(null);
      sound.startMusic();
      if (engine && control === 'camera') P.lane = engine.lane; // follow where the player is standing
    }
    runner.update({ dt, speed: 0, airborne: false, y: 0, squatting: false, sprint: false, lean: 0 });
  } else if (state === 'play') {
    update(dt, now);
    updateHud(dt);
  } else if (state === 'menu' || state === 'calibrate' || state === 'summary') {
    // attract mode: jog through the empty city
    scrollWorld(7 * dt);
    runner.object.position.x += (0 - runner.object.position.x) * Math.min(1, dt * 4);
    P.x = runner.object.position.x;
    runner.update({ dt, speed: 7, airborne: false, y: 0, squatting: false, sprint: false, lean: 0 });
  }
  updateCamera(dt);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- boot
(async () => {
  show('loading');
  requestAnimationFrame(loop);
  A = await loadAssets((p) => ($('load-bar').style.width = `${Math.round(p * 100)}%`));
  buildWorld();
  runner = new Runner(A.runnerGltf);
  scene.add(runner.object, P.bubble);
  state = 'menu';
  show('menu');
})();
