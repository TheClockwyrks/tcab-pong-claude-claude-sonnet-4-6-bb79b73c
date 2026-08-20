import {
  FIELD_W, FIELD_H, BALL_R, PADDLE_HW, PADDLE_HH,
  PADDLE_L_CX, PADDLE_R_CX,
  COLORS, FONT_MONO,
} from './defs';
import { getObstaclePose, type SimState } from './sim';

export interface TrailPoint { x: number; y: number; }

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawGlow(ctx: CanvasRenderingContext2D, color: string, blur: number, fn: () => void): void {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  fn();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
}

function drawPaddle(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  drawGlow(ctx, color, 22, () => {
    ctx.fillStyle = color;
    roundRect(ctx, cx - PADDLE_HW, cy - PADDLE_HH, PADDLE_HW * 2, PADDLE_HH * 2, 5);
    ctx.fill();
  });
}

function drawObstacle(ctx: CanvasRenderingContext2D, cx: number, cy: number, theta: number): void {
  const hw = 10, hh = 70;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(theta);
  drawGlow(ctx, COLORS.obstacle, 20, () => {
    ctx.fillStyle = COLORS.obstacle;
    roundRect(ctx, -hw, -hh, hw * 2, hh * 2, 5);
    ctx.fill();
  });
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawGlow(ctx, COLORS.ball, 18, () => {
    ctx.fillStyle = COLORS.ball;
    ctx.beginPath();
    ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawTrail(ctx: CanvasRenderingContext2D, trail: TrailPoint[]): void {
  if (trail.length < 2) return;
  const n = trail.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); // 0=oldest, 1=newest
    const alpha = t * 0.65;
    const radius = Math.max(0.5, t * BALL_R);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = COLORS.ball;
    ctx.beginPath();
    ctx.arc(trail[i].x, trail[i].y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNet(ctx: CanvasRenderingContext2D): void {
  ctx.setLineDash([20, 15]);
  ctx.strokeStyle = COLORS.net;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(640, 0);
  ctx.lineTo(640, FIELD_H);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawField(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  drawNet(ctx);
}

function drawHUD(ctx: CanvasRenderingContext2D, state: SimState): void {
  // Scores
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `bold 80px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.textPri;
  ctx.globalAlpha = 0.85;
  ctx.fillText(String(state.score.p1), 520, 30);
  ctx.fillText(String(state.score.p2), 760, 30);
  ctx.globalAlpha = 1;

  // Mode label top-left
  ctx.font = `13px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.textSec;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(state.mode === 'solo' ? 'SOLO' : 'VERSUS', 16, 16);
}

function drawGameField(ctx: CanvasRenderingContext2D, state: SimState, trail: TrailPoint[]): void {
  drawField(ctx);

  // Obstacles
  for (let i = 0; i < 2; i++) {
    const p = getObstaclePose(state.obstacleClock, i);
    drawObstacle(ctx, p.cx, p.cy, p.theta);
  }

  // Trail + ball
  if (!state.ball.held) {
    drawTrail(ctx, trail);
    drawBall(ctx, state.ball.x, state.ball.y);
  } else {
    // Draw still ball at center during countdown
    ctx.globalAlpha = 0.5;
    drawBall(ctx, state.ball.x, state.ball.y);
    ctx.globalAlpha = 1;
  }

  // Paddles
  drawPaddle(ctx, PADDLE_L_CX, state.paddles.left.cy, COLORS.p1);
  drawPaddle(ctx, PADDLE_R_CX, state.paddles.right.cy, COLORS.p2);
}

function drawMenuOverlay(ctx: CanvasRenderingContext2D, items: string[], sel: number,
  title?: string, subtitle?: string): void {
  // Semi-transparent overlay
  ctx.fillStyle = 'rgba(11, 14, 20, 0.78)';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  let y = FIELD_H / 2 - (items.length * 52) / 2;

  if (title) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 72px ${FONT_MONO}`;
    drawGlow(ctx, COLORS.p1, 30, () => {
      ctx.fillStyle = COLORS.textPri;
      ctx.fillText(title, FIELD_W / 2, y - 90);
    });
    if (subtitle) {
      ctx.font = `18px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.textSec;
      ctx.fillText(subtitle, FIELD_W / 2, y - 36);
    }
  }

  for (let i = 0; i < items.length; i++) {
    const active = i === sel;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${active ? 'bold ' : ''}28px ${FONT_MONO}`;
    if (active) {
      drawGlow(ctx, COLORS.p1, 15, () => {
        ctx.fillStyle = COLORS.p1;
        ctx.fillText(`> ${items[i]} <`, FIELD_W / 2, y + i * 52);
      });
    } else {
      ctx.fillStyle = COLORS.textSec;
      ctx.fillText(items[i], FIELD_W / 2, y + i * 52);
    }
  }
}

function drawTitle(ctx: CanvasRenderingContext2D, state: SimState): void {
  drawField(ctx);
  // Dim field elements
  ctx.globalAlpha = 0.3;
  for (let i = 0; i < 2; i++) {
    const p = getObstaclePose(0, i);
    drawObstacle(ctx, p.cx, p.cy, p.theta);
  }
  drawPaddle(ctx, PADDLE_L_CX, 360, COLORS.p1);
  drawPaddle(ctx, PADDLE_R_CX, 360, COLORS.p2);
  ctx.globalAlpha = 1;

  drawMenuOverlay(ctx,
    ['SOLO', 'VERSUS', 'HOW TO PLAY'],
    state.menuSel,
    'CAROM',
    'NEON PADDLE DUEL'
  );
}

function drawHowto(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const lines = [
    { text: 'HOW TO PLAY', big: true, color: COLORS.textPri },
    { text: '', big: false, color: COLORS.textSec },
    { text: 'SOLO  — W/S or Up/Down to move your paddle', big: false, color: COLORS.textPri },
    { text: 'VERSUS — P1: W/S  |  P2: Up/Down', big: false, color: COLORS.textPri },
    { text: '', big: false, color: COLORS.textSec },
    { text: 'ESC or P  Pause', big: false, color: COLORS.textSec },
    { text: 'M  Mute toggle     `  Debug overlay', big: false, color: COLORS.textSec },
    { text: '', big: false, color: COLORS.textSec },
    { text: 'SPIN', big: false, color: COLORS.obstacle },
    { text: 'Move your paddle as you hit the ball to', big: false, color: COLORS.textSec },
    { text: 'add spin that curves its flight path.', big: false, color: COLORS.textSec },
    { text: '', big: false, color: COLORS.textSec },
    { text: 'OBSTACLES', big: false, color: COLORS.obstacle },
    { text: 'Two rotating barriers sweep the field.', big: false, color: COLORS.textSec },
    { text: 'Bank shots off them to beat your opponent.', big: false, color: COLORS.textSec },
    { text: '', big: false, color: COLORS.textSec },
    { text: 'First to 11 (lead by 2) wins.', big: false, color: COLORS.textPri },
    { text: '', big: false, color: COLORS.textSec },
    { text: 'ENTER or ESC to return', big: false, color: COLORS.textSec },
  ];

  let y = 60;
  for (const line of lines) {
    if (line.big) {
      ctx.font = `bold 48px ${FONT_MONO}`;
      ctx.fillStyle = line.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      drawGlow(ctx, COLORS.p1, 20, () => ctx.fillText(line.text, FIELD_W / 2, y));
      y += 58;
    } else {
      ctx.font = `18px ${FONT_MONO}`;
      ctx.fillStyle = line.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(line.text, FIELD_W / 2, y);
      y += 26;
    }
  }
}

function drawCountdown(ctx: CanvasRenderingContext2D, state: SimState, trail: TrailPoint[]): void {
  drawGameField(ctx, state, trail);

  const num = Math.ceil(state.countdownTimer);
  const alpha = Math.min(1, state.countdownTimer * 3);

  ctx.globalAlpha = alpha * 0.9;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 120px ${FONT_MONO}`;
  drawGlow(ctx, COLORS.p1, 40, () => {
    ctx.fillStyle = COLORS.textPri;
    ctx.fillText(String(num), FIELD_W / 2, FIELD_H / 2 - 60);
  });
  ctx.globalAlpha = 0.6;
  ctx.font = `18px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.textSec;
  ctx.fillText('READY', FIELD_W / 2, FIELD_H / 2 + 30);
  ctx.globalAlpha = 1;
}

function drawPlaying(ctx: CanvasRenderingContext2D, state: SimState, trail: TrailPoint[]): void {
  drawGameField(ctx, state, trail);
  drawHUD(ctx, state);
}

function drawPaused(ctx: CanvasRenderingContext2D, state: SimState, trail: TrailPoint[]): void {
  drawGameField(ctx, state, trail);
  drawHUD(ctx, state);
  drawMenuOverlay(ctx, ['RESUME', 'RESTART', 'QUIT TO MENU'], state.pauseSel, 'PAUSED');
}

function drawMatchover(ctx: CanvasRenderingContext2D, state: SimState): void {
  drawField(ctx);
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 2; i++) {
    const p = getObstaclePose(state.obstacleClock, i);
    drawObstacle(ctx, p.cx, p.cy, p.theta);
  }
  drawPaddle(ctx, PADDLE_L_CX, state.paddles.left.cy, COLORS.p1);
  drawPaddle(ctx, PADDLE_R_CX, state.paddles.right.cy, COLORS.p2);
  ctx.globalAlpha = 1;

  const winnerColor = state.winner === 'left' ? COLORS.p1 : COLORS.p2;
  const winnerLabel = state.winner === 'left'
    ? (state.mode === 'solo' ? 'YOU WIN' : 'PLAYER 1 WINS')
    : (state.mode === 'solo' ? 'AI WINS' : 'PLAYER 2 WINS');

  // Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 64px ${FONT_MONO}`;
  drawGlow(ctx, winnerColor, 30, () => {
    ctx.fillStyle = winnerColor;
    ctx.fillText(winnerLabel, FIELD_W / 2, 200);
  });

  // Score
  ctx.font = `bold 48px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.textPri;
  ctx.globalAlpha = 0.9;
  ctx.fillText(`${state.score.p1}  —  ${state.score.p2}`, FIELD_W / 2, 290);
  ctx.globalAlpha = 1;

  // Menu
  const menuY = 400;
  const items = ['PLAY AGAIN', 'MENU'];
  for (let i = 0; i < items.length; i++) {
    const active = i === state.matchoverSel;
    ctx.font = `${active ? 'bold ' : ''}28px ${FONT_MONO}`;
    if (active) {
      drawGlow(ctx, COLORS.p1, 15, () => {
        ctx.fillStyle = COLORS.p1;
        ctx.fillText(`> ${items[i]} <`, FIELD_W / 2, menuY + i * 52);
      });
    } else {
      ctx.fillStyle = COLORS.textSec;
      ctx.fillText(items[i], FIELD_W / 2, menuY + i * 52);
    }
  }
}

function drawDebugOverlay(ctx: CanvasRenderingContext2D, state: SimState): void {
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(8, 8, 380, 220);

  ctx.font = `13px ${FONT_MONO}`;
  ctx.fillStyle = '#a8e6cf';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const b = state.ball;
  const spd = Math.hypot(b.vx, b.vy);
  const lines = [
    `screen: ${state.screen}   mode: ${state.mode ?? '-'}`,
    `score:  P1=${state.score.p1}  P2=${state.score.p2}`,
    `ball:   x=${b.x.toFixed(1)} y=${b.y.toFixed(1)}`,
    `        vx=${b.vx.toFixed(1)} vy=${b.vy.toFixed(1)}`,
    `        speed=${spd.toFixed(1)}  spin=${b.spin.toFixed(1)}`,
    `        held=${b.held}`,
    `paddle.L cy=${state.paddles.left.cy.toFixed(1)} vy=${state.paddles.left.vy.toFixed(0)}`,
    `paddle.R cy=${state.paddles.right.cy.toFixed(1)} vy=${state.paddles.right.vy.toFixed(0)}`,
    `obsClock=${state.obstacleClock.toFixed(2)}  simTime=${state.simTime.toFixed(2)}`,
    `muted=${state.muted}`,
  ];
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], 16, 16 + i * 18);
  }
}

export function render(ctx: CanvasRenderingContext2D, state: SimState, trail: TrailPoint[]): void {
  ctx.clearRect(0, 0, FIELD_W, FIELD_H);

  switch (state.screen) {
    case 'title':     drawTitle(ctx, state); break;
    case 'howto':     drawHowto(ctx); break;
    case 'countdown': drawCountdown(ctx, state, trail); break;
    case 'playing':   drawPlaying(ctx, state, trail); break;
    case 'paused':    drawPaused(ctx, state, trail); break;
    case 'matchover': drawMatchover(ctx, state); break;
  }

  if (state.debugOverlay) drawDebugOverlay(ctx, state);
}
