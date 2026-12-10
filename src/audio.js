// All sound is synthesised with the Web Audio API: no audio files, works offline.
// Effects are synthesised; background music is audio/reprush.mp3 (with a generated beat as fallback).

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note -> Hz

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('reprush.muted') === '1';
    this.volume = Number(localStorage.getItem('reprush.volume') ?? 0.7);
    this.playing = false;
    this.tempoScale = 1;
    this.energy = 0; // 0..1, opens the synth filter during sprints
  }

  /** Must be called from a user gesture (click / key) before anything plays. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.38;
      this.musicBus.connect(this.master);
      this.noiseBuf = this.makeNoise();
      this.trackBus = this.ctx.createGain();
      this.trackBus.gain.value = 0.55;
      this.trackBus.connect(this.master);
      this.loadTrack('audio/reprush.mp3');
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  applyVolume() {
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }
  setVolume(v) { this.volume = v; localStorage.setItem('reprush.volume', v); this.applyVolume(); }
  toggleMute() { this.muted = !this.muted; localStorage.setItem('reprush.muted', this.muted ? '1' : '0'); this.applyVolume(); return this.muted; }

  makeNoise() {
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ---------------------------------------------------------------- building blocks
  tone({ type = 'sine', f0, f1 = f0, t = 0, dur = 0.15, vol = 0.3, attack = 0.005, bus = this.sfxBus }) {
    const c = this.ctx, start = c.currentTime + t;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, start);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(bus);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  noise({ t = 0, dur = 0.2, vol = 0.3, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, bus = this.sfxBus, when = null }) {
    const c = this.ctx, start = when ?? c.currentTime + t;
    const src = c.createBufferSource(), filt = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf;
    filt.type = type; filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, start);
    if (f1 !== f0) filt.frequency.exponentialRampToValueAtTime(f1, start + dur);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filt).connect(g).connect(bus);
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.02);
  }

  // ---------------------------------------------------------------- effects
  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'coin':
        this.tone({ type: 'square', f0: 1318, dur: 0.07, vol: 0.12 });
        this.tone({ type: 'square', f0: 1976, t: 0.06, dur: 0.14, vol: 0.12 });
        break;
      case 'jump':
        this.tone({ type: 'triangle', f0: 260, f1: 780, dur: 0.2, vol: 0.35 });
        this.noise({ dur: 0.18, vol: 0.12, f0: 800, f1: 3000, q: 0.7 });
        break;
      case 'squat':
        this.tone({ type: 'triangle', f0: 520, f1: 140, dur: 0.22, vol: 0.32 });
        break;
      case 'swish':
        this.noise({ dur: 0.16, vol: 0.22, f0: 600, f1: 2600, q: 1.2 });
        break;
      case 'rep':
        this.tone({ type: 'sine', f0: 1500, dur: 0.04, vol: 0.08 });
        break;
      case 'crash':
        this.noise({ dur: 0.35, vol: 0.5, type: 'lowpass', f0: 1800, f1: 200, q: 0.5 });
        this.tone({ type: 'sine', f0: 140, f1: 45, dur: 0.35, vol: 0.6 });
        break;
      case 'smash':
        this.noise({ dur: 0.3, vol: 0.55, type: 'lowpass', f0: 3000, f1: 300, q: 0.6 });
        this.tone({ type: 'square', f0: 220, f1: 70, dur: 0.18, vol: 0.25 });
        break;
      case 'slam':
        this.tone({ type: 'sine', f0: 110, f1: 38, dur: 0.4, vol: 0.7 });
        this.noise({ dur: 0.25, vol: 0.4, type: 'lowpass', f0: 2500, f1: 200, q: 0.5 });
        this.tone({ type: 'triangle', f0: 1760, f1: 2640, t: 0.02, dur: 0.25, vol: 0.12 });
        break;
      case 'power':
        [523, 659, 784, 1047].forEach((f, i) => this.tone({ type: 'triangle', f0: f, t: i * 0.06, dur: 0.18, vol: 0.22 }));
        break;
      case 'shield':
        this.tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.35, vol: 0.25 });
        this.tone({ type: 'sine', f0: 600, f1: 1800, t: 0.05, dur: 0.35, vol: 0.15 });
        break;
      case 'beep':
        this.tone({ type: 'square', f0: 660, dur: 0.12, vol: 0.15 });
        break;
      case 'go':
        this.tone({ type: 'square', f0: 990, dur: 0.35, vol: 0.18 });
        break;
      case 'tip':
        this.tone({ type: 'sine', f0: 880, dur: 0.08, vol: 0.12 });
        this.tone({ type: 'sine', f0: 660, t: 0.09, dur: 0.1, vol: 0.12 });
        break;
      case 'complete':
        [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36]].forEach(([f, t]) => this.tone({ type: 'square', f0: f, t, dur: 0.16, vol: 0.14 }));
        [523, 659, 784].forEach((f) => this.tone({ type: 'triangle', f0: f, t: 0.52, dur: 1.0, vol: 0.16, attack: 0.02 }));
        break;
    }
  }

  // ---------------------------------------------------------------- music
  // Background music is the looping Rep Rush track (audio/reprush.mp3). If it can't be loaded,
  // a synthesised beat plays instead.
  async loadTrack(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      this.trackBuf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      this.trackOffset = 0;
      // music already running on the fallback beat: switch over
      if (this.playing && !this.trackSrc) { this.stopMusic(); this.startMusic(); }
    } catch (e) {
      console.warn('Music track failed to load, using the generated beat', e);
    }
  }

  startMusic() {
    if (!this.ctx || this.playing) return;
    this.playing = true;
    if (this.trackBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.trackBuf;
      src.loop = true;
      src.playbackRate.value = this.trackRate();
      src.connect(this.trackBus);
      src.start(0, this.trackOffset % this.trackBuf.duration);
      this.trackSrc = src;
      this.trackStarted = this.ctx.currentTime;
      return;
    }
    // fallback: 16-step loop, 4 bars rotating through a minor chord progression (i - VI - III - VII)
    this.step = 0;
    this.bar = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    this.playing = false;
    clearInterval(this.timer);
    if (this.trackSrc) {
      // remember where we were so resume carries on from the same spot
      this.trackOffset += (this.ctx.currentTime - this.trackStarted) * this.trackSrc.playbackRate.value;
      this.trackSrc.stop();
      this.trackSrc.disconnect();
      this.trackSrc = null;
    }
  }

  /** New workout: start the track from the beginning. */
  rewindMusic() { this.trackOffset = 0; }

  // the track speeds up slightly with the game (up to +12%)
  trackRate() { return 1 + (this.tempoScale - 1) * 0.35; }

  /** speedRatio ~1 at the mode's base speed; energy 0..1 */
  setDrive(speedRatio, energy) {
    this.tempoScale = Math.max(0.9, Math.min(1.35, speedRatio));
    this.energy = energy;
    if (this.trackSrc) this.trackSrc.playbackRate.setTargetAtTime(this.trackRate(), this.ctx.currentTime, 0.5);
  }

  schedule() {
    const c = this.ctx;
    const bpm = 124 * this.tempoScale;
    const stepDur = 60 / bpm / 4;
    while (this.nextTime < c.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar = (this.bar + 1) % 4;
    }
  }

  playStep(s, when) {
    const c = this.ctx, bus = this.musicBus;
    const roots = [57, 53, 48, 55]; // A, F, C, G
    const root = roots[this.bar];
    // kick on every beat
    if (s % 4 === 0) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(42, when + 0.12);
      g.gain.setValueAtTime(0.9, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
      o.connect(g).connect(bus); o.start(when); o.stop(when + 0.25);
    }
    // clap on 2 and 4
    if (s === 4 || s === 12) this.noise({ when, dur: 0.14, vol: 0.35, f0: 1500, q: 0.8, bus });
    // hats on the off-beats, extra 16ths when energy is high
    if (s % 4 === 2 || (this.energy > 0.5 && s % 2 === 1)) this.noise({ when, dur: 0.04, vol: 0.12, type: 'highpass', f0: 8000, bus });
    // bass: root on off-beat 8ths
    if (s % 4 === 2 || s === 15) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = NOTE(root - 24 + (s === 15 ? 7 : 0));
      f.type = 'lowpass'; f.frequency.value = 500 + 900 * this.energy;
      g.gain.setValueAtTime(0.32, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
      o.connect(f).connect(g).connect(bus); o.start(when); o.stop(when + 0.2);
    }
    // arp: minor triad pattern
    const arp = [0, 3, 7, 12, 7, 3, 0, 3, 7, 12, 15, 12, 7, 3, 7, 10];
    // bar 0 is a minor chord, the rest are major: raise the third
    const major = this.bar !== 0;
    const interval = major && (arp[s] === 3 || arp[s] === 15) ? arp[s] + 1 : arp[s];
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'square';
    o.frequency.value = NOTE(root + interval);
    f.type = 'lowpass'; f.frequency.value = 1200 + 3000 * this.energy;
    g.gain.setValueAtTime(0.07, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
    o.connect(f).connect(g).connect(bus); o.start(when); o.stop(when + 0.12);
  }
}
