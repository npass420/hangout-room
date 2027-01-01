// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/bowling/lane.js <<<<<
// The bowling lane itself, built to the real thing's measurements (meters). The alley room (rooms/bowling/alley.js)
// puts one of these in and the game (games/bowling/game.js) rolls on it; the physics reads LANE for its edges, so the
// lane you see and the lane the ball feels are the same lane.
//   Laid out   the foul line is z = 0, you stand behind it (+z, the approach) and the pins are away from you (-z).
//              x runs across the lane, 0 down the middle; a board is 1/39th of the width, board 1 on the right.
//   The lane   39 narrow boards under a wet gloss (Nate's Kindroid plate, lane_boards.jpg), the seven arrows glowing
//              in it a third of the way down, range dots further on, approach dots behind the foul line.
//   Gutters    a rounded channel each side, dropped below the boards, matte black; the capping outside each one is a
//              neon line running the whole length, which is most of what lights the place.
//   The end    the pin deck, then the pit: a dark drop with a padded back wall, the masking unit above it.
//   lane()     the whole thing as one group, standing on y = 0, the foul line at z = 0
//   LANE       its measurements, for the game and the physics
// =====================================================================================================================
import * as THREE from 'three';
import { neonTube } from '../../shared/neon.js';

export const LANE = {
  W: 1.0541,              // the lane's width (41.5 in, 39 boards)
  BOARD: 1.0541 / 39,     // one board (about 2.7 cm)
  LEN: 18.288,            // the foul line to the head pin (60 ft)
  DECK: 0.876,            // the head pin to the back of the pin deck (34.5 in)
  GUT: 0.235,             // a gutter's width (9.25 in)
  GUT_DROP: 0.055,        // how far the gutter's bottom sits below the boards
  APPROACH: 4.572,        // behind the foul line (15 ft)
  PIT: 1.4,               // the pit behind the deck
  BALL_R: 0.10795,        // a ball's radius (8.5 in across)
  PIN_H: 0.381,           // a pin's height (15 in)
  PIN_R: 0.0605,          // a pin's widest radius (4.766 in across the belly)
  PIN_SPACE: 0.3048,      // pin to pin (12 in)
  ARROW_AT: 4.572,        // the arrows, from the foul line (15 ft)
  OIL_LEN: 12.19          // how far the oil is laid down the lane (40 ft): past this it's dry and the ball bites
};
LANE.HALF = LANE.W / 2;
LANE.END = -(LANE.LEN + LANE.DECK);            // the back of the pin deck
LANE.HEAD = -LANE.LEN;                          // the head pin's spot
export const board = n => (20 - n) * LANE.BOARD;   // board number (1 on the right as you look down the lane, 39 on the left) to its middle in x

const NEON = 0x9a4cff, NEON_COOL = 0x3ad6ff;

