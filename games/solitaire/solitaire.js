// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/solitaire/solitaire.js <<<<<
// Solitaire (Klondike), its own full game: when you start it at Olympus's table you sparkle away into its own scene,
// your cards laid out on black stardust velvet in the dark, gold dust drifting in the air over them.
// Draw 1 or Draw 3, as many passes through the deck as you like.
//   Long columns (Nate, Dec 5): one too long for the room collapses to its first and last face-up cards, the ones
//   between squeezed to slivers. Point at it and it opens up, sliding back away from you; move off and it collapses.
//   Play: pick up any face-up card you could move (or a run of them), even with nowhere to go, and drag it. No hints
//   (Nate, Dec 5): the card you carry glows and whatever pile it's over gets a gold outline round the whole pile,
//   legal or not; a move that doesn't fit glides back. A trail of sparkles follows it. Magnet help: carry it near a place it can legally go
//   and it's pulled toward it, harder the closer you get; let go inside the pull and it drops there. Nothing ever
//   moves on its own: you pick it up and bring it over. Double-click (Nate, Dec 8) sends a card to its ace pile, only
//   there and only when it fits; anything else, nothing happens. Cards travel in a
//   little arc with their shadows under them; turning a card face up sparkles; a card landing on its foundation
//   bursts in sparkles of its suit's color. Click the deck to turn cards over; when it's empty, click it to turn the
//   pile back. Kings go into empty columns, any ace starts any empty foundation (Nate, Dec 12), red on black down the columns.
//   Auto finish: once the deck and the turned cards are used up and every card is face up, the rest fly home on their
//   own, one after another. Winning: gold fountains from the foundations.
//   Layout (Nate, Dec 5): the seven columns are the board across the far side; the front row, nearest you, holds the
//   deck, its turned cards and the four foundations, packed closer together than the columns. Each empty foundation
//   holds a hologram of a card back lying in its outline, its suit's symbol exactly as it is on the backs (true jewel
//   colors, foil, a flash of light), a touch see-through and breathing softly. Each flashes on its own at random
//   moments (Nate, Dec 12). It fades away under its ace. A How to play button opens the rules.
//   The view is yours to move: right-drag turns, Shift + right-drag slides, the wheel zooms; Reset view puts it back;
//   C shows the camera's numbers.
//   Watchers see the game live (the state is shared in the session), and can't touch it.
// startSolitaire({ renderer, canvas, sid, watching, onLeave, banner })
//   sid        the session (tables/sessions/<sid>): the owner writes its state there, watchers read it
//   watching   true: you're watching someone else's game
//   onLeave()  you pressed Leave (the room takes it from there)
//   gives back { scene, camera, update(dt, t), resize(), stop() }   (stop: take its buttons and listeners away)
// =====================================================================================================================
import * as THREE from 'three';
import { ref, set, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, PHONE } from '../../shared/core.js';
import { CARD_W, CARD_H, SUITS, RANKS, isRed, rankOf, suitOf, makeCard, tickCards, suitSymbols } from '../cards/cards.js';

let COL = 1.2;                    // from column to column (spread wider on wide screens: resize)
// (Nate, Dec 5: the seven columns are the board, across the top; the deck, its turned cards and the four foundations
//  all sit in the front row, nearest you)
// (Nate, Dec 5: a nice up close view, the two rows close together. Nothing moves the front row or the view. A column
//  too long for the room collapses: its first and last face-up cards stay readable, the ones between squeeze down to
//  slivers. Point at it and it opens back up, sliding back away from you; move off and it collapses again.)
const TAB_Z = -3.1;               // where the columns start, at the far side (room for 6 face-down + 6 face-up before collapsing)
const FRONT_BASE = 1.6;           // where the front row sits
const ROW_GAP = 0.2;              // the least space kept between a column's last card and the front row
const LAST_Z = FRONT_BASE - CARD_H - ROW_GAP;   // the nearest a column's last card may come
const SLIVER = 0.075, DOWN_SLIVER = 0.06;   // the least a squeezed face-up / face-down card shows
const colStart = [TAB_Z, TAB_Z, TAB_Z, TAB_Z, TAB_Z, TAB_Z, TAB_Z];   // where each column's first card sits now
const colOpen = [0, 0, 0, 0, 0, 0, 0];   // how far each collapsed column is opened up (0 collapsed, 1 open)
function columnZs(n, d, open) {   // where each card down a column sits, collapsed or opened (open 0..1)
  const g = []; for (let i = 0; i < n - 1; i++) g.push(i < d ? DOWN_GAP : UP_GAP);
  const full = g.reduce((a, b) => a + b, 0), room = LAST_Z - TAB_Z;
  const zs = [];
  if (full <= room) { let z = TAB_Z; for (let i = 0; i < n; i++) { zs.push(z); z += g[i] || 0; } return zs; }
  // collapsed: the face-up cards between the first and the last squeeze first (the first one's corner stays readable),
  // then the face-down ones if it still doesn't fit
  const gc = g.slice(); let over = full - room;
  const mid = []; for (let i = d + 1; i < n - 1; i++) mid.push(i);
  const downs = []; for (let i = 0; i < Math.min(d, n - 1); i++) downs.push(i);
  for (const [list, least] of [[mid, SLIVER], [downs, DOWN_SLIVER]]) {
    const cap = list.reduce((a, i) => a + gc[i] - least, 0);
    if (over <= 0 || cap <= 0) continue;
    const f = Math.min(1, over / cap);
    for (const i of list) gc[i] -= (gc[i] - least) * f;
    over -= Math.min(over, cap);
  }
  // opened: full spacing, its last card staying where it is and the rest sliding back, away from you
  const gb = g.map((v, i) => gc[i] + (v - gc[i]) * open);
  const end = TAB_Z + gc.reduce((a, b) => a + b, 0);
  let z = end - gb.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) { zs.push(z); z += gb[i] || 0; }
  return zs;
}
const DOWN_GAP = 0.14, UP_GAP = 0.42, FAN = 0.3;   // how far apart face-down and face-up cards sit down a column (each face-up corner still readable); the turned cards' fan
const LIFT = 0.006;               // each card a hair above the one under it
const colX = i => (i - 3) * COL;
// the front row (Nate, Dec 5: closer together): its own fixed spacing, never stretched for wide screens, centered.
// Deck and turned cards on the left, the four foundations on the right, a little more room between the two groups so
// a Draw 3 fan still fits.
const FRONT_COL = 1.18, FRONT_SPLIT = 0.85;
const FRONT_W = 5 * FRONT_COL + FRONT_SPLIT;
const frontX = n => n * FRONT_COL + (n >= 2 ? FRONT_SPLIT : 0) - FRONT_W / 2;   // n: 0 deck, 1 turned, 2..5 foundations
function pilePos(key) {   // where a pile sits: [x, z]
  if (key === 'stock') return [frontX(0), FRONT_BASE];
  if (key === 'waste') return [frontX(1), FRONT_BASE];
  if (key[0] === 'f') return [frontX(2 + +key[1]), FRONT_BASE];   // (the foundations in the front row, on the right)
  return [colX(+key[1]), colStart[+key[1]]];
}
const MAGNET = 0.95;   // (how near a place a carried card has to be before it starts pulling)
const SUIT_COLOR = { H: [1, 0.15, 0.25], D: [1, 0.2, 0.35], S: [0.85, 0.8, 1], C: [0.8, 0.85, 1] };   // (their sparkles)

