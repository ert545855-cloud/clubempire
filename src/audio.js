// Original synthesized crowd ambience, referee whistle and goal celebration.
// No external audio, no paid API. Speech uses the device's optional Turkish TTS.
export function matchAudio() {
  let ctx = null,
    gain = null,
    source = null,
    enabled = false;
  function start() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume().catch(() => {});
      if (source) return;
      const len = ctx.sampleRate * 3,
        buf = ctx.createBuffer(1, len, ctx.sampleRate),
        d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.08 * (Math.random() * 2 - 1)) / 1.08;
        d[i] = last * 3;
      }
      source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      gain = ctx.createGain();
      gain.gain.value = 0.13;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      enabled = true;
    } catch {}
  }
  function tone(freq, length, volume = 0.06) {
    if (!enabled || !ctx) return;
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.value = freq;
    o.type = 'sine';
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + length);
  }
  function event(e, sport) {
    if (!enabled || !e) return;
    const goal = e.goal && sport === 'football';
    if (goal && gain) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0.42, ctx.currentTime, 0.1);
      gain.gain.setTargetAtTime(0.13, ctx.currentTime + 1, 0.3);
      tone(980, 0.25);
    } else if (e.minute % 15 === 0) tone(1450, 0.12);
    if (goal && window.speechSynthesis) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(e.text);
        u.lang = 'tr-TR';
        u.rate = 1.12;
        speechSynthesis.speak(u);
      } catch {}
    }
  }
  function stop() {
    enabled = false;
    try {
      source?.stop();
      source?.disconnect();
    } catch {}
    source = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {}
  }
  function close() {
    stop();
    ctx?.close().catch(() => {});
    ctx = null;
  }
  return { start, event, stop, close };
}
