// =====================================================================================================================
// >>>>> START OF FILE: Haven/ui/swapbutton.js <<<<<
// The billiard button: a gold plate on the wall with a glowing gold glass dome set into it, in a gold ring. In the
// Doodle Gallery it's on the left wall near the back corner; in the billiard room it's in the middle of the back wall:
// press it and the room flashes white and comes back as the other one.
//   swapButton()   the button against a wall: its back on z = 0, facing +z, centered. Every solid part carries
//                  userData.poolSwap, so a click on any of it counts
//   goldPlate(w, h)            a gold wall plate that reads as gold even in a dark room (its back on z = 0)
//   glowOrb(color, r)          a shaded glowing dome: a bright highlight, a warm center fading to a deeper edge, a soft
//                              glow fading out round it and a little real light on the wall. .userData.setColor(hex)
//   SWAP_SPOT      where it hangs in a 12 m room: { x, y, z, ry } (x the left wall, a step in from the back corner)
//   build()        the Workshop's look at it (3x close-up)
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const SWAP_SPOT = { x: -6 + 0.015, y: 1.16, z: 6 - 0.45, ry: Math.PI / 2 };   // (mirrors the gallery's light switch on the right wall)
export const BUTTON_GOLD = 0xffc24a;

// gold with a warm shine of its own, so it isn't black where there's little to reflect
let plateMat = null, ringMat = null;
function golds() {
  if (!plateMat) {
    plateMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.75, roughness: 0.32, emissive: 0x4a300a, emissiveIntensity: 0.55 });
    ringMat = new THREE.MeshStandardMaterial({ color: 0xf0c25a, metalness: 0.85, roughness: 0.22, emissive: 0x5a3a0c, emissiveIntensity: 0.6 });
  }
  return { plateMat, ringMat };
}
export function goldPlate(w, h) {
  const { plateMat } = golds();
  const plate = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.02, 3, 0.006), plateMat);
  plate.position.z = 0.01;
  return plate;
}

// the soft glow round an orb: a smooth fall-off, never a hard edge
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

export function glowOrb(color = BUTTON_GOLD, r = 0.03) {
  const g = new THREE.Group();
  const col = new THREE.Color(color);
  // the dome: shaded by how much it faces you (bright warm middle, deeper toward the edge) with a highlight up and left
  const domeMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: col.clone() } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        float f = clamp(dot(n, v), 0.0, 1.0);
        vec3 c = mix(color * 0.28, color * 1.25, pow(f, 1.4));             // (deep at the edge, glowing in the middle)
        c += vec3(1.0, 0.94, 0.82) * pow(f, 7.0) * 0.45;                   // (a hot core)
        vec3 h = normalize(normalize(vec3(-0.45, 0.6, 0.65)) + v);
        c += vec3(1.0) * pow(max(dot(n, h), 0.0), 70.0) * 1.1;             // (the highlight)
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.rotation.x = Math.PI / 2; dome.scale.set(1, 0.6, 1);   // (the cap turned to face out, a low dome)
  const { ringMat } = golds();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.08, r * 0.16, 14, 48), ringMat);
  // the glow fading out round it: a soft round glow always facing you, out in front so the wall never cuts it
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloPicture(), color: col.clone(), transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(r * 4.2); halo.position.z = r * 2.3;
  halo.userData.glow = true;
  // a little real light, so the plate and the wall round it are lit softly
  const light = new THREE.PointLight(col.clone(), 0.35, 0.8, 2);
  light.position.z = r * 2.5;
  g.add(ring, dome, halo, light);
  g.userData.setColor = hex => {
    col.set(hex);
    domeMat.uniforms.color.value.copy(col); halo.material.color.copy(col); light.color.copy(col);
  };
  g.userData.solid = [ring, dome];
  return g;
}

export function swapButton() {
  const g = new THREE.Group();
  const plate = goldPlate(0.17, 0.23);
  const orb = glowOrb(BUTTON_GOLD, 0.038);
  orb.position.z = 0.02;
  g.add(plate, orb);
  for (const m of [plate, ...orb.userData.solid]) m.userData.poolSwap = true;
  return g;
}

export function build() { const g = swapButton(); g.scale.setScalar(3); g.position.y = 0.5; return g; }
// >>>>> END OF FILE: Haven/ui/swapbutton.js <<<<<
