// Presence audio: a low drone and a heartbeat that quicken as the Hollow closes.
// Everything is synthesised with WebAudio at runtime — no files, no network — and
// it is strictly a dread cue: it never feeds back into the simulation.

export class PresenceAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.droneGain = null;
    this.windGain = null;
    this.running = false;
    this.presence = 0;
    this.nextBeat = 0;
    this.lastState = null;
    this._noise = null;
  }

  /** Must be called from a user gesture (the title screen's Enter or click). */
  start() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        const ctx = new AC();
        this.ctx = ctx;
        this._build(ctx);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.running = true;
      this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.4);
      return true;
    } catch {
      // A browser that refuses WebAudio simply plays the game silent.
      return false;
    }
  }

  _build(ctx) {
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    this.master = master;

    // --- sub drone: two detuned sines through a soft low-pass ---
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.015;
    droneGain.connect(master);
    this.droneGain = droneGain;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 170;
    filter.Q.value = 0.8;
    filter.connect(droneGain);

    for (const [freq, detune] of [[41, -6], [61.5, 5], [82, 11]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = freq > 80 ? 0.22 : 0.5;
      osc.connect(g).connect(filter);
      osc.start();
    }

    // Slow amplitude breathing so the drone never sounds like a held test tone.
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.006;
    lfo.connect(lfoGain).connect(droneGain.gain);
    lfo.start();

    // --- wind bed: brown noise, band-limited, very quiet ---
    const len = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 240;
    nf.Q.value = 0.55;
    const ng = ctx.createGain();
    ng.gain.value = 0.10;
    noise.connect(nf).connect(ng).connect(master);
    noise.start();
    this._noise = noise;
    this.windGain = ng;
  }

  /** Call once per frame while playing. presence: 0..1, state: Hollow state. */
  update(dt, presence, state) {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, presence));
    this.presence = p;

    // Drone and wind swell with proximity.
    this.droneGain.gain.setTargetAtTime(0.012 + 0.055 * p, now, 0.35);
    if (this.windGain) this.windGain.gain.setTargetAtTime(0.06 + 0.10 * p, now, 0.5);

    // Heartbeat: 1.6 s apart at the edge of sense, 0.46 s at arm's length.
    const interval = 1.60 - 1.14 * Math.pow(p, 1.35);
    if (this.nextBeat === 0 || now >= this.nextBeat) {
      if (p > 0.04) this._beat(now, p);
      this.nextBeat = now + Math.max(0.42, interval);
    }

    // A single low swell when the strike begins.
    if ((state === 'windup' || state === 'lunge') && this.lastState !== state) {
      this._strike(now, p);
    }
    this.lastState = state;
  }

  _beat(t, p) {
    this._thump(t, 0.55 + 0.45 * p);
    this._thump(t + 0.16, (0.55 + 0.45 * p) * 0.62);
  }

  _thump(t, strength) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(64, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.20);
    const g = ctx.createGain();
    const peak = 0.10 * strength;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.30);
  }

  _strike(t, p) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.55);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 + 0.10 * p, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.75);
  }

  /** Silence without tearing down the graph (pause, end screen). */
  duck() {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.18);
    this.nextBeat = 0;
  }
}
