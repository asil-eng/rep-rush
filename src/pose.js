// MotionEngine: webcam + MediaPipe Pose -> fitness moves.
// All thresholds are measured relative to the player's own body (torso length,
// shoulder width) recorded during calibration, so distance to the camera doesn't matter.
import { FilesetResolver, PoseLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const I = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnk: 27, rAnk: 28 };
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

export const TUNING = {
  laneEnter: 0.6,   // hip shift (in shoulder widths) to switch to a side lane
  laneExit: 0.3,    // hysteresis back to centre
  jumpRise: 0.12,   // hip rise (in torso lengths) that counts as a jump
  jumpEarlyRise: 0.06, // ...or this much rise while moving up fast (catches take-off early)
  jumpVel: 1.1,     // upward hip speed (torso lengths per second) for the early trigger
  ankleRise: 0.08,  // both ankles lifted this much (only used when ankles are in view)
  squatDrop: 0.26,  // hip drop that counts as a squat
  squatEnd: 0.13,
  shallowDrop: 0.1, // "go lower" zone starts here
  kneeLift: 0.33,   // knee rise for a high-knee
  sprintLifts: 6,   // high-knee lifts within sprintWindow to trigger a sprint
  sprintWindow: 3000,
  punchGain: 0.4,   // hand must move this far away from the shoulder (torso lengths, 3D)...
  punchWindow: 450, // ...within this many ms
  punchReach: 0.55, // and end at least this far from the shoulder
  punchCooldown: 250,
  bendEnter: 0.22,  // shoulders shifted sideways over the hips (in torso lengths)
  bendExit: 0.1,
  slamWindow: 800,  // ms from hands-overhead to hands-down for a slam
  slamSpeed: 2.0,   // peak downward hand speed (torso lengths per second) during the slam
  reachHold: 450,   // ms hands must stay up to count a reach rep (so slams don't also count as reaches)
};

const angle = (a, b, c) => {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180) / Math.PI;
};

export class MotionEngine {
  constructor(video) {
    this.video = video;
    this.handlers = {};
    this.lm = null;
    this.base = null;
    this.armsOnly = false; // low-impact: arm raises replace jumping jacks
    this.reset();
  }

  on(evt, fn) { (this.handlers[evt] ||= []).push(fn); return this; }
  emit(evt, data) { (this.handlers[evt] || []).forEach((f) => f(data)); }

  reset() {
    this.lane = 0;
    this.inAir = false;
    this.squatting = false;
    this.squatMax = 0;
    this.squatMinKnee = 180;
    this.shallowSince = 0;
    this.shallowWarned = false;
    this.kneeUp = [false, false];
    this.lifts = [];
    this.armsUp = false;
    this.reaching = false;
    this.reachPending = 0;
    this.lastHandsUp = 0;
    this.bend = 0;
    this.lastPunch = [0, 0];
    this.punchArmed = [true, true];
    this.punchHist = [[], []]; // recent [time, extension] samples per hand
    this.punchDbg = [null, null]; // live readout for Punch Practice
    this.tposeSince = 0;
    this.tposeLatched = false;
    this.intensity = 0;
    this.prev = null;
    this.hipVel = 0;
    this.lastSeen = 0;
    this.calib = [];
  }

