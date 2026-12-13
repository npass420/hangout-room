// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/mansion/plan.js <<<<<
// The Mansion's floor plan (floor 1): a big symmetrical house laid out on a grid of 6 m rooms, 7 across and 5 deep.
//   The Grand Foyer:      the front middle, 3 rooms wide and 2 deep, a tall ceiling. You come in here.
//   The Stair Hall:       the back middle, 3 rooms wide, very tall. The stairs to floor 2 are hidden here: they rise up
//                         when you first find the hall (top-row 1 shows or hides them any time, for testing).
//   Everything else:      26 themed rooms, one per grid square, joined into a maze. Every room has at least one way in,
//                         only one way leads between any two rooms, and the doors are picked so the way from the foyer to
//                         the Stair Hall is as long as the maze allows. The same maze for everyone, every visit (it comes
//                         from a fixed seed), so friends can talk each other through it.
// Only plain data here (no 3D): house.js builds the rooms from it.
//   CELL, COLS, ROWS, WALL, ROOM_H, FOYER_H, HALL_H, DOOR_W, DOOR_H     sizes in meters
//   PLAN { rooms, segs, foyer, hall }
//     rooms[i]  { id, name, theme, x0, x1, z0, z1 (its walls' center lines), cx, cz, h, cells, parent (the room you
//                 come in from, on the way out from the foyer), parentSeg, depth (doors from the foyer) }
//     segs[i]   one 6 m stretch of wall: { x, z (its middle), axis 'x' (runs along x) or 'z', a, b (the room on each
//                 side, or -1 outside), door (true: a door in its middle) }
//   As you come in, you face -z (into the house); +x is your right.
// =====================================================================================================================
export const CELL = 6, COLS = 7, ROWS = 5;
export const WALL = 0.3;                         // wall thickness
export const ROOM_H = 4.2, FOYER_H = 6.6, HALL_H = 8.6;
export const DOOR_W = 1.6, DOOR_H = 2.7;
export const cellX = c => (c - 3) * CELL;        // a grid square's middle
export const cellZ = r => 12 - CELL * r;         // (row 0 is the front of the house, at z 12; row 4 the back, at z -12)

