// Theday 纸张纤维撕裂音效、细腻震动与四套专属仪式音频引擎

class SoundAndHaptics {
  constructor() {
    this.ctx = null;
    this.soundOn = true;
    this.hapticsOn = true;
    this.variantCursor = 0;
    this.nyAudio = null;
    this.nyFadeTimer = null;
    this.melodyTimers = [];
  }

  configure({ soundOn, hapticsOn }) {
    if (typeof soundOn === 'boolean') this.soundOn = soundOn;
    if (typeof hapticsOn === 'boolean') this.hapticsOn = hapticsOn;
  }

  _getCtx() {
    if (!this.soundOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    } catch (_) {
      return null;
    }
  }

  async _haptic(style = 'LIGHT', fallbackMs = 8) {
    if (!this.hapticsOn) return;
    try {
      const h = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
      if (h && typeof h.impact === 'function') {
        await h.impact({ style });
        return;
      }
      if (navigator.vibrate) navigator.vibrate(fallbackMs);
    } catch (_) {}
  }

  playUiTick() {
    this._haptic('LIGHT', 5);
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.016);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  playPerforationSnap(progress) {
    this._haptic('LIGHT', 6);
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.034);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const jitter = 0.88 + Math.random() * 0.24;

    for (let i = 0; i < len; i++) {
      const t = i / len;
      const pop = Math.exp(-t * 26) * (Math.random() * 2 - 1);
      const fiber = Math.exp(-t * 9.5) * Math.sin(i * 0.39 * jitter) * (Math.random() * 0.65);
      d[i] = (pop * 0.92 + fiber * 0.42) * 0.48;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 620 + progress * 480;

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = (1780 + progress * 1250) * jitter;
    peak.Q.value = 2.2;
    peak.gain.value = 9.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.42 + progress * 0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.004, now + 0.034);

