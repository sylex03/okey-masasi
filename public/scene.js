// 3D masa: taşlar, ıstakalar, sürükle-bırak. Oyun kuralı içermez.
(function () {
'use strict';
const T3 = window.THREE, V = (x, y, z) => new T3.Vector3(x, y, z);
const COLS = 16, SLOTS = COLS * 2, INK = ['#cf1f2b', '#191a1d', '#1c58c9', '#d99100'];
const FELTS = { yesil: '#2a6650', bordo: '#7a1f2e', lacivert: '#1d3f73', turkuaz: '#0f6d74' };
const Scene = { COLS, SLOTS, FELTS, on: {}, rack: new Array(SLOTS).fill(null), sel: null };
let R, sc, cam, W = 1, H = 1, port = false, HX = 13, HZ = 7.2, dirty = 3, mats, geo, faces = [], felt, table, pool = new Map(), view = null, me = 0, zones = {}, drag = null, tween = [], sway = true, ownRack, sideRacks = [], teas = [], ray = new T3.Raycaster(), glowT = 0, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, before = null;

const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return t; };
function atlas() {
  const cw = 146, ch = 206;
  return canvas(2048, 1024, g => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let c = 0; c < 4; c++) for (let n = 1; n <= 14; n++) {
      if (n === 14 && c) continue; const x = (n - 1) * cw + cw / 2, y = c * ch;
      if (n === 14) { // sahte okey: sekiz yapraklı yıldız
        for (let i = 0; i < 8; i++) { g.save(); g.translate(x, y + ch / 2); g.rotate(i * Math.PI / 4); g.fillStyle = i % 2 ? '#1c58c9' : '#cf1f2b'; g.beginPath(); g.ellipse(0, -34, 13, 30, 0, 0, 7); g.fill(); g.restore(); }
        g.fillStyle = '#d99100'; g.beginPath(); g.arc(x, y + ch / 2, 13, 0, 7); g.fill(); continue;
      }
      g.fillStyle = g.strokeStyle = INK[c]; g.font = '700 112px Rubik, Arial, sans-serif'; g.save(); g.translate(x, y + 80); if (n > 9) g.scale(.9, 1); g.fillText(n, 0, 0); g.restore();
      const Y = y + 166; g.beginPath(); // her rengin altında ayrı işaret: renk körlüğünde de ayırt edilir
      if (c === 0) { g.moveTo(x, Y + 17); g.bezierCurveTo(x - 34, Y - 6, x - 15, Y - 27, x, Y - 9); g.bezierCurveTo(x + 15, Y - 27, x + 34, Y - 6, x, Y + 17); } else if (c === 1) g.arc(x, Y, 14, 0, 7); else if (c === 2) { g.moveTo(x, Y - 18); g.lineTo(x + 16, Y); g.lineTo(x, Y + 18); g.lineTo(x - 16, Y); } else { g.moveTo(x, Y - 17); g.lineTo(x + 18, Y + 14); g.lineTo(x - 18, Y + 14); } g.fill();
    }
  });
}
function wood(a, b, rep) {
  const t = canvas(512, 512, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = b; g.globalAlpha = .05 + Math.random() * .16; g.lineWidth = .5 + Math.random() * 2.4; const y = Math.random() * h, k = 6 + Math.random() * 14; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + k, w * .6, y - k, w, y); g.stroke(); } });
  t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(rep, rep); return t;
}
const floorTex = () => { // karo mozaik zemin
  const t = canvas(512, 512, g => { const q = 256; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.save(); g.translate(i * q, j * q); g.fillStyle = '#d8c7a6'; g.fillRect(0, 0, q, q); g.translate(q / 2, q / 2); g.fillStyle = '#8f3b34'; for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(-128, -128); g.lineTo(-52, -128); g.lineTo(-128, -52); g.fill(); g.beginPath(); g.ellipse(0, -58, 20, 46, 0, 0, 7); g.fill(); } g.fillStyle = '#2f5d62'; g.rotate(Math.PI / 4); g.fillRect(-26, -26, 52, 52); g.fillStyle = '#e9b44c'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.restore(); g.strokeStyle = '#6d5844'; g.lineWidth = 3; g.strokeRect(i * q, j * q, q, q); } });
  t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(11, 11); return t;
};
function roundBox(w, h, d, r) {
  const s = new T3.Shape(), x = w / 2 - .05, y = h / 2 - .05; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T3.ExtrudeGeometry(s, { depth: d - .1, bevelSize: .05, bevelThickness: .05, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -(d - .1) / 2); return g;
}
const TH = .6, C = Math.cos(TH), SN = Math.sin(TH), TW = .96, TT = 1.36, TD = .42;
// Istaka profili: iki basamak
const P0 = { z: 1.0, y: .3 }, P1 = { z: P0.z - 1.42 * SN - .62, y: P0.y + 1.42 * C };
const slotPos = i => { const c = i % COLS, r = i < COLS ? P1 : P0; return V((c - (COLS - 1) / 2) * 1.0, r.y + TT / 2 * C + TD / 2 * SN + .02, r.z + TD / 2 * C - TT / 2 * SN + .06); };
function rackMesh(len, mat) {
  const s = new T3.Shape(), p = [[P0.z + .75, 0], [P0.z + .75, .5], [P0.z + .55, .5], [P0.z + .5, P0.y - .02], [P0.z, P0.y - .02], [P0.z - 1.42 * SN, P1.y - .02], [P1.z, P1.y - .02], [P1.z - 1.0 * SN, P1.y + 1.0 * C], [P1.z - 1.0 * SN - .2, P1.y + 1.0 * C], [P1.z - 1.0 * SN - .35, 0]];
  p.forEach((q, i) => i ? s.lineTo(-q[0], q[1]) : s.moveTo(-q[0], q[1]));
  const g = new T3.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: .06, bevelThickness: .08, bevelSegments: 2 }); g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2);
  const m = new T3.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
