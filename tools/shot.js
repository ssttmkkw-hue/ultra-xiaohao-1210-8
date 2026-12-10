// Usage: node tools/shot.js out.png "?x=1500&y=1000" [width height] [waitMs]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
(async () => {
  const srv = http.createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); res.end(d); } });
  }).listen(0);
  const port = srv.address().port;
  const [out, query = '', w = 1280, h = 720, wait = 1500] = process.argv.slice(2);
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  pg.on('console', (m) => console.log('[' + m.type() + ']', m.text().slice(0, 600)));
  pg.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 1500)));
  await pg.goto(`http://localhost:${port}/index.html${query}`);
  await pg.waitForFunction(() => window.__frames > 2, null, { timeout: 60000 }).catch(() => console.log('no frames'));
  await pg.waitForTimeout(+wait);
  await pg.screenshot({ path: out });
  await b.close(); srv.close();
})();
