// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/bowling/bowlset.js <<<<<
// The things you roll and knock down. Both are built here so the Workshop can load them on their own and the game and
// the room use the same pieces.
//   ball(skin)   a glow in the dark bowling ball: a near black glass shell over a swirl of light turning inside it,
//                with its own small light so it lights the boards as it goes past. Real size (8.5 in across).
//                The six swirls are painted here in code rather than wrapped off Nate's orb pictures: a photograph of
//                a ball has its highlight baked into it, and a baked highlight turning with the ball looks broken.
//                The colours and the swirl's character come from those pictures.
//   SKINS        the six: name, its two colours, how tight the swirl winds
//   pin()        a pin: white gloss with two lit bands at the neck and a lit ring at the base
// =====================================================================================================================
import * as THREE from 'three';
import { LANE } from './lane.js';

export const SKINS = [
  { key: 'nebula',  name: 'Nebula',   a: '#b05cff', b: '#3ad6ff', wind: 1.6, spark: '#ffd9ff' },
  { key: 'ember',   name: 'Ember',    a: '#ff4fa8', b: '#7a3cff', wind: 2.3, spark: '#ffd0e8' },
  { key: 'deep',    name: 'Deep',     a: '#2a6bff', b: '#00e5d0', wind: 1.2, spark: '#cfefff' },
  { key: 'vortex',  name: 'Vortex',   a: '#8a3cff', b: '#ff2fd0', wind: 3.1, spark: '#ffe0ff' },
  { key: 'comet',   name: 'Comet',    a: '#4affd0', b: '#2f6bff', wind: 0.9, spark: '#eaffff' },
  { key: 'ion',     name: 'Ion',      a: '#ff8a2f', b: '#ff2f6b', wind: 2.0, spark: '#ffe6c8' }
];

// ---------- The swirl, painted so it wraps all the way round with no seam and no pinch at the poles ----------
function swirlTexture({ a, b, wind, spark }) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#05040a';
  g.fillRect(0, 0, W, H);

  // the ribbons: each one runs right round the ball, leaning as it goes, so the whole thing reads as one turning swirl
  const ribbon = (y0, lean, colour, thick, alpha) => {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha;
    g.strokeStyle = colour;
    g.shadowColor = colour;
    g.shadowBlur = thick * 0.5;
    g.lineWidth = thick;
    g.lineCap = 'round';
    for (const shift of [-W, 0, W]) {   // (drawn three times across so it carries over the seam)
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        const x = shift + u * W;
        const y = y0 + Math.sin(u * Math.PI * 2 * wind + lean) * H * 0.17 + u * lean * 6;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
  };
  let seed = 9;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) {
    const colour = i % 2 ? b : a;
    ribbon(H * (0.2 + rnd() * 0.6), rnd() * Math.PI * 2, colour, 10 + rnd() * 24, 0.26 + rnd() * 0.22);
  }
  for (let i = 0; i < 2; i++) ribbon(H * (0.25 + rnd() * 0.5), rnd() * Math.PI * 2, '#ffffff', 1 + rnd() * 2, 0.18);   // (fine bright threads through them)

  // the dust: little lit specks sunk through the swirl, fewer at the poles so they don't bunch up there
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 650; i++) {
    const x = rnd() * W, y = rnd() * H;
    const lat = Math.sin(y / H * Math.PI);                 // (0 at the poles, 1 round the middle)
    if (rnd() > lat) continue;
    const r = rnd() * 1.8 + 0.3;
    g.fillStyle = rnd() < 0.25 ? spark : '#ffffff';
    g.globalAlpha = 0.15 + rnd() * 0.35;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const swirlCache = {};
export function swirlFor(skin) {
  const s = typeof skin === 'string' ? SKINS.find(k => k.key === skin) || SKINS[0] : skin;
  if (!swirlCache[s.key]) swirlCache[s.key] = swirlTexture(s);
  return swirlCache[s.key];
}

// ---------- The ball ----------
// skin: one of SKINS (or its key). glow: the colour of the light it throws (its own swirl's, unless you say otherwise).
export function ball(skin = 'nebula', glow = null) {
  const s = typeof skin === 'string' ? SKINS.find(k => k.key === skin) || SKINS[0] : skin;
  const g = new THREE.Group();
  const R = LANE.BALL_R;

  // One sphere, not a glass shell over a lit core: a transmissive shell swallows whatever is inside it, and it costs
  // a whole extra render of the scene every frame. The swirl glows off the surface itself, under a hard clear coat,
  // so the room still catches on it as it turns.
  const orb = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 36), new THREE.MeshPhysicalMaterial({
    color: 0x0a0814, roughness: 0.09, metalness: 0,
    emissive: 0xffffff, emissiveMap: swirlFor(s), emissiveIntensity: 0.8,
    clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2
  }));
  orb.castShadow = true;
  g.add(orb);

  // its own light, so it carries a pool of colour down the boards with it
  const lamp = new THREE.PointLight(new THREE.Color(glow || s.a), 0.45, 2.2, 2);
  g.add(lamp);

  g.userData.setSkin = next => {
    const n = typeof next === 'string' ? SKINS.find(k => k.key === next) || SKINS[0] : next;
    orb.material.emissiveMap = swirlFor(n);
    orb.material.needsUpdate = true;
    lamp.color.set(n.a);
  };
  g.userData.setGlow = colour => lamp.color.set(colour);
  g.userData.radius = R;
  return g;
}

// ---------- A pin ----------
// Nate's Kindroid pin: a white gloss shell lit from inside, two bright bands round the neck and a ring at the foot.
export function pin(band = '#8ad8ff', collar = '#ff6fd8') {
  const g = new THREE.Group();
  const H = LANE.PIN_H;
  // the profile, turned on its axis: foot, waist, belly, neck, head
  const pts = [
    [0.000, 0.000], [0.0255, 0.000], [0.0265, 0.012], [0.0300, 0.030],
    [0.0455, 0.075], [0.0570, 0.120], [0.0605, 0.165], [0.0580, 0.205],
    [0.0480, 0.245], [0.0335, 0.280], [0.0250, 0.300], [0.0235, 0.318],
    [0.0290, 0.345], [0.0330, 0.364], [0.0270, 0.378], [0.0000, 0.381]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshPhysicalMaterial({
    color: 0xe9eaf4, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05,
    emissive: new THREE.Color(0x6a7cc0), emissiveIntensity: 0.35, envMapIntensity: 1.1
  }));
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  const ring = (y, r, colour, h = 0.009) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(2.4), toneMapped: false, side: THREE.DoubleSide }));
    m.position.y = y;
    g.add(m);
    return m;
  };
  ring(0.300, 0.0252, band);
  ring(0.276, 0.0290, collar, 0.011);
  ring(0.252, 0.0330, band);
  ring(0.006, 0.0258, collar, 0.008);
  g.userData.height = H;
  return g;
}
// >>>>> END OF FILE: Haven/games/bowling/bowlset.js <<<<<
