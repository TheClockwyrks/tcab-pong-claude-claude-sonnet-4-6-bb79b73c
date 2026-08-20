// Game constants and types

export const FIELD_W = 1280;
export const FIELD_H = 720;
export const BALL_R = 11;
export const PADDLE_HW = 8;
export const PADDLE_HH = 55;
export const PADDLE_L_CX = 56;
export const PADDLE_R_CX = 1224;
export const PADDLE_CLAMP_MIN = 55;
export const PADDLE_CLAMP_MAX = 665;
export const PADDLE_SPEED = 720;
export const SERVE_SPEED = 520;
export const SPEED_CAP = 980;
export const SPEED_MUL = 1.04;
export const SPIN_MAX = 900;
export const SPIN_HALF_LIFE = 0.8;
export const SPIN_IMPART = 0.85;
export const BOUNCE_ANGLE_MAX_DEG = 55;
export const AI_SPEED = 560;
export const AI_DEADZONE = 10;
export const AI_DELAY_TICKS = 15;
export const OBSTACLE_HW = 10;
export const OBSTACLE_HH = 70;
export const OBSTACLE_AMP = 80;
export const OBSTACLE_PERIOD = 3.6;
export const OBSTACLE_ROT_DEG_PER_S = 60;
export const COUNTDOWN_DURATION = 1.0;
export const WIN_SCORE = 11;
export const DT = 1 / 120;

export const COLORS = {
  bg:       '#0b0e14',
  p1:       '#3ae7c4',
  p2:       '#ff5c8a',
  ball:     '#f2f5f7',
  obstacle: '#ffb454',
  net:      '#243044',
  textPri:  '#e6edf3',
  textSec:  '#8a94a6',
} as const;

export const FONT_MONO = '"Courier New", Courier, monospace';

export type Screen = 'title' | 'howto' | 'countdown' | 'playing' | 'paused' | 'matchover';
export type Mode = 'solo' | 'versus';
export type Side = 'left' | 'right';

export interface Ball {
  x: number; y: number;
  vx: number; vy: number;
  spin: number;
  held: boolean;
}

export interface Paddle {
  cy: number;
  vy: number;
}

export interface ObstaclePose {
  cx: number; cy: number;
  theta: number; // radians
}

export interface SimEvent {
  type: 'paddleHit' | 'wallBounce' | 'obstacleBounce' | 'point';
}
