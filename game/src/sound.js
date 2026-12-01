// Lanternfall's sounds: tiny WebAudio synth blips, no audio files.
// Everything is generated, so the game loads nothing over the network.
// M toggles mute; the first user gesture unlocks the audio context.
export function createSound() {
  let ctx = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function noise(dur, vol = 0.08, lowpass = 1200) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  const sounds = {
    chop() { noise(0.09, 0.16, 700); tone(140, 0.08, 'triangle', 0.1, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.1, 990); },
    eat() { tone(420, 0.12, 'sine', 0.1, 300); tone(520, 0.1, 'sine', 0.07, 380); },
    build() { tone(220, 0.12, 'square', 0.06, 330); noise(0.12, 0.1, 900); },
    hit() { tone(180, 0.15, 'sawtooth', 0.1, 90); noise(0.1, 0.12, 500); },
    hurt() { tone(320, 0.25, 'sawtooth', 0.12, 110); },
    wolfDown() { tone(240, 0.3, 'sawtooth', 0.1, 60); tone(120, 0.35, 'triangle', 0.1, 50); },
    howl() { tone(520, 0.9, 'sine', 0.05, 760); },
    cook() { noise(0.25, 0.1, 2000); tone(880, 0.12, 'sine', 0.06, 1100); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.1), i * 140)); },
    over() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.09), i * 170)); },
    click() { tone(700, 0.05, 'sine', 0.06); },
  };

  function unlock() {
    ensure();
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function startCrackle() {
    if (crackleTimer !== null || muted) return;
    crackleTimer = window.setInterval(() => {
      if (!muted && Math.random() < 0.5) noise(0.05, 0.03, 3000);
    }, 320);
  }

  function stopCrackle() {
    if (crackleTimer !== null) {
      window.clearInterval(crackleTimer);
      crackleTimer = null;
    }
  }

  return { ...sounds, unlock, toggleMute, startCrackle, stopCrackle, get muted() { return muted; } };
}
