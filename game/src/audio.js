// audio.js: every sound is synthesized with the Web Audio API — no audio files, no
// network. A soft lantern hum runs under play; pickups chime, doors creak, wisps hiss
// and the beacon rings out when a level ends.

const NOTES = {
  ember: [880, 1318.5],
  key: [659.3, 987.8],
  door: [196, 146.8],
  wisp: [311.1, 233.1],
  deadEnd: [220, 174.6],
  gate: [330, 262],
  level: [523.3, 659.3, 784, 1046.5],
  win: [523.3, 659.3, 784, 1046.5, 1318.5, 1568],
  over: [392, 311.1, 233.1],
};

export function createAudio() {
  let context = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      // The lantern hum: two detuned sines, barely there, so the dark has a sound.
      const gain = context.createGain();
      gain.gain.value = 0.018;
      const o1 = context.createOscillator();
      o1.type = 'sine';
      o1.frequency.value = 55;
      const o2 = context.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 55.7;
      o1.connect(gain);
      o2.connect(gain);
      gain.connect(context.destination);
      o1.start();
      o2.start();
      hum = gain;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.08) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    /** Unlock audio on the first user gesture; safe to call any time. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    play(name) {
      const ctx = ensure();
      if (!ctx || muted) return;
      const notes = NOTES[name];
      if (!notes) return;
      const now = ctx.currentTime;
      notes.forEach((freq, i) => tone(freq, now + i * 0.09, 0.35, name === 'wisp' ? 'sawtooth' : 'sine', name === 'wisp' ? 0.03 : 0.07));
    },
    setMuted(value) {
      muted = value;
      if (hum) hum.gain.value = muted ? 0 : 0.018;
    },
    get muted() {
      return muted;
    },
  };
}
