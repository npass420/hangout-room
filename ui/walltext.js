// =====================================================================================================================
// >>>>> START OF FILE: Haven/ui/walltext.js <<<<<
// Words written on a surface: engraved gold letters (a dark cut under each letter, a polished gold face, a bright top
// edge) lying flat on a wall, a pedestal or a plate, with a soft gold glow over them that rises when you point at what
// they name. Haven's one way of naming things: nothing floats in the air, so nothing clips into a wall from an angle.
//   wallText(text, { height, maxWidth, glow })
//     height    how tall the line is (meters; the capitals are about half of it). Default 0.16
//     maxWidth  the widest it may be: a long name is drawn smaller to fit
//     glow      the glow's color (CSS). Default warm gold
//   gives back a group lying on z = 0 (facing +z, centered); put it a hair out from the surface (0.002 to 0.004).
//   .userData.setGlow(k)   0 .. 1: how bright the glow is (0 is still readable gold)
//   .userData.width        how wide it came out
// =====================================================================================================================
import * as THREE from 'three';

const FONT = '600 96px Georgia', CH = 160;

function letters(text, draw) {
  const m = document.createElement('canvas').getContext('2d');
  m.font = FONT;
  const c = document.createElement('canvas');
  c.width = Math.ceil(m.measureText(text).width) + 96; c.height = CH;
  const g = c.getContext('2d');
  g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  draw(g, c.width / 2, CH / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { t, w: c.width };
}

export function wallText(text, { height = 0.16, maxWidth = Infinity, glow = '#ffbf4a' } = {}) {
  // the gold letters: the cut, the face, the bright edge
  const face = letters(text, (g, x, y) => {
    g.fillStyle = 'rgba(0,0,0,0.8)'; g.fillText(text, x + 2, y + 4);              // (the cut, down and right)
    const grd = g.createLinearGradient(0, y - 46, 0, y + 46);
    grd.addColorStop(0, '#fff3c8'); grd.addColorStop(0.32, '#f2c75e'); grd.addColorStop(0.58, '#a8762a');
    grd.addColorStop(0.78, '#e9bb54'); grd.addColorStop(1, '#7c5418');
    g.fillStyle = grd; g.fillText(text, x, y);
    g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,244,214,0.55)'; g.strokeText(text, x - 0.6, y - 1.2);   // (the polished edge)
  });
  // the glow: the same letters blurred wide in the glow color
  const halo = letters(text, (g, x, y) => {
    g.shadowColor = glow; g.shadowBlur = 34; g.fillStyle = glow;
    g.fillText(text, x, y); g.fillText(text, x, y);
    g.shadowBlur = 10; g.fillStyle = '#fff4dc'; g.fillText(text, x, y);
  });
  let h = height, w = h * face.w / CH;
  if (w > maxWidth) { h *= maxWidth / w; w = maxWidth; }
  const goldMat = new THREE.MeshStandardMaterial({ map: face.t, transparent: true, metalness: 0.35, roughness: 0.35,
    emissive: 0xffffff, emissiveMap: face.t, emissiveIntensity: 0.32, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const glowMat = new THREE.MeshBasicMaterial({ map: halo.t, transparent: true, opacity: 0.12, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const group = new THREE.Group();
  const gold = new THREE.Mesh(new THREE.PlaneGeometry(w, h), goldMat);
  const lit = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowMat);
  lit.position.z = 0.0015;
  lit.userData.glow = true;
  group.add(gold, lit);
  group.userData.width = w;
  group.userData.setGlow = k => {
    k = Math.max(0, Math.min(1, k));
    glowMat.opacity = 0.12 + 0.88 * k;
    goldMat.emissiveIntensity = 0.32 + 0.4 * k;
  };
  return group;
}
// >>>>> END OF FILE: Haven/ui/walltext.js <<<<<