// The themes: every room's look (house.js) and furniture (props.js). wall: [paper, pattern], pat: the wallpaper's
// pattern, floor: wood, darkwood, marble, tile or carpet, wood: the woodwork's color, light: the chandelier's color,
// rug: [field, border] (none: bare floor), props: what furnishes it.
export const THEMES = [
  { name: 'Library',          wall: ['#26332a', '#b8954a'], pat: 'stripe', floor: 'wood',     wood: '#4a2a18', light: '#ffc98a', rug: ['#3a1612', '#b8954a'], props: ['books', 'fire', 'sofa'] },
  { name: 'Study',            wall: ['#3a2418', '#b0844a'], pat: 'damask', floor: 'darkwood', wood: '#2a1810', light: '#ffc27a', rug: ['#1e2a3a', '#a8844a'], props: ['books', 'desk'] },
  { name: 'Parlor',           wall: ['#5a1a26', '#d2a85a'], pat: 'damask', floor: 'wood',     wood: '#3a1c12', light: '#ffcf90', rug: ['#2a1a30', '#d2a85a'], props: ['sofa', 'fire'] },
  { name: 'Dining Room',      wall: ['#1c2c46', '#c9a24a'], pat: 'damask', floor: 'wood',     wood: '#3a2214', light: '#ffd29a', rug: ['#4a1418', '#c9a24a'], props: ['dining'] },
  { name: 'Music Room',       wall: ['#e2d6bc', '#b0925a'], pat: 'stripe', floor: 'marble',   wood: '#efe6d2', light: '#fff0d0', rug: null, props: ['piano', 'statues'] },
  { name: 'Conservatory',     wall: ['#cfdcc6', '#6a8a5a'], pat: 'fleur',  floor: 'tile',     wood: '#e8e2d2', light: '#fff4dc', rug: null, props: ['plants'] },
  { name: 'Portrait Gallery', wall: ['#4a1620', '#c9a24a'], pat: 'plain',  floor: 'darkwood', wood: '#2a1410', light: '#ffcf90', rug: ['#2a1418', '#c9a24a'], props: ['paintings', 'statues'] },
  { name: 'Chapel',           wall: ['#d6cdbc', '#a08850'], pat: 'plain',  floor: 'marble',   wood: '#5a3a22', light: '#ffe6b8', rug: null, props: ['pews'] },
  { name: 'Clock Room',       wall: ['#262634', '#c0a060'], pat: 'fleur',  floor: 'darkwood', wood: '#3a2418', light: '#ffd8a0', rug: ['#1a1a2a', '#c0a060'], props: ['clocks', 'desk'] },
  { name: 'Map Room',         wall: ['#c6b48a', '#6a4a2a'], pat: 'stripe', floor: 'wood',     wood: '#4a2c18', light: '#ffd6a0', rug: ['#2a3a2a', '#c6a46a'], props: ['globe', 'books'] },
  { name: 'Smoking Room',     wall: ['#3a2818', '#8a6a3a'], pat: 'stripe', floor: 'carpet',   carpet: '#3a1418', wood: '#2a1810', light: '#ffb878', rug: null, props: ['sofa', 'fire'] },
  { name: 'Tea Room',         wall: ['#e2c4c4', '#a06070'], pat: 'fleur',  floor: 'carpet',   carpet: '#5a2a3a', wood: '#f0e6dc', light: '#fff0dc', rug: null, props: ['cards', 'plants'] },
  { name: 'Card Room',        wall: ['#143826', '#c9a24a'], pat: 'damask', floor: 'darkwood', wood: '#2a1810', light: '#ffd090', rug: ['#3a1018', '#c9a24a'], props: ['cards', 'paintings'] },
  { name: 'Sculpture Hall',   wall: ['#d2ccc0', '#8a8070'], pat: 'plain',  floor: 'marble',   wood: '#e6e0d4', light: '#fff4e0', rug: null, props: ['statues', 'paintings'] },
  { name: 'Morning Room',     wall: ['#eedcae', '#c0904a'], pat: 'stripe', floor: 'wood',     wood: '#f2eadc', light: '#fff2d0', rug: ['#5a7a8a', '#e8d4a0'], props: ['sofa', 'plants'] },
  { name: 'Drawing Room',     wall: ['#56668a', '#e0d0a0'], pat: 'damask', floor: 'wood',     wood: '#efe6d2', light: '#ffeccc', rug: ['#2a2a4a', '#e0d0a0'], props: ['desk', 'sofa'] },
  { name: 'Archive',          wall: ['#2c2822', '#8a7a5a'], pat: 'plain',  floor: 'darkwood', wood: '#2a1c12', light: '#ffc888', rug: null, props: ['books', 'globe'] },
  { name: 'Trophy Room',      wall: ['#3a1810', '#c9a24a'], pat: 'stripe', floor: 'darkwood', wood: '#2a140c', light: '#ffc480', rug: ['#1e2a1e', '#c9a24a'], props: ['statues', 'fire'] },
  { name: 'Fern Room',        wall: ['#26362c', '#8ab07a'], pat: 'fleur',  floor: 'tile',     wood: '#3a2a1c', light: '#fff0c8', rug: null, props: ['plants', 'statues'] },
  { name: 'Blue Salon',       wall: ['#18284e', '#d0c090'], pat: 'damask', floor: 'marble',   wood: '#efe6d2', light: '#ffeacc', rug: ['#121c38', '#d0c090'], props: ['piano', 'sofa'] },
  { name: 'Rose Room',        wall: ['#66283a', '#e0b0b0'], pat: 'fleur',  floor: 'carpet',   carpet: '#46182a', wood: '#2a1410', light: '#ffd0b8', rug: null, props: ['sofa', 'paintings'] },
  { name: 'Curiosity Room',   wall: ['#282036', '#b090d0'], pat: 'fleur',  floor: 'darkwood', wood: '#1e1414', light: '#e8d0ff', rug: ['#1a1428', '#b090d0'], props: ['globe', 'statues', 'clocks'] },
  { name: 'Reading Room',     wall: ['#3a3018', '#c0a050'], pat: 'stripe', floor: 'carpet',   carpet: '#2a2014', wood: '#3a2414', light: '#ffcf8a', rug: null, props: ['books', 'sofa'] },
  { name: 'Sitting Room',     wall: ['#48583e', '#d0c080'], pat: 'damask', floor: 'wood',     wood: '#3a2414', light: '#ffd8a0', rug: ['#3a1a14', '#d0c080'], props: ['sofa', 'fire'] },
  { name: 'Writing Room',     wall: ['#ddd0b6', '#7a5a3a'], pat: 'stripe', floor: 'wood',     wood: '#4a2c18', light: '#fff0d4', rug: ['#3a2a1a', '#c0a070'], props: ['desk', 'books'] },
  { name: 'Ballroom',         wall: ['#e6dcc6', '#c9a24a'], pat: 'damask', floor: 'marble',   wood: '#f2ead8', light: '#fff2dc', rug: null, props: ['paintings', 'statues'] }
];
export const FOYER_THEME = { name: 'Grand Foyer', wall: ['#5a141c', '#c9a24a'], pat: 'damask-red', floor: 'checker', wood: '#2a120c', light: '#ffd29a', rug: null, props: [] };
export const HALL_THEME  = { name: 'Stair Hall',  wall: ['#1a2a24', '#c9a24a'], pat: 'damask', floor: 'checker', wood: '#2a120c', light: '#ffd8a8', rug: null, props: [] };

