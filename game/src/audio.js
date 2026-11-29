// Tumbleyard — tiny synthesised sound.
// No audio files: every sound is a short WebAudio oscillator burst made at
// play time. Collision thuds scale with impact speed; spawns pop, blasts
// rumble, and a win plays a little three-note arpeggio.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let lastThudAt = 0;

  function ensure() {
    if (!ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      ctx = new AudioContext();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
    },
    get muted() {
      return muted;
    },
    thud(strength) {
      const now = performance.now();
      if (now - lastThudAt < 70) return;
      lastThudAt = now;
      const s = Math.min(1, strength / 500);
      tone(90 + s * 60, 0.12, 'sine', 0.08 + s * 0.25, 45);
    },
    pop() {
      tone(520, 0.09, 'triangle', 0.12, 880);
    },
    blast() {
      tone(140, 0.5, 'sawtooth', 0.22, 32);
      tone(70, 0.6, 'sine', 0.3, 28);
    },
    win() {
      tone(523, 0.14, 'triangle', 0.16);
      setTimeout(() => tone(659, 0.14, 'triangle', 0.16), 130);
      setTimeout(() => tone(784, 0.28, 'triangle', 0.18), 260);
    },
  };
}
