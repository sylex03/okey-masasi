// Menü, lobi ve oyun ekranı.
{
const SAYFA = 'https://claude.ai/artifact/5i4soDVna72r2b1nBpbEQ4'; // Claude'da yayınlanan sayfanın adresi (davet linki için)
const O = Okey, $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('okey-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('okey-' + k, JSON.stringify(v)); } catch {} } };
let game = null, view = null, sel = null, slots = Scene.rack, solo = false, screen = 'ana', endAt = 0, warn = null, pend = null, joinCfg = null, lastV = {}, snd = ls.get('ses', true), balloons = new Map();
const my = () => view && view.pub.st === 'play' && view.pub.turn === view.seat && !view.pub.res;
const okk = () => O.okeyKind(view.pub.ind), yb = () => view.pub.opt.mode === 'yuzbir';

// ---- Ses ----
let ac; const tik = (f = 900, d = .05, g = .12) => { if (!snd) return; try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .55, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); } catch {} };

// ---- Seçenekler ----
const opt = Object.assign({ mode: 'okey', hands: 5, start: 20, sec: 45, lock: 0 }, ls.get('opt', {}));
const seg = (id, key, items) => { const b = $(id); b.replaceChildren(...items.map(([v, t]) => { const x = el('button', '', t); x.type = 'button'; x.setAttribute('aria-pressed', opt[key] === v); x.onclick = () => { opt[key] = v; ls.set('opt', opt); segs(); }; return x; })); };
const segs = () => {
  seg('o-mode', 'mode', [['okey', 'Düz okey'], ['yuzbir', '101 okey']]); seg('o-hands', 'hands', [[1, '1'], [3, '3'], [5, '5'], [7, '7'], [11, '11']]); seg('o-start', 'start', [[10, '10'], [20, '20'], [40, '40']]); seg('o-sec', 'sec', [[30, '30 sn'], [45, '45 sn'], [60, '60 sn'], [90, '90 sn']]); seg('o-lock', 'lock', [[0, 'Herkes'], [1, 'Şifreyi bilenler']]);
  $('f-hands').hidden = opt.mode === 'okey'; $('f-start').hidden = opt.mode !== 'okey'; document.querySelectorAll('.on').forEach(e => e.hidden = solo); $('l-pw').hidden = solo || !opt.lock;
};
const felt = n => { ls.set('felt', n); Scene.felt(n); $('renk').replaceChildren(...Object.entries(Scene.FELTS).map(([k, c]) => { const b = el('button'); b.style.background = c; b.setAttribute('aria-label', { yesil: 'Yeşil', bordo: 'Bordo', lacivert: 'Lacivert', turkuaz: 'Turkuaz' }[k]); b.setAttribute('aria-pressed', k === n); b.onclick = () => felt(k); return b; })); };

