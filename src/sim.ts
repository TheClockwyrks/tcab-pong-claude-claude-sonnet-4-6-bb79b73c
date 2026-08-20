import {
  FIELD_W, FIELD_H, BALL_R, PADDLE_HW, PADDLE_HH,
  PADDLE_L_CX, PADDLE_R_CX, PADDLE_CLAMP_MIN, PADDLE_CLAMP_MAX,
  PADDLE_SPEED, SERVE_SPEED, SPEED_CAP, SPEED_MUL,
  SPIN_MAX, SPIN_HALF_LIFE, SPIN_IMPART, BOUNCE_ANGLE_MAX_DEG,
  AI_SPEED, AI_DEADZONE, AI_DELAY_TICKS,
  OBSTACLE_HW, OBSTACLE_HH, OBSTACLE_AMP, OBSTACLE_PERIOD, OBSTACLE_ROT_DEG_PER_S,
  COUNTDOWN_DURATION, WIN_SCORE, DT,
  type Screen, type Mode, type Side, type Ball, type Paddle, type ObstaclePose, type SimEvent,
} from './defs';
import { RNG } from './rng';

export interface SimState {
  screen: Screen;
  mode: Mode | null;
  score: { p1: number; p2: number };
  paddles: { left: Paddle; right: Paddle };
  ball: Ball;
  obstacleClock: number;
  simTime: number;
  countdownTimer: number;
  winner: Side | null;
  muted: boolean;
  menuSel: number;        // 0=SOLO, 1=VERSUS, 2=HOW TO PLAY
  pauseSel: number;       // 0=RESUME, 1=RESTART, 2=QUIT
  matchoverSel: number;   // 0=PLAY AGAIN, 1=MENU
  lastScoredSide: Side;   // who was scored on → serve toward them
  controlMode: boolean;   // API controls paddles
  obstacleClockFrozen: boolean;
  aiControlEnabled: boolean;
  aiDelayBuf: number[];   // ring buffer of ball.y for AI delay
  debugOverlay: boolean;
  events: SimEvent[];
}

export function getObstaclePose(clock: number, idx: number): ObstaclePose {
  const phase = (2 * Math.PI * clock) / OBSTACLE_PERIOD;
  const theta = (OBSTACLE_ROT_DEG_PER_S * clock * Math.PI) / 180;
  if (idx === 0) {
    return { cx: 490, cy: 220 + OBSTACLE_AMP * Math.sin(phase), theta };
  } else {
    return { cx: 790, cy: 500 - OBSTACLE_AMP * Math.sin(phase), theta };
  }
}

export function createState(): SimState {
  return {
    screen: 'title',
    mode: null,
    score: { p1: 0, p2: 0 },
    paddles: {
      left: { cy: 360, vy: 0 },
      right: { cy: 360, vy: 0 },
    },
    ball: { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true },
    obstacleClock: 0,
    simTime: 0,
    countdownTimer: 0,
    winner: null,
    muted: false,
    menuSel: 0,
    pauseSel: 0,
    matchoverSel: 0,
    lastScoredSide: 'left',
    controlMode: false,
    obstacleClockFrozen: false,
    aiControlEnabled: false,
    aiDelayBuf: [],
    debugOverlay: false,
    events: [],
  };
}

export interface KeySet {
  held: Set<string>;
  justPressed: Set<string>;
}

export function stepSim(state: SimState, keys: KeySet, rng: RNG): void {
  state.events = [];

  const jp = keys.justPressed;

  // Mute toggle on any screen
  if (jp.has('KeyM')) state.muted = !state.muted;

  // Debug overlay toggle
  if (jp.has('Backquote')) state.debugOverlay = !state.debugOverlay;

  switch (state.screen) {
    case 'title':    stepTitle(state, keys, rng); break;
    case 'howto':    stepHowto(state, keys); break;
    case 'countdown': stepCountdown(state, keys, rng); break;
    case 'playing':  stepPlaying(state, keys, rng); break;
    case 'paused':   stepPaused(state, keys, rng); break;
    case 'matchover': stepMatchover(state, keys, rng); break;
  }
}

