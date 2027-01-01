// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/gallery/wall.js <<<<<
// The gallery's portal wall: the back wall (behind you as you come in), hung with the colored ring portals
// (ui/portalframe.js), each in its own room's color under its little gold picture lamp, its name in engraved gold set
// into the wall under it.
//   Top row (as you face the wall, left to right):    Blocks (purple), Maker (gold), Scene (blue): the editors
//   Bottom row:                                        Bowling (violet), Mansion (green), Pool (red), Olympus (pearl),
//                                                      Arcade (hot pink): the games places
//                                                      (single-game rooms on the left, multi-game places on the right)
//   PORTRAITS        [{ room, name, swirl, glow, x, y }]: room as start.js knows it, where its middle hangs
//   SCALE, WALL_Z    how big they hang, and where the wall is
//   homeSpot(room)   where you land in the gallery coming back from that room: just in front of its portal, facing
//                    into the room (for swapTo('gallery', spot))
// Only plain numbers here, so any room can read it without loading the gallery.
// =====================================================================================================================
export const WALL_Z = 6;      // (the gallery is 12 m across: the back wall is 6 m behind the middle)
export const SCALE = 1.6;     // (about 74 cm by 117 cm each)
// (facing the wall you look along +z, so your left is +x: the list runs left to right as you see it)
export const PORTRAITS = [
  { room: 'game',    name: 'Blocks',  swirl: 'purple', glow: '#c08aff', x: 2.6,  y: 2.8 },
  { room: 'maker',   name: 'Maker',   swirl: 'gold',   glow: '#ffc35a', x: 0,    y: 2.8 },
  { room: 'scene',   name: 'Scene',   swirl: 'blue',   glow: '#6fb6ff', x: -2.6, y: 2.8 },
  // (the bottom row sits between the top row's portals, so its lamps clear the names above; Nate Dec 12: the left end,
  // x 3.9, once kept for Deep Dive, is the Mansion's)
  { room: 'bowling', name: 'Bowling', swirl: 'purple', glow: '#b07aff', x: 5.2,  y: 1.2 },
  { room: 'mansion', name: 'Mansion', swirl: 'green',  glow: '#7dffb8', x: 3.9,  y: 1.2 },
  { room: 'pool',    name: 'Pool',    swirl: 'red',    glow: '#ff7a6a', x: 1.3,  y: 1.2 },
  { room: 'olympus', name: 'Olympus', swirl: 'pearl',  glow: '#fff0c8', x: -1.3, y: 1.2 },
  { room: 'arcade',  name: 'Arcade',  swirl: 'pink',   glow: '#ff6ac8', x: -3.9, y: 1.2 }
];
export function homeSpot(room) {
  const p = PORTRAITS.find(p => p.room === room);
  return { x: p ? p.x : 0, z: WALL_Z - 1.5, yaw: 0, pitch: -0.05 };   // (facing into the room, toward the doodle board)
}
// >>>>> END OF FILE: Haven/rooms/gallery/wall.js <<<<<