// ---- Ekranlar ----
const name = () => { let n = okeyClean($('ad').value, 14); if (!n) { n = 'Oyuncu ' + (10 + Math.floor(Math.random() * 90)); $('ad').value = n; } ls.set('ad', n); return n; };
const go = s => {
  screen = s; const play = s === 'oyun'; $('app').dataset.ekran = play ? 'oyun' : 'menu'; $('menu').hidden = play; $('oyun').hidden = $('alt').hidden = !play;
  if (!play) { for (const x of $('menu').querySelectorAll('section')) x.hidden = x.id !== 's-' + s; $('menu').scrollTop = 0; $('perde').hidden = true; }
  Scene.idle(!play); if (s === 'odalar') rooms(); if (s === 'ana' || s === 'kur' && !play) demo();
};
document.querySelectorAll('[data-git]').forEach(b => b.onclick = () => { const g = b.dataset.git; if (g === 'kur' || g === 'bot') { solo = g === 'bot'; $('kur-b').textContent = solo ? 'Botlara karşı' : 'Masa kur'; $('kur-tamam').textContent = solo ? 'Oyunu başlat' : 'Lobiyi oluştur'; if (!$('masa').value) $('masa').value = okeyClean($('ad').value, 14) ? okeyClean($('ad').value, 14) + ' masası' : ''; segs(); return go('kur'); } go(g); });
const toast = t => { const e = $('tost'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3200); };
const netOff = () => Net.inClaude ? 'Online bağlantı kurulamadı. Bu sayfaya davet edilmiş bir Claude hesabıyla girmen gerekiyor. Botlara karşı oynayabilirsin.' : 'Sunucuya bağlanılamadı. Botlara karşı oynayabilirsin.';
const status = () => { $('durum').textContent = Net.state === 'on' ? `Çevrimiçi: ${Net.online || 1} kişi` : Net.state === 'off' ? netOff() : 'Online odalara bağlanılıyor…'; const n = Net.rooms.length; $('b-odalar').textContent = n ? `Online odalar (${n})` : 'Online odalar'; if (screen === 'odalar') rooms(); };
const rooms = () => {
  const L = $('liste'), m = { okey: 'Düz okey', yuzbir: '101 okey' };
  if (!Net.rooms.length) { L.replaceChildren(el('div', 'bos', Net.state === 'on' ? 'Şu an açık masa yok. İlk masayı sen kur.' : Net.state === 'off' ? netOff() : 'Odalar yükleniyor…')); return; }
  L.replaceChildren(...Net.rooms.map(r => { const b = el('button', 'oda'), d = el('div'); d.append(el('b', '', r.title), el('span', '', `${m[r.mode]}, ${r.host}${r.lock ? ', şifreli' : ''}${r.play ? ', oyun sürüyor' : ''}`)); b.append(d, el('em', '', r.n + '/4')); b.disabled = r.n > 3; b.onclick = () => join(r.code); return b; }));
};

