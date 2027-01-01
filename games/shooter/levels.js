// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/levels.js <<<<<
// Star Shooter's boards (Nate, Dec 14: one board for now, about 3½ minutes and then the boss, with events; only the
// small fighter (dart) on board 1; everything that comes stays until it's dead or has drifted past).
//   Board 1, Amethyst Nebula:
//     0:00   asteroids drifting in from ahead, a fighter or two now and then
//     0:40   level up: double shot
//     1:02   the asteroid wall: the trip slows right down and a short wall of rocks of every size rolls in; shoot
//            your way through it
//     1:24   asteroids again, and more fighters
//     1:28   level up: speed +1
//     2:20   level up: missiles ×2
//     2:30   the fighter fleet: a big formation of fighters that breaks off to attack in pairs and threes
//     3:30   the boss: a meteor shower of big rocks for a minute
//     then   the board is clear once everything is dead or gone
//   STAGES    [{ name, look, len, levels, events }]
//     look    the backdrop's colors (nebula, stars), the enemy bullets' colors, the planets passing far below ({ r,
//             colors a b rim, ring, x, y, at: when in the board it comes up, span: how long it takes to pass })
//     len     about how long the board runs (seconds): the journey bar and the scenery's progress
//     levels  [seconds, ...] when your level ups come (shooter.js says what each one gives)
//     events  [{ t, ... }] sorted by time:
//       banner:   [big, small]                    a title across the screen
//       rocks:    { gap: [min, max], mix: [big, medium, small] } or null
//                                                 asteroids drift in from ahead every gap seconds, sized by the mix
//                                                 (null stops them)
//       fighters: n                               n fighters fly in from ahead and stay to fight
//       wall:     { dur }                         the asteroid wall (the trip slows for dur seconds)
//       fleet:    { n }                           the fighter fleet
//       shower:   { dur }                         the boss: big rocks rain in for dur seconds
// =====================================================================================================================

// (Nate, Dec 13: planets kept far off to the sides so they're never under the fight)
const far = (x, y) => [Math.sign(x) * (95 + Math.abs(x)), y - 40];   // (pushes a planet well out to the side and down)
const planet = (o) => { const [x, y] = far(o.x, o.y); return { ...o, x, y }; };

export const STAGES = [
  {
    name: 'AMETHYST NEBULA', len: 280,
    look: { neb1: [0.42, 0.12, 0.7], neb2: [0.75, 0.15, 0.55], star: [0.85, 0.75, 1.0], bullet: [[1.0, 0.3, 0.85], [0.7, 0.4, 1.0], [1.0, 0.28, 0.45]], rocks: true,
      planets: [planet({ r: 14, a: [0.22, 0.07, 0.38], b: [0.62, 0.26, 0.78], rim: [0.8, 0.45, 1.0], ring: true, x: 30, y: -42, at: 0.05, span: 0.8 })] },
    levels: [40, 88, 140],
    events: [
      { t: 0, banner: ['STAGE 1', 'AMETHYST NEBULA'] },
      // the first stretch: mostly asteroids, a fighter now and then
      { t: 2, rocks: { gap: [1.6, 2.6], mix: [0.45, 0.4, 0.15] } },
      { t: 12, fighters: 1 }, { t: 24, fighters: 2 }, { t: 38, fighters: 2 }, { t: 50, fighters: 1 },
      // the asteroid wall
      { t: 56, rocks: null },
      { t: 62, wall: { dur: 18 } },
      // asteroids and more fighters
      { t: 84, rocks: { gap: [2.0, 3.2], mix: [0.35, 0.4, 0.25] } },
      { t: 86, fighters: 2 }, { t: 96, fighters: 3 }, { t: 106, fighters: 2 }, { t: 116, fighters: 3 }, { t: 127, fighters: 3 }, { t: 137, fighters: 2 },
      // the fighter fleet
      { t: 148, rocks: { gap: [3.5, 5.0], mix: [0.3, 0.4, 0.3] } },
      { t: 150, banner: ['FIGHTER FLEET', ''] },
      { t: 151, fleet: { n: 16 } },
      // the boss: the meteor shower
      { t: 205, rocks: null },
      { t: 210, shower: { dur: 60 } }
    ]
  }
];
// >>>>> END OF FILE: Haven/games/shooter/levels.js <<<<<
