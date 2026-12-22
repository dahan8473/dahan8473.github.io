// All sound except the guitar recordings is made here, so there is nothing to download.
export class Sound {
  ctx?: AudioContext; out?: GainNode; noise?: AudioBuffer; music?: HTMLAudioElement; mg?: GainNode; pan?: StereoPannerNode; muted: boolean;
  constructor() { let m = false; try { m = localStorage.getItem('dl-sound') === '0'; } catch { /* private mode */ } this.muted = m; }
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1; this.out.connect(c.destination);
    const b = (this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)); const d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; }
    // room tone: air in the vent, a computer fan, the hum of a transformer
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; const g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.05, c.currentTime + 2.5); s.connect(f).connect(g).connect(this.out); s.start();
    for (const [hz, v] of [[60, 0.006], [120, 0.0035], [181, 0.0012]]) { const o = c.createOscillator(); o.frequency.value = hz; const q = c.createGain(); q.gain.value = v; o.connect(q).connect(this.out); o.start(); }
  }
  mute(m: boolean) { this.muted = m; try { localStorage.setItem('dl-sound', m ? '0' : '1'); } catch { /* private mode */ } if (this.ctx && this.out) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05); }
  private hit(dur: number, vol: number, type: BiquadFilterType, hz: number, q = 0.8, at = 0) {
    const c = this.ctx; if (!c || !this.out || !this.noise) return; const t = c.currentTime + at; const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 3, dur + 0.05);
  }
  step() { this.hit(0.16, 0.16 + Math.random() * 0.06, 'lowpass', 320 + Math.random() * 120); this.hit(0.09, 0.05, 'bandpass', 1500, 0.6, 0.03); }
  click() { this.hit(0.03, 0.5, 'bandpass', 2600, 2.2); this.hit(0.04, 0.35, 'bandpass', 1500, 2, 0.045); }
  tap() { this.hit(0.05, 0.3, 'bandpass', 900, 1.5); }
  door() {
    this.hit(0.08, 0.7, 'bandpass', 700, 1.4); const c = this.ctx; if (!c || !this.out) return;
    const t = c.currentTime + 0.12, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 820; f.Q.value = 7; g.gain.value = 0; o.frequency.setValueAtTime(52, t);
    for (let i = 0; i < 14; i++) { const k = t + i * 0.09; o.frequency.linearRampToValueAtTime(48 + Math.random() * 34, k); g.gain.linearRampToValueAtTime(i === 13 ? 0 : 0.012 + Math.random() * 0.03, k); }
    o.connect(f).connect(g).connect(this.out); o.start(t); o.stop(t + 1.4);
  }
  latch() { this.hit(0.12, 0.9, 'lowpass', 420); this.hit(0.05, 0.5, 'bandpass', 1100, 1.5, 0.02); }
  // something soft going into a suitcase, a key turning, a shutter, a thing swinging back to where it belongs
  pack() { this.hit(0.05, 0.25, 'bandpass', 1300, 0.8); this.hit(0.22, 0.6, 'lowpass', 240, 0.8, 0.62); this.hit(0.14, 0.12, 'bandpass', 2200, 0.7, 0.64); }
  unlock() { this.hit(0.03, 0.6, 'bandpass', 1900, 3); this.hit(0.05, 0.7, 'bandpass', 900, 2, 0.11); this.hit(0.1, 0.5, 'lowpass', 380, 0.8, 0.13); }
  shutter() { this.hit(0.025, 0.7, 'highpass', 2400, 0.8); this.hit(0.04, 0.5, 'bandpass', 1200, 1.4, 0.02); this.hit(0.03, 0.55, 'highpass', 1900, 0.8, 0.085); }
  swing() { this.hit(0.5, 0.22, 'bandpass', 420, 0.7); this.hit(0.12, 0.6, 'lowpass', 300, 0.8, 0.55); }
  shrink(down: boolean) { const c = this.ctx; if (!c || !this.out) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'sine'; o.frequency.setValueAtTime(down ? 520 : 130, t); o.frequency.exponentialRampToValueAtTime(down ? 130 : 520, t + 0.9); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.1); g.gain.linearRampToValueAtTime(0, t + 1); o.connect(g).connect(this.out); o.start(t); o.stop(t + 1.1); }
  // four small motors, a little out of tune with each other
  private buzz?: { g: GainNode; p: StereoPannerNode; f: BiquadFilterNode; o: OscillatorNode[] };
  drone(gain: number, pan = 0, rev = 1) {
    const c = this.ctx; if (!c || !this.out) return; const t = c.currentTime;
    if (!this.buzz) { if (gain <= 0) return; const g = c.createGain(), p = c.createStereoPanner(), f = c.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 1500; const o = [184, 191, 197, 206].map((hz) => { const q = c.createOscillator(); q.type = 'sawtooth'; q.frequency.value = hz; q.connect(f); q.start(); return q; }); f.connect(g).connect(p).connect(this.out); this.buzz = { g, p, f, o }; }
    const b = this.buzz; b.g.gain.setTargetAtTime(gain, t, 0.08); b.p.pan.setTargetAtTime(pan, t, 0.08); b.f.frequency.setTargetAtTime(600 + 9000 * gain, t, 0.1); b.o.forEach((o, i) => o.frequency.setTargetAtTime([184, 191, 197, 206][i] * rev, t, 0.12)); if (gain <= 0) { b.o.forEach((o) => o.stop(t + 0.6)); this.buzz = undefined; }
  }
  play(src: string, done: () => void) {
    if (!this.ctx || !this.out) return; if (!this.music) { this.music = new Audio(); this.music.preload = 'none'; const n = this.ctx.createMediaElementSource(this.music); this.mg = this.ctx.createGain(); this.mg.gain.value = 0.5; this.pan = this.ctx.createStereoPanner(); n.connect(this.mg).connect(this.pan).connect(this.out); }
    this.music.onended = done; this.music.src = src; this.music.play().catch(done);
  }
  stop() { this.music?.pause(); }
  place(gain: number, pan: number) { if (this.ctx && this.mg && this.pan) { this.mg.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.1); this.pan.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.1); } }
  close() { this.stop(); void this.ctx?.close(); }
}
