// Proof capture script using project-local Playwright
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const http = require('http');

const DIST = path.join(__dirname, '..', 'dist');
const PROOF = path.join(__dirname, '..', 'proof');
const PORT = 7423;

function serveDir(dir, port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let filePath = path.join(dir, req.url === '/' ? 'index.html' : req.url);
      filePath = filePath.split('?')[0];
      fs.readFile(filePath, (err, data) => {
        if (err) { res.writeHead(404); res.end('Not found'); return; }
        const ext = path.extname(filePath);
        const types = { '.html':'text/html', '.js':'application/javascript',
                        '.css':'text/css', '.wasm':'application/wasm' };
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

const wait = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  if (!fs.existsSync(PROOF)) fs.mkdirSync(PROOF, { recursive: true });

  console.log('Starting static file server...');
  const server = await serveDir(DIST, PORT);
  const BASE = `http://127.0.0.1:${PORT}`;

  console.log('Launching Chromium...');
  const browser = await chromium.launch({ args: ['--no-sandbox'] });

  // ---- title.png ----
  console.log('Capturing title.png...');
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(BASE);
    await wait(600);
    await page.screenshot({ path: path.join(PROOF, 'title.png') });
    await page.close();
  }

  // ---- gameplay.png ----
  console.log('Capturing gameplay.png...');
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(BASE);
    await wait(300);

    await page.evaluate(() => {
      const api = window.__carom;
      api.reset({ seed: 42 });
      api.startMatch('solo');
      api.setScore(5, 4);
      // Set obstacle clock to show them rotated/tilted
      api.setObstacleClock(1.2);
      api.serve();
      api.setPaddle('left',  { cy: 300, vy: -150 });
      api.setPaddle('right', { cy: 420, vy: 80 });
      // Ball moving right with spin, well clear of obstacles/paddles
      api.setBall(0, { x: 640, y: 340, vx: 560, vy: -110, spin: 320 });
      // Step to build up motion trail
      api.step(18);
    });

    await wait(150);
    await page.screenshot({ path: path.join(PROOF, 'gameplay.png') });
    await page.close();
  }

  // ---- game-over.png ----
  console.log('Capturing game-over.png...');
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(BASE);
    await wait(300);

    await page.evaluate(() => {
      const api = window.__carom;
      api.reset({ seed: 7 });
      api.startMatch('solo');
      api.setScore(10, 9); // next score will win for p1
      api.serve();
      // Ball well clear of right paddle (paddle right edge at 1232; ball needs >1243 to clear)
      // Place ball at x=1270 moving right — it will cross x=1280 in 2 steps
      api.setBall(0, { x: 1270, y: 360, vx: 900, vy: 0, spin: 0 });
      api.step(3); // ball exits right → p1 scores → matchover
    });

    await wait(200);
    await page.screenshot({ path: path.join(PROOF, 'game-over.png') });
    await page.close();
  }

  // ---- rally.webm ----
  console.log('Capturing rally.webm...');
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: PROOF, size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
    await page.goto(BASE);
    await wait(400);

    // Set up a live rally with auto-step
    await page.evaluate(() => {
      const api = window.__carom;
      api.reset({ seed: 55 });
      api.startMatch('versus');
      api.setScore(3, 2);
      api.setObstacleClock(0.4);
      api.serve();
      api.setPaddle('left',  { cy: 360, vy: 0 });
      api.setPaddle('right', { cy: 360, vy: 0 });
      api.setBall(0, { x: 400, y: 350, vx: 680, vy: -90, spin: 250 });
      api.setAutoStep(true);
    });

    // Record ~5 seconds of live play
    await wait(5200);
    await page.close();
    await context.close();

    // Rename generated webm
    const files = fs.readdirSync(PROOF).filter(f => f.endsWith('.webm'));
    if (files.length > 0) {
      const latest = files.sort().pop();
      const dest = path.join(PROOF, 'rally.webm');
      if (latest !== 'rally.webm') {
        fs.renameSync(path.join(PROOF, latest), dest);
      }
    }
  }

  await browser.close();
  server.close();
  console.log('Done! Proof artifacts:');
  for (const f of fs.readdirSync(PROOF)) {
    const sz = fs.statSync(path.join(PROOF, f)).size;
    console.log(`  proof/${f}  (${(sz/1024).toFixed(1)} KB)`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
