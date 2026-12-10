// ASCII dump of the collision grid: node tools/map.js x0 y0 x1 y1 [step]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const srv = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': mime[path.extname(p)] }); res.end(d); } }); }).listen(0);
  const [x0, y0, x1, y1, st = 8] = process.argv.slice(2).map(Number);
  const b = await chromium.launch(); const pg = await b.newPage();
  pg.on('pageerror', (e) => console.log(e.message));
  await pg.goto(`http://localhost:${srv.address().port}/index.html?q=low&skip=1`);
  await pg.waitForFunction(() => window.__frames > 2, null, { timeout: 90000 });
  const out = await pg.evaluate(([x0, y0, x1, y1, st]) => { const t = window.__game.terrain; let s = ''; for (let y = y0; y <= y1; y += st * 2) { s += String(y).padStart(5) + ' '; for (let x = x0; x <= x1; x += st) { let c = t.solidAt(x, y) ? '#' : ' '; for (const o of t.oneways) if (o.on && x >= o.x0 && x <= o.x1 && Math.abs(o.y - y) < st) c = '='; s += c; } s += '\n'; } return s; }, [x0, y0, x1, y1, st]);
  console.log('x: ' + x0 + ' .. ' + x1 + ' step ' + st); console.log(out);
  await b.close(); srv.close();
})();
