// Engine, tyre and wind sound, synthesised with the Web Audio API.
// No samples, so the game stays small and fully offline.

export class EngineAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private sub: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private squealGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private squealFilter: BiquadFilterNode | null = null;
  enabled = true;
  private started = false;
  private volume = 0.55;

  get isRunning(): boolean {
    return this.started;
  }

  /** Must be called from a user gesture. */
  async start(): Promise<void> {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(ctx.destination);
    this.master = master;

    // Engine: three detuned oscillators through a low-pass filter.
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineGain.connect(master);
    this.engineGain = engineGain;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 1.2;
    filter.connect(engineGain);
    this.filter = filter;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 60;
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 90;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 30;

    const gainA = ctx.createGain();
    gainA.gain.value = 0.5;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.22;
    const gainSub = ctx.createGain();
    gainSub.gain.value = 0.45;

    oscA.connect(gainA).connect(filter);
    oscB.connect(gainB).connect(filter);
    sub.connect(gainSub).connect(filter);
    oscA.start();
    oscB.start();
    sub.start();
    this.oscA = oscA;
    this.oscB = oscB;
    this.sub = sub;

    // Noise buffer for tyre squeal and wind.
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = 0.96 * last + 0.04 * white;
      data[i] = last * 3.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const squealFilter = ctx.createBiquadFilter();
    squealFilter.type = 'bandpass';
    squealFilter.frequency.value = 1700;
    squealFilter.Q.value = 6;
    const squealGain = ctx.createGain();
    squealGain.gain.value = 0;
    noise.connect(squealFilter).connect(squealGain).connect(master);
    this.squealFilter = squealFilter;
    this.squealGain = squealGain;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 500;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    this.windGain = windGain;

    noise.start();
    this.noiseSource = noise;
    this.started = true;
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.value = this.enabled ? v : 0;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
  }

  /** Called every frame with the current engine and tyre state. */
  update(rpm: number, throttle: number, speedKmh: number, slide: number, braking: number): void {
    if (!this.started || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const smooth = 0.06;

    const rpmNorm = Math.min(1.4, Math.max(0.05, rpm / 7600));
    const base = (rpm / 60) * 2.0;
    if (this.oscA) this.oscA.frequency.setTargetAtTime(Math.max(20, base), now, smooth);
    if (this.oscB) this.oscB.frequency.setTargetAtTime(Math.max(20, base * 1.5), now, smooth);
    if (this.sub) this.sub.frequency.setTargetAtTime(Math.max(15, base * 0.5), now, smooth);
    if (this.filter) {
      this.filter.frequency.setTargetAtTime(420 + throttle * 2600 + rpmNorm * 1800, now, smooth);
    }
    if (this.engineGain) {
      const load = 0.05 + throttle * 0.16 + rpmNorm * 0.05;
      this.engineGain.gain.setTargetAtTime(load, now, smooth);
    }
    if (this.squealGain) {
      this.squealGain.gain.setTargetAtTime(Math.min(0.12, slide * 0.11), now, 0.05);
    }
    if (this.squealFilter) {
      this.squealFilter.frequency.setTargetAtTime(1500 + slide * 700, now, 0.1);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(Math.min(0.09, (speedKmh / 260) * 0.09), now, 0.15);
    }
    void braking;
  }

  /** Short mechanical click for gear changes and menu taps. */
  blip(freq = 180, duration = 0.07, gain = 0.05): void {
    if (!this.started || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(g).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  dispose(): void {
    try {
      this.oscA?.stop();
      this.oscB?.stop();
      this.sub?.stop();
      this.noiseSource?.stop();
      void this.ctx?.close();
    } catch {
      // already closed
    }
    this.started = false;
    this.ctx = null;
  }
}
