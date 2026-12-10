// Phone-sized touch check: node tools/mobile.js outDir
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const srv = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': mime[path.extname(p)] }); res.end(d); } }); }).listen(0);
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  pg.on('console', (m) => { if (!m.text().includes('GL Driver')) console.log('[' + m.type() + ']', m.text().slice(0, 300)); });
  pg.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 800)));
  await pg.goto(`http://localhost:${srv.address().port}/index.html?x=2300&y=1080`);
  await pg.waitForFunction(() => window.__frames > 2, null, { timeout: 90000 });
  await pg.touchscreen.tap(400, 200);
  await pg.waitForTimeout(1500);
  const info = await pg.evaluate(() => { const g = window.__game; return { q: g.R.qname, w: g.R.canvas.width, h: g.R.canvas.height, touch: g.input.usedTouch, ui: document.getElementById('ui').className, pad: !!document.querySelector('.pad') && getComputedStyle(document.querySelector('.pad')).display }; });
  console.log(JSON.stringify(info));
  await pg.screenshot({ path: path.join(out, 'mobile.png') });
  // pause menu
  await pg.evaluate(() => window.__game && document.querySelector('.pbtn') && document.querySelector('.pbtn').click());
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: path.join(out, 'mobile_menu.png') });
  await b.close(); srv.close();
})();
