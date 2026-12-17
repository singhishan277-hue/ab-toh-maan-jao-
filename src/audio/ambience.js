/* Gentle procedural night-garden ambience (wind, water, soft chimes).
   No audio files are needed. Everything fades smoothly and can be muted. */

const CHIME_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export default class AmbienceEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.windGain = null;
    this.waterGain = null;
    this.muted = false;
    this.started = false;
    this.stage = 'journey';
    this.mood = 'calm';
    this.chimeTimer = 0;
    this.moodTimer = 0;
    this.getMood = null;
  }

  create() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    const length = Math.floor(ctx.sampleRate * 4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      data[i] = white * 0.55 + brown * 2.2;
    }

    // Wind: soft filtered noise with a slow moving filter.
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    windSrc.playbackRate.value = 0.82;
    const windLP = ctx.createBiquadFilter();
    windLP.type = 'lowpass';
    windLP.frequency.value = 360;
    windLP.Q.value = 0.55;
    const windBP = ctx.createBiquadFilter();
    windBP.type = 'bandpass';
    windBP.frequency.value = 210;
    windBP.Q.value = 0.35;
    windSrc.connect(windLP);
    windLP.connect(windBP);
    windBP.connect(this.windGain);
    this.windGain.connect(this.master);
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.07;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 95;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windLP.frequency);
    windLfo.start();
    windSrc.start();

    // Water: brighter band of noise with its own slow swell.
    this.waterGain = ctx.createGain();
    this.waterGain.gain.value = 0;
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = buffer;
    waterSrc.loop = true;
    waterSrc.playbackRate.value = 1.17;
    const waterBP = ctx.createBiquadFilter();
    waterBP.type = 'bandpass';
    waterBP.frequency.value = 780;
    waterBP.Q.value = 0.5;
    const waterHP = ctx.createBiquadFilter();
    waterHP.type = 'highpass';
    waterHP.frequency.value = 300;
    waterSrc.connect(waterBP);
    waterBP.connect(waterHP);
    waterHP.connect(this.waterGain);
    this.waterGain.connect(this.master);
    const waterLfo = ctx.createOscillator();
    waterLfo.frequency.value = 0.12;
    const waterLfoGain = ctx.createGain();
    waterLfoGain.gain.value = 140;
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterBP.frequency);
    waterLfo.start();
    waterSrc.start();
  }

  mixTargets() {
    const journey = this.stage === 'journey';
    const yes = this.mood === 'yes';
    return {
      master: this.muted ? 0 : (journey ? 0.5 : 0.43) * (yes ? 1.12 : 1),
      wind: this.muted ? 0 : journey ? 0.16 : 0.07,
      water: this.muted ? 0 : journey ? 0.05 : 0.09,
    };
  }

  applyMix(immediate = false) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const tau = immediate ? 0.02 : 2.4;
    const target = this.mixTargets();
    this.master.gain.setTargetAtTime(target.master, t, tau);
    this.windGain.gain.setTargetAtTime(target.wind, t, tau);
    this.waterGain.gain.setTargetAtTime(target.water, t, tau);
  }

  async start() {
    if (this.started) {
      if (this.ctx?.state === 'suspended' && !this.muted) {
        try {
          await this.ctx.resume();
        } catch {
          return false;
        }
      }
      return true;
    }
    if (!this.ctx) this.create();
    if (!this.ctx) return false;
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch {
      return false;
    }
    if (this.ctx.state !== 'running') return false;
    this.started = true;
    this.applyMix(false);
    this.scheduleChimes();
    this.moodTimer = window.setInterval(() => {
      const next = this.getMood?.() || 'calm';
      if (next !== this.mood) {
        this.mood = next;
        this.applyMix(false);
      }
    }, 1400);
    return true;
  }

  setGetMood(fn) {
    this.getMood = fn;
  }

  setStage(stage) {
    if (this.stage === stage) return;
    this.stage = stage;
    this.applyMix(false);
  }

  setMood(mood) {
    if (this.mood === mood) return;
    this.mood = mood;
    this.applyMix(false);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyMix(false);
  }

  scheduleChimes() {
    const play = () => {
      if (!this.ctx) return;
      if (!this.muted && this.ctx.state === 'running') this.chime();
      const base = this.stage === 'journey' ? 3000 : 4700;
      this.chimeTimer = window.setTimeout(play, base + Math.random() * 3400);
    };
    this.chimeTimer = window.setTimeout(play, 1700);
  }

  chime(freq, when = 0, level = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.04 + when;
    const scale = this.stage === 'journey' ? CHIME_SCALE : CHIME_SCALE.slice(0, 6);
    const root = scale[Math.floor(Math.random() * scale.length)] * (Math.random() < 0.32 ? 0.5 : 1);

    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime((0.036 + Math.random() * 0.024) * level, t + 0.03);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 2.5 + Math.random() * 1.3);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = root;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = root * 2.01;
    const g2 = ctx.createGain();
    g2.gain.value = 0.2;
    osc1.connect(out);
    osc2.connect(g2);
    g2.connect(out);

    let pan = null;
    if (ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      pan.pan.value = (Math.random() * 2 - 1) * 0.65;
      out.connect(pan);
      pan.connect(this.master);
    } else {
      out.connect(this.master);
    }

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 4.2);
    osc2.stop(t + 4.2);

    if (Math.random() < 0.42) {
      this.chime(root * 1.5, 0.3 + Math.random() * 0.25, level * 0.55);
    }
  }

  dispose() {
    window.clearTimeout(this.chimeTimer);
    window.clearInterval(this.moodTimer);
    try {
      this.ctx?.close();
    } catch {
      // Ignore a closed context.
    }
    this.ctx = null;
    this.started = false;
  }
}
