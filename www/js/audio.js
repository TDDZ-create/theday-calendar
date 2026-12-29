// Theday 纸张纤维撕裂音效与细腻震动触觉反馈引擎

class SoundAndHaptics {
  constructor() {
    this.ctx = null;
    this.soundOn = true;
    this.hapticsOn = true;
    this.variantCursor = 0;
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

  // Apple 触觉微嗒声（切换主题、点击胶囊按钮）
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

  // 拖拽撕开顶部锯齿时：单颗纸纤维断裂的微脆爆裂声 + 轻微触觉震动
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

  // 纸页彻底撕断脱离：3 种细微音色变体轮换（不规则纸纤维连裂 + 厚纸身低频共鸣 + 空气轻拂尾音）
  playPaperDetachRip(intensity = 1) {
    this._haptic('MEDIUM', 16);
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sr = ctx.sampleRate;
    const variant = this.variantCursor++ % 3;
    const pitchScale = [0.95, 1.0, 1.07][variant];

    // 层 A：不规则纸纤维连裂脉冲群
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

    // 层 B：厚磅特种纸弹脱瞬间的温润纸身共鸣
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

  // 抵达纪念日/节日/跨年时的清透铃音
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
