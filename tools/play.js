// Scripted play-test: node tools/play.js <scenario> [outDir]
// Drives the real game with keyboard input in headless Chromium and logs the hero's state.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const KEY = { L: 'KeyA', R: 'KeyD', J: 'Space', D: 'ShiftLeft', A: 'KeyJ', B: 'KeyE', S: 'KeyS' };
const S = require('./scenarios.js');
(async () => {
  const srv = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); res.end(d); } }); }).listen(0);
  const [name, out = '.'] = process.argv.slice(2), sc = S[name];
  if (!sc) { console.log('scenarios:', Object.keys(S).join(' ')); process.exit(1); }
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: +(process.env.W || 640), height: +(process.env.H || 360) }, deviceScaleFactor: 1 });
  pg.on('console', (m) => { const t = m.text(); if (!t.includes('GL Driver')) console.log('[' + m.type() + ']', t.slice(0, 400)); });
  pg.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 1200)));
  await pg.goto(`http://localhost:${srv.address().port}/index.html${sc.q || '?q=low'}`);
  await pg.waitForFunction(() => window.__frames > 2, null, { timeout: 90000 });
  const st = () => pg.evaluate(() => { const g = window.__game, p = g.player; return `x=${p.x.toFixed(0)} y=${p.y.toFixed(0)} hp=${p.hp} en=${p.energy} st=${p.state} gnd=${p.onGround} dead=${p.dead} aw=${g.awaken.toFixed(2)} seeds=${g.stats.seeds} fps~${(window.__fps || 0).toFixed(0)}`; });
  // all waits are in game time, so the test behaves the same however slow software rendering is
  const gwait = async (ms) => { const t0 = await pg.evaluate(() => window.__game.time); await pg.waitForFunction((t) => window.__game.time >= t, t0 + ms / 1000, { timeout: 180000, polling: 16 }); };
  if (process.env.TRACE) await pg.evaluate((v) => { window.__trace = v; }, +process.env.TRACE);
  for (const step of sc.steps) {
    const [op, a, c] = step;
    if (op === 'wait') await gwait(a);
    else if (op === 'down') await pg.keyboard.down(KEY[a] || a);
    else if (op === 'up') await pg.keyboard.up(KEY[a] || a);
    else if (op === 'tap') { await pg.keyboard.down(KEY[a] || a); await gwait(c || 70); await pg.keyboard.up(KEY[a] || a); }
    else if (op === 'hold') { await pg.keyboard.down(KEY[a] || a); await gwait(c); await pg.keyboard.up(KEY[a] || a); }
    else if (op === 'tp') await pg.evaluate(([x, y]) => { const g = window.__game; g.player.place(x, y); g.cam.snap(g.player); if (x > 6000) g.ensureZone(1, true); if (x > 10800) g.ensureZone(2, true); }, [a, c]);
    else if (op === 'js') await pg.evaluate(a);
    else if (op === 'bot') { // ['bot', '(g,p,K,s,t)=>...', maxGameSeconds] — a per-frame controller poking the key set directly
      const r = await pg.evaluate(([src, maxT]) => new Promise((res) => { const fn = eval(src), g = window.__game, t0 = g.time, K = g.input.keys, s = {};
        let nt = 0; const TR = window.__trace; const tick = () => { let r; const p = g.player, tt = g.time - t0; if (TR && tt >= nt) { nt = tt + TR; console.log(tt.toFixed(2), p.x.toFixed(0), p.y.toFixed(0), p.state, 'w' + p.wallDir, 'vx' + p.vx.toFixed(0), 'vy' + p.vy.toFixed(0), [...K].join('+')); } try { r = fn(g, g.player, K, s, g.time - t0); } catch (e) { r = 'ERR ' + e.message; } if (r || g.time - t0 > maxT) { for (const k of ['KeyA', 'KeyD', 'Space', 'ShiftLeft', 'KeyJ', 'KeyE', 'KeyS']) K.delete(k); res(r || 'timeout'); } else requestAnimationFrame(tick); }; tick(); }), [a, c || 20]);
      console.log('bot -> ' + r + ' :: ' + await st());
    }
    else if (op === 'log') console.log((a || '') + ' :: ' + await st());
    else if (op === 'shot') await pg.screenshot({ path: path.join(out, a + '.png') });
    else if (op === 'until') { // ['until', jsCondition, timeoutMs]
      const ok = await pg.waitForFunction(a, null, { timeout: c || 10000 }).then(() => true).catch(() => false); if (!ok) console.log('TIMEOUT waiting for', a, '::', await st());
    }
  }
  await b.close(); srv.close();
})();
