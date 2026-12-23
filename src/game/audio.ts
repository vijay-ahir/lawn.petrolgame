/** Small synth for sound effects; no audio files needed. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last: Record<string, number> = {};
  muted = false;

  /** Must be called from a user gesture. */
  unlock() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = this.muted ? 0 : 0.35;
        const comp = this.ctx.createDynamicsCompressor();
        this.out.connect(comp).connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.6, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      void this.ctx.resume();
    } catch {
      this.ctx = null; // Play on silently.
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.out) this.out.gain.value = m ? 0 : 0.35;
  }

  close() {
    void this.ctx?.close();
    this.ctx = null;
  }

  private ready(name: string, gap: number) {
    if (!this.ctx || this.muted) return false;
    const t = this.ctx.currentTime;
    if (t - (this.last[name] ?? -1) < gap) return false;
    this.last[name] = t;
    return true;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(freq: number, dur: number, vol: number) {
    const c = this.ctx!;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(80, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.out!);
    s.start(t);
    s.stop(t + dur);
  }

  shot(tank: string) {
    if (!this.ready("shot", 0.05)) return;
    if (tank === "boomer") {
      this.tone("sine", 190, 50, 0.22, 0.7);
      this.burst(1200, 0.16, 0.5);
    } else if (tank === "sprinkler") {
      this.burst(5200, 0.09, 0.16);
    } else if (tank === "longshot") {
      this.tone("sawtooth", 1300, 140, 0.24, 0.22);
      this.burst(4200, 0.1, 0.3);
    } else {
      this.tone("triangle", 520 + Math.random() * 60, 130, 0.1, 0.35);
      this.burst(2600, 0.06, 0.25);
    }
  }
  lob() {
    if (this.ready("lob", 0.1)) this.tone("sine", 300, 90, 0.2, 0.35);
  }
  hit() {
    if (this.ready("hit", 0.04)) this.tone("square", 260, 160, 0.05, 0.12);
  }
  pop(big: boolean) {
    if (!this.ready("pop", 0.03)) return;
    this.burst(big ? 900 : 1800, big ? 0.55 : 0.22, big ? 1 : 0.55);
    this.tone("sine", big ? 160 : 320, 45, big ? 0.5 : 0.18, 0.6);
  }
  spit() {
    if (this.ready("spit", 0.08)) this.tone("sine", 240, 620, 0.12, 0.2);
  }
  hurt() {
    if (!this.ready("hurt", 0.1)) return;
    this.tone("sawtooth", 180, 60, 0.25, 0.45);
    this.burst(700, 0.2, 0.6);
  }
  boost() {
    if (this.ready("boost", 0.1)) this.burst(3800, 0.3, 0.5);
  }
  pickup() {
    if (!this.ready("pickup", 0.05)) return;
    [523, 784, 1047].forEach((f, i) => this.tone("triangle", f, f, 0.14, 0.3, i * 0.06));
  }
  level() {
    if (!this.ready("level", 0.2)) return;
    [392, 523, 659, 784].forEach((f, i) => this.tone("triangle", f, f, 0.24, 0.35, i * 0.1));
  }
  over() {
    if (!this.ready("over", 0.2)) return;
    [392, 330, 262, 196].forEach((f, i) => this.tone("triangle", f, f * 0.97, 0.35, 0.35, i * 0.16));
  }
}