function rng(seed) { let s = seed % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// ---------- The rooms on the grid ----------
const owner = [];   // owner[r][c] = room id
const rooms = [];
function addRoom(theme, c0, c1, r0, r1, h) {
  const id = rooms.length, cells = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { (owner[r] = owner[r] || [])[c] = id; cells.push([c, r]); }
  rooms.push({ id, name: theme.name, theme, cells, h,
    x0: cellX(c0) - CELL / 2, x1: cellX(c1) + CELL / 2, z0: cellZ(r1) - CELL / 2, z1: cellZ(r0) + CELL / 2,
    cx: (cellX(c0) + cellX(c1)) / 2, cz: (cellZ(r0) + cellZ(r1)) / 2 });
  return id;
}
const FOYER = addRoom(FOYER_THEME, 2, 4, 0, 1, FOYER_H);
const HALL = addRoom(HALL_THEME, 2, 4, 4, 4, HALL_H);
{ // the themed rooms, shuffled onto the squares the same way every time
  const order = THEMES.map((t, i) => i), r = rng(2026);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let k = 0;
  for (let rr = 0; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) if (!owner[rr] || owner[rr][c] === undefined) addRoom(THEMES[order[k++]], c, c, rr, rr, ROOM_H);
}

// ---------- Every wall between two grid squares, and round the outside ----------
const walls = [];   // { x, z, axis, a, b, cells }  (a: the -x or +z side's room, b: the +x or -z side's)
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const me = owner[r][c];
  // the wall on this square's +x side (runs along z)
  const right = c + 1 < COLS ? owner[r][c + 1] : -1;
  if (right !== me) walls.push({ x: cellX(c) + CELL / 2, z: cellZ(r), axis: 'z', a: me, b: right });
  if (c === 0) walls.push({ x: cellX(c) - CELL / 2, z: cellZ(r), axis: 'z', a: -1, b: me });
  // the wall on this square's back (-z) side (runs along x)
  const back = r + 1 < ROWS ? owner[r + 1][c] : -1;
  if (back !== me) walls.push({ x: cellX(c), z: cellZ(r) - CELL / 2, axis: 'x', a: me, b: back });
  if (r === 0) walls.push({ x: cellX(c), z: cellZ(r) + CELL / 2, axis: 'x', a: -1, b: me });
}

// ---------- The maze: a door in some of the walls between rooms ----------
// Rooms are joined by a random walk from the foyer (every room reached once, so one way between any two); of 600
// seeds, the one whose way from the foyer to the Stair Hall is longest wins. The Stair Hall is joined last, from one
// room only, so it's a dead end you have to find.
const between = new Map();   // "a,b" -> the walls between rooms a and b
for (const w of walls) if (w.a >= 0 && w.b >= 0) {
  const k = Math.min(w.a, w.b) + ',' + Math.max(w.a, w.b);
  if (!between.has(k)) between.set(k, []);
  between.get(k).push(w);
}
const nbrs = rooms.map(() => []);
for (const [k] of between) { const [a, b] = k.split(',').map(Number); nbrs[a].push(b); nbrs[b].push(a); }
function carve(seed) {
  const r = rng(seed), seen = new Set([FOYER]), stack = [FOYER], doors = [];
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = nbrs[cur].filter(n => !seen.has(n) && n !== HALL);
    if (!opts.length) { stack.pop(); continue; }
    const nx = opts[Math.floor(r() * opts.length)];
    seen.add(nx); stack.push(nx);
    const ws = between.get(Math.min(cur, nx) + ',' + Math.max(cur, nx));
    doors.push(ws[Math.floor(r() * ws.length)]);
  }
  // the Stair Hall: through one of the rooms that touch it
  const touch = nbrs[HALL].filter(n => n !== FOYER), pick = touch[Math.floor(r() * touch.length)];
  const ws = between.get(Math.min(pick, HALL) + ',' + Math.max(pick, HALL));
  doors.push(ws[Math.floor(r() * ws.length)]);
  return doors;
}
function walk(doors) {   // doors from the foyer to every room: { depth, parent, parentSeg }
  const link = rooms.map(() => []);
  for (const w of doors) { link[w.a].push([w.b, w]); link[w.b].push([w.a, w]); }
  const info = rooms.map(() => ({ depth: -1, parent: -1, seg: null }));
  info[FOYER].depth = 0;
  const q = [FOYER];
  while (q.length) {
    const cur = q.shift();
    for (const [n, w] of link[cur]) if (info[n].depth < 0) { info[n] = { depth: info[cur].depth + 1, parent: cur, seg: w }; q.push(n); }
  }
  return info;
}
let best = null;
for (let seed = 1; seed <= 600; seed++) {
  const doors = carve(seed), info = walk(doors);
  if (!best || info[HALL].depth > best.info[HALL].depth) best = { seed, doors, info };
}
for (const w of walls) w.door = best.doors.includes(w);
for (const rm of rooms) { const i = best.info[rm.id]; rm.depth = i.depth; rm.parent = i.parent; rm.parentSeg = i.seg; }

export const PLAN = { rooms, segs: walls, foyer: FOYER, hall: HALL, seed: best.seed, length: best.info[HALL].depth };
// >>>>> END OF FILE: Haven/rooms/mansion/plan.js <<<<<
