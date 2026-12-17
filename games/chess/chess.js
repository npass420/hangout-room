// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/chess/chess.js <<<<<
// Chess at Olympus's table: played on the crystal and galaxy board (chessboard.js) summoned onto the marble table
// (rooms/olympus/summon.js), with the Workshop's marble, gold and amber pieces (chesspieces.js).
// Setting up works like Checkers and Othello: sitting at the table, click the board: it's yours while you set up.
//   1 Player         you're White against the computer (Black)
//   2 Players        you're White; everyone else sitting at the table gets a Join box; when someone joins you're asked
//                    to Start, and in you both go
//   Play both sides  both sides yours
// Anyone else sitting at the table can click the board during a game to watch it. White always moves first.
// Your turn: click one of your pieces (its square lights up gold, and with hints on, every square it can go to: a
// soft gold dot, or a ring round a piece it can take), then click where it goes. Moves glide over in a little arc
// (knights hop); a piece taken bursts into gold sparks; castling brings the rook round; a pawn reaching the far side
// asks what it becomes (Queen, Rook, Bishop, Knight) and turns into it in a flash of sparks. A king in check has a
// red ring pulsing under it. The last move's two squares glow faintly.
// Rules: full chess: castling, en passant, promotion, check, checkmate, stalemate, the fifty move rule, a position
// seen three times, and too little left to mate are all draws. Shared through the database (tables/chess), so
// everyone sees the same game.
//   startChess({ center, top, cell, parent, onView, seated, onStart })   as in othello.js
//   gives back the same as othello.js: { pick, tap, canTap, deselect, openPanel, show, playing, leave, busy, reset, ... }
// White sits at +x (side 1's view), Black at -x. Files a to h run from +z to -z on White's left to right.
// =====================================================================================================================
import * as THREE from 'three';
import { ref, set, get, onValue, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, myId, S, hooks } from '../../shared/core.js';
import { makePiece, alive } from './chesspieces.js';

// ---------- The rules ----------
// The board: 64 letters, index = rank * 8 + file (rank 0 is White's back row, file 0 is a). White: P N B R Q K,
// Black: p n b r q k, '.' empty. Side 1 is White, side 2 Black.
const START = 'RNBQKBNR' + 'PPPPPPPP' + '.'.repeat(32) + 'pppppppp' + 'rnbqkbnr';
const sideOf = ch => (ch === '.' ? 0 : ch === ch.toUpperCase() ? 1 : 2);
const KIND = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const FILES = 'abcdefgh';
const N8 = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KD = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const on = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;

function attacked(b, sq, by) {   // is square sq attacked by side `by`?
  const f = sq % 8, r = sq >> 3;
  const P = by === 1 ? 'P' : 'p', N = by === 1 ? 'N' : 'n', B = by === 1 ? 'B' : 'b', R = by === 1 ? 'R' : 'r', Q = by === 1 ? 'Q' : 'q', K = by === 1 ? 'K' : 'k';
  const pr = by === 1 ? r - 1 : r + 1;   // (a pawn of `by` attacking sq stands one rank behind it)
  for (const df of [-1, 1]) if (on(f + df, pr) && b[pr * 8 + f + df] === P) return true;
  for (const [df, dr] of N8) if (on(f + df, r + dr) && b[(r + dr) * 8 + f + df] === N) return true;
  for (const [df, dr] of KD) if (on(f + df, r + dr) && b[(r + dr) * 8 + f + df] === K) return true;
  for (const [df, dr] of KD) {
    const diag = df && dr;
    for (let x = f + df, y = r + dr; on(x, y); x += df, y += dr) {
      const ch = b[y * 8 + x];
      if (ch === '.') continue;
      if (ch === Q || ch === (diag ? B : R)) return true;
      break;
    }
  }
  return false;
}
const kingSq = (b, side) => b.indexOf(side === 1 ? 'K' : 'k');
const inCheck = (b, side) => attacked(b, kingSq(b, side), 3 - side);

// every move that obeys how the pieces move (it may still leave your own king in check)
function pseudo(p) {
  const { b, turn, castle, ep } = p, out = [];
  for (let sq = 0; sq < 64; sq++) {
    const ch = b[sq];
    if (sideOf(ch) !== turn) continue;
    const f = sq % 8, r = sq >> 3, t = ch.toLowerCase();
    const add = (to, extra) => out.push({ from: sq, to, ...extra });
    if (t === 'p') {
      const dir = turn === 1 ? 1 : -1, home = turn === 1 ? 1 : 6, last = turn === 1 ? 7 : 0, r1 = r + dir;
      const push = (to, extra = {}) => { if ((to >> 3) === last) for (const pr of 'qrbn') add(to, { ...extra, promo: pr }); else add(to, extra); };
      if (on(f, r1) && b[r1 * 8 + f] === '.') {
        push(r1 * 8 + f);
        if (r === home && b[(r + 2 * dir) * 8 + f] === '.') add((r + 2 * dir) * 8 + f, { double: 1 });
      }
      for (const df of [-1, 1]) {
        if (!on(f + df, r1)) continue;
        const to = r1 * 8 + f + df;
        if (sideOf(b[to]) === 3 - turn) push(to);
        else if (to === ep) add(to, { ep: 1 });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [df, dr] of (t === 'n' ? N8 : KD)) {
        if (!on(f + df, r + dr)) continue;
        const to = (r + dr) * 8 + f + df;
        if (sideOf(b[to]) !== turn) add(to);
      }
      if (t === 'k') {   // castling: king and rook unmoved, nothing between, the king not in, through or into check
        const row = turn === 1 ? 0 : 7, K = turn === 1 ? 'K' : 'k', Qs = turn === 1 ? 'Q' : 'q', enemy = 3 - turn;
        if (sq === row * 8 + 4 && !attacked(b, sq, enemy)) {
          if (castle.includes(K) && b[row * 8 + 5] === '.' && b[row * 8 + 6] === '.' && !attacked(b, row * 8 + 5, enemy) && !attacked(b, row * 8 + 6, enemy))
            add(row * 8 + 6, { castle: 'k' });
          if (castle.includes(Qs) && b[row * 8 + 3] === '.' && b[row * 8 + 2] === '.' && b[row * 8 + 1] === '.' && !attacked(b, row * 8 + 3, enemy) && !attacked(b, row * 8 + 2, enemy))
            add(row * 8 + 2, { castle: 'q' });
        }
      }
    } else {
      const dirs = t === 'b' ? KD.slice(4) : t === 'r' ? KD.slice(0, 4) : KD;
      for (const [df, dr] of dirs) for (let x = f + df, y = r + dr; on(x, y); x += df, y += dr) {
        const to = y * 8 + x, s = sideOf(b[to]);
        if (s === turn) break;
        add(to);
        if (s) break;
      }
    }
  }
  return out;
}
// a move made: the next position (b as an array)
function make(p, m) {
  const b = p.b.slice(), ch = b[m.from], t = ch.toLowerCase(), side = p.turn;
  let castle = p.castle, half = p.half + 1;
  const took = b[m.to] !== '.' || m.ep;
  b[m.to] = m.promo ? (side === 1 ? m.promo.toUpperCase() : m.promo) : ch;
  b[m.from] = '.';
  if (m.ep) b[m.to + (side === 1 ? -8 : 8)] = '.';
  if (m.castle) {
    const row = side === 1 ? 0 : 7;
    if (m.castle === 'k') { b[row * 8 + 5] = b[row * 8 + 7]; b[row * 8 + 7] = '.'; }
    else { b[row * 8 + 3] = b[row * 8]; b[row * 8] = '.'; }
  }
  if (t === 'k') castle = castle.replace(side === 1 ? /[KQ]/g : /[kq]/g, '');
  for (const [sq, c] of [[0, 'Q'], [7, 'K'], [56, 'q'], [63, 'k']]) if (m.from === sq || m.to === sq) castle = castle.replace(c, '');
  if (t === 'p' || took) half = 0;
  return { b, turn: 3 - side, castle, ep: m.double ? (m.from + m.to) / 2 : -1, half };
}
function legal(p) { return pseudo(p).filter(m => !inCheck(make(p, m).b, p.turn)); }
function tooLittle(b) {   // not enough left for anyone to mate: kings alone, or a king and one bishop or knight
  const rest = [...b].filter(c => c !== '.' && c.toLowerCase() !== 'k');
  return rest.length === 0 || (rest.length === 1 && 'nbNB'.includes(rest[0]));
}
const keyOf = p => p.b.join('').replace(/\./g, '-') + p.turn + (p.castle || '-') + p.ep;   // (a position, for "seen three times")
const posOf = st => ({ b: [...st.board], turn: st.turn, castle: st.castle || '', ep: st.ep === undefined ? -1 : st.ep, half: st.half || 0 });
function play(st, m) {   // the next game state after a legal move (or nothing, if it isn't one)
  const p = posOf(st);
  const mv = legal(p).find(x => x.from === m.from && x.to === m.to && (x.promo || '') === (m.promo || ''));
  if (!mv) return null;
  const q = make(p, mv);
  const seen = { ...(st.seen || {}) }, key = keyOf(q);
  seen[key] = (seen[key] || 0) + 1;
  const out = { ...st, board: q.b.join(''), turn: q.turn, castle: q.castle, ep: q.ep, half: q.half, seen,
    last: { from: mv.from, to: mv.to, side: p.turn, ep: mv.ep ? 1 : 0, castle: mv.castle || '', promo: mv.promo || '' } };
  if (!legal(q).length) { out.over = 1; if (inCheck(q.b, q.turn)) { out.winner = p.turn; out.why = 'checkmate'; } else { out.winner = 0; out.why = 'stalemate'; } }
  else if (q.half >= 100) { out.over = 1; out.winner = 0; out.why = 'fifty'; }
  else if (seen[key] >= 3) { out.over = 1; out.winner = 0; out.why = 'repeat'; }
  else if (tooLittle(q.b)) { out.over = 1; out.winner = 0; out.why = 'material'; }
  return out;
}
const fresh = () => ({ board: START, turn: 1, castle: 'KQkq', ep: -1, half: 0, seen: {}, over: 0, winner: 0, why: '', last: { from: -1, to: -1, side: 0 } });
const SIDES = { 1: 'White', 2: 'Black' };

