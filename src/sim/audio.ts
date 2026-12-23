class SimAudio {
  private ctx: AudioContext | null = null;
  private oscSub: OscillatorNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.05);
      this.gravelGain?.gain.setTargetAtTime(0, now, 0.05);
      this.windGain?.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.osc1 && this.ctx) {
      // Multi-layer harmonic engine roar (sub bass + sawtooth roar + 5th harmonic growl)
      const oscSub = this.ctx.createOscillator();
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      oscSub.type = 'sine';
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      oscSub.frequency.value = 32;
      osc1.frequency.value = 64;
      osc2.frequency.value = 96;
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 1.4;
      gain.gain.value = 0;

      oscSub.connect(filter);
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      oscSub.start();
      osc1.start();
      osc2.start();

      this.oscSub = oscSub;
      this.osc1 = osc1;
      this.osc2 = osc2;
      this.engineFilter = filter;
      this.engineGain = gain;

      // Subtle high-pitch turbo spool whine
      const turboOsc = this.ctx.createOscillator();
      const turboGain = this.ctx.createGain();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1600;
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(this.ctx.destination);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Shared white-noise buffer for tire screech, off-road gravel rumble & wind rush
      const bufferSize = this.ctx.sampleRate * 1.4;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      // Asphalt tire screech
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const sFilter = this.ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.value = 1350;
      sFilter.Q.value = 6.5;
      const sGain = this.ctx.createGain();
      sGain.gain.value = 0;
      screechSrc.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(this.ctx.destination);
      screechSrc.start();
      this.screechFilter = sFilter;
      this.screechGain = sGain;

      // Low gritty gravel / sand tire roar
      const gravelSrc = this.ctx.createBufferSource();
      gravelSrc.buffer = noiseBuf;
      gravelSrc.loop = true;
      const gFilter = this.ctx.createBiquadFilter();
      gFilter.type = 'lowpass';
      gFilter.frequency.value = 340;
      const gGain = this.ctx.createGain();
      gGain.gain.value = 0;
      gravelSrc.connect(gFilter);
      gFilter.connect(gGain);
      gGain.connect(this.ctx.destination);
      gravelSrc.start();
      this.gravelGain = gGain;

      // High-speed aerodynamic wind rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const wFilter = this.ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 480;
      wFilter.Q.value = 0.8;
      const wGain = this.ctx.createGain();
      wGain.gain.value = 0;
      windSrc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(this.ctx.destination);
      windSrc.start();
      this.windGain = wGain;
    }
  }

  update(
    rpm: number,
    throttle: number,
    driftAmount: number,
    engineOn: boolean,
    engineStage: number,
    nitroActive: boolean,
    speedKmh = 0,
    offroadAmount = 0
  ) {
    if (!this.ctx || !this.osc1 || !this.osc2 || !this.oscSub || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || !engineOn) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.gravelGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const nitroBoost = nitroActive ? 42 : 0;
    const baseFreq = 40 + rpm * (132 + engineStage * 14) + nitroBoost;
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(
      210 + rpm * 680 + throttle * 420 + nitroBoost * 10,
      now,
      0.05
    );
    this.engineGain.gain.setTargetAtTime(
      0.02 + throttle * 0.032 + rpm * 0.018 + (nitroActive ? 0.02 : 0),
      now,
      0.05
    );

    // Turbo spool whistle under high RPM & boost
    if (this.turboOsc && this.turboGain) {
      const boost = Math.max(0, (rpm - 0.35) * throttle) + (nitroActive ? 0.6 : 0);
      this.turboOsc.frequency.setTargetAtTime(1450 + rpm * 2200 + (nitroActive ? 650 : 0), now, 0.06);
      this.turboGain.gain.setTargetAtTime(Math.min(0.014, boost * (0.006 + engineStage * 0.002)), now, 0.06);
    }

    if (this.screechGain && this.screechFilter) {
      const screech = Math.min(1, Math.max(0, driftAmount)) * (1 - offroadAmount * 0.7);
      this.screechGain.gain.setTargetAtTime(screech * 0.038, now, 0.05);
      this.screechFilter.frequency.setTargetAtTime(1180 + screech * 460, now, 0.05);
    }

    if (this.gravelGain) {
      const speedNorm = Math.min(1, speedKmh / 110);
      this.gravelGain.gain.setTargetAtTime(offroadAmount * speedNorm * 0.055, now, 0.06);
    }

    if (this.windGain) {
      const windNorm = Math.min(1, Math.max(0, (speedKmh - 80) / 220));
      this.windGain.gain.setTargetAtTime(windNorm * 0.026, now, 0.08);
    }
  }

  playShiftPop(upshift: boolean, stage: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Crisp mechanical shift thump
    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(upshift ? 120 : 150, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    tg.gain.setValueAtTime(0.065, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thump.connect(tg);
    tg.connect(this.ctx.destination);
    thump.start(now);
    thump.stop(now + 0.11);

    // Exhaust crackle pop + turbo flutter/BOV on high-stage upshifts
    const dur = 0.09 + stage * 0.015;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(upshift ? 2400 : 480, now);
    f.Q.value = upshift ? 1.8 : 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(upshift ? 0.025 + stage * 0.006 : 0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  playLandingThud(impactSpeed: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.2, Math.max(0.03, impactSpeed * 0.012));
    const thud = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(92, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(g);
    g.connect(this.ctx.destination);
    thud.start(now);
    thud.stop(now + 0.19);
  }

  playCrash(strength: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.24, Math.max(0.05, strength * 0.014));

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.24);
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(105, now + 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);

    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(115, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.15);
    tg.gain.setValueAtTime(amp * 0.92, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    thud.connect(tg);
    tg.connect(this.ctx.destination);
    thud.start(now);
    thud.stop(now + 0.18);
  }

  playDoorClick() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playHorn() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const playTone = (freq: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      f.type = 'lowpass';
      f.frequency.value = 1200;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.02);
      g.gain.setValueAtTime(0.055, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(f);
      f.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    };
    playTone(392);
    playTone(493.88);
  }

  playCash() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [660, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.07;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.09, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  playEngineToggle(on: boolean) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(on ? 58 : 130, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 165 : 42, now + 0.22);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}

export const simAudio = new SimAudio();
