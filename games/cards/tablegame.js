// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/cards/tablegame.js <<<<<
// What the card table games (Poker, Blackjack) share, so they look and work the same: their own scene, a big oval
// table of black velvet in a padded black leather rail on a red wood rim (the gallery table's wood), a soft pool of
// light on it, gold dust drifting over it; the cards dealt and gliding (cards.js), stacks of chips, name plates, the
// gold buttons, How to play, sparkles; and playing together.
// Playing together (the session at tables/sessions/<sid>): whoever started the game is the host: their computer runs
// it (deals, runs the computer players) and writes it to state. Everyone else who comes in is watching; a watcher can
// take a free seat (one a computer player has): they ask under seats/<id>, the host gives them the seat at the next
// hand. Seated people's moves go to acts/<id>; the host plays them. When the host leaves, the game ends for everyone.
//   makeCardRoom({ renderer, canvas, sid, watching, onLeave, banner, title, helpHtml })
//     gives back {
//       scene, camera, host (true: your computer runs the game), myId, myName,
//       save(state)            (host) share the state;      onState(fn)  (watchers) fn(state) whenever it changes
//       act(a)                 (seated watcher) send a move;  onAct(fn)    (host) fn(id, a) for each move sent
//       onSeats(fn)            (host) fn({ id: name }) everyone asking to sit in (or sitting)
//       askSeat(), leaveSeat() (watcher) ask for a seat / give it back
//       card(key, card, { x, z, y, up, ry, s, delay })   a card on the table: it glides there (a new one flies in from
//                              the deck, or flips over); key: its place (the same key for the same place, hand to hand)
//       cards.keep(keys)       every card not in keys flies away to the deck
//       cardUnder(e)           the card key under the pointer, or null
//       deckAt(x, z)           where new cards come from (and go back to)
//       chips(key, amount, x, z)   a stack of chips (0: gone);  chipsKeep(keys)
//       label(key, text, x, z, { y, size, color, glow })   a name plate floating over the table;  labelsKeep(keys)
//       button(text, left, top, fn)   a gold button, top left;  bar(list)  the action buttons along the bottom:
//                              list: [{ text, fn, on, hot }] (on false: greyed out), or [] for none
//       info(text)             the line over the action buttons;  help()  opens How to play
//       sparkle(x, y, z, n, color)   a burst of sparkles;  glowAt(x, z, on)  the soft gold glow round whose turn it is
//       update(dt, t, fn)      every frame (fn: the game's own frame); resize(); stop()
//     }
// =====================================================================================================================
import * as THREE from 'three';
import { ref, set, remove, onValue, onDisconnect } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, myId, S, PHONE } from '../../shared/core.js';
import { CARD_W, CARD_H, makeCard, tickCards } from './cards.js';
import { woodMat } from '../../rooms/gallery/cardtable.js';
import { softEnv } from '../../shared/pieceenv.js';

export const TABLE_RX = 7.6, TABLE_RZ = 4.5;   // the felt's size (half across, half deep)
export const CHIP_VALUES = [500, 100, 25, 5, 1];
const CHIP_LOOK = { 500: ['#5b1f8f', '#e9d6ff'], 100: ['#141216', '#f2c75a'], 25: ['#17703a', '#f4f0e0'], 5: ['#a5161f', '#f4f0e0'], 1: ['#eae6dc', '#2a4a9a'] };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function velvet() {   // black velvet: fine fibers, soft uneven shading
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#0b0910'; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = Math.random() * 14; d[i] += n; d[i + 1] += n * 0.8; d[i + 2] += n * 1.1; }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = 40 + Math.random() * 120;
      const grd = g.createRadialGradient(x, y, 0, x, y, r); grd.addColorStop(0, 'rgba(40,28,50,0.08)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3);
  return t;
}
function dotTex() {
  return canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
}
function chipTop(v) {   // a chip's face: its color, a ring of edge stripes, its value in the middle
  const [base, stripe] = CHIP_LOOK[v];
  return canvasTex(128, 128, (g) => {
    g.fillStyle = base; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
    g.fillStyle = stripe; for (let k = 0; k < 8; k++) { g.save(); g.translate(64, 64); g.rotate(k * Math.PI / 4); g.fillRect(-7, -64, 14, 18); g.restore(); }
    g.strokeStyle = stripe; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.stroke();
    g.fillStyle = stripe; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v), 64, 66);
  });
}
function chipSide(v) {
  const [base, stripe] = CHIP_LOOK[v];
  const t = canvasTex(128, 16, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = stripe; for (let k = 0; k < 8; k++) g.fillRect(k * 16 + 4, 0, 8, h); });
  return t;
}
export function breakChips(amount) {   // (an amount as chips, biggest first)
  const out = []; let left = Math.max(0, Math.round(amount));
  for (const v of CHIP_VALUES) { let n = Math.floor(left / v); left -= n * v; while (n-- > 0) out.push(v); }
  return out;
}

