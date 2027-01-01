// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/cuerack.js <<<<<
// The cue rack, after Nate's Kindroid cue rack: a tall glossy black panel with a round arched top, a raised black
// molding round its edge with a thin gold line inside it, standing on a stepped black base trimmed with a gold line.
// Seven black and red cues (pieces/poolset.js) stand on the base in gold cups, held up top by a black bar with gold
// collars between them; a cube of red chalk sits on the base beside them.
//   cueRack()   the rack against a wall: its back on z = 0, facing +z, standing on the floor (y = 0), centered
//   build()     the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { make } from '../../shared/materials.js';
import { cue, chalk } from '../../games/pool/poolset.js';

const W = 0.62, BASE_H = 0.095, STRAIGHT = 1.45, T = 0.03;   // the panel's width, the base's height, the panel's straight part, its thickness
const CUES = 7, SPACING = 0.07, CUE_Z = 0.075, BAR_Y = 1.22;

export function cueRack() {
  const g = new THREE.Group();
  const black = make('Wood, black lacquer'), gold = make('Gold, polished');
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // the stepped base, a gold line round the lower step
  add(new THREE.Mesh(new RoundedBoxGeometry(W + 0.16, 0.06, 0.17, 3, 0.01), black), 0, 0.03, 0.085);
  add(new THREE.Mesh(new RoundedBoxGeometry(W + 0.1, 0.036, 0.145, 3, 0.008), black), 0, 0.06 + 0.018, 0.0725);
  add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.162, 0.003, 0.003), gold), 0, 0.045, 0.171);
  for (const s of [-1, 1]) { const side = add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.17), gold), s * (W / 2 + 0.081), 0.045, 0.085); side.castShadow = false; }
  // the panel: straight sides and a round arched top
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, STRAIGHT);
  shape.absarc(0, STRAIGHT, W / 2, 0, Math.PI, false); shape.lineTo(-W / 2, 0);
  const panel = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: T - 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 3, curveSegments: 48 }), black);
  add(panel, 0, BASE_H, 0.004);
  // the raised molding round the edge, and the gold line just inside it
  const edge = (inset) => {
    const pts = [], r = W / 2 - inset;
    pts.push(new THREE.Vector3(-r, 0.03, 0));
    for (let i = 0; i <= 40; i++) { const a = Math.PI - Math.PI * i / 40; pts.push(new THREE.Vector3(Math.cos(a) * r, STRAIGHT + Math.sin(a) * r, 0)); }
    pts.push(new THREE.Vector3(r, 0.03, 0));
    return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
  };
  add(new THREE.Mesh(new THREE.TubeGeometry(edge(0.03), 160, 0.009, 8), black), 0, BASE_H, T);
  const line = add(new THREE.Mesh(new THREE.TubeGeometry(edge(0.052), 160, 0.0022, 6), gold), 0, BASE_H, T);
  line.castShadow = false;
  // the cues, standing in gold cups on the base
  const top = BASE_H;
  for (let i = 0; i < CUES; i++) {
    const x = (i - (CUES - 1) / 2) * SPACING;
    const c = cue();
    c.position.set(x, top, CUE_Z);
    c.rotation.y = i * 1.3;   // (each turned its own way, so the inlays don't all line up)
    g.add(c);
    const cup = add(new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.016, 24, 1, true), gold), x, top + 0.008, CUE_Z);
    cup.material = gold;
  }
  // the bar up top that holds them, gold collars between the cues, black brackets into the panel at each end
  const barLen = SPACING * CUES + 0.02;
  const bar = add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, barLen, 20), black), 0, BAR_Y, CUE_Z - 0.022);
  bar.rotation.z = Math.PI / 2;
  for (let i = 0; i <= CUES; i++) {
    const x = (i - CUES / 2) * SPACING;
    const col = add(new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.014, 20), gold), x, BAR_Y, CUE_Z - 0.022);
    col.rotation.z = Math.PI / 2;
  }
  for (const s of [-1, 1]) {
    const br = add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, CUE_Z - 0.022 - T, 16), black), s * barLen / 2, BAR_Y, T + (CUE_Z - 0.022 - T) / 2);
    br.rotation.x = Math.PI / 2;
  }
  // the red chalk on the base
  const k = chalk(true);
  k.position.set(W / 2 + 0.03, 0.096, 0.1); k.rotation.y = 0.4;
  g.add(k);
  return g;
}

export function build() { return cueRack(); }
// >>>>> END OF FILE: Haven/rooms/olympus/cuerack.js <<<<<
