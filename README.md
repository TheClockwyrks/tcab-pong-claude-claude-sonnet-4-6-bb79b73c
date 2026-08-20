# Carom

A neon top-down paddle duel for the browser. Two paddles face each other across a dark field while a ball ricochets between them, off the top and bottom walls, and off a pair of fixed rotating obstacles in the middle. Score when the ball passes the far edge behind your opponent's paddle.

## What makes it different

**Spin.** Moving your paddle at the moment of contact curves the ball's flight after the hit. A downward swipe bends the ball one way; an upward swipe bends it the other. The motion trail behind the ball makes the curve visible in real time.

**Rotating obstacles.** Two glowing bars sweep and rotate in the middle of the field. Reading them to bank shots around them — or to wrong-foot your opponent — is the heart of the game.

First to 11 points (must lead by at least 2) wins.

## Install

```
npm ci
```

Node.js and npm are the only requirements; no other toolchain needed.

## Development server

```
npm run dev
```

Opens a hot-reloading dev server (Vite) at `http://localhost:5173`.

## Production build

```
npm run build
```

Outputs a self-contained static site to `dist/`. Serve the `dist/` directory at the root of any static file server:

```
npx serve dist
```

## Controls

### Solo (vs AI)

| Action | Keys |
|--------|------|
| Move paddle up | `W` or `↑` |
| Move paddle down | `S` or `↓` |
| Pause / resume | `Esc` or `P` |
| Mute / unmute | `M` |
| Debug overlay | `` ` `` |

### Versus (two players, shared keyboard)

| Player | Up | Down |
|--------|----|------|
| Player 1 (left) | `W` | `S` |
| Player 2 (right) | `↑` | `↓` |

Pause: `Esc` or `P` · Mute: `M` · Debug overlay: `` ` ``

### Menus

`↑` / `↓` or `W` / `S` — navigate · `Enter` or `Space` — confirm · `Esc` — back

## Automation API

The game exposes `window.__carom` for scripting and testing:

```js
const api = window.__carom;

api.reset({ seed: 42 });       // reset to title, seed the RNG
api.startMatch('solo');        // or 'versus'
api.serve();                   // launch ball immediately
api.setScore(10, 9);          // set scores directly
api.setPaddle('left', { cy: 300, vy: -720 });   // pose/move a paddle
api.setBall(0, { x: 640, y: 360, vx: 500, vy: -100, spin: 200 });
api.setObstacleClock(1.5);    // set obstacle pose
api.step(120);                 // advance 120 simulation ticks (1 second)
api.setAutoStep(true);        // hand control back to the animation loop
const s = api.snapshot();     // read game state
```

See `specs/instrumentation.md` for the full API reference.