// ---------- Pictures ----------
const loader = new THREE.TextureLoader();
function plate(file, repeatX, repeatY) {
  const t = loader.load(new URL('./textures/' + file, import.meta.url).href);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 16;
  return t;
}
export function lane() {
  const g = new THREE.Group();
  const L = LANE, full = L.APPROACH + L.LEN + L.DECK;   // (the approach, the lane and the deck in one run of boards)

  // ---------- The boards: the approach, then the lane under a wet gloss ----------
  const boards = plate('lane_boards.jpg', 1, full / 2.4);   // (the plate's own boards run its height: one picture every 2.4 m)
  const bedMat = new THREE.MeshPhysicalMaterial({ map: boards, roughness: 0.14, metalness: 0.0,
    clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });   // (the wet lacquer the whole lane is under)

  const bed = new THREE.Mesh(new THREE.PlaneGeometry(L.W, L.LEN + L.DECK), bedMat);
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(0, 0, -(L.LEN + L.DECK) / 2);
  bed.receiveShadow = true;
  bed.userData.laneBed = true;
  g.add(bed);


  // the foul line: a thin bright line across, and the approach dots behind it
  const foul = neonTube({ color: 0xbfd8ff, length: L.W, axis: 'x', radius: 0.006, bright: 0.75, spill: 0 });
  foul.position.set(0, 0.006, -0.02);
  g.add(foul);
  for (const back of [3.66, 4.57]) {   // (the dots you line your feet up on: 12 ft and 15 ft)
    for (const b of [5, 10, 15, 20, 25, 30, 35]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.014, 16),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON_COOL).multiplyScalar(1.05), toneMapped: false }));
      d.rotation.x = -Math.PI / 2;
      d.position.set(board(b), 0.003, back);
      g.add(d);
    }
  }

  // ---------- The arrows, and the range dots further down ----------
  const arrowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON).multiplyScalar(1.25), toneMapped: false });
  for (const b of [5, 10, 15, 20, 25, 30, 35]) {
    const far = Math.abs(b - 20) / 15;                      // (the outside arrows sit nearer the foul line, as they do on a real lane)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.17); shape.lineTo(0.035, -0.17); shape.lineTo(-0.035, -0.17); shape.closePath();
    const a = new THREE.Mesh(new THREE.ShapeGeometry(shape), arrowMat);
    a.rotation.x = -Math.PI / 2;                             // (laid flat, its point toward the pins)
    a.position.set(board(b), 0.0035, -(L.ARROW_AT + far * 1.6));
    g.add(a);
  }
  for (const b of [5, 10, 15, 20, 25, 30, 35]) {             // (range dots, about 8 m down)
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), arrowMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(board(b), 0.0035, -7.9);
    g.add(d);
  }

  // ---------- The gutters, and the neon capping outside them ----------
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: 0.55, metalness: 0.15 });
  const gutLen = L.LEN + L.DECK;
  for (const side of [-1, 1]) {
    const x = side * (L.HALF + L.GUT / 2);
    // the channel: a rounded trough exactly as wide as the gutter, its lip flush with the boards so the floor
    // either side meets it instead of cutting through it
    const r = L.GUT / 2, shell = new THREE.Shape();
    shell.absarc(0, 0, r - 0.012, Math.PI, Math.PI * 2, false);
    shell.lineTo(r, 0);
    shell.absarc(0, 0, r, Math.PI * 2, Math.PI, true);
    shell.closePath();
    const ch = new THREE.Mesh(new THREE.ExtrudeGeometry(shell, { depth: gutLen, bevelEnabled: false, curveSegments: 18 }), gutterMat);
    ch.position.set(x, 0, -gutLen);   // (extruded along +z: from the pit back to the foul line and no further)
    ch.receiveShadow = true;
    g.add(ch);
    // its outside wall, up to the capping
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, gutLen), gutterMat);
    wall.position.set(side * (L.HALF + L.GUT + 0.03), 0.04, -gutLen / 2);
    wall.receiveShadow = true;
    g.add(wall);
    // the tubing along the top of the capping, running the length of the place
    const run = gutLen;
    const neon = neonTube({ color: side > 0 ? NEON : NEON_COOL, length: run, axis: 'z', radius: 0.010, bright: 1, spill: 0 });
    neon.position.set(side * (L.HALF + L.GUT + 0.03), 0.152, -run / 2);
    g.add(neon);
  }

  // ---------- The pin deck and the pit behind it ----------
  const pitMat = new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.9 });
  const pitFloor = new THREE.Mesh(new THREE.PlaneGeometry(L.W + L.GUT * 2, L.PIT), pitMat);
  pitFloor.rotation.x = -Math.PI / 2;
  pitFloor.position.set(0, -0.35, L.END - L.PIT / 2);
  g.add(pitFloor);
  const pitBack = new THREE.Mesh(new THREE.BoxGeometry(L.W + L.GUT * 2, 1.2, 0.12), pitMat);   // (the padded wall the pins fly into)
  pitBack.position.set(0, 0.25, L.END - L.PIT);
  g.add(pitBack);
  for (const side of [-1, 1]) {   // (the kickbacks: the walls either side of the deck that bounce pins back in)
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, L.DECK + L.PIT), pitMat);
    k.position.set(side * (L.HALF + 0.04), 0.3, L.END + (L.DECK + L.PIT) / 2 - L.DECK);
    g.add(k);
  }
  const deckLight = new THREE.SpotLight(0xfdfbff, 2.6, 6, 0.6, 0.6, 2);   // (the pins lit from over the deck)
  deckLight.position.set(0, 2.2, L.END + 1.2);
  deckLight.target.position.set(0, 0, L.HEAD);
  g.add(deckLight, deckLight.target);

  g.userData.tick = () => {};
  return g;
}
// >>>>> END OF FILE: Haven/games/bowling/lane.js <<<<<