// ---- Oyunu kur / katıl ----
const ready = () => { if (Net.state === 'on') return true; toast(Net.state === 'off' ? netOff() : 'Bağlantı kuruluyor, birkaç saniye sonra tekrar dene'); return false; };
const reset = () => { slots.fill(null); sel = Scene.sel = null; view = null; lastV = {}; pend = warn = null; Scene.good = new Set(); };
const host = async cfg => { reset(); game = new Host(cfg, onView); try { await game.start(); } catch { quit(); toast('Masa açılamadı, tekrar dene'); } };
$('kur-tamam').onclick = () => {
  if (!solo && !ready()) return; const pw = $('oda-sifre').value.trim(); if (!solo && opt.lock && !pw) { $('oda-sifre').focus(); return toast('Bir oda şifresi yaz'); }
  const n = name(); host({ solo, name: n, title: okeyClean($('masa').value, 24) || n + ' masası', pw: !solo && opt.lock ? pw : '', opt: { mode: opt.mode, hands: opt.hands, start: opt.start, sec: opt.sec } });
};
const join = async (code, pw = '') => {
  code = String(code).trim().toLowerCase(); if (!/^[a-z0-9]{5}$/.test(code)) return toast('Oda kodu 5 karakter olmalı');
  if (!ready()) return; if (game) game.quit(); reset(); wait('Masaya bağlanılıyor', 'Oda kodu: ' + code.toUpperCase()); game = new Guest({ code, pw, name: name() }, onView); try { await game.start(); } catch { quit(); toast('Masaya bağlanılamadı, tekrar dene'); }
};
const wait = (b, t, pw) => { $('bekle-b').textContent = b; $('bekle-t').textContent = t; $('bekle-pw').hidden = $('bekle-tamam').hidden = !pw; go('bekle'); if (pw) { $('gir-sifre').value = ''; $('gir-sifre').focus(); } };
$('kod-tamam').onclick = () => join($('kod').value); $('kod').onkeydown = e => e.key === 'Enter' && join($('kod').value);
$('bekle-iptal').onclick = () => quit(); $('bekle-tamam').onclick = () => { const p = $('gir-sifre').value.trim(); if (p && game) { game.retry(p); $('bekle-t').textContent = 'Kontrol ediliyor…'; } }; $('gir-sifre').onkeydown = e => e.key === 'Enter' && $('bekle-tamam').click();
const quit = () => { if (game) game.quit(); game = null; reset(); $('kisiler').replaceChildren(); balloons.clear(); if (/^#oda-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); go('ana'); };
const link = () => (Net.inClaude ? SAYFA : location.origin + location.pathname) + '#oda-' + game.code;
const invite = async inp => { const l = link(); let ok = true; try { await navigator.clipboard.writeText(l); } catch { ok = false; } toast(ok ? 'Davet linki kopyalandı' : 'Link: ' + l); $('davet-link').value = l; $('davet-link').hidden = false; if (!ok && inp) $('davet-link').select(); };
$('davet').onclick = () => invite(1); $('davet2').onclick = () => invite(); $('lobi-cik').onclick = quit; $('basla').onclick = () => game.begin();
$('cik').onclick = () => ask('Masadan kalkmak istiyor musun?', game && game.isHost && !solo2() ? 'Masa sahibi sensin; kalkarsan oyun herkes için biter.' : game && game.isHost ? 'Bu oyun silinir.' : 'Yerine bot oturur. Aynı linkle geri dönebilirsin.', 'Kalk', quit);
const solo2 = () => game && game.solo;
const ask = (h, t, y, f) => { const k = $('kart'), b = el('div', 'yan'), a = el('button', '', 'Vazgeç'), c = el('button', 'ana', y); a.onclick = () => { $('perde').hidden = true; if (view && view.pub.res) result(); }; c.onclick = () => { $('perde').hidden = true; f(); }; b.append(a, c); k.replaceChildren(el('h2', '', h), el('p', '', t), b); $('perde').hidden = false; $('perde').dataset.t = 'ask'; };

// ---- Sunucudan / masa sahibinden gelen durum ----
function onView(v) {
  if (v.toast) return toast(v.toast), pend = null, view && view.pub.st === 'play' && draw();
  if (v.dead) { quit(); return toast(v.dead); }
  if (v.wait != null) return toast(v.wait ? 'Masa sahibinin bağlantısı koptu, bekleniyor…' : 'Masa sahibi geri döndü');
  if (v.no) { if (v.no === 'pw' || v.no === 'Şifre yanlış') return wait('Bu oda şifreli', v.no === 'pw' ? 'Şifreyi masa sahibinden iste.' : 'Şifre yanlış, tekrar dene.', true); quit(); return toast(v.no); }
  if (v.chat) return bubble(v.chat);
  const p = v.pub, old = view; view = v; pend = null; view.h = v.h || [];
  if (p.st === 'lobby') { if (screen !== 'lobi') { slots.fill(null); go('lobi'); demo(); } return lobby(); }
  if (screen !== 'oyun') go('oyun');
  endAt = Date.now() + p.left; sync();
  const key = p.no + '/' + p.turn + '/' + p.ph; if (key !== lastV.key) { if (my() && p.ph === 'draw') { tik(660, .16, .16); setTimeout(() => tik(990, .2, .14), 110); } else tik(1300, .045, .1); warn = null; }
  if (p.note && p.note.n !== lastV.note && lastV.key) toast(`${p.seats[p.note.s].n}: ${p.note.k === 'okey' ? 'okey attı' : 'işlek taş attı'}, 101 ceza`);
  if (p.shown != null && p.shown !== lastV.shown && lastV.key) toast(p.seats[p.shown].n + ' göstergeyi gösterdi');
  if (old && old.pub.open && p.no === old.pub.no) p.open.forEach((o, i) => { if (o && !old.pub.open[i] && i !== v.seat) toast(p.seats[i].n + (o === 'p' ? ' çiftten açtı' : ' elini açtı')); });
  lastV = { key, note: p.note && p.note.n, shown: p.shown, no: p.no }; draw(); people();
  if (p.res) { if (!old || !old.pub.res || $('perde').hidden) setTimeout(() => view && view.pub.res && result(), old ? 900 : 0); } else if ($('perde').dataset.t === 'res') $('perde').hidden = true;
}
function sync() { // ıstakayı eldeki taşlarla eşle
  const h = view.h, fresh = lastV.no !== view.pub.no; if (fresh) { slots.fill(null); sel = null; const s = h.slice().sort((a, b) => key(a) - key(b)); s.forEach((id, i) => slots[i < 11 ? i : 16 + i - 11] = id); return; }
  for (let i = 0; i < slots.length; i++) if (slots[i] != null && !h.includes(slots[i])) slots[i] = null;
  for (const id of h) if (!slots.includes(id)) { let i = -1; for (let j = Scene.SLOTS - 1; j >= 0; j--) if (slots[j] == null && (j % 16 === 0 || slots[j - 1] == null || slots[j - 1] === undefined)) { i = j; break; } if (i < 0) i = slots.indexOf(null); slots[i] = id; }
  if (!h.includes(sel)) sel = null;
}
const key = id => { const v = O.val(id, okk()); return v < 0 ? 99 : v; };
function groups() { // aralarında boşluk olan taş öbekleri
  const g = []; for (let r = 0; r < 2; r++) { let c = []; for (let i = 0; i <= 16; i++) { const x = i < 16 ? slots[r * 16 + i] : null; if (x == null) { if (c.length) g.push(c); c = []; } else c.push(x); } } return g;
}
function draw() {
  const p = view.pub, ok = okk(), mode = p.opt.mode, gs = groups(), series = [], prs = []; let sum = 0; for (const g of gs) { const m = O.meld(g, ok, mode); if (m) { series.push(g); sum += m.pts; } else if (O.isPair(g, ok)) prs.push(g); }
  const mineOpen = p.open[view.seat], play = my() && p.ph === 'play', usePairs = mineOpen === 'p' || (!mineOpen && prs.length >= 5 && sum < 101);
  Scene.good = new Set((mode === 'yuzbir' && usePairs ? prs : series.concat(mode === 'okey' && prs.length >= 4 ? prs : [])).flat()); Scene.sel = sel;
  const melds = p.melds.map(m => ({ type: m[0], by: m[1], t: m.slice(2) }));
  view.lays = play && mineOpen && sel != null ? melds.map((m, i) => O.lay(m, sel, ok) ? i : -1).filter(i => i >= 0) : []; Scene.hot = new Set(view.lays); view.melds = melds;
  view.fin = null; if (mode === 'okey' && play) { const k = view.h.slice().sort().join(); if (draw.k !== k) { draw.k = k; draw.f = O.finishTile(view.h, ok); } view.fin = (sel != null && O.finishTile(view.h, ok, sel)) || draw.f; } Scene.canFin = !!view.fin;
  Scene.show(view, view.seat);
  const canOpen = mode === 'yuzbir' && play && (mineOpen === 's' ? series.length : mineOpen === 'p' ? prs.length : sum >= 101 || prs.length >= 5); view.g = usePairs ? prs : series;
  $('h-ac').hidden = !canOpen; $('h-ac').textContent = mineOpen ? 'Per indir' : usePairs ? 'Çift aç' : 'Per aç'; $('h-isle').hidden = !view.lays.length; $('h-bitir').hidden = !view.fin; $('h-at').hidden = !(play && sel != null); $('h-geri').hidden = !(mode === 'yuzbir' && play && view.tk != null);
  $('h-goster').hidden = !(mode === 'okey' && play && p.shown == null && !p.mv[view.seat] && view.h.some(x => x < 104 && x % 52 === p.ind % 52));
  const pts = mode === 'yuzbir' && !mineOpen ? `Perler ${sum}/101, çift ${prs.length}/5` : '';
  $('bilgi').textContent = p.res ? '' : my() ? (p.ph === 'draw' ? 'Sıra sende: taş çek ya da soldakini al' : view.fin ? 'Elin bitti!' : 'Bir taş at') + (pts ? '. ' + pts : '') : `${p.seats[p.turn].n} oynuyor` + (pts ? '. ' + pts : '');
  const oi = $('okeybilgi'); oi.replaceChildren(el('span', '', 'Okey'), chip(ok), el('span', '', mode === 'yuzbir' ? `El ${p.no}/${p.opt.hands}` : `El ${p.no}`), el('span', '', `Kalan ${p.pl}`)); $('davet2').hidden = solo2();
}
const chip = (k, id) => { if (id >= 104) return el('span', 'tas r2', '★'); return el('span', 'tas r' + O.col(k), O.num(k)); };
function people() {
  const p = view.pub, K = $('kisiler'); if (K.querySelectorAll('.kisi').length !== 4) K.replaceChildren(...[0, 1, 2, 3].map(() => { const d = el('div', 'kisi'); d.append(el('b'), el('span'), el('i')); return d; }));
  [...K.querySelectorAll('.kisi')].forEach((d, r) => { const i = (view.seat + r) % 4, s = p.seats[i], [x, y] = Scene.tag(r), w = d.offsetWidth / 2 + 4; d.style.left = Math.max(w, Math.min($('sahne').clientWidth - w, x)) + 'px'; d.style.top = Math.max(r === 2 ? 82 : 40, y) + 'px'; d.children[0].textContent = s.n; d.children[1].textContent = (s.off ? 'bağlantı yok' : p.total[i] + ' puan') + (p.open[i] ? ', açtı' : ''); d.classList.toggle('sira', p.turn === i && !p.res); });
}
setInterval(() => { if (screen !== 'oyun' || !view || !view.pub.opt) return; const p = view.pub, L = Math.max(0, endAt - Date.now()); [...document.querySelectorAll('.kisi')].forEach((d, r) => d.children[2].style.setProperty('--k', p.turn === (view.seat + r) % 4 && !p.res ? L / p.opt.sec / 10 + '%' : '0%')); const n = $('sayac'); if (n) n.textContent = Math.ceil(L / 1000); if (my() && L < 6000 && L > 0 && Math.floor(L / 1000) !== people.b) { people.b = Math.floor(L / 1000); tik(500, .08, .1); } }, 250);
new ResizeObserver(() => { if (screen === 'oyun' && view) requestAnimationFrame(people); }).observe($('sahne'));
function bubble({ s, x }) { if (!x || !view || !view.pub.seats[s]) return; if (screen !== 'oyun') return toast(view.pub.seats[s].n + ': ' + x); const r = (s - view.seat + 4) % 4, [px, py] = Scene.tag(r), b = el('div', 'balon', x); if (balloons.has(r)) balloons.get(r).remove(); balloons.set(r, b); $('kisiler').append(b); const w = b.offsetWidth / 2 + 6; b.style.left = Math.max(w, Math.min($('sahne').clientWidth - w, px)) + 'px'; b.style.top = Math.max(120, py + (r || Scene.port() ? 54 : -54)) + 'px'; setTimeout(() => b.remove(), 4500); }

// ---- Lobi ----
function lobby() {
  const p = view.pub, h = game.isHost, n = p.seats.filter(Boolean).length; $('lobi-b').textContent = p.title; $('lobi-kod').textContent = game.code;
  $('lobi-bilgi').textContent = `${p.opt.mode === 'yuzbir' ? `101 okey, ${p.opt.hands} el` : `Düz okey, ${p.opt.start} puan`}, ${p.opt.sec} sn` + (p.lock ? h ? `. Şifre: ${game.cfg.pw}` : '. Şifreli oda' : '. Herkese açık');
  const dn = $('davet-not'); dn.hidden = !Net.inClaude; dn.textContent = 'Linkin açılması için sayfa sahibinin arkadaşını Paylaş menüsünden davet etmiş olması gerekir.';
  $('koltuk').replaceChildren(...p.seats.map((s, i) => { const d = el('div', s ? '' : 'bosk'); d.append(el('b', '', s ? s.n : 'Boş koltuk')); if (h && i) { const b = el('button', '', s ? 'Çıkar' : 'Bot ekle'); b.onclick = () => game.setBot(i); d.append(b); } else d.append(el('span', '', i === view.seat ? 'Sen' : !s ? 'Bekleniyor' : i ? s.b ? 'Bot' : s.off ? 'Bağlantı yok' : 'Hazır' : 'Masa sahibi')); return d; }));
  const b = $('basla'); b.disabled = !h; b.textContent = !h ? 'Masa sahibi başlatacak' : n < 4 ? 'Botlarla tamamla ve başlat' : 'Oyunu başlat';
}

// ---- El sonucu ----
function result() {
  if ($('perde').dataset.t === 'ask' && !$('perde').hidden) return; const p = view.pub, r = p.res, k = $('kart'), ok = okk(), N = i => p.seats[i].n; tik(520, .3, .14);
  const lead = Math[yb() ? 'min' : 'max'](...p.total), win = p.total.map((t, i) => t === lead ? N(i) : 0).filter(Boolean).join(' ve ');
  const h = el('h2', '', p.over ? `Oyunu ${win} kazandı` : r.w < 0 ? 'Taş bitti, eli kimse alamadı' : `Eli ${N(r.w)} bitirdi`), bits = []; if (r.w >= 0) { if (p.over) bits.push(`son eli ${N(r.w)} bitirdi`); if (r.how === 'cift') bits.push('çiftten bitti'); if (r.okf) bits.push('okey atarak bitirdi'); if (r.elden) bits.push('elden bitti'); }
  const t = el('table'), tr = (a, c, T = 'td') => { const x = el('tr', c); x.append(...a.map(v => el(T, '', v))); return x; }; t.append(tr(['Oyuncu', 'Bu el', 'Toplam'], '', 'th'), ...[0, 1, 2, 3].map(i => tr([N(i), (r.d[i] > 0 ? '+' : '') + r.d[i], p.total[i]], i === r.w ? 'k' : ''))); const kids = [h]; if (bits.length) { const s = bits.join(', '); kids.push(el('p', '', s[0].toLocaleUpperCase('tr') + s.slice(1) + '.')); }
  if (r.g) { const g = el('div', 'perler'); g.append(...r.g.map(q => { const s = el('span'); s.append(...q.map(id => { const c = id >= 104 ? chip(0, id) : chip(id % 52); if (O.val(id, ok) < 0) { c.classList.add('ok'); c.title = 'Okey'; } return c; })); return s; })); kids.push(g); }
  kids.push(t); const y = el('div', 'yan'), c = el('button', '', 'Masadan kalk'); c.onclick = quit; y.append(c);
  if (game.isHost) { const b = el('button', 'ana', p.over ? solo2() ? 'Yeniden oyna' : 'Lobiye dön' : 'Sonraki el'); b.onclick = () => { $('perde').hidden = true; if (p.over) { lastV = {}; slots.fill(null); solo2() ? game.begin() : game.toLobby(); } else game.do({ t: 'next' }); }; y.append(b); }
  kids.push(y); if (!p.over) { const s = el('small', '', 'Sonraki el '), n = el('span', '', Math.ceil(Math.max(0, endAt - Date.now()) / 1000)); n.id = 'sayac'; s.append(n, ' saniye içinde başlar'); kids.push(s); } else if (!game.isHost) kids.push(el('small', '', 'Masa sahibi yeni oyun açabilir, masada bekleyebilirsin.'));
  k.replaceChildren(...kids); $('perde').hidden = false; $('perde').dataset.t = 'res';
}

// ---- Hamleler ----
const send = a => { if (pend && Date.now() - pend < 2500) return; pend = Date.now(); if (game.isHost) pend = null; game.do(a); };
const discard = id => {
  if (!my()) return toast('Sıra sende değil'); if (view.pub.ph !== 'play') return toast('Önce taş çek'); if (view.tk != null && yb()) return toast('Yandan aldığın taşı kullan ya da geri ver');
  const w = O.val(id, okk()) < 0, isl = yb() && view.h.length > 1 && !w && view.melds.some(m => O.lay(m, id, okk()));
  if (((w && !(yb() && view.h.length === 1)) || isl) && warn !== id) { warn = id; return toast(w ? 'Bu taş okey! Atmak istiyorsan bir daha at' + (yb() ? ' (101 ceza)' : '') : 'Bu taş işlek, atarsan 101 ceza yersin. Yine de atmak için bir daha at'); }
  sel = null; send({ t: 'disc', id });
};
const draw1 = () => my() && view.pub.ph === 'draw' ? send({ t: 'draw' }) : my() ? 0 : toast('Sıra sende değil'), take = () => my() && view.pub.ph === 'draw' && send({ t: 'take' });
const finish = id => { const f = id != null ? O.finishTile(view.h, okk(), id) : view.fin; if (f && my()) send({ t: 'fin', id: f.id }); else toast('Elin henüz bitmiyor'); };
const layTo = (id, m) => { if (!my() || view.pub.ph !== 'play') return; if (!view.pub.open[view.seat]) return toast('Taş işlemek için önce elini açmalısın'); if (!O.lay(view.melds[m], id, okk())) return toast('Bu taş oraya işlenmez'); sel = null; send({ t: 'lay', id, m }); };
const inGame = f => (...a) => { if (screen === 'oyun' && view && view.pub.st === 'play' && !view.pub.res) f(...a); };
Scene.on.tap = inGame(h => { if (h.s != null) { sel = sel === h.id ? null : h.id; tik(1500, .03, .06); return draw(); } if (h.z === 'pile') return draw1(); if (h.z === 'take') return take(); if (h.m != null && sel != null) return layTo(sel, h.m); if (h.z === 'disc' && sel != null) return discard(sel); if (h.z === 'fin' && sel != null && !yb()) return finish(sel); if (sel != null) { sel = null; draw(); } });
Scene.on.drop = inGame((id, h) => {
  if (h.s != null) { const a = slots.indexOf(id); if (a < 0 || h.s < 0 || a === h.s) return; if (slots[h.s] != null) { // araya sok: en yakın boşluğa doğru kaydır
      slots[a] = null; const row = Math.floor(h.s / 16) * 16; let R = h.s, L = h.s; while (R < row + 16 && slots[R] != null) R++; while (L >= row && slots[L] != null) L--; if (R < row + 16 && (L < row || R - h.s <= h.s - L)) for (let i = R; i > h.s; i--) slots[i] = slots[i - 1]; else if (L >= row) for (let i = L; i < h.s; i++) slots[i] = slots[i + 1]; else { slots[a] = slots[h.s]; } } else slots[a] = null; slots[h.s] = id; tik(1500, .03, .08); return draw(); }
  if (h.z === 'disc') return discard(id); if (h.z === 'fin' || h.z === 'pile') { if (!yb()) return finish(id); } if (h.m != null) return layTo(id, h.m); if (h.z === 'take' && view.tk === id && yb()) return send({ t: 'back' });
});
const arrange = inGame(two => {
  const h = view.h, ok = okk(), a = two ? O.pairs(h, ok) : O.best(h, ok, view.pub.opt.mode, yb() && !view.pub.open[view.seat] ? 'p' : 'n'), gs = two ? a.pairs : a.groups.map(g => g.t), rest = a.rest.slice().sort((x, y) => key(x) - key(y)); slots.fill(null); const cur = [0, 0];
  for (const g of gs) { const r = cur[0] + g.length <= 16 ? 0 : cur[1] + g.length <= 16 ? 1 : -1; if (r < 0) { rest.unshift(...g); continue; } g.forEach((id, i) => slots[r * 16 + cur[r] + i] = id); cur[r] += g.length + 1; }
  for (const id of rest) { let i = -1; if (cur[0] < 16 && 16 - cur[0] >= rest.length) i = cur[0]++; else if (cur[1] < 16) i = 16 + cur[1]++; else if (cur[0] < 16) i = cur[0]++; else i = slots.indexOf(null); slots[i] = id; }
  tik(1400, .04, .08); draw();
});
$('d-seri').onclick = () => arrange(false); $('d-cift').onclick = () => arrange(true); $('h-at').onclick = () => sel != null && discard(sel); $('h-bitir').onclick = () => finish(); $('h-geri').onclick = () => send({ t: 'back' }); $('h-goster').onclick = () => send({ t: 'show' }); $('h-isle').onclick = () => view.lays.length && layTo(sel, view.lays[0]);
$('h-ac').onclick = () => { let g = view.g; if (g.flat().length >= view.h.length) g = g.length > 1 ? g.slice(0, -1) : g; send({ t: 'open', g }); };
$('ses').onclick = () => { snd = !snd; ls.set('ses', snd); sesT(); }; const sesT = () => { $('ses').textContent = snd ? 'Ses açık' : 'Ses kapalı'; $('ses').setAttribute('aria-pressed', snd); };
$('konus').onclick = () => { const k = $('kart'), q = el('div', 'hazir'), f = el('form', 'yan'), i = el('input'), b = el('button', 'ana', 'Gönder'), x = el('button', '', 'Kapat'), s = t => { $('perde').hidden = true; t = okeyClean(t, 80); if (t) game.say(t); }; i.id = 'mesaj'; i.maxLength = 80; i.placeholder = 'Mesaj yaz'; i.autocomplete = 'off'; q.append(...['Çaylar benden!', 'Hadi oyna', 'Eline sağlık', 'Vay be!', 'Şansa bak', 'Bu el benim', 'Kolay gelsin', 'Bir el daha?'].map(t => { const c = el('button', '', t); c.onclick = () => s(t); return c; })); f.append(i, b); f.onsubmit = e => { e.preventDefault(); s(i.value); }; x.onclick = () => $('perde').hidden = true; const w = el('div', 'dizi'); w.id = 'sohbet'; w.append(q, f, x); k.replaceChildren(el('h2', '', 'Sohbet'), w); $('perde').hidden = false; $('perde').dataset.t = 'chat'; };

// Menünün arkasındaki örnek masa
function demo() {
  const t = (c, n, k = 0) => c * 13 + n - 1 + 52 * k, g = [[t(0, 7), t(0, 8), t(0, 9)], [t(1, 4), t(2, 4), t(3, 4)], [t(2, 10), t(2, 11), t(2, 12), t(2, 13)], [t(3, 1), t(0, 1), t(1, 1)]]; slots.fill(null); let i = 0; g.slice(0, 4).forEach(q => { if (i + q.length > 16) i = 16; q.forEach(id => slots[i++] = id); i++; }); slots[20] = 104; slots[22] = t(1, 12); slots[23] = t(3, 9); Scene.sel = null; Scene.good = new Set();
  Scene.hot = null; Scene.canFin = 0; zonesOff({ st: 'play', no: 0, ind: t(3, 5), pl: 45, hc: [0, 14, 14, 14], dc: [[t(1, 6)], [t(0, 3), t(2, 8)], [t(3, 11)], [t(2, 2), t(1, 9)]], dn: [1, 2, 1, 2], melds: [], turn: 1, ph: 'draw' });
}
const zonesOff = pub => Scene.show({ pub, tk: null }, 0);

// ---- Başlat ----
(async () => {
  $('ad').value = ls.get('ad', ''); $('ad2').value = $('ad').value; $('ad').oninput = () => $('ad2').value = $('ad').value; $('ad2').oninput = () => $('ad').value = $('ad2').value; $('ad').onchange = $('ad2').onchange = () => ls.set('ad', okeyClean($('ad').value, 14)); segs(); sesT();
  try { await Scene.init($('c')); } catch (e) { console.error(e); $('durum').textContent = 'Tarayıcın 3D görüntüyü açamadı. Donanım hızlandırmayı açıp sayfayı yenile.'; return; }
  felt(ls.get('felt', 'yesil')); demo(); Net.on(status); status();
  const ses = okeyStore.get('okey-ses'), m = /^#oda-([a-z0-9]{5})$/.exec(location.hash.toLowerCase()), fresh = ses && Date.now() - ses.at < 36e5 * 3 && (!m || (ses.cfg.code || '') === m[1]);
  const solo1 = fresh && ses.host && ses.cfg.solo; let done = false; if (solo1) Me.init().then(() => host({ ...ses.cfg, saved: ses })), done = true;
  const boot = () => { if (done || Net.state === 'wait') return; done = true; if (Net.state === 'off') { if (m) { go('ana'); toast(netOff()); } return; } if (fresh) return ses.host ? host({ ...ses.cfg, saved: ses }) : join(ses.cfg.code, ses.cfg.pw); if (m) join(m[1]); };
  if (m && !solo1 && !fresh) { if (!ls.get('ad', '')) { done = true; go('kod'); $('kod').value = m[1]; $('ad2').focus(); toast('Masaya davet edildin. Adını yaz ve katıl.'); } else wait('Masaya bağlanılıyor', 'Oda kodu: ' + m[1].toUpperCase()); }
  Net.on(boot); Net.init().catch(() => { Net.state = 'off'; status(); });
  addEventListener('hashchange', () => { const q = /^#oda-([a-z0-9]{5})$/.exec(location.hash.toLowerCase()); if (q && (!game || game.code !== q[1])) join(q[1]); });
})();
}