// ---------- The computer: looks three moves ahead (and on through any captures), then picks the best ----------
// Where each piece likes to stand (from White's side; Black's read mirrored): the middle, pawns pushing, the king safe.
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, -20, -20, 10, 10, 5, 5, -5, -10, 0, 0, -10, -5, 5, 0, 0, 0, 20, 20, 0, 0, 0,
      5, 5, 10, 25, 25, 10, 5, 5, 10, 10, 20, 30, 30, 20, 10, 10, 50, 50, 50, 50, 50, 50, 50, 50, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 5, 5, 0, -20, -40, -30, 5, 10, 15, 15, 10, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30,
      -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 10, 15, 15, 10, 0, -30, -40, -20, 0, 0, 0, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 5, 0, 0, 0, 0, 5, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 0, 10, 10, 10, 10, 0, -10,
      -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 5, 5, 0, 0, 0, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 5, 10, 10, 10, 10, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 5, 0, 0, 0, 0, -10, -10, 5, 5, 5, 5, 5, 0, -10, 0, 0, 5, 5, 5, 5, 0, -5,
      -5, 0, 5, 5, 5, 5, 0, -5, -10, 0, 5, 5, 5, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [20, 30, 10, 0, 0, 10, 30, 20, 20, 20, 0, 0, 0, 0, 20, 20, -10, -20, -20, -20, -20, -20, -20, -10, -20, -30, -30, -40, -40, -30, -30, -20,
      -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30]
};
function evaluate(b) {   // good for White: plus
  let s = 0;
  for (let sq = 0; sq < 64; sq++) {
    const ch = b[sq];
    if (ch === '.') continue;
    const t = ch.toLowerCase(), white = ch !== t;
    const v = VALUE[t] + PST[t][white ? sq : (7 - (sq >> 3)) * 8 + (sq % 8)];
    s += white ? v : -v;
  }
  return s;
}
const order = (b, ms) => ms.sort((x, y) => (VALUE[(b[y.to] || '.').toLowerCase()] || 0) + (y.promo ? 800 : 0) - (VALUE[(b[x.to] || '.').toLowerCase()] || 0) - (x.promo ? 800 : 0));
function quiet(p, alpha, beta, depth) {   // (captures only, so it never stops looking in the middle of a trade)
  const sign = p.turn === 1 ? 1 : -1, stand = evaluate(p.b) * sign;
  if (stand >= beta || depth === 0) return stand;
  if (stand > alpha) alpha = stand;
  for (const m of order(p.b, pseudo(p).filter(m => p.b[m.to] !== '.' || m.promo))) {
    const q = make(p, m);
    if (inCheck(q.b, p.turn)) continue;
    const v = -quiet(q, -beta, -alpha, depth - 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
function search(p, depth, alpha, beta, ply) {
  if (depth === 0) return quiet(p, alpha, beta, 4);
  const ms = order(p.b, legal(p));
  if (!ms.length) return inCheck(p.b, p.turn) ? -100000 + ply : 0;
  for (const m of ms) {
    const v = -search(make(p, m), depth - 1, -beta, -alpha, ply + 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
const DEPTH = 3;   // (four moves ahead in all, counting its own)
function cpuPick(st) {   // (every move within a whisker of the best is scored exactly, then one picked with a touch of chance)
  const p = posOf(st), ms = order(p.b, legal(p)), NEAR = 10;
  let best = -Infinity;
  const exact = [];
  for (const m of ms) {
    const v = -search(make(p, m), DEPTH, -Infinity, -(best - NEAR), 1);
    if (v > best - NEAR) { exact.push({ m, v }); if (v > best) best = v; }
  }
  let pick = null, top = -Infinity;
  for (const e of exact) { if (e.v < best - NEAR) continue; const r = e.v + Math.random() * 6; if (r > top) { top = r; pick = e.m; } }
  return pick;
}

// ---------- The game ----------
export function startChess({ center, top, cell, parent, onView = () => {}, seated = () => true, onStart = () => {} }) {
  const HALF = cell * 4;
  const cellPos = sq => new THREE.Vector3(center.x + HALF - cell * ((sq >> 3) + 0.5), top, center.z + HALF - cell * ((sq % 8) + 0.5));
  const G = { st: null, ref: ref(db, 'tables/chess'), shown: false, cpuFor: -1 };
  let viewing = false, watching = false;
  const ctrlRef = ref(db, 'tables/control');   // who's setting up a game at the board right now: { id, name }
  let ctrl = null;
  onValue(ctrlRef, s => { ctrl = s.val(); refreshPanel(); });
  const holding = () => !!(ctrl && ctrl.id === myId);
  function claim() {
    return runTransaction(ctrlRef, c => (!c || !here(c.id) || c.id === myId ? { id: myId, name: S.myName } : undefined))
      .then(r => r.committed && r.snapshot.val() && r.snapshot.val().id === myId).catch(() => false);
  }
  function release() { runTransaction(ctrlRef, c => (c && c.id === myId ? null : undefined)).catch(() => {}); }

  // ---------- the pieces on the board ----------
  const root = new THREE.Group();
  root.visible = false;
  parent.add(root);
  const pieceMats = [];
  alive(root, pieceMats);
  const pieces = {};   // square -> { ch, group }
  function newPiece(ch, sq) {
    const side = sideOf(ch), kind = KIND[ch.toLowerCase()];
    const p = makePiece(kind, side === 1 ? 'white' : 'black', cell);
    pieceMats.push(...p.materials);
    for (const m of p.materials) if (root.userData.env) { m.envMap = root.userData.env; m.needsUpdate = true; }
    p.group.position.copy(cellPos(sq));
    p.group.rotation.y = kind === 'knight' ? ((sq % 8) < 4 ? 0 : Math.PI) : side === 1 ? Math.PI / 2 : -Math.PI / 2;   // (facing the other side; knights side on, turned in)
    p.group.traverse(o => { o.userData.boardPick = true; o.userData.chessPiece = p.group; });
    const baseYaw = p.group.rotation.y;
    root.add(p.group);
    return { ch, group: p.group, mats: p.materials, baseYaw };
  }
  function dropPiece(pc) { root.remove(pc.group); pc.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of pc.mats) { const i = pieceMats.indexOf(m); if (i >= 0) pieceMats.splice(i, 1); m.dispose(); } }
  function setAll(board) {   // (the whole board set out as it stands, no moves played)
    tweens.length = 0;
    while (effects.length) effects.pop().end();
    for (const sq of Object.keys(pieces)) { dropPiece(pieces[sq]); delete pieces[sq]; }
    for (let sq = 0; sq < 64; sq++) if (board[sq] !== '.') pieces[sq] = newPiece(board[sq], sq);
  }
  // (soft reflections for pieces made later: alive() sets them the first time it draws; keep a copy for the rest)
  const envGrab = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  envGrab.frustumCulled = false; root.add(envGrab);
  envGrab.onBeforeRender = renderer => { renderer.localClippingEnabled = true; if (!root.userData.env && pieceMats[0] && pieceMats[0].envMap) root.userData.env = pieceMats[0].envMap; };   // (clipping: the cut up pieces)

  // ---------- gold sparks: a piece taken, a pawn promoted ----------
  const SPARKS = 600;
  const sPos = new Float32Array(SPARKS * 3), sVel = new Float32Array(SPARKS * 3), sLife = new Float32Array(SPARKS), sSize = new Float32Array(SPARKS);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('life', new THREE.BufferAttribute(sLife, 1));
  sGeo.setAttribute('size', new THREE.BufferAttribute(sSize, 1));
  const sparks = new THREE.Points(sGeo, new THREE.ShaderMaterial({
    uniforms: { px: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float px; attribute float life, size; varying float vL;
      void main() { vL = life; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = px * size * (0.4 + 0.6 * life) / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL;
      void main() { vec2 q = gl_PointCoord - 0.5; float a = exp(-dot(q, q) * 40.0) * vL; if (vL <= 0.0) discard;
        gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.92, 0.7), vL) * a * 2.0, a); }`
  }));
  sparks.frustumCulled = false;
  root.add(sparks);
  let nextSpark = 0;
  function burst(at, n = 70, spread = 1) {
    for (let k = 0; k < n; k++) {
      const i = nextSpark; nextSpark = (nextSpark + 1) % SPARKS;
      const a = Math.random() * Math.PI * 2, up = Math.random(), sp = (0.2 + Math.random() * 0.8) * cell * 4 * spread;
      sPos.set([at.x, at.y + Math.random() * cell * 0.9, at.z], i * 3);
      sVel.set([Math.cos(a) * sp * (1 - up * 0.5), sp * (0.6 + up), Math.sin(a) * sp * (1 - up * 0.5)], i * 3);
      sLife[i] = 1; sSize[i] = 0.006 + Math.random() * 0.01;
    }
  }

  // ---------- moving: glides in a little arc (knights hop), takes, castling, promotion ----------
  const tweens = [];   // { group, from, to, t0, dur, hop, done }
  let animUntil = 0;
  function glide(group, fromSq, toSq, delay, hop, done) {
    const t0 = performance.now() / 1000 + delay, from = cellPos(fromSq), to = cellPos(toSq);
    const dist = from.distanceTo(to) / cell, dur = 0.32 + Math.min(dist, 5) * 0.07;
    tweens.push({ group, from, to, t0, dur, hop: cell * hop, done });
    return delay + dur;
  }
  function playMove(prevBoard, st) {   // (the last move, played out on the pieces); its length in seconds
    const L = st.last, mover = pieces[L.from];
    if (!mover) { setAll(st.board); return 0.3; }
    delete pieces[L.from];
    const victimSq = L.ep ? L.to + (L.side === 1 ? -8 : 8) : L.to;
    const victim = pieces[victimSq];
    if (victim) delete pieces[victimSq];
    const knight = mover.ch.toLowerCase() === 'n';
    let wait = 0;
    if (victim) wait = fireLaser(mover, victim, victimSq, L.side);   // (the attacker's laser cuts it up first; then it moves in)
    const took = glide(mover.group, L.from, L.to, wait, knight ? 0.9 : victim ? 0.35 : 0.15, () => {
      if (L.promo) {   // (the pawn bursts and the new piece rises out of the sparks)
        burst(cellPos(L.to), 120, 1.2);
        dropPiece(mover);
        const np = newPiece(st.board[L.to], L.to);
        np.group.scale.setScalar(0.01);
        tweens.push({ grow: np.group, t0: performance.now() / 1000, dur: 0.5 });
        pieces[L.to] = np;
      }
    });
    if (!L.promo) pieces[L.to] = mover;
    let end = took;
    if (L.castle) {   // (the rook comes round)
      const row = L.side === 1 ? 0 : 7, rf = L.castle === 'k' ? row * 8 + 7 : row * 8, rt = L.castle === 'k' ? row * 8 + 5 : row * 8 + 3;
      const rook = pieces[rf];
      if (rook) { delete pieces[rf]; pieces[rt] = rook; end = Math.max(end, glide(rook.group, rf, rt, took * 0.6, 0.6)); }
    }
    return end + 0.1;
  }

  // ---------- Capturing: the attacker's laser, each piece its own pattern, then its own way of taking the target ----------
  //   pawn    two quick bolts                      cut: one clean slice, the halves sliding apart
  //   knight  a beam arcing over in a hop          beam up: a column of light pulls it up into the sky, stretching
  //   bishop  two beams crossing in an X           spell: a rune circle opens under it, it glows and bursts apart
  //   rook    a heavy beam sweeping side to side   port hole: a dark hole with a glowing rim opens and it drops through
  //   queen   a big beam with two spiraling round  portal: a swirling portal opens behind it and it spirals in
  //   king    a huge beam and a shockwave ring     cut up dimension: sliced in four, the parts drifting off and flickering out
  // The beams are the attacker's crystal color (amber for White, amethyst for Black).
  const BEAM = { 1: new THREE.Color(1.0, 0.5, 0.08), 2: new THREE.Color(0.65, 0.2, 1.0) };
  const effects = [];   // { t0, dur, step(k, now), end() }
  function beamMaterial(color, core) {
    return new THREE.ShaderMaterial({
      uniforms: { head: { value: 0 }, tail: { value: 0 }, color: { value: color.clone() }, k: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float head, tail, k; uniform vec3 color; varying vec2 vU;
        void main() {
          float a = smoothstep(tail - 0.03, tail, vU.x) * (1.0 - smoothstep(head, head + 0.03, vU.x));
          vec3 c = ${core ? 'mix(color, vec3(1.0), 0.75) * 3.0' : 'color * 1.6'};
          gl_FragColor = vec4(c * a * k, a * k);
        }`
    });
  }
  function tube(curve, r, color, core) {   // a beam along a curve: a colored glow round a white hot core
    const g = new THREE.Group();
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 10, false), beamMaterial(color, false));
    const hot = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r * 0.35, 8, false), beamMaterial(color, true));
    g.add(glow, hot); root.add(g);
    return { g, set(head, tail, k = 1) { for (const m of [glow, hot]) { m.material.uniforms.head.value = head; m.material.uniforms.tail.value = tail; m.material.uniforms.k.value = k; } },
      drop() { root.remove(g); for (const m of [glow, hot]) { m.geometry.dispose(); m.material.dispose(); } } };
  }
  const line = (a, b) => new THREE.LineCurve3(a.clone(), b.clone());
  function fireLaser(mover, victim, vSq, side) {
    const kind = KIND[mover.ch.toLowerCase()], col = BEAM[side];
    const O = mover.group.position.clone().add(new THREE.Vector3(0, cell * 0.5, 0));
    const T = cellPos(vSq).add(new THREE.Vector3(0, cell * 0.45, 0));
    const dir = T.clone().sub(O).normalize(), up = new THREE.Vector3(0, 1, 0), sideV = new THREE.Vector3().crossVectors(dir, up).normalize();
    const big = kind === 'queen' || kind === 'king';
    const R = cell * (kind === 'king' ? 0.05 : kind === 'queen' ? 0.038 : kind === 'rook' ? 0.026 : 0.016);
    const dur = { pawn: 0.75, knight: 0.85, bishop: 0.85, rook: 1.0, queen: 1.05, king: 1.2 }[kind];
    const HIT = 0.42;   // (when the beam reaches it, as a part of the whole)
    const beams = [];
    let sweep = null, ring = null;
    if (kind === 'pawn') beams.push({ b: tube(line(O, T), R, col), at: 0 }, { b: tube(line(O, T), R, col), at: 0.18 });
    else if (kind === 'knight') {
      const mid = O.clone().lerp(T, 0.5).add(new THREE.Vector3(0, cell * 1.3, 0));
      beams.push({ b: tube(new THREE.QuadraticBezierCurve3(O.clone(), mid, T.clone()), R, col), at: 0 });
    } else if (kind === 'bishop') {
      for (const s of [1, -1]) {
        const a = O.clone().addScaledVector(sideV, s * cell * 0.35).addScaledVector(up, cell * 0.25);
        const b = T.clone().addScaledVector(sideV, -s * cell * 0.3).addScaledVector(up, -cell * 0.2);
        beams.push({ b: tube(line(a, b), R, col), at: 0 });
      }
    } else if (kind === 'rook') {   // (a straight beam whose far end sweeps across the target)
      const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
      const m1 = new THREE.Mesh(geo, beamMaterial(col, false)), m2 = new THREE.Mesh(geo, beamMaterial(col, true));
      root.add(m1, m2);
      sweep = { m1, m2, geo };
    } else {   // queen, king: one big straight beam (and for the queen two more spiraling round it)
      beams.push({ b: tube(line(O, T), R, col), at: 0 });
      if (kind === 'queen') for (const ph of [0, Math.PI]) {
        const pts = [];
        for (let i = 0; i <= 60; i++) { const u = i / 60, a = ph + u * Math.PI * 6, rr = cell * 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.2));
          pts.push(O.clone().lerp(T, u).addScaledVector(sideV, Math.cos(a) * rr).addScaledVector(up, Math.sin(a) * rr)); }
        beams.push({ b: tube(new THREE.CatmullRomCurve3(pts), R * 0.4, col), at: 0.04 });
      }
      if (kind === 'king') {
        ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 8, 64), beamMaterial(col, true));
        ring.rotation.x = Math.PI / 2; ring.position.copy(T); ring.visible = false; root.add(ring);
        ring.material.uniforms.head.value = 2; ring.material.uniforms.tail.value = -1;
      }
    }
    // how it's cut (normals through the middle of the target)
    const cuts = { pawn: [up.clone().addScaledVector(dir, 0.35)], knight: [up.clone().add(sideV)], bishop: [up.clone().add(sideV), up.clone().sub(sideV)],
      rook: [up.clone()], queen: [up.clone(), sideV.clone()], king: [up.clone().addScaledVector(sideV, 0.6), up.clone().addScaledVector(sideV, -0.6)] }[kind].map(n => n.normalize());
    let cutDone = false;
    effects.push({ t0: performance.now() / 1000, dur, step(k, now) {
      for (const { b, at } of beams) {   // (each beam reaches out, holds, then its tail follows in)
        const kk = Math.max(0, (k - at) / (1 - at));
        b.set(Math.min(1, kk / (HIT - 0.04)) * 1.03, Math.max(0, (kk - 0.62) / 0.38) * 1.03, 1);
      }
      if (sweep) {
        const s = Math.sin(k * Math.PI * 3) * cell * 0.4, end = T.clone().addScaledVector(sideV, s);
        const reach = Math.min(1, k / HIT), fade = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1, len = O.distanceTo(end) * reach;
        for (const [m, rr] of [[sweep.m1, R], [sweep.m2, R * 0.35]]) {
          m.position.copy(O); m.lookAt(end); m.scale.set(rr, rr, len);
          m.material.uniforms.head.value = 2; m.material.uniforms.tail.value = -1; m.material.uniforms.k.value = fade;
        }
      }
      if (ring) { const r = Math.max(0, k - HIT) / (1 - HIT); ring.visible = k > HIT; ring.scale.setScalar(cell * (0.2 + r * 2.4)); ring.material.uniforms.k.value = 1 - r; }
      if (!cutDone && k >= HIT) { cutDone = true; finish(kind, victim, vSq, T, cuts, dir, side); }
    }, end() {
      for (const { b } of beams) b.drop();
      if (sweep) { root.remove(sweep.m1, sweep.m2); sweep.geo.dispose(); sweep.m1.material.dispose(); sweep.m2.material.dispose(); }
      if (ring) { root.remove(ring); ring.geometry.dispose(); ring.material.dispose(); }
    } });
    return dur * HIT + 0.35;   // (the attacker moves in once the target's cut apart)
  }

  // ---------- the ways a piece is taken ----------
  function finish(kind, victim, sq, at, cuts, dir, side) {
    try { hooks.sfx && hooks.sfx('capture'); } catch (e) {}
    if (kind === 'pawn') return cutApart(victim, sq, at, cuts.slice(0, 1), false, false);
    if (kind === 'king') return cutApart(victim, sq, at, cuts, true, true);
    if (kind === 'knight') return beamUp(victim, side);
    if (kind === 'bishop') return spell(victim, side);
    if (kind === 'rook') return portHole(victim, side);
    return portal(victim, dir, side);
  }
  const glowMat = (color, k = 1.6) => new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
  function disposeFx(o) { root.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
  function beamUp(victim, side) {   // a column of light; the piece pulled up into it, stretching thin, gone in sparks
    const g = victim.group, p0 = g.position.clone(), col = BEAM[side];
    const column = new THREE.Mesh(new THREE.CylinderGeometry(cell * 0.32, cell * 0.38, cell * 6, 32, 1, true).translate(0, cell * 3, 0), new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 }, color: { value: col.clone() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float k; uniform vec3 color; varying vec2 vU;
        void main() { float a = (1.0 - vU.y) * (0.5 + 0.5 * sin(vU.x * 40.0 + vU.y * 30.0 - k * 20.0)) * k; gl_FragColor = vec4(mix(color, vec3(1.0), 0.4) * 2.0 * a, a); }` }));
    column.position.copy(p0); root.add(column);
    effects.push({ t0: performance.now() / 1000, dur: 1.4, step(k) {
      column.material.uniforms.k.value = Math.sin(Math.PI * Math.min(1, k * 1.1));
      const lift = Math.max(0, k - 0.15) / 0.85, e = lift * lift;
      g.position.set(p0.x, p0.y + e * cell * 5, p0.z);
      g.scale.set(Math.max(0.02, 1 - e * 0.9), 1 + e * 3, Math.max(0.02, 1 - e * 0.9));
      if (Math.random() < 0.4) burst(g.position, 3, 0.4);
    }, end() { disposeFx(column); dropPiece(victim); } });
  }
  function spell(victim, side) {   // a rune circle under it; it rises a little, burns bright and bursts apart
    const g = victim.group, p0 = g.position.clone(), col = BEAM[side];
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d'); x.translate(256, 256); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 6;
    for (const r of [240, 200, 120]) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); }
    x.font = 'bold 34px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) { x.save(); x.rotate(i / 24 * Math.PI * 2); x.fillText(runes[i], 0, -220); x.restore(); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = a + Math.PI * 2 / 3; x.beginPath(); x.moveTo(Math.cos(a) * 200, Math.sin(a) * 200); x.lineTo(Math.cos(b) * 200, Math.sin(b) * 200); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    const circle = new THREE.Mesh(new THREE.PlaneGeometry(cell * 1.5, cell * 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: col.clone().multiplyScalar(2),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    circle.position.set(p0.x, top + 0.002, p0.z); root.add(circle);
    effects.push({ t0: performance.now() / 1000, dur: 1.3, step(k) {
      circle.rotation.y = k * 2.5; circle.material.opacity = Math.sin(Math.PI * k); circle.scale.setScalar(0.4 + Math.min(1, k * 3) * 0.6);
      const r = Math.min(1, k / 0.7);
      g.position.y = p0.y + r * cell * 0.25; g.rotation.y += 0.05 * r;
      const pulse = 1 + Math.sin(k * 40) * 0.03 * r; g.scale.setScalar(pulse);
      for (const m of victim.mats) if (m.emissive) m.emissive.copy(col).multiplyScalar(r * 1.5);
      if (k >= 0.7 && !victim.gone) { victim.gone = true; burst(g.position, 160, 1.3); g.visible = false; }
    }, end() { disposeFx(circle); tex.dispose(); dropPiece(victim); } });
  }
  function portHole(victim, side) {   // a dark hole opens in the board under it, glowing round its rim; it drops through
    const g = victim.group, p0 = g.position.clone(), col = BEAM[side];
    const hole = new THREE.Mesh(new THREE.CircleGeometry(cell * 0.45, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(cell * 0.45, cell * 0.52, 48).rotateX(-Math.PI / 2), glowMat(col, 2.2));
    hole.position.set(p0.x, top + 0.0015, p0.z); rim.position.set(p0.x, top + 0.0018, p0.z); root.add(hole, rim);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);   // (everything below the board's top is cut away as it drops)
    g.traverse(o => { if (o.material) { o.material.clippingPlanes = [plane]; o.material.needsUpdate = true; } });
    const wp = new THREE.Vector3();
    effects.push({ t0: performance.now() / 1000, dur: 1.4, step(k) {
      const open = Math.min(1, k / 0.25), close = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1, s = Math.max(0.01, open * close);
      hole.scale.setScalar(s); rim.scale.setScalar(s);
      root.localToWorld(wp.set(0, top, 0)); plane.constant = -wp.y;
      const fall = Math.max(0, k - 0.2) / 0.6;
      g.position.y = p0.y - fall * fall * cell * 1.6; g.rotation.y += 0.02;
    }, end() { disposeFx(hole); disposeFx(rim); dropPiece(victim); } });
  }
  function portal(victim, dir, side) {   // a swirling portal stands up behind it; it's pulled in, spiraling and shrinking
    const g = victim.group, p0 = g.position.clone(), col = BEAM[side];
    const ring = new THREE.Mesh(new THREE.CircleGeometry(cell * 0.6, 64), new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, k: { value: 0 }, color: { value: col.clone() } }, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t, k; uniform vec3 color; varying vec2 vU;
        void main() { float r = length(vU), a = atan(vU.y, vU.x);
          float sw = 0.5 + 0.5 * sin(a * 5.0 + r * 18.0 - t * 9.0);
          vec3 c = mix(vec3(0.0), color * 1.8, sw * smoothstep(0.0, 0.9, r)) + vec3(1.0) * smoothstep(0.88, 0.97, r) * smoothstep(1.0, 0.97, r) * 2.0;
          float al = smoothstep(1.0, 0.95, r) * k; gl_FragColor = vec4(c * al, al); }` }));
    const behind = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    ring.position.set(p0.x + behind.x * cell * 0.55, top + cell * 0.6, p0.z + behind.z * cell * 0.55);
    ring.lookAt(ring.position.clone().add(behind)); root.add(ring);
    effects.push({ t0: performance.now() / 1000, dur: 1.5, step(k, now) {
      ring.material.uniforms.t.value = now; ring.material.uniforms.k.value = Math.min(1, k * 4) * (k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1);
      ring.scale.setScalar(0.2 + Math.min(1, k * 3) * 0.8);
      const pull = Math.max(0, k - 0.2) / 0.55, e = Math.min(1, pull * pull);
      g.position.lerpVectors(p0, ring.position, e); g.rotation.y += 0.15 * e + 0.02;
      g.scale.setScalar(Math.max(0.01, 1 - e));
    }, end() { disposeFx(ring); dropPiece(victim); } });
  }
  // the target cut along each plane: a part for every side of every cut, each sliding apart along its cut, tipping,
  // then bursting into sparks
  function cutApart(victim, sq, at, cuts, big, flicker) {
    dropPiece(victim);
    burst(at.clone().sub(new THREE.Vector3(0, cell * 0.45, 0)), big ? 140 : 80, big ? 1.4 : 1);
    const combos = cuts.length === 1 ? [[1], [-1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const signs of combos) {
      const part = newPiece(victim.ch, sq);
      const planes = cuts.map(() => new THREE.Plane());
      part.group.traverse(o => { if (o.material) { o.material.clippingPlanes = planes; o.material.needsUpdate = true; } });
      root.updateMatrixWorld(true);
      const localAt = part.group.worldToLocal(root.localToWorld(at.clone()));
      const invQ = part.group.getWorldQuaternion(new THREE.Quaternion()).invert();
      const worldN = cuts.map((n, i) => n.clone().multiplyScalar(signs[i]).transformDirection(root.matrixWorld));
      const localN = worldN.map(n => n.clone().applyQuaternion(invQ));
      const away = cuts.reduce((v, n, i) => v.addScaledVector(n, signs[i]), new THREE.Vector3()).normalize();
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const p0 = part.group.position.clone(), t0 = performance.now() / 1000;
      const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), wp = new THREE.Vector3();
      effects.push({ t0, dur: 1.3, step(k) {
        const e = 1 - Math.pow(1 - k, 2);
        part.group.position.copy(p0).addScaledVector(away, cell * 0.35 * e);
        part.group.position.y = Math.max(top, p0.y + away.y * cell * 0.35 * e - cell * 0.6 * k * k);
        q.setFromAxisAngle(spin, k * 0.7); part.group.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(part.group.rotation.clone().set(0, part.baseYaw, 0)));
        part.group.updateMatrixWorld(true);
        part.group.getWorldQuaternion(wq);
        wp.copy(localAt); part.group.localToWorld(wp);
        planes.forEach((pl, i) => pl.setFromNormalAndCoplanarPoint(localN[i].clone().applyQuaternion(wq), wp));
        if (k > 0.75) part.group.scale.setScalar(Math.max(0.01, 1 - (k - 0.75) / 0.25));
        if (flicker) part.group.visible = k < 0.35 || Math.sin(k * 90 + part.baseYaw * 7) > -0.2 + k * 0.6;   // (phasing out of this dimension)
      }, end() { burst(part.group.position, 40, 0.7); dropPiece(part); } });
    }
  }
  function stepEffects(now) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i], k = Math.min(1, Math.max(0, (now - f.t0) / f.dur));
      f.step(k, now);
      if (k >= 1) { effects.splice(i, 1); f.end(); }
    }
  }
  function stepTweens(now) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const w = tweens[i], k = Math.min(1, Math.max(0, (now - w.t0) / w.dur));
      if (w.grow) { const e = k * k * (3 - 2 * k); w.grow.scale.setScalar(Math.max(0.01, e)); if (k >= 1) tweens.splice(i, 1); continue; }
      if (now < w.t0) continue;
      const e = k * k * (3 - 2 * k);
      w.group.position.lerpVectors(w.from, w.to, e);
      w.group.position.y = w.from.y + Math.sin(Math.PI * e) * w.hop;
      if (k >= 1) { tweens.splice(i, 1); if (w.done) w.done(); }
    }
  }

  // ---------- the marks: your piece, where it can go, the last move, a king in check ----------
  const markMat = (color, op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const dotGeo = new THREE.CircleGeometry(cell * 0.14, 32).rotateX(-Math.PI / 2);
  const ringGeo = new THREE.RingGeometry(cell * 0.38, cell * 0.46, 48).rotateX(-Math.PI / 2);
  const squareGeo = new THREE.PlaneGeometry(cell * 0.96, cell * 0.96).rotateX(-Math.PI / 2);
  const goDots = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(dotGeo, markMat(0xffd890, 0.4)); m.visible = false; root.add(m); return m; });
  const goRings = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(ringGeo, markMat(0xffc860, 0.55)); m.visible = false; root.add(m); return m; });
  const selMark = new THREE.Mesh(squareGeo, markMat(0xffcc66, 0.32)); selMark.visible = false; root.add(selMark);
  const lastMarks = [0, 1].map(() => { const m = new THREE.Mesh(squareGeo, markMat(0xffb040, 0.13)); m.visible = false; root.add(m); return m; });
  const checkRing = new THREE.Mesh(new THREE.RingGeometry(cell * 0.3, cell * 0.48, 48).rotateX(-Math.PI / 2), markMat(0xff2a2a, 0.6));
  checkRing.visible = false; root.add(checkRing);
  let sel = -1, targets = [];
  let hintsOn = true;
  try { hintsOn = localStorage.getItem('tableHints') !== 'off'; } catch (e) {}
  const lift = y => y + 0.0016;
  function refreshMarks() {
    goDots.forEach(m => { m.visible = false; }); goRings.forEach(m => { m.visible = false; });
    selMark.visible = false; lastMarks.forEach(m => { m.visible = false; }); checkRing.visible = false;
    if (!G.shown || !G.st) return;
    const st = G.st, busy = performance.now() < animUntil;
    if (st.last && st.last.from >= 0 && !busy) st.last && [st.last.from, st.last.to].forEach((sq, i) => { const p = cellPos(sq); lastMarks[i].position.set(p.x, lift(p.y), p.z); lastMarks[i].visible = true; });
    if (!st.over && !busy && inCheck([...st.board], st.turn)) { const p = cellPos(kingSq(st.board, st.turn)); checkRing.position.set(p.x, lift(p.y) + 0.0004, p.z); checkRing.visible = true; }
    if (sel < 0 || !myTurn() || busy) return;
    const p = cellPos(sel); selMark.position.set(p.x, lift(p.y) + 0.0002, p.z); selMark.visible = true;
    if (!hintsOn) return;
    let d = 0, r = 0;
    for (const to of new Set(targets.map(m => m.to))) {
      const q = cellPos(to), take = st.board[to] !== '.' || targets.some(m => m.to === to && m.ep);
      const mk = take ? goRings[r++] : goDots[d++];
      if (mk) { mk.position.set(q.x, lift(q.y) + 0.0003, q.z); mk.visible = true; }
    }
  }

  // clicking on the board: an invisible sheet over the squares (the pieces count as their squares too)
  const pick = new THREE.Mesh(new THREE.PlaneGeometry(cell * 9, cell * 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
  pick.position.set(center.x, top + 0.002, center.z);
  pick.userData.boardPick = true;
  pick.visible = false;
  parent.add(pick);
  function squareAt(point) {
    const r = Math.floor((center.x + HALF - point.x) / cell), f = Math.floor((center.z + HALF - point.z) / cell);
    return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1;
  }

  // ---------- Players ----------
  const here = id => !!(id && S.presence[id]);
  const solo = () => !!(G.st && G.st.p1 && G.st.p1 === G.st.p2 && here(G.st.p1) && !G.st.cpu);
  const name = c => { if (G.st && G.st.cpu && c === 2) return 'Computer'; const id = G.st && G.st['p' + c]; return here(id) ? S.presence[id].name : ''; };
  const bothIn = () => !!(G.st && here(G.st.p1) && here(G.st.p2));
  const active = () => bothIn() && !G.st.over;
  const mySide = () => (G.st ? (G.st.p1 === myId ? 1 : G.st.p2 === myId ? 2 : 0) : 0);
  const cpuTurn = () => !!(G.st && G.st.cpu && G.st.turn === 2);
  const myTurn = () => active() && G.st['p' + G.st.turn] === myId && !cpuTurn();

  const tx = f => runTransaction(G.ref, st => f(st || { ...fresh(), moveNo: 0, p1: '', p2: '' })).catch(e => console.warn('chess', e));
  const othersIn = st => (here(st.p1) && st.p1 !== myId) || (here(st.p2) && st.p2 !== myId);
  function players(n) {   // 1: straight into a game against the computer; 0: both sides yours; 2: you're White, waiting for someone
    if (n === 0 || n === 1) { tx(st => (othersIn(st) ? undefined : { ...st, ...fresh(), p1: myId, p2: myId, cpu: n, go: 1, moveNo: (st.moveNo || 0) + 1 })); release(); onStart(); }
    else tx(st => (othersIn(st) ? undefined : { ...st, ...fresh(), p1: myId, p2: '', cpu: 0, go: 0, moveNo: (st.moveNo || 0) + 1 }));
    panelOpen = false;
  }
  function join() {
    tx(st => {
      const open = here(st.p1) && !here(st.p2) ? 2 : here(st.p2) && !here(st.p1) ? 1 : 0;
      if (!open || st.p1 === myId || st.p2 === myId) return;
      return { ...st, ['p' + open]: myId, go: 0 };
    });
  }
  function begin() { tx(st => (st.p1 === myId && here(st.p1) && here(st.p2) ? { ...st, go: 1 } : undefined)); release(); onStart(); }
  function watch() { if (viewing) return; viewing = watching = true; panelOpen = false; onView(1, true); refreshPanel(); }
  function leave() {
    if (viewing) { viewing = false; onView(0); }
    if (watching) { watching = false; refreshPanel(); return; }
    release();
    tx(st => {
      if (st.p1 === myId && st.p2 === myId) return { ...st, p1: '', p2: '', cpu: 0 };
      if (st.p1 === myId) return { ...st, p1: '' };
      if (st.p2 === myId) return { ...st, p2: '' };
      return;
    });
    sel = -1; targets = []; refreshMarks(); panelOpen = false; refreshPanel();
  }
  function enter() { const side = mySide(); if (!side || !bothIn() || viewing) return; viewing = true; panelOpen = false; if (holding()) release(); onView(side, false); refreshPanel(); }

  // ---------- Moves ----------
  function sendMove(m, asCpu) {
    tx(st => {
      if (st.over || !here(st.p1) || !here(st.p2)) return;
      if (asCpu ? !(st.cpu && st.turn === 2 && st.p1 === myId) : (st['p' + st.turn] !== myId || (st.cpu && st.turn === 2))) return;
      const out = play(st, m);
      if (!out) return;
      out.moveNo = (st.moveNo || 0) + 1;
      return out;
    });
    if (!asCpu) { sel = -1; targets = []; refreshMarks(); }
  }
  function cpuMove() {   // (the computer's move, made by the one playing against it, once the last move has played out)
    const st = G.st;
    if (!st || !st.cpu || st.over || st.turn !== 2 || st.p1 !== myId || !viewing || G.cpuFor === st.moveNo) return;
    G.cpuFor = st.moveNo;
    refreshPanel();
    const wait = Math.max(animUntil - performance.now(), 0) + 500;
    setTimeout(() => {
      const now = G.st;
      if (!now || now.moveNo !== st.moveNo) return;
      const m = cpuPick(now);
      if (m) sendMove({ from: m.from, to: m.to, promo: m.promo ? 'q' : '' }, true);
    }, wait);
  }
  function tap(point) {
    if (!viewing) { boardClicked(); return; }
    if (!G.st || !myTurn() || performance.now() < animUntil || promoOpen) return;
    const sq = squareAt(point);
    if (sq < 0) return;
    const st = G.st, ch = st.board[sq];
    if (sideOf(ch) === st.turn) {   // (your own piece: pick it, or put it down again)
      if (sel === sq) { sel = -1; targets = []; }
      else { sel = sq; targets = legal(posOf(st)).filter(m => m.from === sq); if (!targets.length && hooks.banner) hooks.banner(inCheck([...st.board], st.turn) ? 'Your king is in check' : 'That piece can\'t move', 1.4); }
      refreshMarks(); return;
    }
    if (sel < 0) return;
    const ms = targets.filter(m => m.to === sq);
    if (!ms.length) { if (hooks.banner) hooks.banner("It can't go there", 1.2); return; }
    if (ms[0].promo) { askPromo(p => sendMove({ from: sel, to: sq, promo: p }, false)); return; }
    sendMove({ from: sel, to: sq, promo: '' }, false);
  }
  function boardClicked() {
    const say = t => { if (hooks.banner) hooks.banner(t, 2); };
    if (!seated()) { say('Sit at the table to play'); return; }
    const st = G.st;
    if (!st) return;
    if (mySide()) { panelOpen = true; refreshPanel(); return; }
    if (bothIn() && st.go) { watch(); return; }
    if (here(st.p1) || here(st.p2)) { panelOpen = true; refreshPanel(); return; }
    if (ctrl && ctrl.id !== myId && here(ctrl.id)) { say(`${ctrl.name} is setting up a game`); return; }
    claim().then(ok => {
      if (ok) { panelOpen = true; refreshPanel(); }
      else if (ctrl && ctrl.id !== myId) say(`${ctrl.name} is setting up a game`);
    });
  }
  function canTap(point) {
    if (watching) return false;
    if (!viewing) return true;
    if (!G.st || !myTurn() || promoOpen) return false;
    const sq = squareAt(point);
    return sq >= 0 && (sideOf(G.st.board[sq]) === G.st.turn || targets.some(m => m.to === sq));
  }
  function deselect() {
    if (promoOpen) { closePromo(); return true; }
    if (sel >= 0) { sel = -1; targets = []; refreshMarks(); return true; }
    if (panelOpen && !viewing) { closePanel(); return true; }
    return false;
  }

  // ---------- Promotion: what the pawn becomes ----------
  const promo = document.createElement('div');
  promo.className = 'panel';
  promo.style.cssText = 'left:50%; top:30%; transform:translateX(-50%); text-align:center; display:none; padding:12px 16px;' +
    'background:rgba(14,11,20,0.9); backdrop-filter:blur(6px); box-shadow:0 4px 18px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7);';
  document.body.appendChild(promo);
  let promoOpen = false;
  function askPromo(done) {
    promoOpen = true; promo.textContent = '';
    const t = document.createElement('div'); t.style.cssText = 'font-size:17px; color:#ffe0a8; margin-bottom:10px; font-style:italic;';
    t.textContent = 'Your pawn becomes…'; promo.appendChild(t);
    const white = G.st.turn === 1;
    for (const [p, label, sym] of [['q', 'Queen', white ? '♕' : '♛'], ['r', 'Rook', white ? '♖' : '♜'], ['b', 'Bishop', white ? '♗' : '♝'], ['n', 'Knight', white ? '♘' : '♞']]) {
      const b = document.createElement('button'); b.className = 'big';
      b.style.cssText = 'font-size:16px; padding:8px 14px; margin:0 4px 6px;';
      b.textContent = `${sym} ${label}`;
      b.addEventListener('click', () => { b.blur(); closePromo(); done(p); });
      promo.appendChild(b);
    }
    promo.style.display = 'block';
  }
  function closePromo() { promoOpen = false; promo.style.display = 'none'; }

  // ---------- Shared state arrives: play the move out, or set the board out ----------
  function applyState(st) {
    st.last = st.last || { from: -1, to: -1, side: 0 };
    st.castle = st.castle || ''; if (st.ep === undefined) st.ep = -1;
    const prev = G.st;
    G.st = st;
    if (!G.shown) { refreshPanel(); return; }
    const next = prev && st.moveNo === (prev.moveNo || 0) + 1 && st.last.from >= 0 && prev.board !== st.board && !prev.over;
    if (next) {
      const took = playMove(prev.board, st);
      animUntil = performance.now() + took * 1000;
      setTimeout(() => { refreshMarks(); refreshPanel(); }, took * 1000 + 40);
    } else if (!prev || prev.board !== st.board || prev.moveNo !== st.moveNo) {
      setAll(st.board);
      animUntil = 0;
    }
    if (sel >= 0 && (!myTurn() || sideOf(st.board[sel]) !== st.turn)) { sel = -1; targets = []; }
    refreshMarks();
    const fresh0 = prev && st.moveNo !== prev.moveNo;
    if (fresh0 && !st.over && st.last.from < 0 && (mySide() || watching) && hooks.banner)
      hooks.banner('White moves first!' + (st.cpu ? ' (you)' : solo() ? '' : name(1) ? ` (${name(1)})` : ''), 2.2);
    else if (fresh0 && !st.over && st.last.from >= 0) {
      const check = inCheck([...st.board], st.turn);
      if (check && hooks.banner) setTimeout(() => hooks.banner(myTurn() ? 'Check! Your king is under attack' : 'Check!', 1.8), Math.max(animUntil - performance.now(), 0));
      else if (myTurn() && hooks.banner) setTimeout(() => hooks.banner('Your turn!', 1.6), Math.max(animUntil - performance.now(), 0));
    }
    if (prev && st.over && !prev.over) {
      const text = resultText(st);
      setTimeout(() => {
        if (hooks.banner) hooks.banner(text, 4);
        if (st.winner) { const k = pieces[kingSq(st.board, 3 - st.winner)]; if (k) burst(k.group.position, 160, 1.4); }
      }, Math.max(animUntil - performance.now(), 0) + 200);
      if (hooks.addSys) hooks.addSys('Chess: ' + text);
    }
    if (viewing && !watching && !mySide()) { viewing = false; onView(0); }
    if (watching && !(bothIn() && st.go)) { viewing = watching = false; onView(0); }
    cpuMove();
    refreshPanel();
  }
  function resultText(st) {
    const who = st.winner && !solo() && name(st.winner) ? ` (${name(st.winner)})` : '';
    if (st.why === 'checkmate') return `Checkmate! ${SIDES[st.winner]} wins!${who}`;
    if (st.why === 'resign') return `${SIDES[3 - st.winner]} resigns. ${SIDES[st.winner]} wins!${who}`;
    return { stalemate: 'Stalemate: a draw!', fifty: 'Fifty moves with no capture or pawn move: a draw!',
      repeat: 'The same position three times: a draw!', material: 'Not enough left to checkmate: a draw!' }[st.why] || 'A draw!';
  }

  // ---------- The panel: over the board, bottom middle (the same look as Checkers' and Othello's) ----------
  const panel = document.createElement('div');
  panel.id = 'chessPanel'; panel.className = 'panel';
  panel.style.cssText = 'left:50%; bottom:16px; transform:translateX(-50%); min-width:280px; max-width:92vw; text-align:center; display:none;' +
    'background:rgba(14,11,20,0.82); backdrop-filter:blur(6px); box-shadow:0 4px 18px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.55);';
  panel.innerHTML = `<div style="font-size:19px; color:#ffe0a8; margin-bottom:4px; font-style:italic; letter-spacing:1px;">Chess</div>
    <div class="gpStatus" style="font-size:15px; margin-bottom:4px;"></div><div class="gpPlayers" style="font-size:13px; opacity:0.8; margin-bottom:8px;"></div><div class="gpButtons"></div>`;
  document.body.appendChild(panel);
  const el = { status: panel.querySelector('.gpStatus'), players: panel.querySelector('.gpPlayers'), buttons: panel.querySelector('.gpButtons') };
  let panelOpen = false;
  function openPanel() { boardClicked(); }
  function closePanel() { panelOpen = false; if (holding() && !mySide()) release(); refreshPanel(); }
  const offer = document.createElement('div');
  offer.id = 'chessOffer'; offer.className = 'panel';
  offer.style.cssText = 'left:50%; top:22%; transform:translateX(-50%); min-width:260px; max-width:92vw; text-align:center; display:none;' +
    'background:rgba(14,11,20,0.88); backdrop-filter:blur(6px); box-shadow:0 4px 18px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7);';
  document.body.appendChild(offer);
  const said = {};
  function refreshOffer() {
    const st = G.st;
    const open = st && !st.cpu ? (here(st.p1) && !here(st.p2) ? 2 : here(st.p2) && !here(st.p1) ? 1 : 0) : 0;
    const key = st ? `${st.p1}|${st.p2}|${st.moveNo}` : '';
    const show = !!(G.shown && st && open && !mySide() && seated() && !viewing && !panelOpen && !said[key]);
    offer.style.display = show ? 'block' : 'none';
    if (!show) return;
    offer.textContent = '';
    const t = document.createElement('div');
    t.style.cssText = 'font-size:17px; color:#ffe0a8; margin-bottom:10px;';
    t.textContent = `${name(3 - open)} wants to play Chess`;
    offer.appendChild(t);
    const yes = document.createElement('button'); yes.className = 'big'; yes.textContent = 'Join';
    yes.style.cssText = 'font-size:16px; padding:8px 22px; margin:0 4px 6px;';
    yes.addEventListener('click', () => { yes.blur(); join(); });
    const no = document.createElement('button'); no.textContent = 'No thanks'; no.style.margin = '0 4px 6px';
    no.addEventListener('click', () => { no.blur(); said[key] = true; refreshOffer(); });
    offer.append(yes, no);
  }
  const armed = {};
  function button(label, action, big = false, ask = false) {
    const b = document.createElement('button');
    b.textContent = armed[label] ? 'Sure? Click again' : label;
    b.style.margin = '0 4px 6px';
    if (big) { b.className = 'big'; b.style.fontSize = '16px'; b.style.padding = '8px 18px'; }
    b.addEventListener('click', () => {
      b.blur();
      if (ask && !armed[label]) { armed[label] = true; setTimeout(() => { armed[label] = false; refreshPanel(); }, 3000); refreshPanel(); return; }
      armed[label] = false; action();
    });
    el.buttons.appendChild(b);
  }
  const taken = st => {   // (what each side has taken, as little symbols)
    const all = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, sym = { P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕', p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
    const left = ch => [...st.board].filter(c => c === ch).length;
    const lost = up => Object.entries(all).map(([k, n]) => (up ? sym[k] : sym[k.toLowerCase()]).repeat(Math.max(0, n - left(up ? k : k.toLowerCase())))).join('');
    return { white: lost(false), black: lost(true) };   // (white's haul is black's lost pieces)
  };
  function refreshPanel() {
    if (!viewing && G.shown && G.st && G.st.go && mySide() && bothIn()) { enter(); return; }
    refreshOffer();
    const show = G.shown && G.st && (panelOpen || viewing || (mySide() && !viewing));
    panel.style.display = show ? 'block' : 'none';
    dockPanel(panel, viewing);   // (while you play it sits in the ☰ menu, off the board)
    if (!show) return;
    const st = G.st, side = mySide(), alone = solo();
    el.buttons.textContent = '';
    let s = '';
    if (watching) {
      s = st.over ? resultText(st) : `Watching · ${SIDES[st.turn]} to move`;
    } else if (!side) {
      const open = !st.cpu && (here(st.p1) && !here(st.p2) ? 2 : here(st.p2) && !here(st.p1) ? 1 : 0);
      if (!here(st.p1) && !here(st.p2)) {
        s = 'How many players?';
        button('1 Player', () => players(1), true);
        button('2 Players', () => players(2), true);
        button('Play both sides', () => players(0), true);
      }
      else if (open) { s = `${name(3 - open)} is waiting for a partner`; button(`Join as ${SIDES[open]}`, join, true); }
      else s = st.cpu ? `${name(1)} is playing the computer` : alone ? `${name(1)} is playing` : `${name(1)} and ${name(2)} are playing`;
      button('Close', closePanel);
    } else if (!bothIn()) {
      s = 'Waiting for someone to join…';
      button('Cancel', leave);
    } else if (!viewing) {
      if (st.p1 === myId) { s = `${name(2)} joined! Start?`; button('Start', begin, true); button('Cancel', leave); }
      else { s = `Waiting for ${name(1)} to start…`; button('Leave', leave); }
    } else {
      const check = !st.over && inCheck([...st.board], st.turn) ? 'Check! ' : '';
      if (st.over) s = resultText(st);
      else if (st.cpu) s = cpuTurn() ? 'The computer is thinking…' : check + 'Your move!';
      else if (alone) s = check + `${SIDES[st.turn]} to move`;
      else s = check + (myTurn() ? 'Your move!' : `${SIDES[st.turn]}'s turn (${name(st.turn)})`);
      button(hintsOn ? '💡 Hints: on' : '💡 Hints: off', () => {
        hintsOn = !hintsOn; try { localStorage.setItem('tableHints', hintsOn ? 'on' : 'off'); } catch (e) {}
        refreshMarks(); refreshPanel();
      });
      button('New game', () => tx(st2 => ({ ...st2, ...fresh(), moveNo: (st2.moveNo || 0) + 1 })), false, active());
      if (!alone && !st.cpu && !st.over) button('Resign', () => tx(st2 => (st2.over || st2['p' + side] !== myId ? undefined : { ...st2, over: 1, winner: 3 - side, why: 'resign', moveNo: (st2.moveNo || 0) + 1 })), false, true);
    }
    el.status.textContent = s;
    const tk = taken(st);
    el.players.textContent = (st.cpu ? `White: ${name(1)} · Black: Computer` : alone ? `White and Black: ${name(1)}` : `White: ${name(1) || 'open'} · Black: ${name(2) || 'open'}`) +
      (tk.white || tk.black ? `  ·  ${tk.white || '–'} | ${tk.black || '–'}` : '');
  }

  // ---------- Every frame: the moves gliding, the sparks falling, the check ring pulsing ----------
  let lastT = performance.now() / 1000;
  function update() {
    const now = performance.now() / 1000, dt = Math.min(now - lastT, 0.1); lastT = now;
    if (!G.shown) return;
    stepTweens(now);
    stepEffects(now);
    let any = false;
    for (let i = 0; i < SPARKS; i++) {
      if (sLife[i] <= 0) continue;
      any = true;
      sVel[i * 3 + 1] -= cell * 9 * dt;
      sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt; sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
      if (sPos[i * 3 + 1] < top) { sPos[i * 3 + 1] = top; sVel[i * 3 + 1] *= -0.3; }
      sLife[i] = Math.max(0, sLife[i] - dt * 0.9);
    }
    if (any) { sGeo.attributes.position.needsUpdate = true; sGeo.attributes.life.needsUpdate = true; sGeo.attributes.size.needsUpdate = true; }
    sparks.material.uniforms.px.value = (window.innerHeight || 800) * Math.min(window.devicePixelRatio || 1, 2) * 0.5;
    if (checkRing.visible) checkRing.material.opacity = 0.4 + 0.3 * Math.sin(now * 5);
  }

  // ---------- Start: make the game the first time anyone ever visits, then listen ----------
  get(G.ref).then(s => { if (!s.exists()) set(G.ref, { ...fresh(), moveNo: 0, p1: '', p2: '' }); }).catch(() => {});
  onValue(G.ref, s => { if (s.exists()) applyState(s.val()); });

  return {
    pick, tap, canTap, deselect, openPanel, leave,
    shown: () => G.shown,
    playing: () => viewing,
    watching: () => watching,
    mySide,
    busy: () => !!(G.st && (here(G.st.p1) || here(G.st.p2))),
    // the den emptied: a fresh game with nobody in it (left alone if it already is one: everyone here sends it)
    reset: () => tx(st => (!st.p1 && !st.p2 && !st.over && st.board === START ? undefined
      : { ...st, ...fresh(), p1: '', p2: '', cpu: 0, go: 0, moveNo: (st.moveNo || 0) + 1 })),
    show(on) {
      if (G.shown === on) return;
      G.shown = on; pick.visible = on; root.visible = on;
      if (on && G.st) setAll(G.st.board);
      if (!on) { for (const sq of Object.keys(pieces)) { dropPiece(pieces[sq]); delete pieces[sq]; } tweens.length = 0; while (effects.length) effects.pop().end(); closePromo(); panelOpen = false; if (holding()) release(); if (viewing) leave(); }
      sel = -1; targets = [];
      refreshMarks(); refreshPanel();
    },
    refresh: refreshPanel,
    update
  };
}
// (the rules on their own, for testing)
export const rules = { START, legal, make, play, posOf, inCheck, cpuPick, fresh };
// While you play, the game's panel sits inside the ☰ menu (bottom right), off the board; setting up, it floats as before.
function dockPanel(panel, playing) {
  if (!document.getElementById('dockCss')) {
    const c = document.createElement('style'); c.id = 'dockCss';
    c.textContent = `.panel.docked { position: static !important; transform: none !important; left: auto !important; top: auto !important; bottom: auto !important;
      background: transparent !important; box-shadow: none !important; backdrop-filter: none !important; padding: 0 0 8px !important; min-width: 0 !important;
      margin-bottom: 8px; border-bottom: 1px solid rgba(201,162,39,0.35); }`;
    document.head.appendChild(c);
  }
  const menu = playing && document.getElementById('menu');
  if (menu) { if (panel.parentNode !== menu) { menu.prepend(panel); document.body.classList.add('menuOpen'); } }
  else if (panel.parentNode !== document.body) document.body.appendChild(panel);
  panel.classList.toggle('docked', !!menu);
}
// >>>>> END OF FILE: Haven/games/chess/chess.js <<<<<