function teaGlass() {
  const g = new T3.Group(), L = (pts, m) => { const x = new T3.Mesh(new T3.LatheGeometry(pts.map(p => new T3.Vector2(...p)), 28), m); g.add(x); return x; };
  const dish = L([[0, .06], [.75, .06], [1.05, .2], [1.1, .22], [1.0, .12], [.7, 0], [0, 0]], new T3.MeshStandardMaterial({ color: '#f5efe2', roughness: .35, side: 2 })); dish.receiveShadow = true;
  L([[1.0, .2], [1.09, .235]], new T3.MeshStandardMaterial({ color: '#c0242f', side: 2 }));
  const tea = L([[0, .12], [.38, .14], [.5, .4], [.42, .8], [.38, 1.0], [.47, 1.42], [0, 1.42]], new T3.MeshStandardMaterial({ color: '#7c2f0c', emissive: '#2c0c00', emissiveIntensity: .4, roughness: .7 })); tea.castShadow = true;
  L([[.4, .1], [.55, .4], [.46, .8], [.42, 1.0], [.53, 1.5], [.57, 1.75]], new T3.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .4, roughness: .05, metalness: .1, side: 2, depthWrite: false }));
  return g;
}
const ringTex = () => canvas(256, 256, g => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.roundRect(20, 20, 216, 216, 44); g.stroke(); g.globalAlpha = .16; g.fillStyle = '#fff'; g.fill(); });

