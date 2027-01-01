// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/mansion/layout.js (file 1 of 5, 70 lines) <<<<<
// The Mansion's floor plan (the Dec 13 rebuild): one floor of big rooms on a grid of 18 m squares, 4 across, 3 deep.
//
//      back     [ room ][ room ][ room ][ room ]
//               [ room ][ room ][ room ][ room ]
//      front    [ side ][    Entry hall   ][ side ]      <- you come in here, the gold portal home behind you
//
//   The entry hall spans the middle two squares of the front row (36 m wide), with a side room either side of it.
//   Every wall between two rooms has a door in its middle (all of them open for now: the maze rules come later, from
//   what the doors do: lock, shift, turn). The outside walls have none.
// Only plain data here (no 3D): house.js builds it, map.js draws it.
//   CELL, COLS, ROWS, WALL, ROOM_H, DOOR_W, DOOR_H     sizes in meters
//   PLAN { rooms, segs, entry, width, depth }
//     rooms[i]  { id, name, x0, x1, z0, z1 (its walls' center lines), cx, cz, h, cells: [[col, row], ...] }
//     segs[i]   one 18 m stretch of wall: { x, z (its middle), axis 'x' (runs along x) or 'z', a, b (the room on each
//               side, or -1 for outside), door (true: a door in its middle), locked (false: nothing locks yet) }
//   As you come in you face -z (into the house); +x is your right. Row 0 is the front, row 2 the back.
// =====================================================================================================================
export const CELL = 18, COLS = 4, ROWS = 3;
export const WALL = 0.4;                         // wall thickness
export const ROOM_H = 10;                        // ceiling height, every room
export const DOOR_W = 2.4, DOOR_H = 4.2;         // a doorway (double doors)
export const cellX = c => (c - (COLS - 1) / 2) * CELL;   // a grid square's middle: -27, -9, 9, 27
export const cellZ = r => (1 - r) * CELL;                // 18 (front row), 0, -18 (back row)

// which room owns each square: the entry hall takes the middle two of the front row
const OWNER = [
  ['Left side room', 'Entry hall', 'Entry hall', 'Right side room'],   // row 0, the front
  ['Room 1', 'Room 2', 'Room 3', 'Room 4'],                            // row 1
  ['Room 5', 'Room 6', 'Room 7', 'Room 8']                             // row 2, the back
];

function makePlan() {
  const rooms = [], byName = new Map(), owner = [];
  for (let r = 0; r < ROWS; r++) {
    owner.push([]);
    for (let c = 0; c < COLS; c++) {
      const name = OWNER[r][c];
      if (!byName.has(name)) { byName.set(name, rooms.length); rooms.push({ id: rooms.length, name, cells: [], h: ROOM_H }); }
      const id = byName.get(name);
      rooms[id].cells.push([c, r]);
      owner[r].push(id);
    }
  }
  const H = CELL / 2;
  for (const rm of rooms) {
    const xs = rm.cells.map(([c]) => cellX(c)), zs = rm.cells.map(([, r]) => cellZ(r));
    rm.x0 = Math.min(...xs) - H; rm.x1 = Math.max(...xs) + H;
    rm.z0 = Math.min(...zs) - H; rm.z1 = Math.max(...zs) + H;
    rm.cx = (rm.x0 + rm.x1) / 2; rm.cz = (rm.z0 + rm.z1) / 2;
  }
  const at = (c, r) => (c < 0 || c >= COLS || r < 0 || r >= ROWS) ? -1 : owner[r][c];
  const segs = [];
  // walls running along z (between a square and the one to its right); a: the room on the -x side, b: the +x side
  for (let r = 0; r < ROWS; r++) for (let c = -1; c < COLS; c++) {
    const a = at(c, r), b = at(c + 1, r);
    if (a === b) continue;   // (inside the entry hall: no wall)
    segs.push({ x: cellX(c) + H, z: cellZ(r), axis: 'z', a, b, door: a >= 0 && b >= 0, locked: false });
  }
  // walls running along x (between a square and the one behind it); a: the room on the -z side, b: the +z side
  for (let c = 0; c < COLS; c++) for (let r = -1; r < ROWS; r++) {
    const front = at(c, r), back = at(c, r + 1);   // (row r + 1 is further back, at smaller z)
    if (front === back) continue;
    segs.push({ x: cellX(c), z: cellZ(r) - H, axis: 'x', a: back, b: front, door: front >= 0 && back >= 0, locked: false });
  }
  return { rooms, segs, entry: byName.get('Entry hall'), width: COLS * CELL, depth: ROWS * CELL };
}
export const PLAN = makePlan();
// >>>>> END OF FILE: Studio/rooms/mansion/layout.js (file 1 of 5, 70 lines) <<<<<