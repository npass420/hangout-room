// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/gallery/cardchair.js <<<<<
// The card table's chairs, from the user's Kindroid chair picture, made simpler (a chair, not a throne): the same deep
// red lacquered wood as the table (cardtable.js), a tufted black leather seat and back (deep buttoned dimples in a
// diamond pattern, puffed between them), and one faceted marquise ruby set in a plain wooden rim at the top of the back.
//   makeCardChair()   gives back { group, materials, SEAT_Y }: it stands on y = 0, its front facing +z
//                     (turn it so +z points at the table); SEAT_Y: the cushion's top
//   build()           the Workshop's look at one
// =====================================================================================================================
import * as THREE from 'three';
import { woodMat, rubyMat, gemGeo, gemOutline, shared } from './cardtable.js';
import { softEnv } from '../../shared/pieceenv.js';

const SW = 0.5, SD = 0.47;          // the seat's width and depth
const SY = 0.44;                    // the seat frame's top
const BACK_TOP = 1.02;              // the back's top (the crest)

// ---------- the leather: black, a soft sheen, a fine pebbled grain ----------
function leatherMat() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x0c0b0c, roughness: 0.46, clearcoat: 0.55, clearcoatRoughness: 0.32,
    sheen: 0.4, sheenColor: new THREE.Color(0x3a2a2c), sheenRoughness: 0.5, envMapIntensity: 0.8 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vLp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLp = position;');
    sh.fragmentShader = 'varying vec3 vLp;\n float lh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\n'
      + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec3 q = vLp * 900.0; float g = lh(floor(q)); roughnessFactor = clamp(roughnessFactor + (g - 0.5) * 0.18, 0.2, 0.9); }`);
  };
  m.customProgramCacheKey = () => 'cardLeather';
  return m;
}

// ---------- a tufted cushion: a soft block, its top puffed up between buttons sunk in a diamond pattern;
//            lies flat, w across (x), d deep (z), t thick, from y = 0 up ----------
function tufted(w, d, t, cols, rows) {
  const g = new THREE.BoxGeometry(w, t, d, 64, 6, 64), p = g.attributes.position;
  const buttons = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols + (r % 2 ? 0 : 1); c++) {   // (a diamond pattern: every other row is shifted half a step)
    const u = (c + (r % 2 ? 0.5 : 0)) / cols, v = (r + 0.5) / rows;
    buttons.push([(u - 0.5) * w * 0.84, (v - 0.5) * d * 0.84]);
  }
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ex = 1 - Math.abs(x) / (w / 2), ez = 1 - Math.abs(z) / (d / 2), e = Math.min(ex, ez);   // (0 at the edge)
    const k = (y + t / 2) / t;                                   // (0 at the bottom, 1 on top)
    const round = Math.min(1, e * 9);                            // the edges rolled round
    const puff = Math.sqrt(Math.max(round, 0));
    let dip = 0;
    for (const [bx, bz] of buttons) { const dd = ((x - bx) ** 2 + (z - bz) ** 2) / 0.0011; dip = Math.max(dip, Math.exp(-dd)); }
    y = -t / 2 + t * k * (0.55 + 0.45 * puff) * (1 - 0.42 * dip * k * puff);
    const pull = 1 - (1 - puff) * 0.12 * k;                      // (the sides lean in a little at the top)
    p.setXYZ(i, x * (Math.abs(x) > w / 2 - 0.02 ? pull : 1), y + t / 2, z * (Math.abs(z) > d / 2 - 0.02 ? pull : 1));
  }
  g.computeVertexNormals();
  return { geo: g, buttons, top: t };
}

const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);

export function makeCardChair() {
  const group = new THREE.Group();
  const woodUp = woodMat(2), woodAlong = woodMat(0), leather = leatherMat(), ruby = rubyMat(0.9);
  const materials = [woodUp, woodAlong, leather, ruby];
  const add = (g, m, parent = group) => { const o = new THREE.Mesh(g, m); parent.add(o); return o; };

  // ---------- the front legs: turned, with a bead and a little ball foot ----------
  const leg = lathe([[0, 0], [0.024, 0], [0.03, 0.02], [0.022, 0.05], [0.018, 0.16], [0.024, 0.26], [0.028, 0.3], [0.018, 0.33],
    [0.026, 0.36], [0.026, SY - 0.09], [0, SY - 0.09]]);
  for (const x of [-1, 1]) { const o = add(leg, woodUp); o.position.set(x * (SW / 2 - 0.035), 0, SD / 2 - 0.04); }

  // ---------- the back legs, running up into the back posts (raked back, round) ----------
  for (const x of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([[0, 0, -SD / 2 - 0.02], [0, 0.2, -SD / 2 + 0.03], [0, SY - 0.05, -SD / 2 + 0.04],
      [0, 0.72, -SD / 2 + 0.0], [0, BACK_TOP - 0.06, -SD / 2 - 0.06]].map(a => new THREE.Vector3(...a)));
    const o = add(new THREE.TubeGeometry(c, 48, 0.022, 14, false), woodUp); o.position.x = x * (SW / 2 - 0.035);
    const cap = add(new THREE.SphereGeometry(0.03, 16, 12), woodUp); cap.position.set(x * (SW / 2 - 0.035), BACK_TOP - 0.05, -SD / 2 - 0.065);
    const foot = add(new THREE.SphereGeometry(0.024, 14, 10), woodUp); foot.position.set(x * (SW / 2 - 0.035), 0.01, -SD / 2 - 0.02); foot.scale.y = 0.6;
  }

  // ---------- the seat frame: a rail all round with a shallow arch cut in the front, a little bead along its top ----------
  const RH = 0.09, RT = 0.03;
  const front = new THREE.Shape(); front.moveTo(-SW / 2, 0); front.lineTo(SW / 2, 0); front.lineTo(SW / 2, -RH);
  front.lineTo(SW / 2 - 0.06, -RH); front.quadraticCurveTo(0, -RH + 0.06, -SW / 2 + 0.06, -RH); front.lineTo(-SW / 2, -RH); front.closePath();
  const rail = s => new THREE.ExtrudeGeometry(s, { depth: RT, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 24 });
  { const o = add(rail(front), woodAlong); o.position.set(0, SY, SD / 2 - RT); }
  { const o = add(rail(front), woodAlong); o.position.set(0, SY, -SD / 2 + 0.02); }
  const side = new THREE.Shape(); side.moveTo(-SD / 2 + 0.02, 0); side.lineTo(SD / 2, 0); side.lineTo(SD / 2, -RH); side.lineTo(-SD / 2 + 0.02, -RH); side.closePath();
  for (const x of [-1, 1]) { const o = add(rail(side), woodAlong); o.rotation.y = Math.PI / 2; o.position.set(x > 0 ? SW / 2 - RT : -SW / 2, SY, 0); }
  const bead = new THREE.CylinderGeometry(0.007, 0.007, SW, 8); bead.rotateZ(Math.PI / 2);
  { const o = add(bead, woodUp); o.position.set(0, SY + 0.004, SD / 2 + 0.003); }

  // ---------- the seat: a tufted black leather cushion on the frame ----------
  const seat = tufted(SW - 0.01, SD - 0.01, 0.075, 3, 3);
  { const o = add(seat.geo, leather); o.position.set(0, SY, 0); }
  const button = new THREE.SphereGeometry(0.009, 12, 8);
  for (const [bx, bz] of seat.buttons) { const b = add(button, leather); b.position.set(bx, SY + 0.075 * 0.55 + 0.012, bz); b.scale.y = 0.6; }

  // ---------- the back: a wooden frame (a plain arched crest rail on top, a lower rail), the tufted leather panel in it,
  //            and the ruby in its plain rim at the crest's middle ----------
  const back = new THREE.Group(); back.position.set(0, SY + 0.1, -SD / 2 - 0.0); back.rotation.x = -0.1; group.add(back);
  const BW = SW - 0.07, BH = BACK_TOP - SY - 0.24;          // the panel
  const cushion = tufted(BW, BH, 0.06, 3, 3);
  { const o = add(cushion.geo, leather, back); o.rotation.x = Math.PI / 2; o.position.set(0, BH / 2 + 0.02, 0.005); }   // (its puffed face toward +z)
  for (const [bx, bz] of cushion.buttons) { const b = add(button, leather, back); b.position.set(bx, BH / 2 + 0.02 - bz, 0.005 + 0.06 * 0.55 + 0.01); b.scale.z = 0.6; }
  const crest = new THREE.Shape();                           // (an arch, highest in the middle where the ruby sits)
  crest.moveTo(-SW / 2 + 0.02, 0); crest.lineTo(SW / 2 - 0.02, 0); crest.lineTo(SW / 2 - 0.02, 0.05);
  crest.bezierCurveTo(SW / 4, 0.06, 0.09, 0.07, 0.06, 0.12); crest.bezierCurveTo(0.035, 0.155, -0.035, 0.155, -0.06, 0.12);
  crest.bezierCurveTo(-0.09, 0.07, -SW / 4, 0.06, -SW / 2 + 0.02, 0.05); crest.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crest, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 3, curveSegments: 32 });
  { const o = add(crestGeo, woodAlong, back); o.position.set(0, BH + 0.02, -0.025); }
  const lower = new THREE.BoxGeometry(SW - 0.05, 0.035, 0.03);
  { const o = add(lower, woodAlong, back); o.position.set(0, 0, -0.005); }
  // the ruby: a faceted marquise standing up, its point toward the sky, in a plain raised rim
  const GL = 0.11, GW = 0.05, GY = BH + 0.02 + 0.085;
  const rim = gemOutline(GL, GW, 0.009); rim.holes.push(gemOutline(GL, GW, -0.001));
  const rimGeo = new THREE.ExtrudeGeometry(rim, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 32 });
  { const o = add(rimGeo, woodUp, back); o.rotation.z = Math.PI / 2; o.position.set(0, GY, 0.012); }
  { const o = add(gemGeo(true, 20), ruby, back); o.scale.set(GL / 2, 0.022, GW / 2); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));   // (long way up, its facets facing out)
    o.position.set(0, GY, 0.018); }

  // ---------- kept alive ----------
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false; group.add(ticker);
  const clock = new THREE.Clock();
  let envSet = false;
  ticker.onBeforeRender = renderer => {
    shared.uTime.value = clock.getElapsedTime();
    if (!envSet) { envSet = true; const e = softEnv(renderer); for (const m of materials) { m.envMap = e; m.needsUpdate = true; } }
  };
  group.traverse(o => { o.userData.cardChair = true; });
  return { group, materials, SEAT_Y: SY + 0.075 };
}

export function build() { return makeCardChair().group; }
// >>>>> END OF FILE: Haven/rooms/gallery/cardchair.js <<<<<