export function makeCardRoom({ renderer, canvas, sid, watching = false, onLeave = () => {}, banner = () => {}, title = '', helpHtml = '' }) {
  const host = !watching;
  const myName = S.myName || 'You';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030206);
  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.DirectionalLight(0xfff0d8, 1.6); key.position.set(2, 10, 5); scene.add(key);

  // ---------- the table: velvet in a padded leather rail on a red wood rim ----------
  const felt = new THREE.Mesh(new THREE.CircleGeometry(1, 128), new THREE.MeshBasicMaterial({ map: velvet(), color: 0x9a96a4 }));
  felt.rotation.x = -Math.PI / 2; felt.scale.set(TABLE_RX, TABLE_RZ, 1); felt.position.y = -0.01; scene.add(felt);
  const line = new THREE.Mesh(new THREE.RingGeometry(0.93, 0.935, 160), new THREE.MeshBasicMaterial({ color: 0xc9a24a, transparent: true, opacity: 0.55 }));
  line.rotation.x = -Math.PI / 2; line.scale.set(TABLE_RX, TABLE_RZ, 1); line.position.y = -0.006; line.raycast = () => {}; scene.add(line);
  const leather = new THREE.MeshPhysicalMaterial({ color: 0x0d0c0e, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const wood = woodMat(1);
  const ovalRing = (rx, rz, t, y, mat) => {   // (a tube round the oval)
    const pts = []; for (let i = 0; i < 200; i++) { const a = i / 200 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 300, t, 18, true), mat); m.raycast = () => {}; scene.add(m); return m;
  };
  ovalRing(TABLE_RX + 0.35, TABLE_RZ + 0.35, 0.38, 0.12, leather);
  ovalRing(TABLE_RX + 0.75, TABLE_RZ + 0.75, 0.16, -0.08, wood);
  let envSet = false;
  felt.onBeforeRender = r => { if (envSet) return; envSet = true; const e = softEnv(r); for (const m of [leather, wood]) { m.envMap = e; m.needsUpdate = true; } };
  { // a soft pool of light on the felt
    const t = canvasTex(256, 256, (g) => { const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grd.addColorStop(0, 'rgba(255,225,170,0.2)'); grd.addColorStop(0.6, 'rgba(255,210,150,0.06)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grd; g.fillRect(0, 0, 256, 256); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.y = -0.008; m.raycast = () => {}; scene.add(m);
  }

  // ---------- sparkles and gold dust ----------
  const dot = dotTex(), NP = 900;
  const pPos = new Float32Array(NP * 3), pVel = new Float32Array(NP * 3), pLife = new Float32Array(NP), pCol = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) pPos[i * 3 + 1] = -50;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ map: dot, size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pts.frustumCulled = false; pts.raycast = () => {}; scene.add(pts);
  let pAt = 0;
  function speck(x, y, z, vx, vy, vz, c, life) {
    const i = pAt; pAt = (pAt + 1) % NP;
    pPos.set([x, y, z], i * 3); pVel.set([vx, vy, vz], i * 3); pCol.set(c, i * 3); pLife[i] = life;
  }
  const GOLD = [1, 0.78, 0.38];
  function sparkle(x, y, z, n = 60, color = GOLD) {
    for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 2.2;
      speck(x, y + 0.1, z, Math.cos(a) * s, 1.5 + Math.random() * 3, Math.sin(a) * s, Math.random() < 0.6 ? color : GOLD, 0.8 + Math.random() * 0.9); }
  }
  // the turn glow: a soft gold oval under whoever's turn it is
  const glowTex = canvasTex(256, 256, (g) => { const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,200,100,0.55)'); grd.addColorStop(0.5, 'rgba(255,180,70,0.18)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grd; g.fillRect(0, 0, 256, 256); });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = -0.004; glow.raycast = () => {}; scene.add(glow);
  const glowTo = { x: 0, z: 0, on: false };
  function glowAt(x, z, on = true) { if (on && !glowTo.on) glow.position.set(x, -0.004, z); glowTo.x = x; glowTo.z = z; glowTo.on = on; }

  // ---------- cards ----------
  const deck = { x: 0, z: -2.6 };
  function deckAt(x, z) { deck.x = x; deck.z = z; }
  const views = new Map();   // key -> { obj, card, to: {x,y,z,ry,s}, wait, gone }
  function card(k, c, o = {}) {
    let v = views.get(k);
    if (v && v.card !== c) { scene.remove(v.obj.group); views.delete(k); v = null; }
    if (!v) {
      const obj = makeCard(c);
      obj.group.position.set(deck.x, 0.4, deck.z); obj.group.scale.setScalar(o.s || 1);
      obj.group.traverse(m => { m.userData.slot = k; });
      scene.add(obj.group);
      v = { obj, card: c, wait: o.delay || 0 };
      views.set(k, v);
    }
    v.gone = false;
    v.to = { x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0, s: o.s || 1 };
    v.up = !!o.up;
    if (v.wait <= 0) v.obj.setUp(v.up);
  }
  const cards = { keep(keys) { const k = new Set(keys); for (const [key, v] of views) if (!k.has(key) && !v.gone) { v.gone = true; v.to = { x: deck.x, y: 0.2, z: deck.z, ry: 0, s: 0.6 }; v.obj.setUp(false); } } };
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function cardUnder(e) {
    ptr.set(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const objs = []; for (const v of views.values()) if (!v.gone) objs.push(v.obj.group);
    const hit = ray.intersectObjects(objs, true)[0];
    return hit ? hit.object.userData.slot : null;
  }
  function tickViews(dt) {
    for (const [k, v] of views) {
      if (v.wait > 0) { v.wait -= dt; if (v.wait <= 0) v.obj.setUp(v.up); else continue; }
      const g = v.obj.group, t = v.to, f = Math.min(1, dt * 9);
      const d = Math.hypot(t.x - g.position.x, t.z - g.position.z);
      g.position.x += (t.x - g.position.x) * f; g.position.z += (t.z - g.position.z) * f;
      g.position.y += (t.y + Math.min(d, 2) * 0.12 - g.position.y) * f;   // (a little lift while it glides)
      g.rotation.y += (t.ry - g.rotation.y) * f;
      g.scale.setScalar(g.scale.x + (t.s - g.scale.x) * f);
      v.obj.tick(dt);
      if (v.gone && d < 0.05) { scene.remove(g); views.delete(k); }
    }
  }

  // ---------- chips ----------
  const chipGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.045, 32);
  const chipMats = {};
  for (const v of CHIP_VALUES) { const top = new THREE.MeshStandardMaterial({ map: chipTop(v), roughness: 0.45 }), side = new THREE.MeshStandardMaterial({ map: chipSide(v), roughness: 0.5 });
    chipMats[v] = [side, top, top]; }
  const stacks = new Map();   // key -> { g, amount, x, z }
  function chips(k, amount, x, z) {
    let s = stacks.get(k);
    amount = Math.max(0, Math.round(amount || 0));
    if (s && s.amount === amount) { s.x = x; s.z = z; return; }
    if (s) scene.remove(s.g);
    if (!amount) { stacks.delete(k); return; }
    const g = new THREE.Group(), list = breakChips(amount);
    const cols = {}; list.forEach(v => { cols[v] = (cols[v] || 0) + 1; });
    const kinds = Object.keys(cols).map(Number).sort((a, b) => b - a);
    kinds.forEach((v, i) => {   // (a little stack per kind, side by side)
      const n = Math.min(cols[v], 20), cx = (i - (kinds.length - 1) / 2) * 0.43;
      for (let j = 0; j < n; j++) { const m = new THREE.Mesh(chipGeo, chipMats[v]); m.position.set(cx + (Math.random() - 0.5) * 0.02, 0.023 + j * 0.046, (Math.random() - 0.5) * 0.02); m.rotation.y = Math.random() * 6; g.add(m); }
    });
    const fresh = !s;
    g.position.set(fresh ? x : s.g.position.x, 0, fresh ? z : s.g.position.z);
    scene.add(g);
    stacks.set(k, { g, amount, x, z });
  }
  function chipsKeep(keys) { const k = new Set(keys); for (const [key, s] of stacks) if (!k.has(key)) { scene.remove(s.g); stacks.delete(key); } }
  function tickChips(dt) { for (const s of stacks.values()) { const p = s.g.position, f = Math.min(1, dt * 7); p.x += (s.x - p.x) * f; p.z += (s.z - p.z) * f; } }

  // ---------- name plates ----------
  const labels = new Map();
  function label(k, text, x, z, o = {}) {
    let l = labels.get(k);
    const look = text + '|' + (o.color || '') + '|' + (o.glow ? 1 : 0);
    if (!l || l.look !== look) {
      if (l) scene.remove(l.sp);
      const W = 640, H = 120;
      const t = canvasTex(W, H, (g) => {
        g.font = `600 ${o.big ? 64 : 52}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const w = Math.min(W - 10, g.measureText(text).width + 50);
        g.fillStyle = 'rgba(14,10,6,0.82)'; g.strokeStyle = o.glow ? 'rgba(255,210,120,1)' : 'rgba(233,190,100,0.75)'; g.lineWidth = o.glow ? 5 : 3;
        g.beginPath(); g.roundRect((W - w) / 2, 8, w, H - 16, (H - 16) / 2); g.fill(); g.stroke();
        if (o.glow) { g.shadowColor = 'rgba(255,200,90,1)'; g.shadowBlur = 18; }
        g.fillStyle = o.color || '#ffe6a0'; g.fillText(text, W / 2, H / 2 + 2);
      });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
      sp.raycast = () => {};
      const sz = o.size || 1;
      sp.scale.set(3.2 * sz, 0.6 * sz, 1);
      scene.add(sp);
      l = { sp, look }; labels.set(k, l);
    }
    l.sp.position.set(x, o.y == null ? 0.45 : o.y, z);
  }
  function labelsKeep(keys) { const k = new Set(keys); for (const [key, l] of labels) if (!k.has(key)) { scene.remove(l.sp); labels.delete(key); } }

  // ---------- buttons, the action bar, How to play ----------
  const css = document.createElement('style');
  css.textContent = `
    .tgBtn { position: fixed; z-index: 20; padding: 8px 16px; border-radius: 20px; font: 600 15px Georgia, serif; cursor: pointer;
      color: #ffe6a0; background: linear-gradient(180deg, rgba(42,32,18,0.95), rgba(18,13,8,0.95));
      border: 1px solid rgba(233,190,100,0.75); box-shadow: 0 0 12px rgba(255,190,90,0.25), inset 0 1px 0 rgba(255,235,180,0.25); }
    .tgBtn:hover { box-shadow: 0 0 18px rgba(255,200,100,0.55), inset 0 1px 0 rgba(255,235,180,0.35); color: #fff3cc; }
    .tgBar { position: fixed; z-index: 20; left: 50%; bottom: 22px; transform: translateX(-50%); display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; max-width: 94vw; }
    .tgBar .tgBtn { position: static; padding: 10px 20px; font-size: 17px; }
    .tgBar .tgBtn.hot { color: #2a1a04; background: linear-gradient(180deg, #ffe7a6, #e8b54a 55%, #b37a22); border-color: #fff0c0;
      box-shadow: 0 0 20px rgba(255,200,100,0.6), inset 0 1px 0 rgba(255,255,230,0.7); }
    .tgBar .tgBtn.off { opacity: 0.35; pointer-events: none; }
    .tgInfo { position: fixed; z-index: 20; left: 50%; bottom: 78px; transform: translateX(-50%); padding: 7px 18px; border-radius: 18px; white-space: nowrap;
      font: 600 16px Georgia, serif; color: #ffe6a0; background: rgba(14,10,6,0.72); border: 1px solid rgba(233,190,100,0.45); text-shadow: 0 0 8px rgba(255,190,90,0.5); }
    .tgInfo:empty { display: none; }
    .tgHelp { position: fixed; inset: 0; z-index: 30; display: none; align-items: center; justify-content: center; background: rgba(4,2,8,0.6); }
    .tgHelp .card { width: min(580px, 92vw); max-height: 86vh; overflow-y: auto; padding: 22px 28px; border-radius: 16px; color: #f3e6c6; font: 15px/1.5 Georgia, serif;
      background: linear-gradient(180deg, rgba(36,26,14,0.97), rgba(14,10,6,0.97)); border: 1px solid rgba(233,190,100,0.85);
      box-shadow: 0 0 30px rgba(255,190,90,0.35), inset 0 1px 0 rgba(255,235,180,0.3); }
    .tgHelp h2 { margin: 0 0 10px; font: 600 24px Georgia, serif; color: #ffd87a; text-align: center; letter-spacing: 1px; text-shadow: 0 0 12px rgba(255,200,100,0.6); }
    .tgHelp h3 { margin: 14px 0 4px; font: 600 16px Georgia, serif; color: #ffd87a; }
    .tgHelp ul, .tgHelp ol { margin: 0; padding-left: 20px; } .tgHelp li { margin: 3px 0; }
    .tgHelp .tgBtn { position: static; display: block; margin: 16px auto 0; }
    @media (max-width: 700px) { .tgBtn { padding: 6px 11px; font-size: 13px; } .tgBar .tgBtn { padding: 8px 13px; font-size: 14px; } .tgInfo { font-size: 13px; bottom: 66px; } }`;
  document.head.appendChild(css);
  const els = [css];
  const stopClick = e => e.stopPropagation();
  function button(text, left, top, fn) {
    const b = document.createElement('button'); b.className = 'tgBtn'; b.textContent = text;
    b.style.left = left + 'px'; b.style.top = top + 'px';
    b.addEventListener('click', () => { b.blur(); fn(); });
    b.addEventListener('pointerdown', stopClick);
    document.body.appendChild(b); els.push(b); return b;
  }
  const barEl = document.createElement('div'); barEl.className = 'tgBar'; barEl.addEventListener('pointerdown', stopClick);
  const infoEl = document.createElement('div'); infoEl.className = 'tgInfo';
  document.body.append(barEl, infoEl); els.push(barEl, infoEl);
  let barLook = '';
  function bar(list) {   // (only rebuilt when it changes, so a button under the mouse stays put)
    const look = JSON.stringify(list.map(b => [b.text, b.on !== false, !!b.hot]));
    if (look === barLook) { [...barEl.children].forEach((el, i) => { el.onclick = () => { el.blur(); list[i].fn(); }; }); return; }
    barLook = look; barEl.innerHTML = '';
    for (const b of list) {
      const el = document.createElement('button'); el.className = 'tgBtn' + (b.hot ? ' hot' : '') + (b.on === false ? ' off' : '');
      el.textContent = b.text; el.onclick = () => { el.blur(); b.fn(); };
      barEl.appendChild(el);
    }
  }
  function info(text) { if (infoEl.textContent !== (text || '')) infoEl.textContent = text || ''; }
  const helpEl = document.createElement('div'); helpEl.className = 'tgHelp';
  helpEl.innerHTML = `<div class="card"><h2>${title}</h2>${helpHtml}<button class="tgBtn">Got it</button></div>`;
  helpEl.addEventListener('contextmenu', e => e.preventDefault());
  helpEl.addEventListener('click', e => { if (e.target === helpEl || e.target.classList.contains('tgBtn')) helpEl.style.display = 'none'; });
  document.body.appendChild(helpEl); els.push(helpEl);
  function help() { helpEl.style.display = 'flex'; }
  button(watching ? '⤺ Stop watching' : '⤺ Leave game', 16, 16, () => onLeave());
  button('? How to play', 16, 64, help);

  // ---------- playing together ----------
  const base = 'tables/sessions/' + sid + '/';
  const unsub = [];
  let stateFn = null, actFn = null, seatsFn = null, hadState = false;
  function save(st) { if (host) set(ref(db, base + 'state'), JSON.stringify(st)).catch(() => {}); }
  function onState(fn) { stateFn = fn; }
  function onAct(fn) { actFn = fn; }
  function onSeats(fn) { seatsFn = fn; }
  if (host) {
    const seen = {};
    unsub.push(onValue(ref(db, base + 'acts'), s => {
      const all = s.val() || {};
      for (const [id, v] of Object.entries(all)) if (v && v.n > (seen[id] || 0)) { seen[id] = v.n; if (actFn) actFn(id, v.a); }
    }));
    unsub.push(onValue(ref(db, base + 'seats'), s => { if (seatsFn) seatsFn(s.val() || {}); }));
  } else {
    unsub.push(onValue(ref(db, base + 'state'), s => {
      const v = s.val();
      if (v == null) { if (hadState) { banner('The game ended', 2); onLeave(); } return; }
      hadState = true;
      try { const st = JSON.parse(v); if (stateFn) stateFn(st); } catch (e) {}
    }));
  }
  let actN = 0;
  function act(a) { if (host) { if (actFn) actFn(myId, a); return; } set(ref(db, base + 'acts/' + myId), { n: ++actN, a }).catch(() => {}); }
  let seated = false;
  function askSeat() {
    if (host || seated) return; seated = true;
    const r = ref(db, base + 'seats/' + myId);
    onDisconnect(r).remove();
    set(r, myName).catch(() => {});
  }
  function leaveSeat() { if (!seated) return; seated = false; remove(ref(db, base + 'seats/' + myId)).catch(() => {}); }

  // ---------- the view ----------
  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    const narrow = camera.aspect < 1.2;
    camera.fov = narrow ? 58 : 38;
    camera.position.set(0, narrow ? 15 : 11.2, narrow ? 10.5 : 9.2);
    camera.lookAt(0, 0, 0.9);
    camera.updateProjectionMatrix();
  }
  resize();

  let dustT = 0;
  function update(dt, t, fn) {
    tickCards(t);
    if (fn) fn(dt, t);
    tickViews(dt); tickChips(dt);
    glow.position.x += (glowTo.x - glow.position.x) * Math.min(1, dt * 6); glow.position.z += (glowTo.z - glow.position.z) * Math.min(1, dt * 6);
    glow.material.opacity += ((glowTo.on ? 0.9 + Math.sin(t * 2.5) * 0.1 : 0) - glow.material.opacity) * Math.min(1, dt * 5);
    dustT += dt;   // (gold dust drifting up through the light)
    while (dustT > 0.06) { dustT -= 0.06; speck((Math.random() - 0.5) * 14, Math.random() * 0.5, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 0.1, 0.12 + Math.random() * 0.15, (Math.random() - 0.5) * 0.1, [0.7, 0.55, 0.3], 4 + Math.random() * 3); }
    for (let i = 0; i < NP; i++) {
      if (pLife[i] <= 0) continue;
      pLife[i] -= dt;
      pVel[i * 3 + 1] -= (pVel[i * 3 + 1] > 0.5 ? 6 : 0) * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      if (pLife[i] <= 0) pPos[i * 3 + 1] = -50;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
  }
  function stop() {
    leaveSeat();
    if (!host) remove(ref(db, base + 'acts/' + myId)).catch(() => {});
    for (const u of unsub) try { u(); } catch (e) {}
    for (const e of els) e.remove();
    canvas.style.cursor = 'default';
  }
  return { scene, camera, host, myId, myName, save, onState, act, onAct, onSeats, askSeat, leaveSeat,
    card, cards, cardUnder, deckAt, chips, chipsKeep, label, labelsKeep, button, bar, info, help, sparkle, glowAt, update, resize, stop };
}
// >>>>> END OF FILE: Haven/games/cards/tablegame.js <<<<<