// ---------- The rules ----------
function shuffled() {
  const d = []; for (const s of SUITS) for (const r of RANKS) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
function deal(draw) {
  const d = shuffled(), tab = [], down = [];
  for (let i = 0; i < 7; i++) { tab.push(d.splice(0, i + 1)); down.push(i); }
  return { draw, stock: d, waste: [], found: [[], [], [], []], tab, down, moves: 0, won: false };
}
const top = a => a[a.length - 1];
function fitsFoundation(card, pile, f) {   // (Nate, Dec 12: any ace starts any empty foundation; after that, only its suit, in order)
  if (!pile.length) return rankOf(card) === 1;
  return suitOf(card) === suitOf(pile[0]) && rankOf(card) === rankOf(top(pile)) + 1;
}
function fitsColumn(card, pile, down) {
  if (!pile.length) return rankOf(card) === 13;
  if (pile.length <= down) return false;
  const t = top(pile);
  return isRed(t) !== isRed(card) && rankOf(t) === rankOf(card) + 1;
}

// ---------- Pictures drawn in code ----------
function velvet() {
  const t = new THREE.TextureLoader().load(new URL('../../shared/textures/velvet_black_stardust.jpg', import.meta.url).href);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.anisotropy = 8;
  return t;
}
function slotTexture() {   // (a faint gold outline where a pile goes)
  const c = document.createElement('canvas'); c.width = 128; c.height = Math.round(128 * CARD_H);
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(230,180,90,0.55)'; g.lineWidth = 4; g.shadowColor = 'rgba(255,190,90,0.6)'; g.shadowBlur = 8;
  g.beginPath(); g.roundRect(6, 6, c.width - 12, c.height - 12, 10); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function softRect(color, blur, inset) {   // (a card shaped glow, or shadow: soft all round)
  const c = document.createElement('canvas'); c.width = 160; c.height = Math.round(160 * CARD_H);
  const g = c.getContext('2d');
  g.filter = `blur(${blur}px)`; g.fillStyle = color;
  g.beginPath(); g.roundRect(inset, inset, c.width - inset * 2, c.height - inset * 2, 14); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function startSolitaire({ renderer, canvas, sid, watching = false, onLeave = () => {}, banner = () => {} }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030206);
  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: velvet(), color: 0x8a8790 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.01;
  scene.add(table);
  // a soft pool of light on the velvet under the cards, fading into the dark
  {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,225,170,0.22)'); grd.addColorStop(0.6, 'rgba(255,210,150,0.07)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, -0.008, 0.6); m.raycast = () => {};
    scene.add(m);
  }
  // the piles' outlines: deck, turned cards, four foundations, seven columns
  const slotTex = slotTexture(), slots = {};
  const SLOT_COL = { stock: 0, waste: 1, f0: 3, f1: 4, f2: 5, f3: 6, t0: 0, t1: 1, t2: 2, t3: 3, t4: 4, t5: 5, t6: 6 };
  for (const key of Object.keys(SLOT_COL)) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 1.04, CARD_H * 1.04), new THREE.MeshBasicMaterial({ map: slotTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(pilePos(key)[0], -0.006, pilePos(key)[1]); m.userData.slot = key;
    scene.add(m); slots[key] = m;
  }

  // ---------- The holograms: in each empty foundation a hologram card lies in its outline, until its ace arrives ----------
  // (Nate, Dec 5: the symbol exactly the way it is on the card back.) Drawn just like a card back: the frame, the
  // symbol in its true jewel colors, the holographic foil and the sweep of light; only a touch see-through, breathing
  // softly, so it reads as a hologram of the card waiting for its ace.
  const holoFrame = new THREE.TextureLoader().load(new URL('../cards/textures/back_frame.jpg', import.meta.url).href);
  holoFrame.colorSpace = THREE.SRGBColorSpace; holoFrame.anisotropy = 8;
  const HOLO_TINT = [[0.8, 0.82, 1], [1, 0.18, 0.3], [0.72, 0.35, 1], [0.25, 1, 0.5]];   // (spade, heart, diamond, club: their specks)
  const HOLO_VERT = `
    varying vec2 vUv; varying vec3 vV;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vV = normalize(cameraPosition - w.xyz);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const HOLO_FRAG = `
    uniform sampler2D frame, sym; uniform float time, a, seed, sw;
    varying vec2 vUv; varying vec3 vV;
    float corner(vec2 uv) {
      vec2 p = abs(uv - 0.5) * vec2(1.0, ${CARD_H.toFixed(3)}) - vec2(0.5, ${(CARD_H / 2).toFixed(3)}) + 0.055;
      return length(max(p, 0.0)) - 0.055;
    }
    void main() {
      if (corner(vUv) > 0.0) discard;
      vec3 c = texture2D(frame, vUv).rgb;   // (the card back: black stardust in its gold frame)
      // the symbol, placed and colored exactly as on the card backs, fully glowed in
      vec2 lp = (vUv - vec2(0.5, 0.5)) / vec2(0.96, 0.665) + 0.5;
      float inside = step(0.0, lp.x) * step(lp.x, 1.0) * step(0.0, lp.y) * step(lp.y, 1.0);
      vec4 s = texture2D(sym, lp);
      float sa = s.a * inside;
      c = mix(c, s.rgb * 1.1, sa);
      // holographic foil, the same as the backs: a rainbow sheen sliding over the bright gold as the angle changes
      float lum = dot(c, vec3(0.3, 0.55, 0.15));
      float h = dot(vV, vec3(0.7, 0.4, 0.6)) * 2.5 + vUv.x * 1.4 + vUv.y * 0.9 + time * 0.05;
      vec3 rainbow = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
      c += rainbow * smoothstep(0.35, 0.8, lum) * 0.22;
      // its flash (Nate, Dec 12: each on its own, at random moments): a band of light across the card, and a glint
      float d = (vUv.x * 0.8 + vUv.y * 0.6) * 0.72 - sw;
      float band = exp(-d * d / 0.0025);
      float glint = exp(-pow((sw - 0.5) / 0.45, 2.0)) * step(-0.3, sw) * step(sw, 1.3);
      c += vec3(1.0, 0.92, 0.75) * band * smoothstep(0.25, 0.7, lum) * 1.1;
      c *= 1.0 + glint * 0.25;
      // the hologram: breathing softly, a touch see-through (the symbol and gold the most solid)
      float breathe = 0.93 + 0.07 * sin(time * 1.6 + seed);
      gl_FragColor = vec4(c * breathe, a * mix(0.72, 0.95, max(sa, smoothstep(0.3, 0.7, lum))));
      #include <colorspace_fragment>
    }`;
  const holoGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const holoTime = { value: 0 };
  const showcase = suitSymbols().map((tex, f) => {
    const g = new THREE.Group();
    const a = { value: 0 };
    const m = new THREE.Mesh(holoGeo, new THREE.ShaderMaterial({ vertexShader: HOLO_VERT, fragmentShader: HOLO_FRAG,
      uniforms: { frame: { value: holoFrame }, sym: { value: tex }, time: holoTime, a, seed: { value: f * 1.7 + 0.4 }, sw: { value: 9 } },
      transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = -0.003; m.raycast = () => {};   // (in its outline, under where the ace will go)
    g.add(m);
    const [x, z] = pilePos('f' + f);
    g.position.set(x, 0, z);
    g.userData.a = a; g.userData.sw = m.material.uniforms.sw; g.userData.next = 0.5 + Math.random() * 4;
    scene.add(g);
    return g;
  });

  // ---------- Glows (Nate, Dec 5): the card you carry glows, and whatever pile it's over gets a glowing gold outline
  // round the whole pile, legal or not: no hints about where it can go. Steady, fading in and out softly (no blinking).
  const shadowTex = softRect('rgba(0,0,0,1)', 7, 16);
  const OUTLINE_FRAG = `
    uniform vec2 size; uniform float a, fill; varying vec2 vUv;
    void main() {
      vec2 p = (vUv - 0.5) * size, hb = size * 0.5 - 0.16;
      vec2 q = abs(p) - hb + 0.07;
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.07;   // (distance to a rounded rectangle's edge)
      float line = exp(-abs(d) * 34.0);                                 // (the bright gold line)
      float haze = exp(-max(d, 0.0) * 10.0) * 0.4 * step(0.0, d);        // (a soft glow spreading outward)
      float inner = fill * exp(-max(-d, 0.0) * 6.0) * step(d, 0.0) * 0.35;  // (a little glow inside the edge)
      vec3 c = vec3(1.0, 0.76, 0.36) * (line * 1.1 + haze + inner) + vec3(1.0, 0.95, 0.8) * line * 0.35;
      gl_FragColor = vec4(c * a, 1.0);
    }`;
  function outlineMesh(fill) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: OUTLINE_FRAG, uniforms: { size: { value: new THREE.Vector2(1, 1) }, a: { value: 0 }, fill: { value: fill } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.raycast = () => {}; m.visible = false; m.renderOrder = -1;
    scene.add(m); return m;
  }
  const heldLine = outlineMesh(1), pileLine = outlineMesh(0);
  function setOutline(m, x, y, z, w, h) {   // (w, h: the cards' own area; the glow reaches a little past it)
    m.position.set(x, y, z); m.scale.set(w + 0.32, h + 0.32, 1); m.material.uniforms.size.value.set(w + 0.32, h + 0.32);
  }
  function pileArea(key) {   // the whole pile's area on the table: [x, z middle, length]
    const pile = pileOf(key);
    if (key[0] === 't' && pile.length) { const z0 = colStart[+key[1]] - CARD_H / 2, z1 = cards[top(pile)].z + CARD_H / 2; return [colX(+key[1]), (z0 + z1) / 2, z1 - z0]; }
    const [x, z] = pilePos(key); return [x, z, CARD_H];
  }

  // ---------- Sparkles: one pool of glowing specks (bursts, trails, the drifting gold dust) ----------
  const NP = 2200;
  const pPos = new Float32Array(NP * 3), pVel = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3), pLife = new Float32Array(NP),
        pMax = new Float32Array(NP), pSize = new Float32Array(NP), pAlpha = new Float32Array(NP), pGrav = new Float32Array(NP);
  for (let i = 0; i < NP; i++) pPos[i * 3 + 1] = -50;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('alpha', new THREE.BufferAttribute(pAlpha, 1));
  const specks = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    uniforms: { dot: { value: dotTexture() }, scale: { value: 300 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; uniform float scale; varying vec3 vC; varying float vA;
      void main() { vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D dot; varying vec3 vC; varying float vA;
      void main() { float d = texture2D(dot, gl_PointCoord).a; gl_FragColor = vec4(vC * d * vA, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  specks.frustumCulled = false; specks.raycast = () => {};
  scene.add(specks);
  let pAt = 0;
  function speck(x, y, z, vx, vy, vz, rgb, life, size, grav = 1) {
    const i = pAt; pAt = (pAt + 1) % NP;
    pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
    pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
    pCol[i * 3] = rgb[0]; pCol[i * 3 + 1] = rgb[1]; pCol[i * 3 + 2] = rgb[2];
    pLife[i] = pMax[i] = life; pSize[i] = size; pGrav[i] = grav;
  }
  const GOLD = [1, 0.78, 0.4], WHITE = [1, 0.95, 0.85];
  function burst(x, z, n, rgb, power = 1) {   // (sparkles bursting up and out of a spot on the table)
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random() * 1.6) * power;
      const c = Math.random() < 0.3 ? WHITE : rgb;
      speck(x + (Math.random() - 0.5) * CARD_W * 0.8, 0.1, z + (Math.random() - 0.5) * CARD_H * 0.8,
        Math.cos(a) * s, (1.2 + Math.random() * 2.4) * power, Math.sin(a) * s, c, 0.6 + Math.random() * 0.8, 0.05 + Math.random() * 0.07);
    }
  }
  function rim(x, z, n, rgb) {   // (a ring of sparkles round a card's edge, drifting up: a card turning over)
    for (let k = 0; k < n; k++) {
      const side = Math.random() < 0.5, u = Math.random() - 0.5;
      const px = side ? x + u * CARD_W : x + (Math.random() < 0.5 ? -0.5 : 0.5) * CARD_W;
      const pz = side ? z + (Math.random() < 0.5 ? -0.5 : 0.5) * CARD_H : z + u * CARD_H;
      speck(px, 0.05, pz, (Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 0.3, rgb, 0.5 + Math.random() * 0.5, 0.04 + Math.random() * 0.04, 0.2);
    }
  }
  let dustT = 0;
  function dust(dt) {   // (fine gold dust always drifting slowly up through the air over the table)
    dustT += dt * (PHONE ? 8 : 18);
    while (dustT > 1) {
      dustT--;
      speck((Math.random() - 0.5) * 3.6 * COL * 2, Math.random() * 0.6, Math.min(...colStart) - 1.6 + Math.random() * (FRONT_BASE - Math.min(...colStart) + 3),
        (Math.random() - 0.5) * 0.06, 0.08 + Math.random() * 0.12, (Math.random() - 0.5) * 0.06, Math.random() < 0.5 ? GOLD : [1, 0.9, 0.65],
        4 + Math.random() * 4, 0.02 + Math.random() * 0.03, -0.02);
    }
  }

  // ---------- The cards ----------
  const cards = {};   // card -> { obj, x, y, z (where it should be), tw (traveling), shadow, home }
  const shadowGeo = new THREE.PlaneGeometry(CARD_W * 1.12, CARD_H * 1.1);
  for (const s of SUITS) for (const r of RANKS) {
    const obj = makeCard(r + s);
    scene.add(obj.group);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.raycast = () => {};
    scene.add(shadow);
    cards[r + s] = { obj, x: 0, y: 0, z: 0, tw: null, delay: 0, shadow, home: false };
  }
  let goalReady = false;   // (the camera's set up: the layout may ask it to fit)
  let st = null;       // the game's state
  let held = null;     // { from, i, cards, dx, dz, sx, sy, moved, p } while dragging
  let pointCol = null; const colLeave = [0, 0, 0, 0, 0, 0, 0];   // (the column you're pointing at; the moment before one collapses)
  let dealing = false; // (no flip sparkles while the cards are being dealt)
  // where every card should be (stagger: a little wait for each card in turn, the deal's rhythm)
  function layout(stagger = null) {
    const place = (card, x, z, i, up) => {
      const c = cards[card];
      c.x = x; c.z = z; c.y = i * LIFT;
      if (up && !c.obj.up && dealing) { c.pendingUp = true; up = false; }   // (dealt face up: it turns over once it lands)
      else if (up && !c.obj.up) c.flipSpark = true;                         // (it turns face up: sparkle round it)
      c.obj.setUp(up);
      if (stagger && stagger.has(card)) c.delay = stagger.get(card);
    };
    // the columns: every face-up corner readable while there's room; a longer one collapses (opened while you point at it)
    st.tab.forEach((p, k) => {
      const zs = columnZs(p.length, st.down[k], colOpen[k]);
      colStart[k] = p.length ? zs[0] : TAB_Z;
      p.forEach((c, i) => place(c, colX(k), zs[i], i, i >= st.down[k]));
    });
    st.stock.forEach((c, i) => place(c, ...pilePos('stock'), i, false));
    const fanFrom = Math.max(0, st.waste.length - 3);   // (Draw 3: the last three fanned out to the right)
    st.waste.forEach((c, i) => place(c, pilePos('waste')[0] + (st.draw === 3 ? Math.max(0, i - fanFrom) * FAN : 0), pilePos('waste')[1], i, true));
    st.found.forEach((p, f) => p.forEach((c, i) => place(c, ...pilePos('f' + f), i, true)));
    for (const p of st.found) for (const c of p) if (!cards[c].home) { cards[c].home = true; cards[c].landSpark = true; }
    for (const [card, c] of Object.entries(cards)) if (!st.found.some(p => p.includes(card))) c.home = false;
  }
  function pileOf(key) {
    if (key === 'stock') return st.stock; if (key === 'waste') return st.waste;
    if (key[0] === 'f') return st.found[+key[1]]; return st.tab[+key[1]];
  }
  function whereIs(card) {
    for (const key of Object.keys(SLOT_COL)) { const i = pileOf(key).indexOf(card); if (i >= 0) return { key, i }; }
    return null;
  }
  function canLift(w) {   // what you can pick up: the top turned card, a foundation's top, or face-up cards down a column
    if (!w) return false;
    if (w.key === 'waste' || w.key[0] === 'f') return w.i === pileOf(w.key).length - 1;
    if (w.key[0] === 't') return w.i >= st.down[+w.key[1]];
    return false;
  }
  function fits(fromKey, i, toKey) {
    if (fromKey === toKey) return false;
    const moving = pileOf(fromKey).slice(i), to = pileOf(toKey);
    if (toKey[0] === 'f') return moving.length === 1 && fitsFoundation(moving[0], to, +toKey[1]);
    if (toKey[0] === 't') return fitsColumn(moving[0], to, st.down[+toKey[1]]);
    return false;
  }
  function landing(key) {   // where a card dropped on this pile would sit: [x, z]
    const pile = pileOf(key);
    if (key[0] === 't' && pile.length) { const t = cards[top(pile)]; return [t.x, t.z + UP_GAP]; }
    return pilePos(key);
  }
  function tryMove(fromKey, i, toKey) {
    if (!fits(fromKey, i, toKey)) return false;
    const from = pileOf(fromKey), moving = from.slice(i), to = pileOf(toKey);
    from.splice(i); to.push(...moving);
    if (fromKey[0] === 't') {   // (the card under it turns face up)
      const k = +fromKey[1];
      if (st.down[k] > 0 && from.length <= st.down[k]) st.down[k] = from.length - 1;
    }
    st.moves++;
    afterMove(new Map(moving.map((c, j) => [c, j * 0.04])));
    return true;
  }
  function drawCards() {
    const stagger = new Map();
    if (st.stock.length) {
      for (let n = 0; n < st.draw && st.stock.length; n++) { const c = st.stock.pop(); st.waste.push(c); stagger.set(c, n * 0.08); }
    } else if (st.waste.length) {
      st.stock = st.waste.reverse(); st.waste = [];
      st.stock.forEach((c, i) => stagger.set(c, (st.stock.length - 1 - i) * 0.012));
    } else return;
    st.moves++;
    afterMove(stagger);
  }
  // auto finish: the deck and turned cards used up, every card face up: the rest fly home by themselves
  const canFinish = () => !st.won && !st.stock.length && !st.waste.length && st.down.every(d => d === 0) && st.tab.some(p => p.length);
  let finishing = false, finishT = 0;
  let party = 0;   // (the winning fountains' time left)
  function finishStep() {
    let best = null;
    st.tab.forEach((p, k) => {
      if (!p.length) return;
      const c = top(p);
      for (let f = 0; f < 4; f++) if (fitsFoundation(c, st.found[f], f) && (!best || rankOf(c) < rankOf(best.c))) best = { c, k, f };
    });
    if (!best) { finishing = false; return; }
    tryMove('t' + best.k, st.tab[best.k].length - 1, 'f' + best.f);
  }
  function afterMove(stagger) {
    if (!st.won && st.found.every(p => p.length === 13)) { st.won = true; finishing = false; celebrate(); }
    layout(stagger); hud(); save();
    if (!watching && !finishing && canFinish()) { finishing = true; finishT = 0.45; banner('✨ Finishing', 1.2); }
  }

  // ---------- Sharing: the owner writes the state, watchers follow it ----------
  const stateRef = ref(db, 'tables/sessions/' + sid + '/state');
  function save() { if (!watching) set(stateRef, JSON.stringify(st)).catch(() => {}); }
  let unlisten = null;
  if (watching) {
    unlisten = onValue(stateRef, s => {
      if (s.val() == null && st) { banner('The game ended', 2); onLeave(); return; }   // (its player left: back to the room)
      try { const v = JSON.parse(s.val()); if (v && v.tab) { const wasWon = st && st.won; st = v; layout(); hud(); if (st.won && !wasWon) celebrate(); } } catch (e) {}
    });
  }

  // ---------- The buttons: top left (Leave, New game: Draw 1, Draw 3) ----------
  const css = document.createElement('style');
  css.textContent = `
    .solBtn { position: fixed; z-index: 20; padding: 8px 16px; border-radius: 20px; font: 600 15px Georgia, serif; cursor: pointer;
      color: #ffe6a0; background: linear-gradient(180deg, rgba(42,32,18,0.95), rgba(18,13,8,0.95));
      border: 1px solid rgba(233,190,100,0.75); box-shadow: 0 0 12px rgba(255,190,90,0.25), inset 0 1px 0 rgba(255,235,180,0.25); }
    .solBtn:hover { box-shadow: 0 0 18px rgba(255,200,100,0.55), inset 0 1px 0 rgba(255,235,180,0.35); color: #fff3cc; }
    @media (max-width: 700px) { .solBtn { padding: 6px 11px; font-size: 13px; } }`;
  document.head.appendChild(css);
  const els = [css];
  const button = (text, left, topPx, fn) => {
    const b = document.createElement('button'); b.className = 'solBtn'; b.textContent = text;
    b.style.left = left + 'px'; b.style.top = topPx + 'px';
    b.addEventListener('click', () => { b.blur(); fn(); });
    document.body.appendChild(b); els.push(b); return b;
  };
  button(watching ? '⤺ Stop watching' : '⤺ Leave game', 16, 16, () => onLeave());
  if (!watching) {
    button('New game · Draw 1', 16, 64, () => newGame(1));
    button('New game · Draw 3', 16, 112, () => newGame(3));
  }
  // ---------- How to play (Nate, Dec 12) ----------
  const helpCss = document.createElement('style');
  helpCss.textContent = `
    .solHelp { position: fixed; inset: 0; z-index: 30; display: none; align-items: center; justify-content: center; background: rgba(4,2,8,0.6); }
    .solHelp .card { width: min(560px, 92vw); max-height: 86vh; overflow-y: auto; padding: 22px 28px; border-radius: 16px; color: #f3e6c6; font: 15px/1.5 Georgia, serif;
      background: linear-gradient(180deg, rgba(36,26,14,0.97), rgba(14,10,6,0.97)); border: 1px solid rgba(233,190,100,0.85);
      box-shadow: 0 0 30px rgba(255,190,90,0.35), inset 0 1px 0 rgba(255,235,180,0.3); }
    .solHelp h2 { margin: 0 0 10px; font: 600 24px Georgia, serif; color: #ffd87a; text-align: center; letter-spacing: 1px; text-shadow: 0 0 12px rgba(255,200,100,0.6); }
    .solHelp h3 { margin: 14px 0 4px; font: 600 16px Georgia, serif; color: #ffd87a; }
    .solHelp ul { margin: 0; padding-left: 20px; } .solHelp li { margin: 3px 0; }
    .solHelp .solBtn { position: static; display: block; margin: 16px auto 0; }`;
  document.head.appendChild(helpCss); els.push(helpCss);
  const help = document.createElement('div'); help.className = 'solHelp';
  help.innerHTML = `<div class="card">
    <h2>How to Play</h2>
    <h3>The goal</h3>
    <ul><li>Build all four ace piles (front row, right) from Ace up to King.</li></ul>
    <h3>Ace piles</h3>
    <ul><li>Any ace can start any empty ace pile.</li>
      <li>After that the pile takes only that suit, in order: 2, 3, 4 ... King.</li></ul>
    <h3>Columns</h3>
    <ul><li>Stack down in alternating colors: a red 6 on a black 7, a black 5 on that.</li>
      <li>Move one face-up card, or a run of them, onto a card one higher of the other color.</li>
      <li>Only a King (or a run starting with a King) can go in an empty column.</li>
      <li>Move the last face-up card off a column and the card under it turns face up.</li></ul>
    <h3>The deck</h3>
    <ul><li>Click the deck to turn over 1 card (Draw 1) or 3 (Draw 3). Play the top turned card.</li>
      <li>When the deck runs out, click it to turn the pile back. As many times as you like.</li></ul>
    <h3>Controls</h3>
    <ul><li>Drag a card to move it. Near a spot it fits, it pulls in.</li>
      <li>Double-click a card to send it to an ace pile.</li>
      <li>Right-drag turns the view, Shift + right-drag slides it, the wheel zooms.</li>
      <li>Once the deck is used up and every card is face up, the rest fly home on their own.</li></ul>
    <button class="solBtn">Got it</button></div>`;
  help.addEventListener('contextmenu', e => e.preventDefault());
  help.addEventListener('click', e => { if (e.target === help || e.target.classList.contains('solBtn')) help.style.display = 'none'; });
  document.body.appendChild(help); els.push(help);
  button('? How to play', 16, watching ? 112 : 208, () => { help.style.display = 'flex'; });

  function hud() {}   // (Nate, Dec 5: no bar at the top; winning still shows its message)
  function newGame(draw) {
    st = deal(draw); finishing = false; party = 0; colStart.fill(TAB_Z); colOpen.fill(0); colLeave.fill(0);
    // every card gathers onto the deck, then they're dealt out one by one, row by row, like real hands dealing
    for (const c of Object.values(cards)) { c.obj.setUp(false, true); c.obj.group.position.set(pilePos('stock')[0], 0, pilePos('stock')[1]); c.tw = null; c.home = false; c.pendingUp = false; c.flipSpark = false; }
    const stagger = new Map();
    let n = 0;
    for (let row = 0; row < 7; row++) for (let k = row; k < 7; k++) stagger.set(st.tab[k][row], 0.15 + n++ * 0.045);
    dealing = true;
    layout(stagger); hud(); save();
    for (const c of Object.values(cards)) c.landSpark = false;
    dealing = false;
  }
  if (!watching) newGame(1); else hud();

  // ---------- Winning: gold fountains from the foundations, their suits' colors in the sparks ----------
  function celebrate() { party = 5; banner(watching ? '✨ They won!' : '✨ You won!', 3); }

  // ---------- Pointing and dragging ----------
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function aim(e) { ptr.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); ray.setFromCamera(ptr, camera); }
  function cardUnder(e) {
    aim(e);
    for (const h of ray.intersectObjects(scene.children, true)) {   // (the nearest card is the one on top)
      const u = h.object.userData;
      if (u.card) { const w = whereIs(u.card); if (w) return { kind: 'card', w }; }
      if (u.slot) return { kind: 'slot', key: u.slot };
    }
    return null;
  }
  function tableAt(e) { aim(e); return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null; }
  function columnAt(p) {   // the column whose cards are under this point on the table
    if (!p || !st) return null;
    for (let k = 0; k < 7; k++) {
      const pile = st.tab[k]; if (!pile.length) continue;
      const z0 = cards[pile[0]].z - CARD_H / 2, z1 = cards[top(pile)].z + CARD_H / 2;
      if (Math.abs(p.x - colX(k)) < CARD_W * 0.55 && p.z > z0 && p.z < z1) return k;
    }
    return null;
  }
  function pileAt(p) {   // the pile a dropped card is over: whichever pile's area holds the point
    if (!p) return null;
    let best = null, bd = 1e9;
    for (const key of ['f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6']) {
      const x = pilePos(key)[0], pile = pileOf(key);
      const z0 = pilePos(key)[1], z1 = pile.length && key[0] === 't' ? cards[top(pile)].z : z0;
      if (Math.abs(p.x - x) > CARD_W * 0.8 || p.z < z0 - CARD_H * 0.65 || p.z > z1 + CARD_H * 0.75) continue;
      const d = Math.abs(p.x - x);
      if (d < bd) { bd = d; best = key; }
    }
    return best;
  }
  function onDown(e) {
    if (watching || !st || e.button === 2 || finishing) return;
    if (PHONE) pointCol = columnAt(tableAt(e));   // (no pointing on a phone: touching a column opens it till you touch elsewhere)
    const u = cardUnder(e);
    if (!u) return;
    if ((u.kind === 'slot' && u.key === 'stock') || (u.kind === 'card' && u.w.key === 'stock')) { drawCards(); return; }
    if (u.kind !== 'card' || !canLift(u.w)) return;
    const p = tableAt(e), c0 = cards[pileOf(u.w.key)[u.w.i]];
    held = { from: u.w.key, i: u.w.i, cards: pileOf(u.w.key).slice(u.w.i), dx: c0.x - p.x, dz: c0.z - p.z, sx: e.clientX, sy: e.clientY, moved: false, p,
      targets: ['f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'].filter(k => fits(u.w.key, u.w.i, k)) };
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    if (!held) {
      if (PHONE) return;
      if (watching || !st) return;
      const u = cardUnder(e);
      if (!PHONE) canvas.style.cursor = u && ((u.kind === 'card' && u.w.key === 'stock') || (u.kind === 'slot' && u.key === 'stock')) ? 'pointer' : 'default';   // (only the deck: no hints)
      pointCol = columnAt(tableAt(e));
      return;
    }
    if (!held.moved && Math.hypot(e.clientX - held.sx, e.clientY - held.sy) > 5) held.moved = true;
    const p = tableAt(e); if (p) held.p = p;
  }
  function onUp() {
    if (!held) return;
    const h = held; held = null;
    if (!h.moved) return;   // (a click alone does nothing: drag a card where it goes)
    // let go inside a magnet's pull: it drops there; otherwise whichever pile it's over
    const to = h.snap || pileAt(new THREE.Vector3(h.p.x + h.dx, 0, h.p.z + h.dz + CARD_H * 0.2));
    if (!to || !tryMove(h.from, h.i, to)) layout();   // (no good: it glides back where it came from)
  }
  // a double-click sends a card to its ace pile, and only there: the top card of a column or the turned cards (or a
  // foundation's own top: nothing), when it fits; otherwise nothing happens (Nate, Dec 8)
  function onDouble(e) {
    if (watching || !st || finishing || e.button !== 0) return;
    const u = cardUnder(e);
    if (!u || u.kind !== 'card' || !canLift(u.w) || u.w.key[0] === 'f') return;
    for (let f = 0; f < 4; f++) if (fits(u.w.key, u.w.i, 'f' + f)) { tryMove(u.w.key, u.w.i, 'f' + f); return; }
  }
  canvas.addEventListener('pointerdown', onDown);
  const onColLeave = () => { pointCol = null; };
  canvas.addEventListener('pointerleave', onColLeave);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('dblclick', onDouble);

  // ---------- The camera ----------
  // (Nate, Dec 5: a nice up close view of both rows.) The view looks down at about 50 degrees, as close as fits the
  // columns and the front row, with a touch of room on top (an opened long column may slide its face-down cards a
  // little past the top edge: fine, Nate said). It never moves on its own. Once you move the view yourself (right-drag turns, Shift + right-drag slides, the wheel
  // zooms) it stays exactly where you put it; Reset view hands it back. C shows the camera's numbers top right.
  const PITCH = THREE.MathUtils.degToRad(50);
  const view = { yaw: 0, pitch: PITCH, dist: 11, target: new THREE.Vector3(), drag: null, yours: false };
  const goal = { dist: 11, z: 0 };
  const fitCam = camera.clone();
  const readout = document.createElement('div');
  readout.style.cssText = 'position:fixed; z-index:21; right:16px; top:16px; padding:8px 12px; border-radius:10px; font:13px monospace; color:#ffe6a0;' +
    'background:rgba(18,13,8,0.85); border:1px solid rgba(233,190,100,0.5); white-space:pre; display:none; user-select:text;';
  document.body.appendChild(readout); els.push(readout);
  function place() {
    camera.position.set(view.target.x + Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist, view.target.y + Math.sin(view.pitch) * view.dist,
      view.target.z + Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist);
    camera.lookAt(view.target);
    if (readout.style.display !== 'none') {
      const f = v => v.toFixed(2);
      readout.textContent = `Camera (C to hide)\ncamera  ${f(camera.position.x)}, ${f(camera.position.y)}, ${f(camera.position.z)}\nlooking ${f(view.target.x)}, ${f(view.target.y)}, ${f(view.target.z)}\ndistance ${f(view.dist)}  tilt ${f(THREE.MathUtils.radToDeg(view.pitch))}°`;
    }
  }
  function fitGoal() {   // (the closest view that fits the columns, room above them, and the front row)
    if (!goalReady) return;
    const SPAN = 3 * COL + CARD_W * 0.55, z0 = TAB_Z - CARD_H * 0.6 - 0.25, z1 = FRONT_BASE + CARD_H * 0.6;
    const pts = [[-SPAN, z0], [SPAN, z0], [-SPAN, z1], [SPAN, z1]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    goal.z = (z0 + z1) / 2;
    fitCam.fov = camera.fov; fitCam.aspect = camera.aspect; fitCam.updateProjectionMatrix();
    const q = new THREE.Vector3();
    let lo = 2, hi = 40;
    for (let n = 0; n < 24; n++) {
      const d = (lo + hi) / 2;
      fitCam.position.set(0, Math.sin(PITCH) * d, goal.z + Math.cos(PITCH) * d); fitCam.lookAt(0, 0, goal.z); fitCam.updateMatrixWorld();
      const ok = pts.every(c => { q.copy(c).project(fitCam); return Math.abs(q.x) < 0.96 && q.y < 0.94 && q.y > -0.93; });
      if (ok) hi = d; else lo = d;
    }
    goal.dist = hi;
  }
  function snapView() { view.yaw = 0; view.pitch = PITCH; view.dist = goal.dist; view.target.set(0, 0, goal.z); place(); }
  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    COL = Math.min(1.75, Math.max(1.2, 1.2 * camera.aspect / 1.75));   // (spread the columns to fill a wide screen)
    if (st) layout();
    for (const [key, m] of Object.entries(slots)) { m.position.x = pilePos(key)[0]; m.position.z = pilePos(key)[1]; }
    showcase.forEach((h, f) => { h.position.x = pilePos('f' + f)[0]; h.position.z = pilePos('f' + f)[1]; });
    specks.material.uniforms.scale.value = window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));   // (sizes in meters)
    fitGoal();
    if (view.yours) place(); else snapView();   // (once you've moved the view, it stays where you put it)
  }
  goalReady = true;
  resize();
  button('⟲ Reset view', 16, watching ? 64 : 160, () => { view.yours = false; fitGoal(); snapView(); });
  function onKey(e) {
    if (e.key !== 'c' && e.key !== 'C') return;
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    readout.style.display = readout.style.display === 'none' ? 'block' : 'none';
    place();
  }
  function onFreeDown(e) { if (e.button === 2) view.drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey }; }
  function onFreeMove(e) {
    if (!view.drag) return;
    const dx = e.clientX - view.drag.x, dy = e.clientY - view.drag.y; view.drag.x = e.clientX; view.drag.y = e.clientY;
    if (view.drag.pan) {
      const right = new THREE.Vector3(Math.cos(view.yaw), 0, -Math.sin(view.yaw)), fwd = new THREE.Vector3(-Math.sin(view.yaw), 0, -Math.cos(view.yaw));
      view.target.addScaledVector(right, -dx * view.dist * 0.0015).addScaledVector(fwd, dy * view.dist * 0.0015);
    } else {
      view.yaw -= dx * 0.005; view.pitch = Math.min(1.5, Math.max(0.12, view.pitch + dy * 0.005));
    }
    view.yours = true; place();
  }
  function onFreeUp() { view.drag = null; }
  function onWheel(e) { view.dist = Math.min(40, Math.max(2, view.dist * (e.deltaY > 0 ? 1.08 : 1 / 1.08))); view.yours = true; place(); }
  window.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', onFreeDown);
  window.addEventListener('pointermove', onFreeMove);
  window.addEventListener('pointerup', onFreeUp);
  canvas.addEventListener('wheel', onWheel, { passive: true });

  // ---------- Every frame ----------
  const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  let time = 0;
  function update(dt, t) {
    time += dt;
    // collapsed columns: the one you point at (or carry cards from) opens up; a moment after you leave, it collapses
    if (st) st.tab.forEach((p, k) => {
      let want = (!held && pointCol === k) || (held && held.from === 't' + k) ? 1 : 0;
      if (want) colLeave[k] = 0.35; else if (colLeave[k] > 0) { colLeave[k] -= dt; want = 1; }
      const before = colOpen[k];
      colOpen[k] += (want - colOpen[k]) * Math.min(1, dt * 8);
      if (Math.abs(want - colOpen[k]) < 0.002) colOpen[k] = want;
      if (colOpen[k] === before) return;
      const zs = columnZs(p.length, st.down[k], colOpen[k]);
      colStart[k] = p.length ? zs[0] : TAB_Z;
      p.forEach((card, i) => {   // (they slide straight along, no hop)
        const c = cards[card]; c.z = zs[i];
        if (!c.tw && !(held && held.moved && held.cards.includes(card))) c.obj.group.position.z = zs[i];
      });
    });
    // the outlines and holograms stay with their piles
    { const k = 1 - Math.exp(-dt * 8);
      for (const [key, m] of Object.entries(slots)) { const [x, z] = pilePos(key); m.position.x = x; m.position.z += (z - m.position.z) * k; }
      showcase.forEach((h, f) => { const [x, z] = pilePos('f' + f); h.position.x = x; h.position.z += (z - h.position.z) * k; }); }
    tickCards(t);
    // the magnet: the nearest place the carried card can go, if it's close enough, pulls it in (harder the closer)
    let mag = null;
    if (held && held.moved) {
      const rx = held.p.x + held.dx, rz = held.p.z + held.dz;
      for (const key of held.targets) {
        const [lx, lz] = landing(key), d = Math.hypot(lx - rx, lz - rz);
        if (d < MAGNET && (!mag || d < mag.d)) mag = { key, x: lx, z: lz, d };
      }
      if (mag) { const s = 1 - mag.d / MAGNET; mag.pull = s * s * (3 - 2 * s); mag.dx = (mag.x - rx) * mag.pull; mag.dz = (mag.z - rz) * mag.pull; }
      held.snap = mag ? mag.key : null;
    }
    // the cards: dragged ones follow your pointer (tipping a little as they swing), the rest travel home in an arc
    for (const [card, c] of Object.entries(cards)) {
      const g = c.obj.group;
      let lifted = 0;
      const j = held && held.moved ? held.cards.indexOf(card) : -1;
      if (j >= 0) {
        const pull = mag ? mag.pull : 0;   // (pulled toward the magnet's spot, settling lower over it)
        const tx = held.p.x + held.dx + (mag ? mag.dx : 0), tz = held.p.z + held.dz + (mag ? mag.dz : 0) + j * UP_GAP, ty = 0.7 - pull * 0.4 + j * LIFT * 3;
        const k = 1 - Math.exp(-dt * (22 - j * 3));   // (the run trails a touch behind the top card)
        const vx = (tx - g.position.x);
        g.position.x += (tx - g.position.x) * k; g.position.y += (ty - g.position.y) * k; g.position.z += (tz - g.position.z) * k;
        g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, -vx * 0.5, 0.2); g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, 0.08, 0.2);
        c.tw = null; lifted = g.position.y;
        if (j === 0 && Math.random() < 0.7) speck(g.position.x + (Math.random() - 0.5) * CARD_W, g.position.y - 0.05, g.position.z + (Math.random() - 0.5) * CARD_H,
          (Math.random() - 0.5) * 0.2, 0.2 + Math.random() * 0.4, (Math.random() - 0.5) * 0.2, Math.random() < 0.5 ? GOLD : WHITE, 0.5 + Math.random() * 0.4, 0.035, 0.3);
      } else {
        g.rotation.z *= 0.8; g.rotation.x *= 0.8;
        const far = Math.hypot(g.position.x - c.x, g.position.z - c.z) + Math.abs(g.position.y - c.y);
        if (!c.tw && far > 0.01) {   // (it needs to go somewhere: a trip in a little arc, longer trips a little higher)
          c.tw = { fx: g.position.x, fy: g.position.y, fz: g.position.z, t: -c.delay, dur: 0.26 + Math.min(0.22, far * 0.04), h: 0.25 + Math.min(0.8, far * 0.12) };
          c.delay = 0;
        }
        if (c.tw) {
          const w = c.tw;
          if (w.tx != null && Math.hypot(w.tx - c.x, w.tz - c.z) > 0.001) { w.fx = g.position.x; w.fy = g.position.y; w.fz = g.position.z; w.t = 0; }   // (sent somewhere else mid-trip)
          w.tx = c.x; w.tz = c.z;
          w.t += dt;
          const e = ease(Math.max(0, Math.min(1, w.t / w.dur)));
          g.position.set(w.fx + (c.x - w.fx) * e, w.fy + (c.y - w.fy) * e + Math.sin(Math.PI * e) * w.h, w.fz + (c.z - w.fz) * e);
          lifted = Math.sin(Math.PI * e) * w.h;
          if (w.t >= w.dur) {
            c.tw = null; g.position.set(c.x, c.y, c.z);
            if (c.pendingUp) { c.pendingUp = false; c.obj.setUp(true); c.flipSpark = true; }
            if (c.landSpark) { c.landSpark = false; burst(c.x, c.z, PHONE ? 26 : 46, SUIT_COLOR[suitOf(card)], 0.9); rim(c.x, c.z, 20, GOLD); }
            if (c.flipSpark) { c.flipSpark = false; rim(c.x, c.z, PHONE ? 14 : 26, GOLD); }
          }
        } else if (c.flipSpark) { c.flipSpark = false; rim(c.x, c.z, PHONE ? 14 : 26, GOLD); }
        else if (c.landSpark) { c.landSpark = false; burst(c.x, c.z, PHONE ? 26 : 46, SUIT_COLOR[suitOf(card)], 0.9); }
      }
      c.obj.tick(dt);
      // its shadow: on the velvet right under it, softer and wider the higher it's lifted
      const sh = c.shadow, up = Math.max(0, lifted);
      sh.position.set(g.position.x + up * 0.12, 0.0005 + c.y * 0.5, g.position.z + up * 0.18);
      sh.scale.setScalar(1 + up * 0.25);
      sh.material.opacity = up > 0.02 ? Math.max(0.12, 0.55 - up * 0.35) : 0.32;
      sh.renderOrder = -1;
    }
    // the glows: round what you carry, and round the whole pile it's over (whatever it is, legal or not)
    const fade = (m, want) => { const u = m.material.uniforms.a; u.value += (want - u.value) * Math.min(1, dt * 10); m.visible = u.value > 0.01; };
    if (held && held.moved) {
      const g = cards[held.cards[0]].obj.group.position, n = held.cards.length;
      setOutline(heldLine, g.x, g.y - 0.03, g.z + (n - 1) * UP_GAP / 2, CARD_W, CARD_H + (n - 1) * UP_GAP);
      fade(heldLine, 0.9);
      const over = held.snap || pileAt(new THREE.Vector3(held.p.x + held.dx, 0, held.p.z + held.dz + CARD_H * 0.2));
      if (over && over !== held.from) {
        if (over !== pileLine.userData.key) { pileLine.userData.key = over; pileLine.material.uniforms.a.value = 0; }
        const [x, z, len] = pileArea(over);
        setOutline(pileLine, x, 0.002, z, CARD_W, len);
        fade(pileLine, 0.85);
      } else { pileLine.userData.key = null; fade(pileLine, 0); }
    } else { fade(heldLine, 0); fade(pileLine, 0); pileLine.userData.key = null; }
    // the holograms in the empty foundations: fading out as their ace comes, back in if the spot empties again;
    // a few specks of the suit's color rising off each
    holoTime.value = time;
    showcase.forEach((g, f) => {
      const want = st && !st.found[f].length ? 1 : 0, a = g.userData.a;
      a.value += (want - a.value) * Math.min(1, dt * (want ? 2.5 : 6));
      g.visible = a.value > 0.01;
      const u = g.userData;   // (its own flash: at a random moment, a band of light runs across it; then a random wait)
      if (u.sw.value < 2) u.sw.value += dt * 1.3;
      else if ((u.next -= dt) <= 0) { u.sw.value = -0.3; u.next = 1.5 + Math.random() * 5; }
      if (g.visible && Math.random() < 0.2 * a.value) speck(g.position.x + (Math.random() - 0.5) * CARD_W * 0.7, 0.03, g.position.z + (Math.random() - 0.5) * CARD_H * 0.6,
        0, 0.15 + Math.random() * 0.2, 0, HOLO_TINT[f], 1.2, 0.025 + Math.random() * 0.015, 0);
    });
    // auto finish: one card home every so often
    if (finishing) { finishT -= dt; if (finishT <= 0) { finishT = 0.13; finishStep(); } }
    // winning: fountains of gold and the suits' colors from all four foundations
    if (party > 0) {
      party -= dt;
      for (let f = 0; f < 4; f++) if (Math.random() < 0.6) {
        const [x, fz] = pilePos('f' + f), suit = st && st.found[f].length ? suitOf(st.found[f][0]) : 'S';
        for (let n = 0; n < 3; n++) speck(x + (Math.random() - 0.5) * 0.5, 0.1, fz + (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 1.4, 4 + Math.random() * 3, (Math.random() - 0.5) * 1.4 + 0.6, Math.random() < 0.5 ? GOLD : SUIT_COLOR[suit], 1.3 + Math.random() * 0.8, 0.05 + Math.random() * 0.06);
      }
    }
    // the sparkles themselves
    dust(dt);
    for (let i = 0; i < NP; i++) {
      if (pLife[i] <= 0) { pAlpha[i] = 0; continue; }
      pLife[i] -= dt;
      pVel[i * 3 + 1] -= 5 * pGrav[i] * dt;
      pVel[i * 3] *= 0.985; pVel[i * 3 + 2] *= 0.985;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      const k = pLife[i] / pMax[i];
      pAlpha[i] = Math.min(1, k * 2.5) * Math.min(1, (1 - k) * 8) * (0.7 + 0.3 * Math.sin(time * 18 + i));   // (fade in, twinkle, fade out)
      if (pLife[i] <= 0 || pPos[i * 3 + 1] < -0.05) { pLife[i] = 0; pAlpha[i] = 0; }
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    pGeo.attributes.size.needsUpdate = true; pGeo.attributes.alpha.needsUpdate = true;
  }
  function stop() {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('dblclick', onDouble);
    canvas.removeEventListener('pointerleave', onColLeave);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('keydown', onKey);
    canvas.removeEventListener('pointerdown', onFreeDown);
    window.removeEventListener('pointermove', onFreeMove);
    window.removeEventListener('pointerup', onFreeUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.style.cursor = 'default';
    if (unlisten) unlisten();
    for (const e of els) e.remove();
  }
  return { scene, camera, update, resize, stop };
}
// >>>>> END OF FILE: Haven/games/solitaire/solitaire.js <<<<<