Scene.init = async (cv) => {
  try { await Promise.race([document.fonts.load('700 100px Rubik', '0123456789'), new Promise(r => setTimeout(r, 2500))]); } catch {}
  R = new T3.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap; R.toneMapping = T3.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
  sc = new T3.Scene(); sc.background = new T3.Color('#1a0f0b'); sc.fog = new T3.Fog('#1a0f0b', 40, 95); cam = new T3.PerspectiveCamera(34, 1, 1, 200);
  sc.add(new T3.HemisphereLight('#fff1da', '#4b2e22', 1.5));
  const L = new T3.DirectionalLight('#ffe9c9', 2.5); L.position.set(-9, 26, 7); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 5, far: 50 }); L.shadow.bias = -.0006; L.shadow.normalBias = .03; sc.add(L);
  const std = o => new T3.MeshStandardMaterial(o), at = atlas();
  mats = { body: std({ color: '#f3ead4', roughness: .38 }), good: std({ color: '#d5f2c6', roughness: .38, emissive: '#3f8a2a', emissiveIntensity: .16 }), sel: std({ color: '#ffe08a', roughness: .35, emissive: '#c98500', emissiveIntensity: .35 }), joker: std({ color: '#ffd98f', roughness: .3, emissive: '#b8761a', emissiveIntensity: .25 }), hot: std({ color: '#fff3bf', roughness: .38, emissive: '#e0a21a', emissiveIntensity: .45 }), face: new T3.MeshBasicMaterial({ map: at, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), wood: std({ map: wood('#7a4526', '#2b1208', 1), roughness: .5 }), rack: std({ map: wood('#94562c', '#3a1a0a', .25), roughness: .42 }) };
  geo = roundBox(TW, TT, TD, .13);
  const cw = 146 / 2048, ch = 206 / 1024;
  for (let k = 0; k < 53; k++) { const g = new T3.PlaneGeometry(.86, 1.21), c = k === 52 ? 0 : Math.floor(k / 13), n = k === 52 ? 13 : k % 13, u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (n + u.getX(i)) * cw, 1 - (c + 1 - u.getY(i)) * ch); g.translate(0, 0, TD / 2 + .004); faces.push(g); }
  const fl = new T3.Mesh(new T3.PlaneGeometry(150, 150), std({ map: floorTex(), roughness: .9, color: '#54443a' })); fl.rotation.x = -Math.PI / 2; fl.position.y = -9; sc.add(fl);
  const rt = ringTex(), ring = (w, h) => { const m = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({ map: rt, transparent: true, depthWrite: false, color: '#ffd76a', opacity: 0 })); m.rotation.x = -Math.PI / 2; m.position.y = .02; sc.add(m); return m; };
  zones = { pile: ring(3.6, 3.5), take: ring(2.6, 2.9), disc: ring(2.6, 2.9), fin: ring(2.4, 2.4) };
  feltMat = std({ color: FELTS.yesil, roughness: .95, map: canvas(256, 256, g => { const d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 226 + Math.random() * 29; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }) }); feltMat.map.wrapS = feltMat.map.wrapT = T3.RepeatWrapping; feltMat.map.repeat.set(5, 5);
  bind(cv); new ResizeObserver(size).observe(cv.parentElement); size(); loop();
};
let feltMat;
Scene.felt = n => { feltMat.color.set(FELTS[n] || FELTS.yesil); wake(); };
function furnish() {
  if (table) { sc.remove(table); table.traverse(o => { if (o.geometry && o.geometry !== geo) o.geometry.dispose(); }); }
  table = new T3.Group(); sc.add(table); const rx = HX + 1.9, rz = HZ + 3.4;
  const f = new T3.Mesh(new T3.PlaneGeometry(rx * 2, rz * 2), feltMat); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; table.add(f);
  const s = new T3.Shape(), box = (p, a, b, r) => { p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.quadraticCurveTo(a, -b, a, -b + r); p.lineTo(a, b - r); p.quadraticCurveTo(a, b, a - r, b); p.lineTo(-a + r, b); p.quadraticCurveTo(-a, b, -a, b - r); p.lineTo(-a, -b + r); p.quadraticCurveTo(-a, -b, -a + r, -b); };
  box(s, rx + 1.0, rz + 1.0, 1.8); const h = new T3.Path(); box(h, rx - .15, rz - .15, 1.0); s.holes.push(h);
  const rim = new T3.Mesh(new T3.ExtrudeGeometry(s, { depth: .8, bevelSize: .15, bevelThickness: .15, bevelSegments: 3 }), mats.wood); rim.rotation.x = -Math.PI / 2; rim.position.y = -.5; rim.castShadow = rim.receiveShadow = true; table.add(rim);
  ownRack = new T3.Group(); ownRack.position.set(0, 0, HZ + .6); ownRack.add(rackMesh(COLS + .7, mats.rack)); table.add(ownRack);
  sideRacks = [1, 2, 3].map(r => { const g = new T3.Group(), k = .68; g.add(rackMesh(COLS + .7, mats.rack)); g.scale.setScalar(k); g.position.set(r === 1 ? HX : r === 3 ? -HX : 0, 0, r === 2 ? -HZ - .6 : port ? 0 : -.6); g.rotation.y = r === 1 ? Math.PI / 2 : r === 2 ? Math.PI : -Math.PI / 2; table.add(g); return g; });
  const tp = port ? [[-HX + .4, -HZ + .8], [HX - .4, -HZ + .8]] : [[-HX - .2, HZ - .1], [HX + .2, HZ - .1], [HX - 1.6, -HZ - .4], [-HX + 1.6, -HZ - .4]];
  tp.forEach(p => { const t = teaGlass(); t.position.set(p[0], 0, p[1]); t.scale.setScalar(port ? .9 : 1.1); table.add(t); });
  table.updateMatrixWorld(true);
}
const corner = r => port ? [[HX - 1.3, HZ - 3.2], [HX - 1.3, -HZ + 3.4], [-HX + 1.3, -HZ + 3.4], [-HX + 1.3, HZ - 3.2]][r] : [[HX - 2.6, HZ - 3.1], [HX - 2.6, -HZ + 1.6], [-HX + 2.6, -HZ + 1.6], [-HX + 2.6, HZ - 3.1]][r];
function size() {
  const b = R.domElement.parentElement.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return; W = b.width; H = b.height;
  const p = W / H < 1.05; if (!table || p !== port) { port = p; HX = p ? 8.4 : 13; HZ = p ? 11 : 7.2; furnish(); }
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); frame(0);
  zones.pile.position.set(0, .02, -.1); const [dx, dz] = corner(0), [tx, tz] = corner(3); zones.disc.position.set(dx, .02, dz); zones.take.position.set(tx, .02, tz); zones.fin.position.set(0, .02, 3.1);
  before = null; if (view) Scene.show(view, me, true); wake();
}
let dist = 0, look = V(0, 0, 0);
function frame(a) {
  const e = port ? 1.16 : .98, dir = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); look.set(0, 0, port ? 1.2 : 1.6);
  if (!a || !dist) { // masayı ekrana sığdır
    const pts = [V(-8.7, 1, HZ + 2.3), V(8.7, 1, HZ + 2.3), V(-HX - 1.4, 1, 0), V(HX + 1.4, 1, 0), V(0, 2.6, -HZ - 1.4), V(-HX - 1, 0, -HZ - 1), V(0, 0, HZ + 2.6)]; dist = 18;
    for (let i = 0; i < 120; i++) { cam.position.copy(look).addScaledVector(dir, dist); cam.lookAt(look); cam.updateMatrixWorld(true); if (pts.every(p => { const q = p.clone().project(cam); return Math.abs(q.x) < .985 && q.y > -.98 && q.y < .9; })) break; dist += .5; }
  }
  cam.position.copy(look).addScaledVector(dir, dist); cam.lookAt(look); cam.updateMatrixWorld(true); sc.fog.near = dist + 14; sc.fog.far = dist + 70;
}
const wake = () => { dirty = 3; };

