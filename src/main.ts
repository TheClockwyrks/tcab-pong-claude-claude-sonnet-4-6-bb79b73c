import { FIELD_W, FIELD_H, DT } from './defs';
import { RNG } from './rng';
import {
  createState, stepSim, startMatch, launchBall, getObstaclePose,
  type SimState,
} from './sim';
import { render, type TrailPoint } from './render';
import {
  setMuted, getMuted,
  playPaddleHit, playWallBounce, playObstacleBounce, playPoint,
} from './audio';

// ---- Canvas setup ----
const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
canvas.width = FIELD_W;
canvas.height = FIELD_H;

function fitCanvas(): void {
  const wr = window.innerWidth / FIELD_W;
  const hr = window.innerHeight / FIELD_H;
  const scale = Math.min(wr, hr);
  const w = Math.round(FIELD_W * scale);
  const h = Math.round(FIELD_H * scale);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// ---- Game state ----
const rng = new RNG();
const state: SimState = createState();
const trail: TrailPoint[] = [];
const TRAIL_MAX = 20;

// ---- Input ----
const keys = {
  held: new Set<string>(),
  justPressed: new Set<string>(),
};

function injectKeyDown(code: string): void {
  if (!keys.held.has(code)) {
    keys.held.add(code);
    keys.justPressed.add(code);
    handleInstantKeys(code);
  }
}
function injectKeyUp(code: string): void {
  keys.held.delete(code);
}
function injectPress(code: string): void {
  injectKeyDown(code);
  injectKeyUp(code);
}

function handleInstantKeys(code: string): void {
  // These are processed in stepSim via justPressed, not here
}

document.addEventListener('keydown', (e) => {
  // Prevent default for game keys
  const gameCodes = new Set([
    'ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
    'KeyW','KeyS','KeyA','KeyD',
    'Enter','Space','Escape','KeyP','KeyM','Backquote',
  ]);
  if (gameCodes.has(e.code)) e.preventDefault();
  injectKeyDown(e.code);
});
document.addEventListener('keyup', (e) => {
  injectKeyUp(e.code);
});

// ---- Game loop ----
let manualMode = false;
let lastTimestamp = -1;
let accumulator = 0;

function doPhysicsStep(): void {
  stepSim(state, keys, rng);
  keys.justPressed.clear();

  // Handle audio events
  if (!state.muted) {
    for (const ev of state.events) {
      if (ev.type === 'paddleHit')       playPaddleHit();
      else if (ev.type === 'wallBounce') playWallBounce();
      else if (ev.type === 'obstacleBounce') playObstacleBounce();
      else if (ev.type === 'point')      playPoint();
    }
  }

  // Update trail
  if (!state.ball.held && (state.screen === 'playing' || state.screen === 'countdown')) {
    trail.push({ x: state.ball.x, y: state.ball.y });
    if (trail.length > TRAIL_MAX) trail.shift();
  } else if (state.ball.held) {
    trail.length = 0;
  }

  // Sync mute state
  setMuted(state.muted);
}

function gameLoop(timestamp: number): void {
  requestAnimationFrame(gameLoop);

  if (lastTimestamp < 0) lastTimestamp = timestamp;
  const elapsed = Math.min(timestamp - lastTimestamp, 100); // cap to avoid spiral
  lastTimestamp = timestamp;

  if (!manualMode) {
    accumulator += elapsed;
    const tickMs = DT * 1000;
    while (accumulator >= tickMs) {
      doPhysicsStep();
      accumulator -= tickMs;
    }
  }

  render(ctx, state, trail);
}

requestAnimationFrame(gameLoop);

// ---- window.__carom API ----
declare global {
  interface Window {
    __carom: CaromAPI;
  }
}

interface CaromAPI {
  version: number;
  reset(options?: { seed?: number }): void;
  step(ticks: number): void;
  setAutoStep(enabled: boolean): void;
  snapshot(): object;
  startMatch(mode: 'solo' | 'versus'): void;
  serve(): void;
  setScore(p1: number, p2: number): void;
  setPaddle(side: 'left' | 'right', st: { cy?: number; vy?: number }): void;
  setBall(index: number, st: { x?: number; y?: number; vx?: number; vy?: number; spin?: number }): void;
  setAiControl(enabled: boolean): void;
  setObstacleClock(t: number): void;
  keyDown(code: string): void;
  keyUp(code: string): void;
  press(code: string): void;
}

function enterControlMode(): void {
  state.controlMode = true;
  state.obstacleClockFrozen = true;
}

window.__carom = {
  version: 1,

  reset(options?: { seed?: number }): void {
    if (options?.seed !== undefined) rng.reseed(options.seed);
    Object.assign(state, createState());
    trail.length = 0;
    accumulator = 0;
    manualMode = true;
  },

  step(ticks: number): void {
    if (!Number.isInteger(ticks) || ticks < 0) {
      throw new Error('step(ticks): ticks must be a non-negative integer');
    }
    manualMode = true;
    for (let i = 0; i < ticks; i++) doPhysicsStep();
  },

  setAutoStep(enabled: boolean): void {
    manualMode = !enabled;
    if (!enabled) accumulator = 0;
  },

  snapshot(): object {
    const b = state.ball;
    const obs = [0, 1].map(i => getObstaclePose(state.obstacleClock, i));
    return {
      version: 1,
      screen: state.screen,
      mode: state.mode,
      score: { p1: state.score.p1, p2: state.score.p2 },
      winner: state.winner,
      muted: state.muted,
      paddles: {
        left:  { cy: state.paddles.left.cy,  vy: state.paddles.left.vy },
        right: { cy: state.paddles.right.cy, vy: state.paddles.right.vy },
      },
      ball: {
        x: b.x, y: b.y, vx: b.vx, vy: b.vy,
        speed: Math.hypot(b.vx, b.vy),
        spin: b.spin,
        held: b.held,
      },
      obstacles: obs,
      simTime: state.simTime,
    };
  },

  startMatch(mode: 'solo' | 'versus'): void {
    startMatch(state, mode, rng);
    enterControlMode();
    manualMode = true;
  },

  serve(): void {
    if (state.screen === 'countdown' || state.screen === 'playing') {
      launchBall(state, rng);
      state.screen = 'playing';
    }
  },

  setScore(p1: number, p2: number): void {
    enterControlMode();
    state.score.p1 = p1;
    state.score.p2 = p2;
  },

  setPaddle(side: 'left' | 'right', st: { cy?: number; vy?: number }): void {
    enterControlMode();
    const p = side === 'left' ? state.paddles.left : state.paddles.right;
    if (st.cy !== undefined) p.cy = st.cy;
    if (st.vy !== undefined) p.vy = st.vy;
  },

  setBall(index: number, st: { x?: number; y?: number; vx?: number; vy?: number; spin?: number }): void {
    if (index !== 0) throw new Error('setBall: index must be 0');
    enterControlMode();
    const b = state.ball;
    if (st.x  !== undefined) b.x  = st.x;
    if (st.y  !== undefined) b.y  = st.y;
    if (st.vx !== undefined) b.vx = st.vx;
    if (st.vy !== undefined) b.vy = st.vy;
    if (st.spin !== undefined) b.spin = st.spin;
    b.held = false;
  },

  setAiControl(enabled: boolean): void {
    enterControlMode();
    state.aiControlEnabled = enabled;
  },

  setObstacleClock(t: number): void {
    enterControlMode();
    state.obstacleClock = t;
  },

  keyDown(code: string): void { injectKeyDown(code); },
  keyUp(code: string): void  { injectKeyUp(code); },
  press(code: string): void  { injectPress(code); },
};
