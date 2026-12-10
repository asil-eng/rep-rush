// The player character. Animated in code (the model has no animation clips):
// each joint swings around the character's side axis, so the same pose code
// drives the rigged model and the primitive fallback.
import * as THREE from 'three';
import { fit } from './assets.js';

const HEIGHT = 1.8;

/** A joint that swings forward/back. set(a): positive a moves the far end of a downward limb forward. */
class SkinnedJoint {
  constructor(bone, sideAxisRoot) {
    this.bone = bone;
    this.q0 = bone.quaternion.clone();
    const parentQ = new THREE.Quaternion();
    bone.parent.getWorldQuaternion(parentQ);
    this.axis = sideAxisRoot.clone().applyQuaternion(parentQ.invert()).normalize();
    this.tmp = new THREE.Quaternion();
  }
  set(a) {
    this.tmp.setFromAxisAngle(this.axis, -a);
    this.bone.quaternion.copy(this.tmp).multiply(this.q0);
  }
}

class PivotJoint {
  constructor(pivot) { this.pivot = pivot; }
  set(a) { this.pivot.rotation.x = a; }
}

function buildRigged(gltf) {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const bones = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
  });
  const need = ['CC_Base_L_Thigh', 'CC_Base_L_Calf', 'CC_Base_R_Thigh', 'CC_Base_R_Calf',
    'CC_Base_L_Upperarm', 'CC_Base_L_Forearm', 'CC_Base_R_Upperarm', 'CC_Base_R_Forearm',
    'CC_Base_Spine01', 'CC_Base_L_Foot', 'CC_Base_L_ToeBase'];
  if (!need.every((n) => bones[n])) return null;

  const wp = (b) => b.getWorldPosition(new THREE.Vector3());
  const up = new THREE.Vector3(0, 1, 0);

  // which way does the model face? (heel -> toe)
  const fwd = wp(bones.CC_Base_L_ToeBase).sub(wp(bones.CC_Base_L_Foot));
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-10) fwd.set(0, 0, 1);
  fwd.normalize();
  const side = new THREE.Vector3().crossVectors(up, fwd).normalize();

  // bring T/A-pose arms down by the body
  for (const s of ['L', 'R']) {
    const upper = bones[`CC_Base_${s}_Upperarm`];
    const hand = bones[`CC_Base_${s}_Hand`] || bones[`CC_Base_${s}_Forearm`];
    const dir = wp(hand).sub(wp(upper)).normalize();
    const out = dir.clone(); out.y = 0; out.normalize();
    const target = new THREE.Vector3(0, -1, 0).addScaledVector(out, 0.18).normalize();
    const qWorld = new THREE.Quaternion().setFromUnitVectors(dir, target);
    const wb = upper.getWorldQuaternion(new THREE.Quaternion());
    const wpq = upper.parent.getWorldQuaternion(new THREE.Quaternion());
    upper.quaternion.copy(wpq.invert().multiply(qWorld.multiply(wb)));
    model.updateMatrixWorld(true);
  }

  const j = (n) => new SkinnedJoint(bones[n], side);
  const joints = {
    lThigh: j('CC_Base_L_Thigh'), rThigh: j('CC_Base_R_Thigh'),
    lCalf: j('CC_Base_L_Calf'), rCalf: j('CC_Base_R_Calf'),
    lUpper: j('CC_Base_L_Upperarm'), rUpper: j('CC_Base_R_Upperarm'),
    lFore: j('CC_Base_L_Forearm'), rFore: j('CC_Base_R_Forearm'),
    spine: j('CC_Base_Spine01'),
  };

  const thighLen = wp(bones.CC_Base_L_Calf).distanceTo(wp(bones.CC_Base_L_Thigh));
  const calfLen = wp(bones.CC_Base_L_Foot).distanceTo(wp(bones.CC_Base_L_Calf));

  // face away from the camera (-Z)
  const yaw = Math.atan2(fwd.x, fwd.z);
  model.rotation.y = Math.PI - yaw;
  const origH = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y || HEIGHT;
  const k = HEIGHT / origH; // limb lengths above are in the unscaled model space
  const wrapped = fit(model, { dim: 'y', size: HEIGHT });
  return { root: wrapped, joints, thigh: thighLen, calf: calfLen, k };
}

function buildPrimitive() {
  // simple original "trainer bot": capsule body, pivoted limbs
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.5 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xc6ff3d, roughness: 0.4, emissive: 0x1a2a00 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x38e1ff, emissive: 0x0b6a80, roughness: 0.2 });

  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 6, 12), accent);
  torso.position.y = 0.33; spine.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), skin);
  head.position.y = 0.78; spine.add(head);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.05), visor);
  eye.position.set(0, 0.8, -0.17); spine.add(eye);

  const limb = (parent, x, y, len, r, m) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); parent.add(p);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len - 2 * r, 4, 10), m);
    mesh.position.y = -len / 2; p.add(mesh);
    const end = new THREE.Group(); end.position.y = -len; p.add(end);
    return [p, end];
  };
  const [lT, lK] = limb(hips, -0.13, 0, 0.47, 0.09, skin);
  const [lC] = limb(lK, 0, 0, 0.47, 0.08, skin);
  const [rT, rK] = limb(hips, 0.13, 0, 0.47, 0.09, skin);
  const [rC] = limb(rK, 0, 0, 0.47, 0.08, skin);
  const [lU, lE] = limb(spine, -0.32, 0.58, 0.32, 0.065, accent);
  const [lF] = limb(lE, 0, 0, 0.3, 0.06, skin);
  const [rU, rE] = limb(spine, 0.32, 0.58, 0.32, 0.065, accent);
  const [rF] = limb(rE, 0, 0, 0.3, 0.06, skin);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const J = (p) => new PivotJoint(p);
  return {
    root,
    joints: { lThigh: J(lT), rThigh: J(rT), lCalf: J(lC), rCalf: J(rC), lUpper: J(lU), rUpper: J(rU), lFore: J(lF), rFore: J(rF), spine: J(spine) },
    thigh: 0.47, calf: 0.47, k: 1,
  };
}