// ---- Taş havuzu ----
const qFlat = new T3.Quaternion().setFromEuler(new T3.Euler(-Math.PI / 2, 0, 0)), qDown = new T3.Quaternion().setFromEuler(new T3.Euler(Math.PI / 2, 0, 0)), qRack = new T3.Quaternion().setFromEuler(new T3.Euler(-TH, 0, 0));
const yaw = a => new T3.Quaternion().setFromAxisAngle(V(0, 1, 0), a);
function put(key, id, pos, q, s, mat, from, data) {
  let m = pool.get(key);
  if (!m) { m = new T3.Mesh(geo, mats.body); m.castShadow = m.receiveShadow = true; m.userData = {}; sc.add(m); pool.set(key, m); m.position.copy(from ? from.p : pos); m.quaternion.copy(from ? from.q : q); m.scale.setScalar(s); }
  const k = id == null ? -1 : Okey.kindOf(id), u = m.userData;
  if (u.k !== k) { if (u.f) { m.remove(u.f); u.f = null; } if (k >= 0) { u.f = new T3.Mesh(faces[k], mats.face); m.add(u.f); } u.k = k; }
  m.material = mats[mat || 'body']; u.live = true; u.d = data || null; u.id = id; u.key = key;
  if (!u.to || u.to.p.distanceToSquared(pos) > 1e-6 || Math.abs(u.to.q.dot(q)) < .99999 || u.to.s !== s) { u.p0 = m.position.clone(); u.q0 = m.quaternion.clone(); u.s0 = m.scale.x; u.t = calm ? 1 : 0; u.to = { p: pos.clone(), q: q.clone(), s }; if (calm) { m.position.copy(pos); m.quaternion.copy(q); m.scale.setScalar(s); } }
  return m;
}
const seatAt = r => r === 0 ? { p: V(0, 2, HZ), q: qRack } : { p: sideRacks[r - 1].position.clone().setY(1.5), q: qDown };
const pileAt = () => ({ p: V(0, .9, 0), q: qDown.clone() });

