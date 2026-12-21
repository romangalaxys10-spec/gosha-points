(function () {
  let ctx = null;
  let enabled = true;
  let noiseNode = null;
  let noiseGain = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = !!val;
    if (!enabled) stopAmbience();
  }

  function isEnabled() {
    return enabled;
  }

  // Soft wooden bubble pop (TikTok tactile tap)
  function pop() {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.055);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Warm kalimba / marimba sparkle for earning points
  function sparkle() {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  // Gentle low wood tap for deductions (calm, non-punitive for ADHD!)
  function softDown() {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // Silky whoosh for sending a claim to Mom
  function whoosh() {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const len = Math.floor(ac.sampleRate * 0.22);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(450, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.18);
    filter.Q.value = 1.6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(now);
    src.stop(now + 0.23);
  }

  // Euphoric gentle arpeggio for completing goals / redeeming rewards
  function celebrate() {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  // Soothing brown-noise hum for ADHD Focus Mode
  function startAmbience() {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac || noiseNode) return;
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const out = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      out[i] = (last + 0.02 * white) / 1.02;
      last = out[i];
      out[i] *= 1.8;
    }
    noiseNode = ac.createBufferSource();
    noiseNode.buffer = buf;
    noiseNode.loop = true;

    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 340;

    noiseGain = ac.createGain();
    noiseGain.gain.setValueAtTime(0.001, ac.currentTime);
    noiseGain.gain.linearRampToValueAtTime(0.14, ac.currentTime + 0.8);

    noiseNode.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(ac.destination);
    noiseNode.start();
  }

  function stopAmbience() {
    if (noiseNode) {
      try { noiseNode.stop(); } catch {}
      try { noiseNode.disconnect(); } catch {}
      noiseNode = null;
    }
    if (noiseGain) {
      try { noiseGain.disconnect(); } catch {}
      noiseGain = null;
    }
  }

  function isAmbienceOn() {
    return !!noiseNode;
  }

  window.GoshaASMR = {
    setEnabled,
    isEnabled,
    pop,
    sparkle,
    softDown,
    whoosh,
    celebrate,
    startAmbience,
    stopAmbience,
    isAmbienceOn
  };
})();
