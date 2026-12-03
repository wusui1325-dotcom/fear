export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientNodes = [];
    this.running = false;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    this.master.connect(limiter);
    limiter.connect(this.ctx.destination);

    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.04);
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createSpatialBus(pan = 0, occluded = false) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = occluded ? 380 : 4200;
    const stereo = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (stereo) {
      stereo.pan.value = Math.max(-0.9, Math.min(0.9, pan * (occluded ? 0.65 : 1)));
      filter.connect(stereo);
      stereo.connect(this.master);
    } else {
      filter.connect(this.master);
    }
    return {
      input: filter,
      disconnect: () => {
        try { filter.disconnect(); } catch (_) {}
        if (stereo) {
          try { stereo.disconnect(); } catch (_) {}
        }
      }
    };
  }

  startAmbient(peaceful = false) {
    this.init();
    if (!this.ctx || this.running) return;
    this.running = true;

    const now = this.ctx.currentTime;
    if (peaceful) {
      const hiss = this.ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;
      hiss.loop = true;
      const hFilter = this.ctx.createBiquadFilter();
      hFilter.type = 'lowpass';
      hFilter.frequency.value = 260;
      const hGain = this.ctx.createGain();
      hGain.gain.value = 0.015;
      hiss.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(this.master);
      hiss.start(now);
      this.ambientNodes = [hiss, hFilter, hGain];
      return;
    }

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.value = 36;
    osc2.frequency.value = 37.5;

    filter.type = 'lowpass';
    filter.frequency.value = 110;
    filter.Q.value = 3.0;

    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 36;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 1.8);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    hiss.loop = true;
    const hFilter = this.ctx.createBiquadFilter();
    hFilter.type = 'bandpass';
    hFilter.frequency.value = 480;
    hFilter.Q.value = 1.6;
    const hGain = this.ctx.createGain();
    hGain.gain.value = 0.02;
    hiss.connect(hFilter);
    hFilter.connect(hGain);
    hGain.connect(this.master);
    hiss.start(now);

    this.ambientNodes = [osc1, osc2, lfo, lfoGain, filter, hiss, hFilter, gain, hGain];
  }

  stopAmbient() {
    if (!this.running) return;
    this.running = false;
    for (const n of this.ambientNodes) {
      try { if (typeof n.stop === 'function') n.stop(); } catch (_) {}
      try { n.disconnect(); } catch (_) {}
    }
    this.ambientNodes = [];
  }

  playFootstep(sprinting = false, hardSurface = false, crouching = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (hardSurface ? 580 : sprinting ? 300 : 210) + Math.random() * 65;
    filter.Q.value = 2.2;

    const gain = this.ctx.createGain();
    const vol = (crouching ? 0.034 : sprinting ? 0.2 : 0.1) * (hardSurface ? 1.15 : 1);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now, Math.random() * 1.2, 0.12);
  }

  playPlayerBreath(intensity = 0.6) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.linearRampToValueAtTime(420, now + 0.45);
    filter.Q.value = 3.5;

    const g = this.ctx.createGain();
    const amp = 0.04 + intensity * 0.09;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(now, Math.random(), 0.52);
  }

  playMonsterStep(proximity, pan = 0, occluded = false) {
    if (!this.ctx || this.muted || proximity <= 0.02) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const bus = this._createSpatialBus(pan, occluded);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76 + Math.random() * 12, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.24);

    const vol = Math.min(0.5, proximity * 0.46) * (occluded ? 0.68 : 1);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(bus.input);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      bus.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playMonsterGrowl(proximity = 0.5, pan = 0, occluded = false) {
    if (!this.ctx || this.muted || proximity <= 0.04) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const bus = this._createSpatialBus(pan, occluded);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 1.2);

    mod.type = 'sine';
    mod.frequency.value = 19 + Math.random() * 10;
    modGain.gain.value = 18;
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = occluded ? 220 : 310;
    filter.Q.value = 3.2;

    const amp = Math.min(0.35, 0.05 + proximity * 0.3) * (occluded ? 0.62 : 1);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus.input);
    osc.onended = () => {
      osc.disconnect();
      mod.disconnect();
      modGain.disconnect();
      filter.disconnect();
      gain.disconnect();
      bus.disconnect();
    };
    osc.start(now);
    mod.start(now);
    osc.stop(now + 1.3);
    mod.stop(now + 1.3);
  }

  // Beat 1 of Jumpscare: chilling sudden freeze, eerie tinnitus ring + rising sub-bass dread
  playFreezeTension() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Subtle heavy grab thud
    const thud = this.ctx.createOscillator();
    const thudG = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(95, now);
    thud.frequency.exponentialRampToValueAtTime(24, now + 0.28);
    thudG.gain.setValueAtTime(0.45, now);
    thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thud.connect(thudG);
    thudG.connect(this.master);
    thud.start(now);
    thud.stop(now + 0.32);

    // Rising high-pitched horror tinnitus ring
    const ring = this.ctx.createOscillator();
    const ringG = this.ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(2400, now);
    ring.frequency.linearRampToValueAtTime(3400, now + 1.05);
    ringG.gain.setValueAtTime(0.001, now);
    ringG.gain.linearRampToValueAtTime(0.09, now + 0.95);
    ringG.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    ring.connect(ringG);
    ringG.connect(this.master);
    ring.start(now);
    ring.stop(now + 1.12);

    // Low eerie creaking riser
    const riser = this.ctx.createOscillator();
    const rG = this.ctx.createGain();
    riser.type = 'sawtooth';
    riser.frequency.setValueAtTime(48, now);
    riser.frequency.exponentialRampToValueAtTime(115, now + 1.05);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 260;
    rG.gain.setValueAtTime(0.02, now);
    rG.gain.linearRampToValueAtTime(0.24, now + 1.0);
    rG.gain.exponentialRampToValueAtTime(0.001, now + 1.12);
    riser.connect(flt);
    flt.connect(rG);
    rG.connect(this.master);
    riser.start(now);
    riser.stop(now + 1.14);
  }

  playDoorSlam() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.45);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.52);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 540;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.master);
    src.start(now, 0, 0.35);
  }

  playPowerOutage() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 1.1);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 420;
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  playFlareIgnite() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now, 0, 0.68);
  }

  playMotionPing(intensity = 0.5) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 920 + intensity * 460;
    const amp = 0.035 + intensity * 0.065;
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playHeartbeat(intensity) {
    if (!this.ctx || this.muted || intensity <= 0.05) return;
    const now = this.ctx.currentTime;
    const thump = (offset, freq, amp) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(24, now + offset + 0.16);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(amp, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    };
    const v = Math.min(0.5, 0.1 + intensity * 0.38);
    thump(0, 62, v);
    thump(0.18, 52, v * 0.72);
  }

  playClick() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1100, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.03);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playLocker(entering = true) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(entering ? 340 : 250, now);
    osc.frequency.linearRampToValueAtTime(entering ? 190 : 410, now + 0.22);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 6;

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playPickup(isMajor = true) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isMajor ? [440, 554.37, 659.25, 880] : [523.25, 659.25];
    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t = now + idx * 0.065;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  playExitUnlocked() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.38;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, t);
      osc.frequency.linearRampToValueAtTime(520, t + 0.26);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.34);
    }
  }

  playChaseSting() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 622.25, 830.61, 1174.66].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + 0.72);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1450;
      filter.Q.value = 2.8;

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  // Beat 2-3: Explosive piercing scream + sub-bass slam
  playJumpscare() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(20, now + 0.75);
    subG.gain.setValueAtTime(0.95, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    sub.connect(subG);
    subG.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.82);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, now);
    filter.frequency.exponentialRampToValueAtTime(640, now + 1.25);
    filter.Q.value = 1.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.85, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.master);
    src.start(now, 0, 1.32);

    const freqs = [330, 523, 740, 1046, 1568];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      const g = this.ctx.createGain();

      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(f * 1.22, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.58, now + 1.2);

      lfo.frequency.value = 38 + idx * 9;
      lfoG.gain.value = 58;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 1.28);
      lfo.stop(now + 1.28);
    });
  }

  playVictory() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t = now + i * 0.1;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 1.45);
    });
  }

  playWardCue({ pan = 0, distance = 8, occluded = false, kind = 'metal' } = {}) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vent = kind === 'vent';
    const whisper = kind === 'whisper';
    const drag = kind === 'drag';
    const attenuation = 1 / (1 + Math.max(0, distance) * 0.13);
    const amp = attenuation * (occluded ? 0.52 : 1);
    const bus = ctx.createBiquadFilter();
    bus.type = 'lowpass';
    bus.frequency.value = occluded ? 420 : (whisper ? 3400 : 2800);
    const stereo = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (stereo) {
      stereo.pan.value = Math.max(-0.92, Math.min(0.92, pan * (occluded ? 0.7 : 1)));
      bus.connect(stereo);
      stereo.connect(this.master);
    } else {
      bus.connect(this.master);
    }

    const dur = whisper ? 1.05 : drag ? 0.92 : 0.56;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    if (whisper) {
      band.frequency.setValueAtTime(1650, now);
      band.frequency.exponentialRampToValueAtTime(920, now + 0.45);
      band.frequency.exponentialRampToValueAtTime(1420, now + 0.95);
      band.Q.value = 6.2;
    } else if (drag) {
      band.frequency.setValueAtTime(420, now);
      band.frequency.linearRampToValueAtTime(210, now + 0.85);
      band.Q.value = 3.8;
    } else {
      band.frequency.setValueAtTime(vent ? 860 : 1250, now);
      band.frequency.exponentialRampToValueAtTime(vent ? 440 : 570, now + 0.4);
      band.Q.value = vent ? 0.9 : 2.6;
    }

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    const peak = whisper ? 0.11 : drag ? 0.14 : (vent ? 0.07 : 0.15);
    const attack = whisper ? 0.24 : drag ? 0.18 : (vent ? 0.16 : 0.025);
    envelope.gain.linearRampToValueAtTime(amp * peak, now + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + dur - 0.02);
    noise.connect(band);
    band.connect(envelope);
    envelope.connect(bus);

    if (!vent && !whisper) {
      const tones = drag
        ? [[0.04, 134, 0.09], [0.28, 118, 0.07]]
        : [[0.014, 298, 0.11], [0.12, 467, 0.045]];
      for (const [offset, frequency, volume] of tones) {
        const time = now + offset;
        const ring = ctx.createOscillator();
        const decay = ctx.createGain();
        ring.type = drag ? 'sawtooth' : 'triangle';
        ring.frequency.setValueAtTime(frequency, time);
        ring.frequency.exponentialRampToValueAtTime(frequency * 0.82, time + (drag ? 0.42 : 0.21));
        decay.gain.setValueAtTime(0.0001, time);
        decay.gain.linearRampToValueAtTime(amp * volume, time + 0.015);
        decay.gain.exponentialRampToValueAtTime(0.0001, time + (drag ? 0.48 : 0.29));
        ring.connect(decay);
        decay.connect(bus);
        ring.onended = () => { ring.disconnect(); decay.disconnect(); };
        ring.start(time);
        ring.stop(time + (drag ? 0.5 : 0.31));
      }
    }

    noise.onended = () => {
      noise.disconnect();
      band.disconnect();
      envelope.disconnect();
      bus.disconnect();
      if (stereo) stereo.disconnect();
    };
    noise.start(now, Math.random() * 0.8, dur);
  }

  playDistantCreak() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const startF = 180 + Math.random() * 140;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.linearRampToValueAtTime(startF * (0.75 + Math.random() * 0.15), now + 0.9);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.0);
  }
}