export class Runner {
  constructor(gltf) {
    let rig = null;
    if (gltf) {
      try { rig = buildRigged(gltf); } catch (e) { console.warn('Rig setup failed, using fallback character', e); }
    }
    this.rig = rig || buildPrimitive();
    this.object = new THREE.Group();
    this.object.add(this.rig.root);
    this.phase = 0;
    this.squatBlend = 0;
    this.airBlend = 0;
    this.stumble = 0;
    this.punchT = { L: 0, R: 0 };
    this.reachBlend = 0;
    this.bendBlend = 0;
    this.slamT = 0;
  }

  punch(side) { this.punchT[side] = 0.28; }
  slam() { this.slamT = 0.4; }

  /** state: { dt, speed, airborne, y, squatting, sprint, lean } */
  update(s) {
    const J = this.rig.joints;
    this.phase += s.dt * (6 + s.speed * 0.32) * (s.sprint ? 1.35 : 1);
    const p = this.phase;
    const ease = (cur, target, rate) => cur + (target - cur) * Math.min(1, s.dt * rate);
    this.squatBlend = ease(this.squatBlend, s.squatting ? 1 : 0, 14);
    this.airBlend = ease(this.airBlend, s.airborne ? 1 : 0, 16);
    this.stumble = Math.max(0, this.stumble - s.dt);
    for (const side of ['L', 'R']) this.punchT[side] = Math.max(0, this.punchT[side] - s.dt);
    this.slamT = Math.max(0, this.slamT - s.dt);
    this.reachBlend = ease(this.reachBlend, s.reach ? 1 : 0, 12);
    this.bendBlend = ease(this.bendBlend, s.bend || 0, 10);

    const sin = Math.sin(p);
    // run cycle
    const run = {
      lThigh: 0.75 * sin, rThigh: -0.75 * sin,
      lCalf: -(0.25 + 1.0 * Math.max(0, -Math.sin(p - 0.5))),
      rCalf: -(0.25 + 1.0 * Math.max(0, Math.sin(p - 0.5))),
      lUpper: -0.6 * sin, rUpper: 0.6 * sin,
      lFore: 1.3, rFore: 1.3, spine: -0.18,
    };
    const jump = { lThigh: 1.0, rThigh: 0.5, lCalf: -1.5, rCalf: -0.9, lUpper: 1.6, rUpper: 1.4, lFore: 0.5, rFore: 0.5, spine: -0.1 };
    const squat = { lThigh: 1.35, rThigh: 1.35, lCalf: -2.0, rCalf: -2.0, lUpper: 1.3, rUpper: 1.3, lFore: 0.3, rFore: 0.3, spine: -0.45 };

    const out = {};
    for (const k of Object.keys(run)) {
      let v = run[k];
      v += (jump[k] - v) * this.airBlend;
      v += (squat[k] - v) * this.squatBlend * (1 - this.airBlend);
      if (this.stumble > 0) v += Math.sin(this.stumble * 30 + k.length) * 0.5 * (k.includes('Upper') ? 1 : 0.2);
      // arms: overhead reach, then punches on top
      if (k === 'lUpper' || k === 'rUpper') v += (2.8 - v) * this.reachBlend;
      if (k === 'lFore' || k === 'rFore') v += (0.15 - v) * this.reachBlend;
      const side = k[0] === 'l' ? 'L' : 'R';
      const pb = Math.sin(Math.min(1, this.punchT[side] / 0.28) * Math.PI); // out and back
      if (k === 'lUpper' || k === 'rUpper') v += (1.5 - v) * pb;
      // slam: arms snap from overhead down to the front
      if (this.slamT > 0 && (k === 'lUpper' || k === 'rUpper' || k === 'lFore' || k === 'rFore')) {
        const t = 1 - this.slamT / 0.4;
        const up = k.endsWith('Upper') ? 2.9 : 0.1, down = k.endsWith('Upper') ? 0.5 : 0.2;
        v = t < 0.25 ? up : up + (down - up) * Math.min(1, (t - 0.25) / 0.2);
      }
      if (k === 'spine' && this.slamT > 0) v -= 0.4 * Math.sin((1 - this.slamT / 0.4) * Math.PI);
      if (k === 'lFore' || k === 'rFore') v += (0.05 - v) * pb;
      out[k] = v;
      J[k].set(v);
    }

    // keep the supporting foot on the ground: lower the body by how much the legs are folded
    const { thigh, calf } = this.rig;
    const legH = (t, c) => thigh * Math.cos(t) + calf * Math.cos(t + c);
    const full = thigh + calf;
    const drop = full - Math.max(legH(out.lThigh, out.lCalf), legH(out.rThigh, out.rCalf));
    this.rig.root.position.y = s.y - drop * (1 - this.airBlend) * this.rig.k;
    this.object.rotation.z = -s.lean * 0.25 - this.bendBlend * 0.42;
  }

  hit() { this.stumble = 0.6; }
}
