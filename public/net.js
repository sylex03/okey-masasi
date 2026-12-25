// Online odalar: taşıma katmanı + masa sahibi (Host) + misafir (Guest).
(function () {
'use strict';
const O = window.Okey, S = crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);

// ---- Kimlik ve şifreleme: eldeki taşları yalnızca sahibi açabilir ----
const Me = {
  init() { return Me.p ||= Me.make(); },
  async make() {
    const alg = { name: 'ECDH', namedCurve: 'P-256' }; let k = store.get('okey-key');
    try { if (k) { Me.priv = await S.importKey('jwk', k.j, alg, false, ['deriveKey']); Me.pub = k.p; } } catch { k = null; }
    if (!k) { const p = await S.generateKey(alg, true, ['deriveKey']); Me.priv = p.privateKey; Me.pub = b64(await S.exportKey('raw', p.publicKey)); store.set('okey-key', { j: await S.exportKey('jwk', p.privateKey), p: Me.pub }); }
    Me.pid = pidOf(Me.pub);
  }
};
const pidOf = pub => String(pub).slice(2, 14), keys = new Map();
const shared = pub => { if (!keys.has(pub)) keys.set(pub, (async () => S.deriveKey({ name: 'ECDH', public: await S.importKey('raw', un(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, Me.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']))()); return keys.get(pub); };
async function seal(pub, o) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await S.encrypt({ name: 'AES-GCM', iv }, await shared(pub), enc.encode(JSON.stringify(o)))); }
async function open(pub, s) { const [a, b] = s.split('.'); return JSON.parse(dec.decode(await S.decrypt({ name: 'AES-GCM', iv: un(a) }, await shared(pub), un(b)))); }

// ---- Taşıma: Claude sayfasında "room", kendi sitende WebSocket sunucusu ----
function wsRoom() {
  let ws, up = false; const rooms = new Map(), conn = new Set();
  const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const mk = name => {
    const r = { name, map: new Map(), mine: {}, fns: new Set(), presence(p) { for (const k in p) if (p[k] === null) delete r.mine[k]; else r.mine[k] = p[k]; clearTimeout(r.tm); r.tm = setTimeout(() => send({ p: name, d: r.mine }), 15); return Promise.resolve(); },
      peers: () => [...r.map].map(([peer, presence]) => ({ peer, presence, sameTab: peer === r.me })), onPeers(f) { r.fns.add(f); setTimeout(() => f({ peers: r.peers() })); return () => r.fns.delete(f); },
      leave() { clearTimeout(r.tm); rooms.delete(name); send({ l: name }); return Promise.resolve(); } };
    rooms.set(name, r); send({ j: name }); return r;
  };
  const go = () => {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    ws.onopen = () => { up = true; for (const r of rooms.values()) { r.map.clear(); send({ j: r.name }); send({ p: r.name, d: r.mine }); } conn.forEach(f => f(true)); };
    ws.onclose = () => { if (up) conn.forEach(f => f(false)); up = false; setTimeout(go, 1500); };
    ws.onmessage = e => { const m = JSON.parse(e.data), r = rooms.get(m.r); if (!r) return; if (m.me) r.me = m.me; if (m.all) r.map = new Map(m.all); if (m.set) r.map.set(m.set[0], m.set[1]); if (m.del) r.map.delete(m.del); const c = { peers: r.peers() }; r.fns.forEach(f => f(c)); };
  };
  go(); const lob = mk('lobi');
  lob.join = async n => rooms.get(n) || mk(n); lob.connected = () => up; lob.onConnection = f => { conn.add(f); setTimeout(() => f(up)); };
  return lob;
}
const Net = {
  lobby: null, state: 'wait', fns: new Set(), rooms: [],
  async init() {
    await Me.init();
    const inClaude = !!(window.claude && window.claude.use);
    Net.inClaude = inClaude;
    let l = null; try { l = inClaude ? await window.claude.use('room') : /^http/.test(location.protocol) ? wsRoom() : null; } catch {}
    if (!l) { set('off'); return; }
    Net.lobby = l;
    const dead = () => set('off');
    l.onConnection(c => set(c ? 'on' : 'wait'), dead);
    l.onPeers(({ peers }) => {
      Net.rooms = peers.filter(p => p.presence && p.presence.lob && typeof p.presence.lob === 'object').map(p => p.presence.lob).filter(r => /^[a-z0-9]{5}$/.test(r.code)).map(r => ({ code: r.code, title: clean(r.title, 24) || 'Masa', host: clean(r.host, 14), mode: r.mode === 'yuzbir' ? 'yuzbir' : 'okey', n: Math.min(4, r.n | 0), lock: !!r.lock, play: !!r.play }));
      Net.online = peers.length; Net.fns.forEach(f => f());
    }, dead);
  },
  on(f) { Net.fns.add(f); }
};
const set = s => { Net.state = s; Net.fns.forEach(f => f()); };

// Arka plandaki sekmede de çalışan saat
let beat = new Set();
try { new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),200)']))).onmessage = () => beat.forEach(f => f()); } catch { setInterval(() => beat.forEach(f => f()), 200); }

const BOTS = ['Hasan Abi', 'Ayşe Teyze', 'Kemal', 'Zeynep', 'Rıza Usta', 'Nermin'];
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');

// ---- Masa sahibi: oyunun tek hakemi ----
class Host {
  constructor(cfg, view) {
    const s = cfg.saved || {};
    Object.assign(this, { cfg, view, isHost: true, solo: cfg.solo, code: cfg.code || newCode(), G: s.G || null, last: new Map(s.last || []), seen: new Map(), no: new Map(), errs: new Map(), chats: new Map(), q: Promise.resolve(), t0: Date.now() });
    this.seats = s.seats || [{ n: cfg.name, pid: Me.pid, pub: Me.pub }, null, null, null];
    this.seats.forEach(x => x && !x.b && x.pid !== Me.pid && (x.off = Date.now()));
    this.arm(); this.beat = () => this.tick(); beat.add(this.beat);
  }
  async start() {
    if (!this.solo) {
      this.room = await Net.lobby.join('m-' + this.code);
      this.room.presence({ h: 1, pub: Me.pub, nm: this.cfg.name });
      this.offP = this.room.onPeers(c => { this.q = this.q.then(() => this.hear(c.peers)).catch(() => {}); }, () => this.view({ dead: 'Bağlantı koptu' }));
    }
    this.push(); if (this.solo && !this.G) this.begin();
  }
  async hear(peers) {
    let ch = false; const here = new Set([Me.pid]);
    for (const p of peers) {
      const d = p.presence || {}; if (p.sameTab || d.h || typeof d.pub !== 'string' || d.pub.length > 100) continue;
      const pid = pidOf(d.pub); here.add(pid); this.chat(pid, d);
      if (typeof d.a !== 'string' || this.seen.get(p.peer) === d.a) continue;
      this.seen.set(p.peer, d.a); let list; try { list = await open(d.pub, d.a); } catch { continue; }
      for (const [n, a] of Array.isArray(list) ? list : []) {
        if (!(n > (this.last.get(pid) || 0)) || !a) continue; this.last.set(pid, n); ch = true;
        if (a.t === 'join') this.sit(pid, d.pub, a); else if (a.t === 'leave') this.leave(pid);
        else { const s = this.seats.findIndex(x => x && x.pid === pid); if (s >= 0) this.play(s, a, true); }
      }
    }
    for (const s of this.seats) if (s && !s.b && s.pid !== Me.pid) { const on = here.has(s.pid); if (on && s.off) { delete s.off; ch = true; } else if (!on && !s.off) { s.off = Date.now(); ch = true; } }
    if (ch) this.push();
  }
  sit(pid, pub, a) {
    this.no.delete(pid); const n = clean(a.n, 14) || 'Misafir', old = this.seats.find(x => x && x.pid === pid);
    if (old) { old.n = n; delete old.off; return; }
    if (this.cfg.pw && a.pw !== this.cfg.pw) { this.no.set(pid, { pub, m: a.pw ? 'Şifre yanlış' : 'pw' }); return; }
    let i = this.seats.findIndex(x => !x); if (i < 0) i = this.seats.findIndex(x => x.b);
    if (i < 0) { this.no.set(pid, { pub, m: 'Masa dolu' }); return; }
    this.seats[i] = { n, pid, pub }; this.view({ toast: n + ' masaya oturdu' });
  }
  leave(pid) { const i = this.seats.findIndex(x => x && x.pid === pid); if (i < 0) return; const n = this.seats[i].n; this.seats[i] = this.G ? this.bot(i) : null; this.view({ toast: n + ' masadan kalktı' }); }
  bot(i) { const used = this.seats.map(x => x && x.n), f = BOTS.filter(b => !used.includes(b)); return { n: f[Math.floor(Math.random() * f.length)], b: 1 }; }
  setBot(i) { if (this.G || i < 1) return; const s = this.seats[i]; if (s && !s.b) { this.no.set(s.pid, { pub: s.pub, m: 'Masa sahibi seni masadan çıkardı' }); this.seats[i] = null; } else this.seats[i] = s ? null : this.bot(i); this.push(); }
  begin() { this.seats = this.seats.map((s, i) => s || this.bot(i)); this.G = O.create(this.cfg.opt); this.arm(); this.push(); }
  toLobby() { this.G = null; this.push(); }
  arm() { const n = Date.now(), G = this.G; if (!G) return; if (this.turn !== G.no + '/' + G.turn) { this.turn = G.no + '/' + G.turn; this.end = n + G.opt.sec * 1000; } if (G.res && !this.resEnd) this.resEnd = n + 20000; if (!G.res) this.resEnd = 0; this.botAt = n + 700 + Math.random() * 900; }
  play(s, a, remote) { if (!this.G) return; let e; if (a.t === 'next') return; try { e = O.act(this.G, s, a); } catch { e = 'Geçersiz hamle'; } if (e) { if (remote) this.errs.set(this.seats[s].pid, { e, n: Date.now() }); else this.view({ toast: e }); } else this.arm(); }
  do(a) { if (a.t === 'next') { O.next(this.G); this.arm(); } else this.play(0, a); this.push(); }
  say(x) { this.room ? this.room.presence({ c: { t: Date.now(), x } }) : 0; this.view({ chat: { s: 0, x } }); }
  chat(pid, d) { const c = d.c; if (!c || !(c.t > (this.chats.get(pid) ?? this.t0))) return; this.chats.set(pid, c.t); const s = this.seats.findIndex(x => x && x.pid === pid); if (s >= 0) this.view({ chat: { s, x: clean(c.x, 80) } }); }
  tick() {
    const G = this.G, n = Date.now(); if (!G) return;
    if (G.res) { if (!G.over && n > this.resEnd) { O.next(G); this.arm(); this.push(); } return; }
    const s = G.turn, x = this.seats[s], away = x.b || (x.off && n - x.off > 15000);
    if (away ? n > this.botAt : n > this.end) { let a = away ? O.bot(G, s) : O.auto(G, s), e = O.act(G, s, a); if (e) { a = O.auto(G, s); O.act(G, s, a); } this.arm(); this.push(); }
  }
  pub() {
    const G = this.G, c = this.cfg, o = { st: G ? 'play' : 'lobby', opt: c.opt, title: c.title, lock: c.pw ? 1 : 0, seats: this.seats.map(s => s && { n: s.n, b: s.b, pid: s.pid, off: s.off ? 1 : 0 }) };
    if (G) Object.assign(o, { v: G.tick, hc: G.hands.map(h => h.length), total: G.total, turn: G.turn, ph: G.phase, left: Math.max(0, Math.round((G.res ? this.resEnd : this.end) - Date.now())), pl: G.pile.length, ind: G.ind, dc: G.disc.map(d => d.slice(-3)), dn: G.disc.map(d => d.length), open: G.open, melds: G.melds.map(m => [m.type, m.by, ...m.t]), res: G.res, over: G.over, no: G.no, note: G.note, shown: G.shown, pen: G.pen, mv: G.moved });
    return o;
  }
  hand(s) { const G = this.G; return { h: G ? G.hands[s] : [], tk: G && G.turn === s ? G.taken : null, dr: G && G.turn === s ? G.drawn : null }; }
  push() {
    if (this.gone) return; const pub = this.pub(); this.view({ pub, ...this.hand(0), seat: 0 });
    if (this.solo) { this.save(); return; }
    Net.lobby.presence({ lob: { code: this.code, title: this.cfg.title, host: this.cfg.name, mode: this.cfg.opt.mode, n: this.seats.filter(s => s && !s.b).length, lock: !!this.cfg.pw, play: !!this.G } }).catch(() => {});
    this.save(); this.dirty = true; if (!this.sending) this.flush();
  }
  async flush() {
    this.sending = true;
    try { while (this.dirty && !this.gone) { this.dirty = false; const pub = this.pub(), p = {};
      await Promise.all([...this.seats.map(async (s, i) => { if (s && !s.b && s.pid !== Me.pid) p[s.pid] = await seal(s.pub, { ...this.hand(i), s: i, k: this.last.get(s.pid) || 0, er: this.errs.get(s.pid) }); }), ...[...this.no].slice(-6).map(async ([pid, x]) => { p[pid] = await seal(x.pub, { no: x.m, k: this.last.get(pid) || 0 }); })]);
      await this.room.presence({ s: pub, p }); } } catch {} this.sending = false;
  }
  save() { store.set('okey-ses', { host: 1, cfg: { ...this.cfg, saved: undefined, code: this.code }, G: this.G, seats: this.seats, last: [...this.last], at: Date.now() }); }
  quit() { this.gone = true; beat.delete(this.beat); store.set('okey-ses', null); if (this.room) { this.offP(); Net.lobby.presence({ lob: null }); this.room.presence({ bye: 1 }); const r = this.room; setTimeout(() => r.leave().catch(() => {}), 600); } }
}

// ---- Misafir ----
class Guest {
  constructor(cfg, view) { Object.assign(this, { cfg, view, code: cfg.code, out: [], n: 0, chats: new Map(), t0: Date.now(), q: Promise.resolve() }); }
  async start() {
    this.room = await Net.lobby.join('m-' + this.code); this.room.presence({ pub: Me.pub, nm: this.cfg.name });
    this.off = this.room.onPeers(c => { this.q = this.q.then(() => this.hear(c.peers)).catch(() => {}); }, () => this.view({ dead: 'Bağlantı koptu' }));
    this.do({ t: 'join', n: this.cfg.name, pw: this.cfg.pw });
    this.find = setTimeout(() => { if (!this.host) this.view({ dead: 'Bu kodla açık bir masa bulunamadı' }); }, 9000);
  }
  async hear(peers) {
    if (this.gone) return;
    const h = peers.find(p => p.presence && p.presence.h && (!this.host || p.presence.pub === this.host));
    if (!h) { if (this.host && !this.lost) { this.lost = setTimeout(() => this.view({ dead: 'Masa sahibi ayrıldı' }), 60000); this.view({ wait: true }); } return; }
    const d = h.presence; if (this.lost) { clearTimeout(this.lost); this.lost = 0; this.view({ wait: false }); this.a = null; }
    if (d.bye) { this.view({ dead: 'Masa sahibi masayı kapattı' }); return; }
    if (!this.host) { this.host = d.pub; await this.flush(); }
    for (const p of peers) { const c = p.presence && p.presence.c; if (!c || p.sameTab || !p.presence.pub || !this.last) continue; const pid = pidOf(p.presence.pub); if (c.t > (this.chats.get(pid) ?? this.t0)) { this.chats.set(pid, c.t); const s = this.last.seats.findIndex(x => x && x.pid === pid); if (s >= 0) this.view({ chat: { s, x: clean(c.x, 80) } }); } }
    const mine = d.p && d.p[Me.pid]; if (!mine || !d.s || mine === this.a) return; this.a = mine;
    let m; try { m = await open(this.host, mine); } catch { return; }
    const len = this.out.length; this.out = this.out.filter(x => x[0] > m.k);
    if (m.no) { if (!this.out.some(x => x[1].t === 'join')) this.view({ no: m.no }); return; }
    this.last = d.s; if (m.er && m.er.n !== this.er) { this.er = m.er.n; this.view({ toast: m.er.e }); }
    if (!this.in) { this.in = true; store.set('okey-ses', { host: 0, cfg: this.cfg, at: Date.now() }); }
    this.view({ pub: d.s, h: m.h, tk: m.tk, dr: m.dr, seat: m.s });
  }
  do(a) { this.n = Math.max(this.n + 1, Date.now()); this.out.push([this.n, a]); this.flush(); }
  async flush() { if (!this.host) return; const s = await seal(this.host, this.out); this.room.presence({ a: s }); }
  say(x) { this.room.presence({ c: { t: Date.now(), x } }); if (this.last) this.view({ chat: { s: this.last.seats.findIndex(q => q && q.pid === Me.pid), x } }); }
  retry(pw) { this.cfg.pw = pw; this.do({ t: 'join', n: this.cfg.name, pw }); }
  quit() { if (this.gone) return; this.do({ t: 'leave' }); this.gone = true; clearTimeout(this.find); clearTimeout(this.lost); store.set('okey-ses', null); this.off && this.off(); const r = this.room; setTimeout(() => r && r.leave().catch(() => {}), 900); }
}
Object.assign(window, { Net, Host, Guest, Me, okeyStore: store, okeyClean: clean });
})();
