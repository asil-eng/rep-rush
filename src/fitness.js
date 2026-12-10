// Workout tracking: reps, calorie estimate, intensity, personal bests.
// Calorie numbers are rough estimates (MET-based), shown as "est." in the UI.

const KCAL_PER_REP = { squat: 0.32, jump: 0.25, sidestep: 0.1, highKnee: 0.06, jack: 0.2, punch: 0.05, reach: 0.08, bend: 0.06, slam: 0.25 }; // at 70 kg

export const MODES = {
  cardio: {
    name: 'Cardio Blast', blurb: 'Fast pace. Lots of jumps and high knees.',
    speed: 13, patterns: { jumpWall: 0.28, trains: 0.24, mixed: 0.16, duckWall: 0.12, punchRow: 0.08, ringRow: 0.06, bendGate: 0.06, slamRow: 0.07 },
  },
  legs: {
    name: 'Leg Day', blurb: 'Squat-heavy. Your quads will know.',
    speed: 11.5, patterns: { duckWall: 0.4, trains: 0.2, mixed: 0.12, jumpWall: 0.12, punchRow: 0.06, ringRow: 0.05, bendGate: 0.05, slamRow: 0.05 },
  },
  low: {
    name: 'Low Impact', blurb: 'No jumping. Side-steps, squats and arm raises.',
    speed: 10, patterns: { trains: 0.4, duckWall: 0.25, mixed: 0.15, punchRow: 0.08, ringRow: 0.06, bendGate: 0.06, slamRow: 0.07 }, noJump: true,
  },
  punch: {
    name: 'Punch Practice', blurb: 'Crates only, slow, no penalty. Test your punches.',
    speed: 7, patterns: { punchRow: 1 }, practice: 'punch', speedRamp: 0, gapScale: 0.9,
  },
  slam: {
    name: 'Slam Practice', blurb: 'Crystals only, slow. Test your overhead slams.',
    speed: 7, patterns: { slamRow: 1 }, practice: 'slam', speedRamp: 0, gapScale: 1,
  },
  beast: {
    name: 'Beast Mode', blurb: 'High intensity. For experienced players.',
    speed: 15, patterns: { combo: 0.2, doubleJump: 0.16, burpee: 0.16, trains: 0.16, duckWall: 0.12, punchRow: 0.1, bendGate: 0.1, slamRow: 0.08 },
    speedRamp: 0.45,     // gets 45% faster by the end (others: 35%)
    gapScale: 0.8,       // obstacles 20% closer together
    shieldTime: 8,       // shields last 8 s (others: 15 s)
    powerupRate: 0.5,    // half as many power-ups
    scoreMult: 1.5,
    strictSquat: true,   // only deep squats get under the bars
    keepMoving: true,    // slow down if you stop moving
    slamSquat: true,     // slams only count if you finish in a squat
  },
};

/** Per-mode settings with defaults for the normal modes. */
export const modeOpt = (m) => ({ speedRamp: 0.35, gapScale: 1, shieldTime: 15, powerupRate: 1, scoreMult: 1, ...MODES[m] });

export class Workout {
  constructor({ weightKg = 65, mode = 'cardio', minutes = 3 } = {}) {
    this.weight = weightKg;
    this.mode = mode;
    this.duration = minutes * 60;
    this.time = 0;
    this.kcal = 0;
    this.reps = { squat: 0, jump: 0, sidestep: 0, highKnee: 0, jack: 0, punch: 0, reach: 0, bend: 0, slam: 0 };
    this.goodSquats = 0;
    this.intensitySum = 0;
    this.peakIntensity = 0;
  }

  rep(type, { good = false } = {}) {
    if (!(type in this.reps)) return;
    this.reps[type]++;
    if (type === 'squat' && good) this.goodSquats++;
    this.kcal += KCAL_PER_REP[type] * (this.weight / 70);
  }

  /** dt in seconds, intensity 0..1 from the motion engine (or a constant in keyboard mode). */
  tick(dt, intensity) {
    this.time += dt;
    this.intensitySum += intensity * dt;
    this.peakIntensity = Math.max(this.peakIntensity, intensity);
    // background effort of staying active on your feet: 1.8 MET (still) .. 4.5 MET (moving a lot)
    const met = 1.8 + 2.7 * intensity;
    this.kcal += (met * 3.5 * this.weight) / 200 / 60 * dt;
  }

  get remaining() { return Math.max(0, this.duration - this.time); }
  get done() { return this.time >= this.duration; }
  get totalReps() { return Object.values(this.reps).reduce((a, b) => a + b, 0); }
  get avgIntensity() { return this.time ? this.intensitySum / this.time : 0; }
  get formScore() { return this.reps.squat ? Math.round((this.goodSquats / this.reps.squat) * 100) : null; }

  saveBest(score) {
    const key = `reprush.best.${this.mode}.${Math.round(this.duration / 60)}`;
    const prev = JSON.parse(localStorage.getItem(key) || 'null');
    const cur = { score, kcal: Math.round(this.kcal), reps: this.totalReps, date: new Date().toISOString().slice(0, 10) };
    const isBest = !prev || score > prev.score;
    if (isBest) localStorage.setItem(key, JSON.stringify(cur));
    return { isBest, prev };
  }
}
