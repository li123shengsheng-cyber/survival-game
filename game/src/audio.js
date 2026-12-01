// Synthesized sound only: every effect is a short WebAudio oscillator
// or filtered noise burst, so the game ships no audio files at all.
// Audio starts on the first user gesture; until then it stays silent.
export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      const length = Math.floor(context.sampleRate * 0.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensure();
    if (ctx === null || muted || noiseBuffer === null) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(now);
    source.stop(now + dur + 0.02);
  }

  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.18, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.16, 990); },
    eat() { tone(300, 0.12, 'sine', 0.2, 180); tone(520, 0.1, 'sine', 0.12, 700); },
    hurt() { tone(180, 0.25, 'sawtooth', 0.22, 60); noise(0.15, 0.18, 500); },
    swing() { noise(0.12, 0.14, 2400); },
    wolfDie() { tone(320, 0.3, 'square', 0.14, 50); },
    build() { tone(220, 0.12, 'triangle', 0.2, 330); tone(330, 0.14, 'triangle', 0.16, 440); },
    cook() { noise(0.25, 0.12, 1800); tone(880, 0.15, 'sine', 0.1, 1100); },
    sleep() { tone(392, 0.5, 'sine', 0.12, 523); tone(523, 0.6, 'sine', 0.1, 659); },
    dawn() { tone(523, 0.2, 'sine', 0.14); tone(659, 0.2, 'sine', 0.14); tone(784, 0.35, 'sine', 0.16); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.16), i * 140)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.14), i * 160)); },
    denied() { tone(160, 0.15, 'square', 0.12, 120); },
  };
}
