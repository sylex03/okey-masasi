// Okey kuralları: düz okey ve 101. Ekran veya ağ bilmez; sadece durum + hamle.
(function (root) {
'use strict';
// Taş no: 0-103 gerçek taş (renk*13+sayı-1, iki takım), 104-105 sahte okey.
const kindOf = id => id >= 104 ? 52 : id % 52;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function rnd() { const u = new Uint32Array(1); root.crypto.getRandomValues(u); return u[0] / 4294967296; }
const okeyKind = ind => { const k = kindOf(ind), c = Math.floor(k / 13), n = k % 13; return c * 13 + (n + 1) % 13; };
// Taşın oyundaki değeri: okey -> -1 (joker), sahte okey -> okeyin yerine geçer.
const val = (id, ok) => id >= 104 ? ok : (id % 52 === ok ? -1 : id % 52);
const num = k => k % 13 + 1, col = k => Math.floor(k / 13);

// ---------- Aday per tabloları ----------
function build(wrap) {
  const by = Array.from({ length: 52 }, () => []);
  const add = (ks, type) => {
    const L = ks.length;
    for (let m = 0; m < (1 << L); m++) {
      let w = 0, need = [], low = 99;
      for (let i = 0; i < L; i++) if (m >> i & 1) w++; else { need.push(ks[i]); if (ks[i] < low) low = ks[i]; }
      if (w > 2 || !need.length) continue;
      by[low].push({ ks, m, w, need, type, pts: ks.reduce((s, k) => s + num(k), 0), L });
    }
  };
  for (let c = 0; c < 4; c++) for (let L = 3; L <= 5; L++) for (let s = 0; s + L <= 13 + (wrap ? 1 : 0); s++)
    add(Array.from({ length: L }, (_, i) => c * 13 + (s + i) % 13), 'r');
  for (let n = 0; n < 13; n++) {
    add([0, 1, 2, 3].map(c => c * 13 + n), 's');
    for (let x = 0; x < 4; x++) add([0, 1, 2, 3].filter(c => c !== x).map(c => c * 13 + n), 's');
  }
  return by;
}
const T = { okey: build(true), yuzbir: build(false) };

// En iyi per dizilimi. goal: 'n' (en çok taş) veya 'p' (en çok puan). Sonuç: {score, groups:[{t:[id..],type}], rest:[id..]}
function best(ids, ok, mode, goal) {
  const cnt = new Array(52).fill(0), pool = Array.from({ length: 52 }, () => []), wild = [];
  for (const id of ids) { const v = val(id, ok); if (v < 0) wild.push(id); else { cnt[v]++; pool[v].push(id); } }
  const tab = T[mode], memo = new Map();
  const go = (from, w) => {
    let i = from; while (i < 52 && !cnt[i]) i++;
    if (i >= 52) return { s: 0 };
    let key = i + '/' + w + ':'; for (let j = i; j < 52; j++) key += cnt[j];
    const hit = memo.get(key); if (hit) return hit;
    const c = cnt[i]; cnt[i] = 0; let r = go(i + 1, w), top = { s: r.s, nx: r }; cnt[i] = c;
    if (c === 2) { cnt[i] = 1; r = go(i, w, 1); if (r.s > top.s) top = { s: r.s, nx: r }; cnt[i] = 2; }
    for (const m of tab[i]) {
      if (m.w > w) continue;
      let good = true; for (const k of m.need) if (!cnt[k]) { good = false; break; }
      if (!good) continue;
      for (const k of m.need) cnt[k]--;
      r = go(i, w - m.w);
      const s = r.s + (goal === 'n' ? m.L * 100 + (m.w ? 0 : 1) : m.pts * 10 - m.w);
      if (s > top.s) top = { s, m, nx: r };
      for (const k of m.need) cnt[k]++;
    }
    memo.set(key, top); return top;
  };
  let r = go(0, wild.length); const groups = [];
  for (; r; r = r.nx) if (r.m) groups.push({ type: r.m.type, pts: r.m.pts, t: r.m.ks.map((k, i) => r.m.m >> i & 1 ? wild.pop() : pool[k].pop()) });
  const rest = pool.flat().concat(wild);
  return { groups, rest, used: ids.length - rest.length, pts: groups.reduce((s, g) => s + g.pts, 0) };
}
function pairs(ids, ok) {
  const m = new Map(), wild = [], out = [], rest = [];
  for (const id of ids) { const v = val(id, ok); if (v < 0) wild.push(id); else if (m.has(v)) { out.push([m.get(v), id]); m.delete(v); } else m.set(v, id); }
  const single = [...m.values()].sort((a, b) => num(val(b, ok)) - num(val(a, ok)));
  while (wild.length && single.length) out.push([single.shift(), wild.pop()]);
  if (wild.length === 2) out.push(wild.splice(0));
  return { pairs: out, rest: rest.concat(single, wild) };
}
// Yan yana dizilmiş taşlar geçerli per mi? {type, t (sıralı), pts} ya da null
function meld(ids, ok, mode) {
  const vs = ids.map(i => val(i, ok)), real = ids.filter((_, i) => vs[i] >= 0), wild = ids.filter((_, i) => vs[i] < 0);
  if (ids.length < 3 || !real.length) return null;
  const rv = real.map(i => val(i, ok)), n0 = num(rv[0]);
  if (real.length > 1 && rv.every(v => num(v) === n0)) {
    if (ids.length > 4 || new Set(rv).size !== rv.length) return null;
    return { type: 's', t: real.concat(wild), pts: n0 * ids.length };
  }
  if (!rv.every(v => col(v) === col(rv[0])) || new Set(rv).size !== rv.length) return null;
  const tryRun = (hi, max) => {
    const s = real.map((id, i) => ({ id, n: hi && num(rv[i]) === 1 ? 14 : num(rv[i]) })).sort((a, b) => a.n - b.n), w = wild.slice(), t = [];
    let n = s[0].n;
    for (const x of s) { while (n < x.n) { if (!w.length) return null; t.push(w.pop()); n++; } t.push(x.id); n++; }
    let lo = s[0].n;
    while (w.length) { if (n <= max) { t.push(w.pop()); n++; } else if (lo > 1) { t.unshift(w.pop()); lo--; } else return null; }
    let pts = 0; for (let i = lo; i < n; i++) pts += i === 14 ? 1 : i;
    return { type: 'r', t, pts };
  };
  return tryRun(false, 13) || (mode === 'okey' ? tryRun(true, 14) : null);
}
const isPair = (t, ok) => t.length === 2 && (val(t[0], ok) < 0 || val(t[1], ok) < 0 || val(t[0], ok) === val(t[1], ok));
// Masadaki perde her taşın temsil ettiği değer
function reps(m, ok) {
  const v = m.t.map(i => val(i, ok));
  if (m.type === 'r') { const i = v.findIndex(x => x >= 0); return v.map((_, j) => v[i] - i + j); }
  if (m.type === 'p') { const r = v.find(x => x >= 0); return v.map(() => r == null ? -1 : r); }
  const r = v.find(x => x >= 0), have = new Set(v.filter(x => x >= 0).map(col)), miss = [0, 1, 2, 3].filter(c => !have.has(c));
  return v.map(x => x >= 0 ? x : miss.shift() * 13 + r % 13);
}
// Taş bu pere işlenir mi? {t:[yeni dizi], back:[ele dönen okey]} ya da null
function lay(m, id, ok) {
  const v = val(id, ok), rp = reps(m, ok), wi = m.t.findIndex((x, i) => val(x, ok) < 0 && v >= 0 && (rp[i] === v || (m.type === 's' && m.t.length === 4 && num(rp[i]) === num(v) && !m.t.some(y => val(y, ok) === v))));
  if (wi >= 0 && !(m.type === 's' && m.t.length < 4)) { const t = m.t.slice(), b = t[wi]; t[wi] = id; return { t, back: b }; }
  if (m.type === 'p') return null;
  if (m.type === 's') { if (m.t.length > 3) return null; if (v < 0 || (num(v) === num(rp[0]) && !m.t.some(y => val(y, ok) === v))) return { t: m.t.concat(id) }; return null; }
  const a = rp[0], z = rp[rp.length - 1];
  if (num(z) < 13 && (v < 0 || v === z + 1)) return { t: m.t.concat(id) };
  if (num(a) > 1 && (v < 0 || v === a - 1)) return { t: [id].concat(m.t) };
  return null;
}

// ---------- Oyun ----------
// opt: {mode:'okey'|'yuzbir', hands, start, sec}
function create(opt) {
  const G = { opt, no: 0, first: Math.floor(rnd() * 4), total: [0, 0, 0, 0].map(() => opt.mode === 'okey' ? opt.start : 0), over: false };
  deal(G); return G;
}
function deal(G) {
  const all = shuffle(Array.from({ length: 106 }, (_, i) => i)), i = all.findIndex(x => x < 104);
  G.ind = all.splice(i, 1)[0]; G.ok = okeyKind(G.ind);
  const n = G.opt.mode === 'okey' ? 14 : 21;
  G.no++; G.turn = G.first; G.hands = [0, 1, 2, 3].map(s => all.splice(0, n + (s === G.first ? 1 : 0)));
  G.pile = all; G.disc = [[], [], [], []]; G.phase = 'play'; G.taken = null; G.drawn = null;
  G.open = [null, null, null, null]; G.melds = []; G.pen = [0, 0, 0, 0]; G.moved = [0, 0, 0, 0]; G.shown = null; G.fresh = [1, 1, 1, 1]; G.res = null; G.tick = (G.tick || 0) + 1;
}
const prev = s => (s + 3) % 4;
function winning(ids14, ok) {
  if (pairs(ids14, ok).pairs.length === 7) return 'cift';
  return best(ids14, ok, 'okey', 'n').used === 14 ? 'per' : null;
}
function finishTile(ids, ok, pref) {
  const seen = new Set(); let hit = null;
  const cand = pref != null ? [pref] : ids.slice().sort((a, b) => (val(a, ok) < 0 ? 0 : 1) - (val(b, ok) < 0 ? 0 : 1));
  for (const id of cand) { const v = val(id, ok); if (seen.has(v)) continue; seen.add(v); const h = ids.filter(x => x !== id), w = winning(h, ok); if (w) { hit = { id, how: w }; break; } }
  return hit;
}
const playable = (G, id) => val(id, G.ok) >= 0 && G.melds.some(m => lay(m, id, G.ok));
const drop = (h, id) => h.splice(h.indexOf(id), 1);

// Hamle uygular. Hata varsa Türkçe metin, yoksa null döner.
function act(G, s, a) {
  if (G.res) return 'El bitti';
  if (G.turn !== s) return 'Sıra sende değil';
  const h = G.hands[s], yb = G.opt.mode === 'yuzbir', ok = G.ok;
  const has = id => Number.isInteger(id) && h.includes(id);
  switch (a.t) {
    case 'draw':
      if (G.phase !== 'draw') return 'Zaten taş çektin';
      if (!G.pile.length) return 'Taş bitti';
      G.drawn = G.pile.pop(); h.push(G.drawn); G.phase = 'play'; G.taken = null; break;
    case 'take': {
      if (G.phase !== 'draw') return 'Zaten taş çektin';
      const d = G.disc[prev(s)]; if (!d.length) return 'Alınacak taş yok';
      G.taken = d.pop(); G.drawn = G.taken; h.push(G.taken); G.phase = 'play'; break;
    }
    case 'back':
      if (!yb || G.taken == null || !has(G.taken)) return 'Geri verilecek taş yok';
      drop(h, G.taken); G.disc[prev(s)].push(G.taken); G.taken = G.drawn = null; G.phase = 'draw'; break;
    case 'show':
      if (yb || G.moved[s] || G.shown != null) return 'Gösterge artık gösterilemez';
      if (!h.some(x => x < 104 && x % 52 === G.ind % 52)) return 'Gösterge elinde yok';
      G.shown = s; for (let i = 0; i < 4; i++) if (i !== s) G.total[i] -= 1; break;
    case 'fin': {
      if (yb) return 'Son taşı atarak bitir'; if (G.phase !== 'play') return 'Önce taş çek'; if (!has(a.id)) return 'Taş elinde yok';
      const w = finishTile(h, ok, a.id); if (!w) return 'Elin henüz bitmiyor';
      drop(h, a.id); const okf = val(a.id, ok) < 0, x = 2 * (w.how === 'cift' ? 2 : 1) * (okf ? 2 : 1);
      const g = w.how === 'cift' ? pairs(h, ok).pairs : best(h, ok, 'okey', 'n').groups.map(q => q.t);
      G.res = { w: s, how: w.how, okf, d: [0, 1, 2, 3].map(i => i === s ? 0 : -x), g };
      settle(G); return null;
    }
    case 'open': {
      if (!yb) return 'Düz okeyde per açılmaz'; if (G.phase !== 'play') return 'Önce taş çek';
      if (!Array.isArray(a.g) || !a.g.length || a.g.length > 11) return 'Per seçilmedi';
      const flat = a.g.flat(); if (new Set(flat).size !== flat.length || !flat.every(has)) return 'Taşlar uyuşmuyor';
      if (flat.length >= h.length) return 'Atmak için bir taş kalmalı';
      const two = a.g.every(g => g.length === 2);
      let ms, sum = 0;
      if (two) { if (G.open[s] === 's') return 'Seri açtın, çift açamazsın'; if (!a.g.every(g => isPair(g, ok))) return 'Çiftler geçerli değil'; if (!G.open[s] && a.g.length < 5) return 'En az 5 çift gerekli'; ms = a.g.map(g => ({ by: s, type: 'p', t: g })); }
      else { if (G.open[s] === 'p') return 'Çift açtın, seri açamazsın'; ms = a.g.map(g => { const m = meld(g, ok, 'yuzbir'); if (m) sum += m.pts; return m && { by: s, type: m.type, t: m.t }; }); if (ms.some(m => !m)) return 'Perlerden biri geçerli değil'; if (!G.open[s] && sum < 101) return `Açmak için 101 gerekli, sende ${sum}`; }
      if (!G.open[s] && G.taken != null && !flat.includes(G.taken)) return 'Yandan aldığın taşı perde kullanmalısın';
      if (!G.open[s]) { G.open[s] = two ? 'p' : 's'; G.fresh[s] = 2; }
      flat.forEach(id => drop(h, id)); if (flat.includes(G.taken)) G.taken = null; G.melds.push(...ms); break;
    }
    case 'lay': {
      if (!yb) return 'Düz okeyde taş işlenmez'; if (G.phase !== 'play') return 'Önce taş çek'; if (!G.open[s]) return 'Önce elini açmalısın'; if (!has(a.id)) return 'Taş elinde yok';
      const m = G.melds[a.m], r = m && lay(m, a.id, ok); if (!r) return 'Bu taş oraya işlenmez';
      if (r.back == null && h.length < 2) return 'Atmak için bir taş kalmalı';
      drop(h, a.id); m.t = r.t; if (r.back != null) h.push(r.back); if (G.taken === a.id) G.taken = null; break;
    }
    case 'disc': {
      if (G.phase !== 'play') return 'Önce taş çek'; if (!has(a.id)) return 'Taş elinde yok';
      if (yb && G.taken != null) return 'Yandan aldığın taşı kullan ya da geri ver';
      const wild = val(a.id, ok) < 0;
      if (yb && h.length > 1 && (wild || playable(G, a.id))) { G.pen[s] += 101; G.note = { s, k: wild ? 'okey' : 'islek', n: G.tick }; }
      drop(h, a.id); G.disc[s].push(a.id); G.moved[s] = 1; G.drawn = null; G.taken = null;
      if (yb && !h.length) return end101(G, s, wild), null;
      if (G.fresh[s] === 2) G.fresh[s] = 0;
      G.turn = (s + 1) % 4; G.phase = 'draw';
      if (!G.pile.length) { if (yb) end101(G, -1); else { G.res = { w: -1, how: 'taş', d: [0, 0, 0, 0] }; settle(G); } return null; }
      break;
    }
    default: return 'Bilinmeyen hamle';
  }
  G.tick++; return null;
}
function end101(G, w, okf) {
  const elden = w >= 0 && G.fresh[w] === 2, cift = w >= 0 && G.open[w] === 'p', x = (okf ? 2 : 1) * (cift ? 2 : 1) * (elden ? 2 : 1);
  const d = G.hands.map((h, i) => i === w ? -101 * x : !G.open[i] ? 202 * x : h.reduce((s, id) => { const v = val(id, G.ok); return s + (v < 0 ? 101 : num(v)); }, 0) * x * (G.open[i] === 'p' ? 2 : 1));
  G.res = { w, how: w < 0 ? 'taş' : cift ? 'cift' : 'per', okf: !!okf, elden, pen: G.pen.slice(), d: d.map((v, i) => v + G.pen[i]) };
  settle(G);
}
function settle(G) {
  G.res.d.forEach((v, i) => G.total[i] += v); G.tick++;
  G.over = G.opt.mode === 'okey' ? G.total.some(t => t <= 0) : G.no >= G.opt.hands;
}
function next(G) { if (!G.res || G.over) return; G.first = (G.first + 1) % 4; deal(G); }

// ---------- Bot ----------
function near(id, ids, ok) { // taşın işe yarama ihtimali
  const v = val(id, ok); if (v < 0) return 99; let s = 0;
  for (const o of ids) { if (o === id) continue; const u = val(o, ok); if (u < 0) continue; if (num(u) === num(v) && u !== v) s += 2; else if (col(u) === col(v)) { const d = Math.abs(num(u) - num(v)); if (d === 1) s += 2; else if (d === 2) s += 1; } }
  return s;
}
function bot(G, s) {
  const h = G.hands[s], ok = G.ok, yb = G.opt.mode === 'yuzbir', d = G.disc[prev(s)], top = d[d.length - 1];
  if (!yb) {
    const goPairs = pairs(h, ok).pairs.length >= 5;
    if (G.phase === 'draw') {
      if (top != null) {
        const w = h.concat(top);
        if (finishTile(w, ok)) return { t: 'take' };
        if (goPairs ? pairs(w, ok).pairs.length > pairs(h, ok).pairs.length : best(w, ok, 'okey', 'n').used - best(h, ok, 'okey', 'n').used >= 2) return { t: 'take' };
      }
      return { t: 'draw' };
    }
    if (!G.moved[s] && G.shown == null && h.some(x => x < 104 && x % 52 === G.ind % 52)) return { t: 'show' };
    const f = finishTile(h, ok); if (f) return { t: 'fin', id: f.id };
    const pool = goPairs ? pairs(h, ok).rest : best(h, ok, 'okey', 'n').rest;
    let c = pool.filter(x => val(x, ok) >= 0); if (!c.length) c = h.filter(x => val(x, ok) >= 0);
    return { t: 'disc', id: c.sort((a, b) => near(a, h, ok) - near(b, h, ok))[0] };
  }
  const free = ids => { // atmaya bir taş bırak
    let gs = ids.groups.slice(); const n = gs.reduce((x, g) => x + g.t.length, 0);
    if (n >= h.length) { const i = gs.findIndex(g => g.t.length > 3); if (i >= 0) gs[i] = { ...gs[i], t: gs[i].type === 'r' ? gs[i].t.slice(1) : gs[i].t.slice(0, -1) }; else gs.pop(); }
    return gs.filter(g => meld(g.t, ok, 'yuzbir')).map(g => g.t);
  };
  const sum = gs => gs.reduce((x, g) => x + meld(g, ok, 'yuzbir').pts, 0);
  if (G.phase === 'draw') {
    if (top != null && val(top, ok) >= 0) {
      const w = h.concat(top);
      if (!G.open[s]) { const b = best(w, ok, 'yuzbir', 'p'); if (b.pts >= 101 && b.rest.length && !b.rest.includes(top)) return { t: 'take' }; }
      else if (h.length > 1 && G.melds.some(m => lay(m, top, ok))) return { t: 'take' };
    }
    return { t: 'draw' };
  }
  if (!G.open[s]) {
    const g = free(best(h, ok, 'yuzbir', 'p'));
    if (g.length && sum(g) >= 101 && (G.taken == null || g.flat().includes(G.taken))) return { t: 'open', g };
    const p = pairs(h, ok).pairs; if (p.length >= 6 && G.taken == null) return { t: 'open', g: p.slice(0, Math.floor((h.length - 1) / 2)) };
  } else if (G.open[s] === 's' && h.length > 3) {
    const g = free(best(h, ok, 'yuzbir', 'n')); if (g.length && g.flat().length < h.length) return { t: 'open', g };
  } else if (G.open[s] === 'p' && h.length > 2) {
    const p = pairs(h, ok).pairs.slice(0, Math.floor((h.length - 1) / 2)); if (p.length) return { t: 'open', g: p };
  }
  if (G.open[s]) for (const id of h.slice().sort((a, b) => val(b, ok) % 13 - val(a, ok) % 13)) {
    if (val(id, ok) < 0 && !(h.length === 2)) continue;
    const i = G.melds.findIndex(m => { const r = lay(m, id, ok); return r && (r.back != null || h.length > 1); });
    if (i >= 0) return { t: 'lay', id, m: i };
  }
  if (G.taken != null) return { t: 'back' };
  if (h.length === 1) return { t: 'disc', id: h[0] };
  const keep = G.open[s] ? [] : best(h, ok, 'yuzbir', 'p').groups.flatMap(g => g.t);
  let c = h.filter(x => val(x, ok) >= 0 && !playable(G, x)); if (!c.length) c = h.filter(x => val(x, ok) >= 0); if (!c.length) c = h;
  let c2 = c.filter(x => !keep.includes(x)); if (c2.length) c = c2;
  const w = x => G.open[s] ? -num(val(x, ok)) : near(x, h, ok) * 3 + num(val(x, ok)) * .2;
  return { t: 'disc', id: c.sort((a, b) => w(a) - w(b))[0] };
}
// Süre dolunca
function auto(G, s) {
  if (G.taken != null && G.opt.mode === 'yuzbir') return { t: 'back' };
  if (G.phase === 'draw') return { t: 'draw' };
  const h = G.hands[s];
  if (G.drawn != null && h.includes(G.drawn) && val(G.drawn, G.ok) >= 0 && !playable(G, G.drawn)) return { t: 'disc', id: G.drawn };
  const b = bot({ ...G, moved: [1, 1, 1, 1] }, s); if (b.t === 'disc') return b;
  const c = h.filter(x => val(x, G.ok) >= 0 && !playable(G, x)); return { t: 'disc', id: (c.length ? c : h)[0] };
}
root.Okey = { kindOf, okeyKind, val, num, col, best, pairs, meld, isPair, reps, lay, create, deal, act, next, bot, auto, finishTile, playable };
})(typeof window !== 'undefined' ? window : globalThis);
