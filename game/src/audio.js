// Synthesised sound effects (WebAudio, no audio files). Every sound is a short
// oscillator or noise burst built at call time; nothing is loaded, nothing loops
// except the fire crackle, which ticks while a campfire is on screen.
export function createAudio() {
  let context = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  }

  function noise(seconds, volume, lowpass) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    chop() {
      noise(0.09, 0.5, 900);
      tone(180, 0.07, 'triangle', 0.25, 90);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.3, 990);
    },
    eat() {
      tone(420, 0.08, 'sine', 0.3, 560);
      tone(560, 0.1, 'sine', 0.25, 760);
    },
    build() {
      tone(220, 0.12, 'square', 0.18, 330);
      noise(0.12, 0.3, 1400);
    },
    hurt() {
      tone(140, 0.25, 'sawtooth', 0.4, 60);
    },
    wolfDie() {
      tone(320, 0.35, 'sawtooth', 0.3, 70);
    },
    growl() {
      tone(85, 0.5, 'sawtooth', 0.22, 55);
    },
    dawn() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.3), i * 130));
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.3), i * 160));
    },
    lose() {
      [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'triangle', 0.3), i * 200));
    },
    crackle() {
      noise(0.05, 0.12, 2400);
    },
  };
}