function stepTitle(state: SimState, keys: KeySet, rng: RNG): void {
  const jp = keys.justPressed;
  const ITEMS = 3;
  if (jp.has('ArrowUp') || jp.has('KeyW'))
    state.menuSel = (state.menuSel - 1 + ITEMS) % ITEMS;
  if (jp.has('ArrowDown') || jp.has('KeyS'))
    state.menuSel = (state.menuSel + 1) % ITEMS;
  if (jp.has('Enter') || jp.has('Space')) {
    if (state.menuSel === 0) startMatch(state, 'solo', rng);
    else if (state.menuSel === 1) startMatch(state, 'versus', rng);
    else if (state.menuSel === 2) state.screen = 'howto';
  }
}

function stepHowto(state: SimState, keys: KeySet): void {
  const jp = keys.justPressed;
  if (jp.has('Escape') || jp.has('KeyP') || jp.has('Enter') || jp.has('Space')) {
    state.screen = 'title';
  }
}

function stepCountdown(state: SimState, keys: KeySet, rng: RNG): void {
  const jp = keys.justPressed;
  if (jp.has('Escape') || jp.has('KeyP')) {
    state.screen = 'paused';
    return;
  }

  state.simTime += DT;
  if (!state.obstacleClockFrozen) state.obstacleClock += DT;

  state.countdownTimer -= DT;
  if (state.countdownTimer <= 0) {
    launchBall(state, rng);
    state.screen = 'playing';
  }
}

function stepPlaying(state: SimState, keys: KeySet, rng: RNG): void {
  const jp = keys.justPressed;
  if (jp.has('Escape') || jp.has('KeyP')) {
    state.screen = 'paused';
    return;
  }

  state.simTime += DT;
  if (!state.controlMode && !state.obstacleClockFrozen) {
    state.obstacleClock += DT;
  }

  movePaddles(state, keys);
  if (!state.ball.held) {
    physicsStep(state);
    checkScoring(state, rng);
  }
}

function stepPaused(state: SimState, keys: KeySet, rng: RNG): void {
  const jp = keys.justPressed;
  const ITEMS = 3;
  if (jp.has('ArrowUp') || jp.has('KeyW'))
    state.pauseSel = (state.pauseSel - 1 + ITEMS) % ITEMS;
  if (jp.has('ArrowDown') || jp.has('KeyS'))
    state.pauseSel = (state.pauseSel + 1) % ITEMS;
  if (jp.has('Enter') || jp.has('Space')) {
    if (state.pauseSel === 0) { state.screen = 'playing'; }
    else if (state.pauseSel === 1) { startMatch(state, state.mode!, rng); }
    else if (state.pauseSel === 2) { state.screen = 'title'; state.menuSel = 0; }
  }
  if (jp.has('Escape')) { state.screen = 'playing'; }
}

function stepMatchover(state: SimState, keys: KeySet, rng: RNG): void {
  const jp = keys.justPressed;
  const ITEMS = 2;
  if (jp.has('ArrowUp') || jp.has('KeyW'))
    state.matchoverSel = (state.matchoverSel - 1 + ITEMS) % ITEMS;
  if (jp.has('ArrowDown') || jp.has('KeyS'))
    state.matchoverSel = (state.matchoverSel + 1) % ITEMS;
  if (jp.has('Enter') || jp.has('Space')) {
    if (state.matchoverSel === 0) { startMatch(state, state.mode!, rng); }
    else { state.screen = 'title'; state.menuSel = 0; }
  }
}

// ---- helpers ----

export function startMatch(state: SimState, mode: Mode, rng: RNG): void {
  state.mode = mode;
  state.screen = 'countdown';
  state.score = { p1: 0, p2: 0 };
  state.winner = null;
  state.paddles.left = { cy: 360, vy: 0 };
  state.paddles.right = { cy: 360, vy: 0 };
  state.obstacleClock = 0;
  state.obstacleClockFrozen = false;
  state.simTime = 0;
  state.lastScoredSide = 'left'; // first serve toward p1
  state.aiDelayBuf = [];
  state.controlMode = false;
  state.aiControlEnabled = false;
  state.pauseSel = 0;
  state.ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true };
  state.countdownTimer = COUNTDOWN_DURATION;
}

export function launchBall(state: SimState, rng: RNG): void {
  const dirX = state.lastScoredSide === 'left' ? -1 : 1;
  const angleDeg = 10 + rng.next() * 20;
  const angleSign = rng.next() < 0.5 ? 1 : -1;
  const angle = angleSign * angleDeg * (Math.PI / 180);
  state.ball = {
    x: 640, y: 360,
    vx: dirX * SERVE_SPEED * Math.cos(angle),
    vy: SERVE_SPEED * Math.sin(angle),
    spin: 0, held: false,
  };
}

