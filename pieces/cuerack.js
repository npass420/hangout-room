// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pieces/cuerack.js <<<<<
// The wall cue rack: a polished mahogany board with an arched top, six cues standing in it (their butts in a cupped
// rest near the floor, their shafts held in a notched bar up top), the wooden triangle hung on a brass peg beside
// them, and a little shelf with two cubes of chalk.
//   cueRack()   the rack against a wall: its back on z = 0, facing +z, standing on the floor (y = 0), centered
//   build()     the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { make } from './materials.js';
import { cue, triangle, chalk, CUE_LEN } from './poolset.js';

const W = 1.05, BOTTOM = 0.32, TOP = 2.02, T = 0.028;   // the board: width, its bottom and top off the floor, its thickness
const CUES = 6, SPACING = 0.1, CUES_X = -0.14;          // the cues, and where their group's middle is

export function cueRack() {
  const g = new THREE.Group();
  const wood = make('Mahogany, polished'), brass = make('Brass, old');
  // the board, its top arched
  const shape = new THREE.Shape();
  const h = TOP - BOTTOM, arch = 0.12;
  shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, h - arch);
  shape.quadraticCurveTo(0, h + arch, -W / 2, h - arch); shape.lineTo(-W / 2, 0);
  const board = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: T - 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 3 }), wood);
  board.position.set(0, BOTTOM, 0.004);
  board.castShadow = board.receiveShadow = true;
  g.add(board);
  // the butt rest: a ledge with a cup for each cue
  const restY = BOTTOM + 0.07;
  const rest = new THREE.Mesh(new RoundedBoxGeometry(SPACING * CUES + 0.06, 0.035, 0.1, 3, 0.01), wood);
  rest.position.set(CUES_X, restY - 0.0175, T + 0.05);
  rest.castShadow = true;
  g.add(rest);
  // the holder bar up top, notched for each cue (the notches are dark rounded cuts)
  const barY = BOTTOM + 1.25;
  const bar = new THREE.Mesh(new RoundedBoxGeometry(SPACING * CUES + 0.06, 0.05, 0.075, 3, 0.012), wood);
  bar.position.set(CUES_X, barY, T + 0.0375);
  bar.castShadow = true;
  g.add(bar);
  const notch = new THREE.MeshStandardMaterial({ color: 0x1a0805, roughness: 0.6 });
  for (let i = 0; i < CUES; i++) {
    const x = CUES_X + (i - (CUES - 1) / 2) * SPACING, lean = 0.012;
    const c = cue();
    c.position.set(x, restY, T + 0.045);
    c.rotation.x = -lean;   // (leaning back against the bar a touch)
    g.add(c);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 24), notch);
    cup.position.set(x, restY + 0.0005, T + 0.045);
    g.add(cup);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.052, 20), notch);
    n.position.set(x, barY, T + 0.075 - 0.01);
    g.add(n);
  }
  // the triangle on its brass peg
  const pegX = 0.36, pegY = BOTTOM + 1.05;
  const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 16), brass);
  peg.rotation.x = Math.PI / 2; peg.position.set(pegX, pegY, T + 0.035);
  const pegEnd = new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 12), brass);
  pegEnd.position.set(pegX, pegY, T + 0.07);
  g.add(peg, pegEnd);
  const tri = triangle();
  tri.rotation.set(Math.PI / 2, 0, 0);   // (standing up against the board, a corner up, hung from it)
  tri.rotation.order = 'XYZ';
  tri.rotateY(Math.PI / 3);   // (spun so one corner points up, over the peg)
  tri.position.set(pegX, pegY - 0.215, T + 0.012);
  g.add(tri);
  // the chalk shelf
  const shelfY = BOTTOM + 0.62;
  const shelf = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.022, 0.08, 3, 0.008), wood);
  shelf.position.set(pegX, shelfY, T + 0.04);
  shelf.castShadow = true;
  g.add(shelf);
  for (const dx of [-0.04, 0.035]) { const k = chalk(); k.position.set(pegX + dx, shelfY + 0.011, T + 0.045); k.rotation.y = dx * 6; g.add(k); }
  return g;
}

export function build() { return cueRack(); }
// >>>>> END OF FILE: HangoutRoom/pieces/cuerack.js <<<<<
