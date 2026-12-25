// Okey Masası sunucusu: sayfayı verir ve odalardaki oyuncuları birbirine bağlar.
const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws');
const PUB = path.join(__dirname, 'public'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400).end(); return; }
  const f = path.join(PUB, p === '/' ? 'index.html' : p);
  if (!f.startsWith(PUB + path.sep)) { r.writeHead(403).end(); return; }
  fs.readFile(f, (e, d) => e ? r.writeHead(404).end('Bulunamadı') : r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(d));
});
const rooms = new Map(); let next = 1;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384 });
const tell = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const leave = (ws, n) => { const r = rooms.get(n); if (!r || !r.delete(ws)) return; ws.in.delete(n); for (const o of r.keys()) tell(o, { r: n, del: ws.id }); if (!r.size) rooms.delete(n); };
wss.on('connection', ws => {
  ws.id = 'k' + (next++).toString(36) + Math.random().toString(36).slice(2, 8); ws.in = new Set(); ws.alive = true; ws.budget = 60;
  ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  ws.on('message', b => {
    if (ws.budget-- <= 0) return; let m; try { m = JSON.parse(b); } catch { return; } if (!m || typeof m !== 'object') return;
    const ok = n => typeof n === 'string' && /^[a-z0-9-]{1,48}$/.test(n);
    if (ok(m.j) && ws.in.size < 6) { if (!rooms.has(m.j)) rooms.set(m.j, new Map()); const r = rooms.get(m.j); if (!r.has(ws)) { r.set(ws, {}); ws.in.add(m.j); for (const o of r.keys()) if (o !== ws) tell(o, { r: m.j, set: [ws.id, {}] }); } tell(ws, { r: m.j, me: ws.id, all: [...r].map(([o, d]) => [o.id, d]) }); }
    else if (ok(m.p) && ws.in.has(m.p) && m.d && typeof m.d === 'object') { const r = rooms.get(m.p); r.set(ws, m.d); for (const o of r.keys()) tell(o, { r: m.p, set: [ws.id, m.d] }); }
    else if (ok(m.l)) leave(ws, m.l);
  });
  ws.on('close', () => { for (const n of [...ws.in]) leave(ws, n); });
});
setInterval(() => { for (const ws of wss.clients) ws.budget = Math.min(60, ws.budget + 30); }, 1000);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 20000);
const port = process.env.PORT || 3000; server.listen(port, () => console.log('Okey Masası hazır: http://localhost:' + port));