function checkWinner(score: { p1: number; p2: number }): Side | null {
  const d = score.p1 - score.p2;
  if (score.p1 >= WIN_SCORE && d >= 2) return 'left';
  if (score.p2 >= WIN_SCORE && d <= -2) return 'right';
  return null;
}

function checkScoring(state: SimState, rng: RNG): void {
  const b = state.ball;
  let scored = false;
  if (b.x < 0) {
    state.score.p2++;
    state.lastScoredSide = 'left'; // p1 was scored on
    scored = true;
  } else if (b.x > FIELD_W) {
    state.score.p1++;
    state.lastScoredSide = 'right'; // p2 was scored on
    scored = true;
  }
  if (scored) {
    state.events.push({ type: 'point' });
    const winner = checkWinner(state.score);
    if (winner) {
      state.winner = winner;
      state.screen = 'matchover';
      state.matchoverSel = 0;
    } else {
      state.screen = 'countdown';
      state.ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true };
      state.countdownTimer = COUNTDOWN_DURATION;
    }
  }
}

// ---- paddle movement ----

function movePaddles(state: SimState, keys: KeySet): void {
  const h = keys.held;

  // Left paddle
  if (!state.controlMode) {
    const up = h.has('KeyW') || (state.mode === 'solo' && h.has('ArrowUp'));
    const down = h.has('KeyS') || (state.mode === 'solo' && h.has('ArrowDown'));
    if (up)        state.paddles.left.vy = -PADDLE_SPEED;
    else if (down) state.paddles.left.vy = PADDLE_SPEED;
    else           state.paddles.left.vy = 0;
  }
  state.paddles.left.cy = Math.max(PADDLE_CLAMP_MIN,
    Math.min(PADDLE_CLAMP_MAX, state.paddles.left.cy + state.paddles.left.vy * DT));

  // Right paddle
  if (!state.controlMode) {
    if (state.mode === 'versus') {
      const up = h.has('ArrowUp');
      const down = h.has('ArrowDown');
      if (up)        state.paddles.right.vy = -PADDLE_SPEED;
      else if (down) state.paddles.right.vy = PADDLE_SPEED;
      else           state.paddles.right.vy = 0;
    } else {
      updateAI(state);
    }
  } else if (state.aiControlEnabled && state.mode === 'solo') {
    updateAI(state);
  }
  state.paddles.right.cy = Math.max(PADDLE_CLAMP_MIN,
    Math.min(PADDLE_CLAMP_MAX, state.paddles.right.cy + state.paddles.right.vy * DT));
}

function updateAI(state: SimState): void {
  // Push ball.y to delay buffer
  state.aiDelayBuf.push(state.ball.y);
  if (state.aiDelayBuf.length > AI_DELAY_TICKS) state.aiDelayBuf.shift();
  const delayedY = state.aiDelayBuf.length >= AI_DELAY_TICKS
    ? state.aiDelayBuf[0] : state.ball.y;

  const targetY = state.ball.vx > 0 ? delayedY : 360;
  const diff = targetY - state.paddles.right.cy;
  if (Math.abs(diff) < AI_DEADZONE) {
    state.paddles.right.vy = 0;
  } else {
    state.paddles.right.vy = diff > 0 ? AI_SPEED : -AI_SPEED;
  }
}

// ---- physics ----

function physicsStep(state: SimState): void {
  const b = state.ball;
  const speed = Math.hypot(b.vx, b.vy);

  // 1. Spin acceleration (lateral, perpendicular to velocity)
  if (speed > 0.01 && b.spin !== 0) {
    const px = -b.vy / speed;
    const py =  b.vx / speed;
    b.vx += b.spin * px * DT;
    b.vy += b.spin * py * DT;
  }

  // 2. Spin decay
  b.spin *= Math.pow(0.5, DT / SPIN_HALF_LIFE);

  // 3. Advance position
  b.x += b.vx * DT;
  b.y += b.vy * DT;

  // 4. Wall collisions
  if (b.y - BALL_R < 0) {
    b.vy = Math.abs(b.vy);
    b.y = BALL_R;
    state.events.push({ type: 'wallBounce' });
  }
  if (b.y + BALL_R > FIELD_H) {
    b.vy = -Math.abs(b.vy);
    b.y = FIELD_H - BALL_R;
    state.events.push({ type: 'wallBounce' });
  }

  // 5. Obstacle collisions
  for (let i = 0; i < 2; i++) {
    const pose = getObstaclePose(state.obstacleClock, i);
    if (resolveObstacle(b, pose)) {
      state.events.push({ type: 'obstacleBounce' });
    }
  }

  // 6. Paddle collisions
  if (resolvePaddle(b, state.paddles.left, PADDLE_L_CX, true)) {
    state.events.push({ type: 'paddleHit' });
  }
  if (resolvePaddle(b, state.paddles.right, PADDLE_R_CX, false)) {
    state.events.push({ type: 'paddleHit' });
  }
}

