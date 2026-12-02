/**
 * Fully procedural audio: an industrial/breakcore-ish score plus synthesized SFX.
 * No external assets. AudioGraph is created only after a user gesture.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noise = null;
    this.started = false;
    this.musicTimer = null;
    this.step = 0;
    this.nextStepTime = 0;
    this.bpm = 152;
    this.intensity = 0;
    this.playing = false;
    this._listeners = [];
  }

  init() {
    if (this.ctx) { this.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx();
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 7;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0;
    this.musicGain.connect(this.master);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.9;
    this.sfxGain.connect(this.master);

    // shared noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;

    this.applyVolumes();
    this.started = true;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  applyVolumes(settings = {}) {
    if (!this.ctx) return;
    const master = settings.volume ?? 0.8;
    const music = settings.music ?? 0.65;
    const sfx = settings.sfx ?? 0.9;
    this.master.gain.setTargetAtTime(0.001 + master * 0.9, this.ctx.currentTime, 0.05);
    this.musicGain.gain.setTargetAtTime(music * 0.34, this.ctx.currentTime, 0.08);
    this.sfxGain.gain.setTargetAtTime(sfx * 0.7, this.ctx.currentTime, 0.05);
  }

  startMusic() {
    if (!this.ctx) return;
    this.playing = true;
    this.musicGain.gain.setTargetAtTime(0.16, this.ctx.currentTime, 0.4);
    if (this.musicTimer) return;
    this.nextStepTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.musicTimer = setInterval(() => this.scheduler(), 25);
  }

  stopMusic(fade = 0.4) {
    this.playing = false;
    if (this.ctx && this.musicGain) this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, fade / 3 || 0.15);
  }

  scheduler() {
    if (!this.ctx || !this.playing) return;
    const ahead = 0.12;
    while (this.nextStepTime < this.ctx.currentTime + ahead) {
      this.playStep(this.step, this.nextStepTime);
      this.step = (this.step + 1) % 32;
      this.nextStepTime += (60 / this.bpm) / 4;
    }
  }

  setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); }

  playStep(step, t) {
    const intense = this.intensity;
    const s16 = step % 16;
    const bar = Math.floor(step / 16);

    // kick
    if (s16 === 0 || s16 === 3 || s16 === 8 || s16 === 11 || (intense > 0.55 && s16 === 14)) {
      this.kick(t, s16 === 0 ? 1 : 0.72);
    }
    // snare / industrial clank
    if (s16 === 4 || s16 === 12 || (intense > 0.5 && s16 === 15)) {
      this.snare(t, 0.6 + intense * 0.2);
    }
    // hats
    if (s16 % 2 === 0 || intense > 0.6) {
      this.hat(t, s16 % 4 === 0 ? 0.18 : 0.09, intense > 0.7 && s16 % 2 === 1);
    }
    // bass riff
    const bassNotes = bar === 0
      ? [55, 55, 43.65, 55, 65.4, 55, 43.65, 49]
      : [55, 65.4, 73.4, 65.4, 55, 49, 43.65, 41.2];
    if (s16 % 2 === 0) {
      const n = bassNotes[(s16 / 2) % 8];
      this.bass(t, n, (60 / this.bpm) / 4 * 1.8, 0.15 + intense * 0.06);
    }
    // dissonant industrial lead, sparse
    if (intense > 0.3 && (s16 === 7 || s16 === 10 || s16 === 22 % 16)) {
      this.lead(t, bar === 0 ? 220 : 246.9, 0.09, 0.035 + intense * 0.025);
    }
    if (intense > 0.75 && s16 === 14) this.glitch(t);
  }

  // ---------------------------------------------------------------- voices
  kick(t, gain = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.13);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.85 * gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(this.musicGain);
    o.start(t); o.stop(t + 0.2);
    this.noiseHit(t, 0.02, 3800, 0.07, 'highpass', this.musicGain);
  }
  snare(t, gain = 0.6) {
    this.noiseHit(t, 0.13, 1500, 0.28 * gain, 'bandpass', this.musicGain, 0.8);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    g.gain.setValueAtTime(0.8, t, 0);
    g.gain.setValueAtTime(0.35 * gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.13);
  }
  hat(t, gain = 0.1, open = false) {
    this.noiseHit(t, open ? 0.08 : 0.025, 8800, gain, 'highpass', this.musicGain);
  }
  bass(t, freq, dur, gain) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 4;
    o.type = 'sawtooth'; o.frequency.value = freq;
    o2.type = 'square'; o2.frequency.value = freq * 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.musicGain);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }
  lead(t, freq, dur, gain) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = 'square'; o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.97, t + dur);
    f.type = 'bandpass'; f.frequency.value = freq * 2; f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.musicGain);
    o.start(t); o.stop(t + dur + 0.01);
  }
  glitch(t) {
    for (let i = 0; i < 3; i++) {
      const f = 400 + Math.random() * 2200;
      this.noiseHit(t + i * 0.018, 0.015, f, 0.09, 'bandpass', this.musicGain);
    }
  }

  // ---------------------------------------------------------------- helpers
  noiseHit(t, dur, freq, gain, type = 'bandpass', dest = null, q = 1.2) {
    if (!this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
    src.start(t, Math.random() * 1.5, dur + 0.02);
  }

  tone(freq, dur, type = 'square', gain = 0.15, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noiseSfx(dur, freq, gain, type = 'bandpass', delay = 0) {
    if (!this.ctx) return;
    this.noiseHit(this.ctx.currentTime + delay, dur, freq, gain, type, this.sfxGain);
  }

  // ---------------------------------------------------------------- SFX
  shoot(kind = 'revolver') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (kind === 'revolver') {
      this.tone(180, 0.08, 'square', 0.22, 60);
      this.noiseHit(t, 0.09, 2600, 0.34, 'highpass');
      this.noiseHit(t + 0.01, 0.18, 900, 0.18, 'lowpass');
    } else if (kind === 'shotgun') {
      this.tone(95, 0.16, 'sawtooth', 0.3, 36);
      this.noiseHit(t, 0.22, 1400, 0.55, 'lowpass');
      this.noiseHit(t, 0.07, 4200, 0.25, 'highpass');
    } else if (kind === 'nail') {
      this.tone(520, 0.04, 'square', 0.1, 300);
      this.noiseHit(t, 0.045, 5200, 0.16, 'bandpass');
    } else if (kind === 'rocket') {
      this.tone(120, 0.35, 'sawtooth', 0.28, 40);
      this.noiseHit(t, 0.4, 800, 0.3, 'lowpass');
    } else if (kind === 'rail') {
      this.tone(1400, 0.3, 'sawtooth', 0.2, 120);
      this.noiseHit(t, 0.3, 3000, 0.24, 'bandpass');
    }
  }

  explosion(size = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseHit(t, 0.5 * size, 500, 0.5, 'lowpass');
    this.noiseHit(t, 0.2 * size, 1800, 0.35, 'bandpass');
    this.tone(70, 0.4 * size, 'sine', 0.35, 25);
  }

  hit(head = false) {
    this.tone(head ? 1900 : 900, 0.045, 'square', head ? 0.13 : 0.07, head ? 1300 : 700);
  }
  kill() {
    this.tone(320, 0.14, 'sawtooth', 0.13, 60);
    this.noiseSfx(0.18, 700, 0.18, 'lowpass');
  }
  hurt() {
    this.tone(180, 0.2, 'sawtooth', 0.22, 70);
    this.noiseSfx(0.15, 600, 0.2, 'lowpass');
  }
  dash() {
    this.noiseSfx(0.28, 2400, 0.3, 'highpass');
    this.tone(700, 0.18, 'sine', 0.1, 200);
  }
  jump() { this.tone(300, 0.1, 'triangle', 0.12, 520); }
  land() { this.noiseSfx(0.09, 400, 0.18, 'lowpass'); }
  slide() { this.noiseSfx(0.35, 1200, 0.14, 'bandpass'); }
  parry() {
    this.tone(1600, 0.16, 'square', 0.24, 2600);
    this.tone(2400, 0.22, 'sine', 0.16, 1200);
    this.noiseSfx(0.2, 5200, 0.25, 'highpass');
  }
  rankup() {
    this.tone(440, 0.1, 'square', 0.1, 440);
    this.tone(660, 0.12, 'square', 0.09, 660, 0.06);
    this.tone(880, 0.2, 'square', 0.08, 880, 0.12);
  }
  pickup() {
    this.tone(600, 0.08, 'sine', 0.1, 900);
    this.tone(900, 0.12, 'sine', 0.08, 1300, 0.05);
  }
  reload() {
    this.noiseSfx(0.05, 2500, 0.12, 'bandpass');
    this.noiseSfx(0.05, 1800, 0.12, 'bandpass', 0.12);
  }
  click() { this.tone(760, 0.04, 'square', 0.05, 420); }
  hover() { this.tone(320, 0.03, 'sine', 0.025); }
  bossRoar() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(60, 1.1, 'sawtooth', 0.4, 38);
    this.tone(90, 0.9, 'square', 0.18, 45);
    this.noiseHit(t, 1.2, 300, 0.35, 'lowpass');
  }
  wave() {
    this.tone(110, 0.5, 'sawtooth', 0.15, 80);
    this.tone(165, 0.4, 'sine', 0.08, 120, 0.05);
  }
  death() {
    this.tone(200, 1.2, 'sawtooth', 0.25, 30);
    this.noiseSfx(1.0, 400, 0.2, 'lowpass');
  }
  secret() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.09, f, i * 0.09));
  }
}

export const audio = new AudioEngine();
