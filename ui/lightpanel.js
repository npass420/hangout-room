// =====================================================================================================================
// >>>>> START OF FILE: Haven/ui/lightpanel.js <<<<<
// The light panel: Haven's color switch for a room's lights. A black glass plate in a thin polished gold frame, with
// one glowing color orb set into it in a gold bezel. Click it and the room's lights step to the next color.
// Why black glass (Nate, Dec 4): the old gold plate took on the room's light (gold under pink neon read orange), and
// the old orb was pushed past full brightness, so bright colors drifted toward orange and white. The glass stays
// black in any light, and the orb is lit from inside at a strength that keeps its color true: pink looks pink.
//   lightPanel(color)   the panel against a wall: its back on z = 0, facing +z, centered.
//                       .userData.setColor(hex)   the orb's color
//                       .userData.solid           the parts a click can land on (tag them for your room)
//   build()             the Workshop's look at it (3x close-up)
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const W = 0.15, H = 0.21;   // the panel's size (meters)
const ORB_R = 0.034;        // the orb's radius

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    // polished gold with a warm shine of its own, so the frame reads gold even in a dark room
    gold: new THREE.MeshStandardMaterial({ color: 0xf0c25a, metalness: 0.9, roughness: 0.2, emissive: 0x5a3a0c, emissiveIntensity: 0.5 }),
    // black glass: deep black, a clear glossy coat on top that catches the room's light as a soft reflection
    glass: new THREE.MeshPhysicalMaterial({ color: 0x030304, roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03,
      envMapIntensity: 0.45 })
  };
  return mats;
}

// the soft glow round the orb: a smooth fall-off, never a hard edge
let haloTex = null;
function haloPicture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), img = x.createImageData(128, 128), d = img.data;
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const r = Math.hypot(i - 63.5, j - 63.5) / 64, k = r >= 1 ? 0 : Math.exp(-r * r * 5) * (1 - r * r), p = (j * 128 + i) * 4;
    d[p] = d[p + 1] = d[p + 2] = 255; d[p + 3] = 255 * k;
  }
  x.putImageData(img, 0, 0);
  haloTex = new THREE.CanvasTexture(c); haloTex.colorSpace = THREE.SRGBColorSpace;
  return haloTex;
}

// The orb: a glass dome lit from inside. Deeper color at its edge, its full color through the middle, a heart that's
// a little paler (the color mixed toward white, never toward another color), and a small glint. Its brightest parts
// are kept where the color holds its hue, and the bloom gives it the glow.
function colorOrb(color) {
  const col = new THREE.Color(color);
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: col.clone() } },
    toneMapped: false,
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        float f = clamp(dot(n, v), 0.0, 1.0);
        vec3 c = mix(color * 0.3, color * 0.95, pow(f, 1.2));               // (deep at the edge, its full color in the middle)
        c = mix(c, mix(color, vec3(1.0), 0.4), pow(f, 6.0) * 0.6);         // (a paler heart: the same color, toward white)
        vec3 h = normalize(normalize(vec3(-0.45, 0.6, 0.65)) + v);
        c += vec3(1.0) * pow(max(dot(n, h), 0.0), 90.0) * 0.8;              // (the glint)
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(ORB_R, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  dome.rotation.x = Math.PI / 2; dome.scale.set(1, 0.7, 1);   // (the cap turned to face out, a rounded dome)
  // its glow: lying flat on the glass round the orb, fading out, so it stays centered from every angle (a glow floating
  // in front of it slid off to one side when seen from an angle; no real light either: it washed the wall)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(ORB_R * 3.8, ORB_R * 3.8), new THREE.MeshBasicMaterial({ map: haloPicture(),
    color: col.clone(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  halo.userData.glow = true;
  return { dome, halo, setColor: hex => { col.set(hex); mat.uniforms.color.value.copy(col); halo.material.color.copy(col); } };
}

export function lightPanel(color = 0xffffff) {
  const { gold, glass } = materials();
  const g = new THREE.Group();
  // the gold frame: a slightly bigger gold plate behind the glass, its edge showing all the way round
  const frame = new THREE.Mesh(new RoundedBoxGeometry(W + 0.014, H + 0.014, 0.016, 3, 0.006), gold);
  frame.position.z = 0.008;
  // the black glass face
  const face = new THREE.Mesh(new RoundedBoxGeometry(W, H, 0.02, 3, 0.005), glass);
  face.position.z = 0.012;
  // the orb in its gold bezel, set in the glass
  const orb = colorOrb(color);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(ORB_R * 1.1, ORB_R * 0.14, 14, 48), gold);
  bezel.position.z = 0.022;
  orb.dome.position.z = 0.022;
  orb.halo.position.z = 0.0224;   // (on the glass's face)
  g.add(frame, face, bezel, orb.dome, orb.halo);
  g.userData.setColor = orb.setColor;
  g.userData.solid = [frame, face, bezel, orb.dome];
  return g;
}

export function build() { const g = lightPanel(0xff4fd8); g.scale.setScalar(3); g.position.y = 0.5; return g; }
// >>>>> END OF FILE: Haven/ui/lightpanel.js <<<<<