    src.connect(hp).connect(peak).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  playPaperDetachRip(intensity = 1) {
    this._haptic('MEDIUM', 16);
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sr = ctx.sampleRate;
    const variant = this.variantCursor++ % 3;
    const pitchScale = [0.95, 1.0, 1.07][variant];

    const durA = 0.165;
    const lenA = Math.floor(sr * durA);
    const bufA = ctx.createBuffer(1, lenA, sr);
    const dA = bufA.getChannelData(0);
    let nextPop = 0;
    for (let i = 0; i < lenA; i++) {
      const t = i / lenA;
      let spike = 0;
      if (i >= nextPop) {
        spike = 0.55 + Math.random() * 0.85;
        nextPop = i + Math.floor(sr * (0.0038 + Math.random() * 0.0085) * (1 - t * 0.42));
      }
      const env = Math.sin(Math.pow(t, 0.44) * Math.PI);
      dA[i] = ((Math.random() * 2 - 1) * (0.26 + spike * 0.88)) * env * 0.44 * intensity;
    }
    const srcA = ctx.createBufferSource();
    srcA.buffer = bufA;
    const bpA = ctx.createBiquadFilter();
    bpA.type = 'bandpass';
    bpA.frequency.setValueAtTime(1380 * pitchScale, now);
    bpA.frequency.exponentialRampToValueAtTime(3250 * pitchScale, now + durA);
    bpA.Q.value = 0.88;
    const gainA = ctx.createGain();
    gainA.gain.setValueAtTime(0.78, now);
    gainA.gain.exponentialRampToValueAtTime(0.01, now + durA);
    srcA.connect(bpA).connect(gainA).connect(ctx.destination);
    srcA.start(now);

    const durB = 0.24;
    const lenB = Math.floor(sr * durB);
    const bufB = ctx.createBuffer(1, lenB, sr);
    const dB = bufB.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < lenB; i++) {
      const t = i / lenB;
      const w = Math.random() * 2 - 1;
      lp = lp * 0.86 + w * 0.14;
      const env = Math.pow(t, 0.55) * Math.exp(-t * 6.2);
      dB[i] = lp * env * 1.18 * intensity;
    }
    const srcB = ctx.createBufferSource();
    srcB.buffer = bufB;
    const bpB = ctx.createBiquadFilter();
    bpB.type = 'bandpass';
    bpB.frequency.setValueAtTime(510 * pitchScale, now + 0.02);
    bpB.frequency.exponentialRampToValueAtTime(210 * pitchScale, now + durB);
    bpB.Q.value = 0.9;
    const gainB = ctx.createGain();
    gainB.gain.setValueAtTime(0.46, now + 0.02);
    gainB.gain.exponentialRampToValueAtTime(0.005, now + durB);
    srcB.connect(bpB).connect(gainB).connect(ctx.destination);
    srcB.start(now + 0.02);
  }

  playUnsealWhisper() {
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sr = ctx.sampleRate;
    const dur = 0.16;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let nextTick = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      let spike = 0;
      if (i >= nextTick) {
        spike = 0.55 + Math.random() * 0.6;
        nextTick = i + Math.floor(sr * (0.0055 + Math.random() * 0.0085));
      }
      const env = Math.sin(t * Math.PI);
      d[i] = (Math.random() * 2 - 1) * (0.18 + spike * 0.68) * env * 0.24;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, now);
    bp.frequency.exponentialRampToValueAtTime(3550, now + dur);
    bp.Q.value = 1.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.004, now + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
  }

  // 通用柔和乐器单音（钟琴/八音盒/古筝拨弦/柔音钢琴）
  _playVoiceNote(ctx, freq, startOffset, duration, vol = 0.075, timbre = 'piano') {
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const ovGain = ctx.createGain();

    if (timbre === 'guzheng') {
      osc.type = 'triangle';
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2.0, t0);
      ovGain.gain.setValueAtTime(vol * 0.35, t0);
      ovGain.gain.exponentialRampToValueAtTime(0.0006, t0 + duration * 0.65);
    } else if (timbre === 'musicbox') {
      osc.type = 'sine';
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 3.0, t0);
      ovGain.gain.setValueAtTime(vol * 0.22, t0);
      ovGain.gain.exponentialRampToValueAtTime(0.0006, t0 + duration * 0.45);
    } else {
      osc.type = 'sine';
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2.0, t0);
      ovGain.gain.setValueAtTime(vol * 0.18, t0);
      ovGain.gain.exponentialRampToValueAtTime(0.0006, t0 + duration * 0.55);
    }

    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0008, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0007, t0 + duration);

    osc.connect(gain).connect(ctx.destination);
    overtone.connect(ovGain).connect(ctx.destination);
    osc.start(t0);
    overtone.start(t0);
    osc.stop(t0 + duration + 0.04);
    overtone.stop(t0 + duration + 0.04);
  }

  // 四大仪式专属配乐：newyear (Midnight Glow MP3) | spring (五声古筝钟韵) | birthday (八音盒生日歌) | anniversary (温柔钢琴和弦)
  playCeremonyAudio(scene = 'newyear') {
    this.stopCeremonyAudio(true);
    if (!this.soundOn) return false;

    if (scene === 'newyear') {
      return this.playNewYearMusic();
    }

    const ctx = this._getCtx();
    if (!ctx) return false;

    if (scene === 'spring') {
      // 清雅中国风五声音阶古筝轮指 + 柔和钟韵（循环播放）
      const runLoop = () => {
        const c = this._getCtx();
        if (!c) return;
        const seq = [
          [261.63, 0.00, 1.4], [293.66, 0.24, 1.2], [329.63, 0.48, 1.3], [392.00, 0.72, 1.5],
          [440.00, 1.02, 1.4], [523.25, 1.32, 1.9], [659.25, 1.85, 1.6], [587.33, 2.25, 1.4],
          [523.25, 2.65, 1.6], [440.00, 3.05, 1.5], [392.00, 3.45, 2.0], [523.25, 4.10, 2.2],
        ];
        seq.forEach(([f, t, d]) => this._playVoiceNote(c, f, t, d, 0.068, 'guzheng'));
      };
      runLoop();
      this.melodyTimers.push(setInterval(runLoop, 6400));
      return true;
    }

    if (scene === 'birthday') {
      // 温暖八音盒版《祝你生日快乐》柔缓前两句（循环播放）
      const runLoop = () => {
        const c = this._getCtx();
        if (!c) return;
        const seq = [
          [392.00, 0.00, 0.65], [392.00, 0.34, 0.55], [440.00, 0.64, 0.95], [392.00, 1.18, 0.95],
          [523.25, 1.72, 1.05], [493.88, 2.28, 1.75],
          [392.00, 3.35, 0.65], [392.00, 3.69, 0.55], [440.00, 3.99, 0.95], [392.00, 4.53, 0.95],
          [587.33, 5.07, 1.05], [523.25, 5.63, 2.05],
        ];
        seq.forEach(([f, t, d]) => this._playVoiceNote(c, f, t, d, 0.072, 'musicbox'));
      };
      runLoop();
      this.melodyTimers.push(setInterval(runLoop, 7900));
      return true;
    }

    // anniversary：温柔柔音钢琴 Cmaj9 -> Fmaj9 缓和弦琶音
    const runLoop = () => {
      const c = this._getCtx();
      if (!c) return;
      const seq = [
        [261.63, 0.00, 2.2], [329.63, 0.28, 2.0], [392.00, 0.56, 2.0], [493.88, 0.88, 2.1], [587.33, 1.24, 2.2],
        [349.23, 2.45, 2.2], [440.00, 2.75, 2.0], [523.25, 3.05, 2.0], [659.25, 3.40, 2.4],
      ];
      seq.forEach(([f, t, d]) => this._playVoiceNote(c, f, t, d, 0.062, 'piano'));
    };
    runLoop();
    this.melodyTimers.push(setInterval(runLoop, 6200));
    return true;
  }

  stopCeremonyAudio(immediate = false) {
    this.melodyTimers.forEach(id => clearInterval(id));
    this.melodyTimers = [];
    this.stopNewYearMusic(immediate);
  }

  playNewYearMusic() {
    this.stopNewYearMusic(true);
    if (!this.soundOn) return false;
    try {
      const audio = new Audio('assets/newyear-ceremony.mp3');
      audio.loop = true;
      audio.volume = 0.02;
      this.nyAudio = audio;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => this.playMilestoneChime());
      }
      if (this.nyFadeTimer) clearInterval(this.nyFadeTimer);
      let step = 0;
      this.nyFadeTimer = setInterval(() => {
        if (!this.nyAudio || this.nyAudio !== audio) {
          clearInterval(this.nyFadeTimer);
          return;
        }
        step += 1;
        audio.volume = Math.min(0.85, 0.02 + step * 0.055);
        if (audio.volume >= 0.85) {
          clearInterval(this.nyFadeTimer);
          this.nyFadeTimer = null;
        }
      }, 75);
      return true;
    } catch (_) {
      this.playMilestoneChime();
      return false;
    }
  }

  stopNewYearMusic(immediate = false) {
    if (this.nyFadeTimer) {
      clearInterval(this.nyFadeTimer);
      this.nyFadeTimer = null;
    }
    const audio = this.nyAudio;
    if (!audio) return;
    if (immediate) {
      try { audio.pause(); audio.currentTime = 0; } catch (_) {}
      this.nyAudio = null;
      return;
    }
    this.nyAudio = null;
    const startVol = audio.volume || 0.5;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const nextVol = Math.max(0, startVol * (1 - step / 10));
      try { audio.volume = nextVol; } catch (_) {}
      if (step >= 10) {
        clearInterval(timer);
        try { audio.pause(); audio.currentTime = 0; } catch (_) {}
      }
    }, 65);
  }

  playMilestoneChime() {
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.001, now + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.055, now + idx * 0.075 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.075 + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.58);
    });
  }
}

export const soundEngine = new SoundAndHaptics();