  async init() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    this.video.srcObject = stream;
    await this.video.play();
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try {
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, opts('GPU'));
    } catch {
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, opts('CPU'));
    }
    this.lastVideoTime = -1;
  }

  /** Run detection on the newest video frame. Returns true if a new pose was read. */
  poll(now) {
    if (!this.landmarker || this.video.readyState < 2) return false;
    if (this.video.currentTime === this.lastVideoTime) return false;
    this.lastVideoTime = this.video.currentTime;
    const res = this.landmarker.detectForVideo(this.video, now);
    const raw = res.landmarks && res.landmarks[0];
    if (!raw) {
      this.lm = null;
      if (!this.lostSent && now - this.lastSeen > 1000) { this.lostSent = true; this.emit('lost'); }
      return false;
    }
    // mirror so "your right" is screen right
    this.lm = raw.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z, v: p.visibility ?? 1 }));
    this.lastSeen = now;
    this.lostSent = false;
    return true;
  }

  features() {
    const L = this.lm;
    const mid = (a, b) => ({ x: (L[a].x + L[b].x) / 2, y: (L[a].y + L[b].y) / 2 });
    const hip = mid(I.lHip, I.rHip);
    const sh = mid(I.lSh, I.rSh);
    return {
      hip, sh,
      torso: Math.max(0.05, hip.y - sh.y),
      sw: Math.max(0.03, Math.abs(L[I.lSh].x - L[I.rSh].x)),
      kneeY: (L[I.lKnee].y + L[I.rKnee].y) / 2,
      // ankles are optional: only used when both are clearly in view
      ankY: L[I.lAnk].v > 0.6 && L[I.rAnk].v > 0.6 && L[I.lAnk].y < 0.98 && L[I.rAnk].y < 0.98
        ? (L[I.lAnk].y + L[I.rAnk].y) / 2 : null,
    };
  }

  /** Whole body in view? */
  bodyVisible() {
    if (!this.lm) return false;
    const need = [I.nose, I.lSh, I.rSh, I.lHip, I.rHip, I.lKnee, I.rKnee];
    return need.every((i) => this.lm[i].v > 0.5 && this.lm[i].y > 0.01 && this.lm[i].y < 0.99);
  }

  /** Feed calibration frames; returns progress 0..1. Player must stand still, fully visible. */
  calibrate() {
    if (!this.bodyVisible()) { this.calib = []; return 0; }
    const f = this.features();
    const last = this.calib[this.calib.length - 1];
    if (last && Math.hypot(f.hip.x - last.hip.x, f.hip.y - last.hip.y) > 0.02) this.calib = [];
    this.calib.push(f);
    const need = 45;
    if (this.calib.length >= need) {
      const avg = (fn) => this.calib.reduce((s, c) => s + fn(c), 0) / this.calib.length;
      this.base = {
        hipX: avg((c) => c.hip.x), hipY: avg((c) => c.hip.y),
        torso: avg((c) => c.torso), sw: avg((c) => c.sw), kneeY: avg((c) => c.kneeY),
        ankY: this.calib.every((c) => c.ankY !== null) ? avg((c) => c.ankY) : null,
      };
      this.calib = [];
      return 1;
    }
    return this.calib.length / need;
  }

  /** Turn the current pose into game/fitness events. Call after poll() returns true. */
  detect(now) {
    if (!this.lm || !this.base) return;
    const L = this.lm, B = this.base, T = TUNING;
    const f = this.features();
    const rise = (B.hipY - f.hip.y) / B.torso;
    const dx = (f.hip.x - B.hipX) / B.sw;

    // intensity: how fast the body is moving (normalised by torso length)
    if (this.prev) {
      const dt = Math.max(1, now - this.prev.t) / 1000;
      // vertical hip speed, positive = moving up (smoothed)
      const vy = (this.prev.hipY - f.hip.y) / B.torso / dt;
      this.hipVel += (vy - this.hipVel) * 0.6;
      let v = 0;
      for (const i of [I.lWr, I.rWr, I.lKnee, I.rKnee, I.lHip]) v += Math.hypot(L[i].x - this.prev.lm[i].x, L[i].y - this.prev.lm[i].y);
      const speed = v / 5 / B.torso / dt;
      this.intensity += (Math.min(1, speed / 2.2) - this.intensity) * 0.05;
    }
    this.prev = { t: now, lm: L, hipY: f.hip.y };

    // ---- arms up / jumping jacks (checked first: they suppress jump triggers)
    const wristsUp = L[I.lWr].y < L[I.nose].y && L[I.rWr].y < L[I.nose].y && L[I.lWr].v > 0.4 && L[I.rWr].v > 0.4;
    const wristsDown = L[I.lWr].y > f.sh.y && L[I.rWr].y > f.sh.y;
    const ankV = L[I.lAnk].v > 0.4 && L[I.rAnk].v > 0.4;
    const legSpread = ankV ? Math.abs(L[I.lAnk].x - L[I.rAnk].x) : Math.abs(L[I.lKnee].x - L[I.rKnee].x) * 1.3;
    const legsWide = legSpread > 1.5 * B.sw;
    // arms up with feet wide = jumping jack; arms up with feet together = overhead reach
    this.reaching = wristsUp;
    if (!this.armsUp && wristsUp) {
      this.armsUp = true;
      if (legsWide && !this.armsOnly) {
        this.emit('jack');
        this.emit('rep', { type: 'jack' });
      } else {
        this.reachPending = now; // counted once held, see below
      }
    } else if (this.armsUp && wristsDown) {
      this.armsUp = false;
    }
    if (!wristsUp) this.reachPending = 0;
    if (this.reachPending && now - this.reachPending > T.reachHold) {
      this.reachPending = 0;
      this.emit('reach');
      this.emit('rep', { type: 'reach' });
      if (this.armsOnly) this.emit('jack'); // Low Impact: arm raises charge the shield
    }

    // ---- overhead slam: both hands together overhead, then driven down fast.
    // Uses the fastest downward speed since the hands were up (the hands slow down by the time
    // they pass the chest, so checking the speed at that instant missed real slams).
    const handsClose = Math.abs(L[I.lWr].x - L[I.rWr].x) < 1.8 * B.sw;
    const sd = this.slamDbg ||= { hits: 0, peak: 0 };
    if (wristsUp && handsClose) { this.lastHandsUp = now; this.slamPeak = 0; }
    const sinceUp = this.lastHandsUp ? now - this.lastHandsUp : Infinity;
    const below = L[I.lWr].y > f.sh.y + 0.3 * B.torso && L[I.rWr].y > f.sh.y + 0.3 * B.torso;
    if (this.prev && sinceUp < T.slamWindow) {
      const dt = Math.max(1, now - this.prev.t) / 1000;
      const vDown = ((L[I.lWr].y - this.prev.lm[I.lWr].y) + (L[I.rWr].y - this.prev.lm[I.rWr].y)) / 2 / B.torso / dt;
      this.slamPeak = Math.max(this.slamPeak || 0, vDown);
      sd.peak = this.slamPeak;
      if (below && Math.abs(L[I.lWr].x - L[I.rWr].x) < 2.2 * B.sw && this.slamPeak > T.slamSpeed) {
        this.lastHandsUp = 0;
        const deep = this.squatting || -rise > T.squatDrop * 0.7;
        sd.hits++;
        sd.lastHit = now;
        this.emit('slam', { deep });
        this.emit('rep', { type: 'slam' });
      }
    }
    Object.assign(sd, { up: wristsUp, close: handsClose, below, armedUp: sinceUp < T.slamWindow });

    // ---- punches: the hand shoots away from the shoulder (3D distance, so punches straight at
    // the camera count too). No elbow or speed check: those failed on real punches.
    [[I.lSh, I.lWr, 0], [I.rSh, I.rWr, 1]].forEach(([sh, w, i]) => {
      const W = L[w], S = L[sh];
      const d = this.punchDbg[i] ||= { hits: 0, best: 0, bestT: 0, top: 0 };
      if (W.v < 0.3) { d.visible = false; return; }
      const ext = Math.hypot(W.x - S.x, W.y - S.y, (W.z - S.z) * 0.8) / B.torso;
      const hist = this.punchHist[i];
      hist.push([now, ext]);
      while (hist.length && now - hist[0][0] > T.punchWindow) hist.shift();
      const minExt = Math.min(...hist.map((h) => h[1]));
      const gain = ext - minExt;
      const atHeight = W.y > L[I.nose].y - 0.3 * B.torso && W.y < f.hip.y;
      // ready again once the hand has come back a good way toward the body
      if (!this.punchArmed[i] && (ext < d.top - 0.25 || ext < 0.45)) this.punchArmed[i] = true;
      if (!this.punchArmed[i]) d.top = Math.max(d.top, ext);
      if (gain > d.best || now - d.bestT > 900) { d.best = gain; d.bestT = now; }
      Object.assign(d, { visible: true, ext, gain, atHeight, armed: this.punchArmed[i] });
      if (this.punchArmed[i] && atHeight && gain > T.punchGain && ext > T.punchReach && now - this.lastPunch[i] > T.punchCooldown) {
        this.punchArmed[i] = false;
        this.lastPunch[i] = now;
        this.punchHist[i] = [];
        d.top = ext;
        d.hits++;
        d.lastHit = now;
        this.emit('punch', i === 0 ? 'L' : 'R');
        this.emit('rep', { type: 'punch' });
      }
    });

    // ---- side bend: shoulders shift sideways while the hips stay over the feet
    const lean = (f.sh.x - f.hip.x) / B.torso;
    let bend = this.bend;
    if (bend === 0) { if (lean > T.bendEnter) bend = 1; else if (lean < -T.bendEnter) bend = -1; }
    else if (Math.abs(lean) < T.bendExit || Math.sign(lean) !== bend) bend = 0;
    if (bend !== this.bend) {
      this.bend = bend;
      this.emit('bend', bend);
      if (bend !== 0) this.emit('rep', { type: 'bend' });
    }

    // ---- T-pose hold = pause toggle
    const tpose = Math.abs(L[I.lWr].y - f.sh.y) < 0.35 * B.torso && Math.abs(L[I.rWr].y - f.sh.y) < 0.35 * B.torso &&
      Math.abs(L[I.lWr].x - L[I.rWr].x) > 2.6 * B.sw;
    if (tpose) {
      this.tposeSince ||= now;
      if (!this.tposeLatched && now - this.tposeSince > 1200) { this.tposeLatched = true; this.emit('pause'); }
    } else { this.tposeSince = 0; this.tposeLatched = false; }

    // ---- lanes (side-steps)
    let lane = this.lane;
    if (lane === 0) { if (dx > T.laneEnter) lane = 1; else if (dx < -T.laneEnter) lane = -1; }
    else if (lane === 1) { if (dx < -T.laneEnter) lane = -1; else if (dx < T.laneExit) lane = 0; }
    else { if (dx > T.laneEnter) lane = 1; else if (dx > -T.laneExit) lane = 0; }
    if (lane !== this.lane) { this.lane = lane; this.emit('lane', lane); this.emit('rep', { type: 'sidestep' }); }
    // slowly follow drift while standing in the middle
    if (lane === 0 && Math.abs(rise) < 0.08) B.hipX += (f.hip.x - B.hipX) * 0.003;

    // ---- jump: hips up, or hips moving up fast (early take-off), or both ankles off the floor
    const ankleRise = f.ankY !== null && B.ankY != null ? (B.ankY - f.ankY) / B.torso : 0;
    const takeoff = rise > T.jumpRise ||
      (rise > T.jumpEarlyRise && this.hipVel > T.jumpVel) ||
      (ankleRise > T.ankleRise && rise > T.jumpEarlyRise * 0.5);
    if (!this.inAir && takeoff && !wristsUp && !this.squatting) {
      this.inAir = true;
      this.emit('jump');
      this.emit('rep', { type: 'jump' });
    } else if (this.inAir && rise < T.jumpEarlyRise * 0.6 && ankleRise < T.ankleRise * 0.5) {
      this.inAir = false;
    }

    // ---- keep the standing reference fresh (player may drift closer/further from the camera)
    const still = !this.inAir && !this.squatting && Math.abs(rise) < 0.05 && Math.abs(this.hipVel) < 0.3;
    if (still) {
      const k = 0.01;
      B.hipY += (f.hip.y - B.hipY) * k;
      B.torso += (f.torso - B.torso) * k;
      B.sw += (f.sw - B.sw) * k;
      B.kneeY += (f.kneeY - B.kneeY) * k;
      if (f.ankY !== null) B.ankY = B.ankY == null ? f.ankY : B.ankY + (f.ankY - B.ankY) * k;
    }

    // ---- squat (with form check)
    const drop = -rise;
    const kneeAng = Math.min(
      L[I.lAnk].v > 0.4 ? angle(L[I.lHip], L[I.lKnee], L[I.lAnk]) : 180,
      L[I.rAnk].v > 0.4 ? angle(L[I.rHip], L[I.rKnee], L[I.rAnk]) : 180,
    );
    if (!this.squatting && drop > T.squatDrop) {
      this.squatting = true;
      this.squatMax = drop;
      this.squatMinKnee = kneeAng;
      this.shallowSince = 0;
      this.emit('squat', true);
    } else if (this.squatting) {
      this.squatMax = Math.max(this.squatMax, drop);
      this.squatMinKnee = Math.min(this.squatMinKnee, kneeAng);
      if (drop < T.squatEnd) {
        this.squatting = false;
        const deep = this.squatMinKnee < 105 || this.squatMax > 0.42;
        this.emit('squat', false);
        this.emit('rep', { type: 'squat', good: deep });
      }
    } else if (drop > T.shallowDrop) {
      this.shallowSince ||= now;
      if (!this.shallowWarned && now - this.shallowSince > 450) { this.shallowWarned = true; this.emit('tip', 'Go lower!'); }
    } else {
      this.shallowSince = 0;
      this.shallowWarned = false;
    }

    // ---- high knees -> sprint
    if (!this.inAir && !this.squatting) {
      [[I.lKnee, 0], [I.rKnee, 1]].forEach(([k, i]) => {
        const lift = (B.kneeY - L[k].y) / B.torso;
        if (!this.kneeUp[i] && lift > T.kneeLift) {
          this.kneeUp[i] = true;
          this.lifts.push(now);
          this.emit('rep', { type: 'highKnee' });
        } else if (this.kneeUp[i] && lift < T.kneeLift * 0.45) {
          this.kneeUp[i] = false;
        }
      });
    }
    this.lifts = this.lifts.filter((t) => now - t < T.sprintWindow);
    if (this.lifts.length >= T.sprintLifts) { this.lifts = []; this.emit('sprint'); }
  }

  /** Draw the skeleton onto a canvas laid over the (CSS-mirrored) video. */
  draw(ctx, w, h, color = '#c6ff3d') {
    ctx.clearRect(0, 0, w, h);
    if (!this.lm) return;
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.fillStyle = '#fff';
    for (const [a, b] of BONES) {
      const p = this.lm[a], q = this.lm[b];
      if (p.v < 0.4 || q.v < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h); ctx.stroke();
    }
    for (const i of Object.values(I)) {
      const p = this.lm[i];
      if (p.v < 0.4) continue;
      ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
}
