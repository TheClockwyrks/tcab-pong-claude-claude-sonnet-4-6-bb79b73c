let ctx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function blip(freq0: number, freq1: number, dur: number, vol: number, wave: OscillatorType = 'sine'): void {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = wave;
    osc.connect(gain);
    gain.connect(ac.destination);
    const t = ac.currentTime;
    osc.frequency.setValueAtTime(freq0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  } catch { /* ignore audio errors */ }
}

export function initAudio(): void {
  // Audio context starts on first user interaction (handled by getCtx on demand)
}

export function setMuted(m: boolean): void { muted = m; }
export function getMuted(): boolean { return muted; }

export function playPaddleHit(): void {
  blip(900, 500, 0.08, 0.25, 'sine');
}

export function playWallBounce(): void {
  blip(350, 250, 0.05, 0.15, 'square');
}

export function playObstacleBounce(): void {
  blip(500, 300, 0.06, 0.18, 'triangle');
}

export function playPoint(): void {
  blip(700, 150, 0.35, 0.35, 'sine');
}
