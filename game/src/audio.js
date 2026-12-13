// Small synthesised sounds: no audio files, everything is built with WebAudio on the first
// gesture. A bite plinks, a splash is filtered noise, a catch chimes, a snap thuds.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') void context.resume();
    return context;
  }

  function tone(freq, dur, type, gain, when) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, ctx.currentTime + (when ?? 0));
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (when ?? 0) + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(ctx.currentTime + (when ?? 0));
    osc.stop(ctx.currentTime + (when ?? 0) + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start();
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    nibble() {
      tone(620, 0.08, 'sine', 0.12);
    },
    bite() {
      tone(880, 0.12, 'sine', 0.22);
      tone(1320, 0.16, 'sine', 0.18, 0.07);
    },
    splash(big) {
      noise(big ? 0.35 : 0.18, big ? 0.25 : 0.12, big ? 900 : 1400);
    },
    caught() {
      tone(523, 0.14, 'triangle', 0.2);
      tone(659, 0.14, 'triangle', 0.2, 0.1);
      tone(784, 0.22, 'triangle', 0.22, 0.2);
    },
    snap() {
      noise(0.2, 0.3, 500);
      tone(120, 0.18, 'square', 0.14);
    },
    buy() {
      tone(1046, 0.1, 'sine', 0.16);
      tone(1568, 0.14, 'sine', 0.14, 0.06);
    },
    denied() {
      tone(220, 0.14, 'square', 0.1);
    },
  };
}