Scene.show = (v, seat, instant) => {
  view = v; me = seat; for (const m of pool.values()) m.userData.live = false;
  const s = v.pub, ok = s.ind != null ? Okey.okeyKind(s.ind) : -2, rel = i => (i - seat + 4) % 4, joker = id => ok >= 0 && Okey.val(id, ok) < 0;
  // orta deste
  const n = s.pl | 0; for (let i = 0; i < n; i++) { const st = Math.floor(i / 5), c = st % 4, r = Math.floor(st / 4); put('p' + i, null, V((c - 1.5) * .68, .15 + (i % 5) * .29, -1.05 + r * .95), qDown, .66, null, null, { z: 'pile' }); }
  if (s.ind != null) put('ind', s.ind, V(0, .2, 3.1), qFlat, .92, null, null, { z: 'fin' });
  // atılanlar
  for (let i = 0; i < 4; i++) { const r = rel(i), [x, z] = corner(r), d = s.dc[i], base = s.dn[i] - d.length; d.forEach((id, j) => { const a = ((id * 37) % 13 - 6) * .028, h = Math.min(6, base) * .06 + j * .36; put('t' + id, id, V(x + ((id * 7) % 5 - 2) * .05, .2 + h, z), yaw(a).multiply(qFlat), .95, joker(id) ? 'joker' : null, seatAt(r), { z: r === 3 ? 'take' : r === 0 ? 'disc' : null }); }); }
  // açılan perler
  const half = [[], []]; s.melds.forEach((m, i) => { const r = rel(m[1]); (r < 2 ? half[1] : half[0]).push({ i, r, t: m.slice(2), by: m[1] }); });
  const K = port ? .58 : .82, x0 = port ? 1.75 : 2.3, x1 = port ? HX - 1.5 : HX - 1.6;
  half.forEach((ms, side) => { [[0, 3], [1, 2]].forEach((who, far) => { let x = x0, row = 0; const top = far ? -HZ + (port ? 5.6 : 1.5) : HZ - (port ? 5.2 : 3.3), dz = far ? K * 1.55 : -K * 1.55;
    const lim = far ? x1 - (port ? 0 : row < 2 ? 2.6 : 0) : x1 - (port ? 0 : 2.6);
    ms.filter(m => who.includes(m.r)).forEach(m => { const w = m.t.length * K; if (x + w > (Math.abs(top + row * dz) < 4 ? x1 : lim) && x > x0) { x = x0; row++; } m.t.forEach((id, j) => { const px = side ? x + (j + .5) * K : -(x + w) + (j + .5) * K; put('t' + id, id, V(px, .15, top + row * dz), qFlat, K, joker(id) ? 'joker' : Scene.hot && Scene.hot.has(m.i) ? 'hot' : null, seatAt(m.r), { m: m.i }); }); x += w + K * .55; }); }); });
  // rakip ıstakaları
  for (let r = 1; r < 4; r++) { const i = (seat + r) % 4, g = sideRacks[r - 1], c = s.st === 'play' ? s.hc[i] : 0, took = before && before.no === s.no && before.turn === i && s.ph === 'play' && s.dn[(i + 3) % 4] < before.dn[(i + 3) % 4]; let src = pileAt(); if (took) { const [x, z] = corner((r + 3) % 4); src = { p: V(x, .5, z), q: qFlat.clone() }; }
    for (let j = 0; j < c; j++) { const row = j < 11 ? COLS : 0, col = 2.5 + (j % 11), p = slotPos(row + 0).setX(col - (COLS - 1) / 2); put('o' + r + '-' + j, null, g.localToWorld(p), g.quaternion.clone().multiply(qRack), .68, null, src); } }
  Scene.drawRack(true);
  for (const [k, m] of pool) if (!m.userData.live) { sc.remove(m); pool.delete(k); }
  if (instant) for (const m of pool.values()) { const t = m.userData.to; m.userData.t = 1; m.position.copy(t.p); m.quaternion.copy(t.q); m.scale.setScalar(t.s); }
  before = { no: s.no, turn: s.turn, dn: s.dn.slice() };
  const my = s.st === 'play' && s.turn === seat && !s.res; zones.pile.userData.on = my && s.ph === 'draw'; zones.take.userData.on = my && s.ph === 'draw' && s.dn[(seat + 3) % 4] > 0; zones.disc.userData.on = my && s.ph === 'play'; zones.fin.userData.on = my && s.ph === 'play' && !!Scene.canFin; wake();
};
Scene.good = new Set();
Scene.drawRack = () => {
  if (!view) return; const s = view.pub, ok = s.ind != null ? Okey.okeyKind(s.ind) : -2;
  const took = view.tk != null; const [tx, tz] = corner(3);
  Scene.rack.forEach((id, i) => { if (id == null) return; const m = put('t' + id, id, ownRack.localToWorld(slotPos(i)), qRack, 1, Scene.sel === id ? 'sel' : ok >= 0 && Okey.val(id, ok) < 0 ? 'joker' : Scene.good.has(id) ? 'good' : null, took && id === view.tk ? { p: V(tx, .5, tz), q: qFlat.clone() } : pileAt(), { s: i }); if (drag && drag.id === id && drag.on) m.userData.hold = true; else m.userData.hold = false; });
  wake();
};
Scene.idle = on => { sway = on; if (!on) { dist = 0; frame(0); } wake(); };
// Oyuncu etiketi için ekran konumu
Scene.tag = r => { const p = r === 0 ? (port ? V(0, 0, HZ + 5) : V(-10.5, 0, HZ + 1.6)) : sideRacks[r - 1].position.clone().setY(2.3); if (r === 1) p.x -= port ? .2 : .4; if (r === 3) p.x += port ? .2 : .4; p.project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
Scene.port = () => port;

let last = 0;
function loop(t) {
  requestAnimationFrame(loop); if (Scene.stop) return; const dt = Math.min(.05, ((t || 0) - last) / 1000); last = t || 0; let act = false;
  for (const m of pool.values()) { const u = m.userData; if (u.hold || !u.to || u.t >= 1) continue; act = true; u.t = Math.min(1, u.t + dt / .34); const e = 1 - (1 - u.t) ** 3; m.position.lerpVectors(u.p0, u.to.p, e); m.position.y += Math.sin(Math.PI * u.t) * Math.min(1.6, u.p0.distanceTo(u.to.p) * .16); m.quaternion.slerpQuaternions(u.q0, u.to.q, e); m.scale.setScalar(u.s0 + (u.to.s - u.s0) * e); }
  glowT += dt; let gl = false; for (const k in zones) { const z = zones[k], o = z.userData.on ? (calm ? .8 : .55 + .35 * Math.sin(glowT * 4)) : 0; if (Math.abs(z.material.opacity - o) > .01) { z.material.opacity = o; gl = true; } }
  if (sway && !calm) { frame(Math.sin(glowT * .22) * .16 + .0001); act = true; }
  if (act || gl || drag) dirty = Math.max(dirty, 1);
  if (dirty > 0) { dirty--; R.render(sc, cam); }
}
Scene.render = () => { for (const m of pool.values()) { const t = m.userData.to; if (t && !m.userData.hold) { m.userData.t = 1; m.position.copy(t.p); m.quaternion.copy(t.q); m.scale.setScalar(t.s); } } for (const k in zones) zones[k].material.opacity = zones[k].userData.on ? .85 : 0; R.render(sc, cam); };

// ---- Dokunma ve sürükleme ----
const xy = e => { const b = R.domElement.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const cast = (x, y) => { ray.setFromCamera(new T3.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); };
function pick(x, y) { cast(x, y); for (const h of ray.intersectObjects([...pool.values()].filter(m => !m.userData.hold), false)) { const d = h.object.userData; if (d.d) return { ...d.d, id: d.id }; return null; } for (const k in zones) if (ray.intersectObject(zones[k]).length) return { z: k }; return null; }
const scr = p => { const q = p.project(cam); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };
function slotNear(x, y) { let b = -1, bd = 1e9; const a = scr(ownRack.localToWorld(slotPos(0))), c = scr(ownRack.localToWorld(slotPos(1))), u = c[0] - a[0]; for (let i = 0; i < SLOTS; i++) { const [sx, sy] = scr(ownRack.localToWorld(slotPos(i))), d = (sx - x) ** 2 + (sy - y) ** 2; if (d < bd) { bd = d; b = i; } } return bd < (u * 1.7) ** 2 ? b : -1; }
Scene.slotXY = i => scr(ownRack.localToWorld(slotPos(i))); Scene.zoneXY = k => scr(zones[k].position.clone());
function bind(cv) {
  cv.addEventListener('pointerdown', e => { if (drag || e.button) return; const [x, y] = xy(e); let h = pick(x, y); if (!h || h.s == null) { const i = slotNear(x, y); if (i >= 0 && Scene.rack[i] != null) { const c = scr(ownRack.localToWorld(slotPos(i))); if (Math.abs(c[0] - x) < 26 && Math.abs(c[1] - y) < 30 && !(h && h.z)) h = { s: i, id: Scene.rack[i] }; } } drag = { x, y, h, id: h && h.s != null ? h.id : null, on: false, pid: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch {} });
  cv.addEventListener('pointermove', e => {
    const [x, y] = xy(e); if (!drag) { const h = e.pointerType === 'mouse' ? pick(x, y) : null; cv.style.cursor = h && (h.s != null || h.m != null || (h.z && zones[h.z].userData.on)) ? 'pointer' : ''; return; }
    if (drag.pid !== e.pointerId || drag.id == null) return; if (!drag.on && Math.hypot(x - drag.x, y - drag.y) > 7) { drag.on = true; Scene.drawRack(); }
    if (drag.on) { const m = pool.get('t' + drag.id); if (!m) return; cast(x, y); const p = V(0, 0, 0), over = slotNear(x, y) >= 0; ray.ray.intersectPlane(new T3.Plane(V(0, 1, 0), over ? -3.4 : -1.3), p); m.position.copy(p); m.quaternion.copy(over ? qRack : qFlat); m.scale.setScalar(1.06); wake(); }
  });
  const up = e => {
    if (!drag || drag.pid !== e.pointerId) return; const d = drag, [x, y] = xy(e); drag = null; if (e.type === 'pointercancel') { d.on && back(d); return; }
    if (!d.on) { if (d.h) Scene.on.tap && Scene.on.tap(d.h); else Scene.on.tap && Scene.on.tap({}); return; }
    const m = pool.get('t' + d.id), sl = slotNear(x, y); let to = { s: sl }; if (sl < 0) { if (m) m.userData.hold = true; to = pick(x, y); }
    back(d); if (to) Scene.on.drop && Scene.on.drop(d.id, to);
  };
  const back = d => { const m = pool.get('t' + d.id); if (m) { const u = m.userData; u.hold = false; u.p0 = m.position.clone(); u.q0 = m.quaternion.clone(); u.s0 = m.scale.x; u.t = 0; } wake(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
}
window.Scene = Scene;
})();
