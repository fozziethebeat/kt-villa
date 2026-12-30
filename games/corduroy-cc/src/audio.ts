/** Small synthesised soundscape: engine, tiller and thumps. Starts on the first key press. */
export class RigAudio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private engine!: OscillatorNode;
  private engineGain!: GainNode;
  private engineTone!: BiquadFilterNode;
  private tiller!: BiquadFilterNode;
  private tillerGain!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode;
  muted = false;

  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    this.engine = ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engineTone = ctx.createBiquadFilter();
    this.engineTone.type = 'lowpass';
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(this.engineTone).connect(this.engineGain).connect(this.master);
    this.engine.start();

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.tiller = ctx.createBiquadFilter();
    this.tiller.type = 'bandpass';
    this.tillerGain = ctx.createGain();
    this.tillerGain.gain.value = 0;
    src.connect(this.tiller).connect(this.tillerGain).connect(this.master);
    src.start();

    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 420;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    src.connect(air).connect(this.wind).connect(this.master);
  }

  /** speed and load 0..1; laying = corduroy quality 0..1. Silent when not running. */
  update(running: boolean, speed: number, load: number, tilling: boolean, laying: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const to = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.08);
    to(this.engine.frequency, 38 + speed * 42 - load * 10);
    to(this.engineTone.frequency, 160 + speed * 260 + load * 220);
    to(this.engineGain.gain, running ? 0.16 + load * 0.08 : 0);
    // Clean corduroy is a soft hush; rough snow is a harsher rattle.
    to(this.tiller.frequency, 1900 - laying * 1200);
    to(this.tiller.Q, 0.6 + laying * 1.6);
    to(this.tillerGain.gain, running && tilling ? (0.04 + speed * 0.07) : 0);
  }

  /** 0 still .. 1 gale. */
  setWind(level: number): void {
    if (this.ctx) this.wind.gain.setTargetAtTime(level * 0.22, this.ctx.currentTime, 1.5);
  }

  chime(): void {
    if (!this.ctx) return;
    [660, 990].forEach((hz, i) => {
      const t = this.ctx!.currentTime + i * 0.09;
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = 'triangle';
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.36);
    });
  }

  thump(force: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.2);
    g.gain.setValueAtTime(Math.min(0.8, 0.15 + force * 0.08), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.5;
  }
}