function resolvePaddle(b: Ball, p: Paddle, pcx: number, isLeft: boolean): boolean {
  const qx = Math.max(pcx - PADDLE_HW, Math.min(pcx + PADDLE_HW, b.x));
  const qy = Math.max(p.cy - PADDLE_HH, Math.min(p.cy + PADDLE_HH, b.y));
  const dx = b.x - qx, dy = b.y - qy;
  if (dx * dx + dy * dy >= BALL_R * BALL_R) return false;

  // Only bounce if approaching the face
  const approaching = isLeft ? b.vx < 0 : b.vx > 0;
  if (!approaching) {
    // push out without bouncing (rare edge case)
    if (isLeft) b.x = pcx + PADDLE_HW + BALL_R;
    else b.x = pcx - PADDLE_HW - BALL_R;
    return false;
  }

  const offset = Math.max(-1, Math.min(1, (b.y - p.cy) / PADDLE_HH));
  const angle = offset * BOUNCE_ANGLE_MAX_DEG * (Math.PI / 180);
  const spd = Math.min(Math.hypot(b.vx, b.vy) * SPEED_MUL, SPEED_CAP);

  if (isLeft) {
    b.vx = spd * Math.cos(angle);
    b.vy = spd * Math.sin(angle);
    b.x  = pcx + PADDLE_HW + BALL_R;
  } else {
    b.vx = -spd * Math.cos(angle);
    b.vy =  spd * Math.sin(angle);
    b.x  = pcx - PADDLE_HW - BALL_R;
  }

  b.spin = Math.max(-SPIN_MAX, Math.min(SPIN_MAX, b.spin + p.vy * SPIN_IMPART));
  return true;
}

function resolveObstacle(b: Ball, obs: ObstaclePose): boolean {
  const { cx, cy, theta } = obs;
  const hw = OBSTACLE_HW, hh = OBSTACLE_HH;

  const dx = b.x - cx, dy = b.y - cy;
  const cosT = Math.cos(theta), sinT = Math.sin(theta);

  // Into local frame
  const lx =  dx * cosT + dy * sinT;
  const ly = -dx * sinT + dy * cosT;

  // Closest point on rect
  let qx = Math.max(-hw, Math.min(hw, lx));
  let qy = Math.max(-hh, Math.min(hh, ly));

  const sepx = lx - qx, sepy = ly - qy;
  const distSq = sepx * sepx + sepy * sepy;
  if (distSq >= BALL_R * BALL_R) return false;

  // Local normal
  let nlx: number, nly: number;
  const inside = distSq < 1e-8;

  if (inside) {
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    if (px < py) {
      nlx = lx >= 0 ? 1 : -1; nly = 0;
      qx = nlx * hw; qy = ly;
    } else {
      nlx = 0; nly = ly >= 0 ? 1 : -1;
      qx = lx; qy = nly * hh;
    }
  } else {
    const dist = Math.sqrt(distSq);
    nlx = sepx / dist; nly = sepy / dist;
  }

  // Normal in world frame
  const nx = nlx * cosT - nly * sinT;
  const ny = nlx * sinT + nly * cosT;

  // Reflect if moving into surface
  const dotVN = b.vx * nx + b.vy * ny;
  if (dotVN < 0) {
    b.vx -= 2 * dotVN * nx;
    b.vy -= 2 * dotVN * ny;
  }

  // Push ball out: place center at surface + R along normal
  const qwx = cx + qx * cosT - qy * sinT;
  const qwy = cy + qx * sinT + qy * cosT;
  b.x = qwx + nx * BALL_R;
  b.y = qwy + ny * BALL_R;
  return true;
}
