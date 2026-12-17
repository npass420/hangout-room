# Mansion — pickup note

**What it is:** a Big Walk–style puzzle mansion on the Haven site (Studio on Nate's PC). Its green portal is on the
Gallery's portal wall, bottom row, left end (`?room=mansion`). Firebase rules have a `mansion/presence` block.

## The rebuild (Nate, Dec 13): replaces the old 3-floor themed maze
- One floor only. No stairs, no second floor.
- Big rooms (built at 18 m, ceilings 10 m: Nate wanted bigger and no low ceilings or giant chandeliers). White marble
  everywhere for now (themes come later). Layout: wide entry hall across the front middle two, a room each side, two
  rows of 4 behind.
- A door in every wall. The maze comes from what the doors do (lock, shift, turn), not from missing doors.
- Built for 2 to 4 players, adapting to however many are there.
- Everything generated and randomized where it can be (puzzles, layouts, answers), without getting lazy or stupid.
- **M opens an active map** (live while you play): built, gold on black glass.
- A lot of the puzzles will come from making the rooms: build the moving parts first, then find the fun.

## Build order
1. **Base (built Dec 13):** one floor of 18 m white marble rooms, doors in every wall, walking, running, jumping, people, chat. M map.
2. **Room kit:** doors that open, lock and shift; walls that rise out of the floor; turning floors; pressure plates;
   levers; mirrors and light; a private picture only one person sees; a private sound only one person hears
   (placed in the room, so it has a direction).
3. **Make rooms:** combine kit pieces, try them with friends, keep what's fun. The Orb first.
4. **Generator:** shuffles the good rooms, their layouts and answers into a new house each run.

## The Orb (first puzzle, fully thought out)
- Everyone in one room together, no splitting.
- The orb holder privately sees a generated shape that has no name (odd shapes, made-up glyphs, patterns, color
  mixes), so it has to be described, not named.
- Every other player privately sees a different picture; exactly one of them has the match. That person takes the orb
  and sees the next picture. And so on.
- With 2 players each person sees a few pictures, so the match isn't automatic. Generated look-alikes (one curve
  flipped, a dot moved, a color shifted) make careful describing matter.
- Still open: when the room ends, what a wrong claim does.

## Starting list of puzzle ideas (not fixed; cut or swap freely)
1. The Orb (above)
2. Pressure plates: a door stays open only while every plate is held; one exit, so people rotate
3. Light beam: route a beam to a crystal by mirrors; each player turns only their own color of mirror
4. Turning room: one player on a balcony sees the plan, the others turn floor sections until a path lines up
5. Split song: tones and lights play, each player catches only part, rebuild the order together
6. Lens: one player's lens shows hidden wall glyphs; the others press floor tiles from their directions
7. Dark walk: one crosses a black floor with gaps while the others call directions from above; roles rotate
8. Balance: each object's weight shown to only one player; pool it to level the scale
9. Together levers: pulled at the same moment, or in an order where each knows only their own step
10. Shard code: each player privately sees one piece of a glyph; describe it whole and set it on the door's dial
11. Private sound (Nate's idea): one player hears a sound the others can't. Ways it could lead: steer someone to
    the hidden spot ("warmer, colder"); lead the group across a dark room by voice; hum a heard tune for the others
    to play on pads; two players hear sounds from different directions and the answer is where they cross.
    Needs headphones or decent speakers.

Ways to split people up and limit talking (rooms can mix these): walls rising, floors dropping, sections turning,
doors slamming, fog or dark; glass, solid, one-way glass, signs only, relay.

## Built (Dec 13, ~5 am): the base. Saved in Studio, tested headless only, not uploaded
- Files (rooms/mansion): `layout.js` (the plan: 4 x 3 grid of 18 m squares, entry hall across the front middle two,
  a side room each side, two rows of 4 behind; 11 rooms, 16 doors), `house.js` (builds it), `map.js` (the M map),
  `mansion.js` (walking, running, jumping, people, chat, portal home). Textures in `rooms/mansion/textures`.
- Sizes (Claude's picks, Nate judges in Studio): rooms 18 m, ceilings 10 m, doors 2.4 x 4.2 m double doors.
  House 72 m wide, 54 m deep.
- Look: floor 3 m tiles of the white and gold marble, walls 3 m panels of the grey vein marble, each tile turned and
  flipped its own way with thin dark seams; black and gold marble baseboards, door casings and a cove ledge 1 m under
  the ceiling with a hidden warm strip glowing up the wall and onto the ceiling's edge (no chandeliers, Nate). Plain
  white ceiling. Light: a soft fill plus 6 lights (3 on phones) following you near the ceiling.
- Doors: wood leaves with gold handles in every wall between two rooms, swing open as anyone walks up (every door has
  `locked`, false for now: locked doors will show red on the map).
- Portal home: the gold portal, twice the usual size (HOME_S 3), middle of the entry hall's front wall; you arrive
  3.2 m in front of it facing into the house.
- Map (M, or right-click closes): gold lines on black glass, rooms, doorways, the portal ring, everyone's dot, you as a
  gold arrow; front of the house at the bottom.
- Next: Nate walks it in Studio and says bigger/smaller/brighter etc. Then the room kit (doors that lock/shift, walls
  that rise, plates, levers, private picture/sound) and the Orb puzzle first.

## The Star Room (rebuilt Dec 14, ~1 am): saved in Studio, tested headless (chain solved, sweep works), not uploaded
- `starroom.js`, the side room left of the entry hall. Nate's picks after the first version: walls in space properly,
  a nicer and more consistent look (option C: constellation orbs), sparkle trails between found ones, and the
  ending draws the five into one constellation (option A's ending).
- **Space walls:** the room's own surfaces (its side of every wall, trim, cove, floor, ceiling, and its doors' leaves)
  are a "skin" in `house.js` (`buildHouse({ skin })`), drawn only inside a reveal circle (`house.reveal`). While
  it's space the circle is off and 6 sky planes sit 2 cm in front of the real surfaces with a shader that draws
  space by view direction (no corners, nothing pokes through, stars underfoot). Doorways show as glowing gold door
  outlines; from the entry hall the doorway looks into space.
- **Hanging:** 40 dark glass orbs (radius 0.26) each holding its own generated constellation (5 to 7 stars, one
  bigger), always turned upright to face you; the rest are gold cutouts from one family (5, 6, 8-point stars, a
  sparkle, crescents, a sun, a ringed planet, a comet). Middles 1.75 to 2.9 m, 1.1 m grid, 1.4 m off the walls,
  everything sways and gets pushed as you brush past. Layout seed 4242.
- **The chain:** a big copy of the target constellation hangs in a gold ring over the middle of the room (6.6 m up).
  Find the orb that holds it, zap it (E at the gold dot, 7 m reach; tap on phone). Right: it turns gold and stays, a
  socket lights, a stream of sparkles drifts to it from the last found one, the next constellation draws into the
  sky. Wrong: its rim flickers red. Targets near the walls, 8 m+ apart.
- **Ending:** gold lines join the five in the room, the sky shows the five as one gold constellation (their spots
  seen from above), then at 3 s the marble sweeps back in from the last orb out to the walls behind a band of gold
  light (2.6 s). Lights come up at 3 s, back door (to Room 1) unlocks at 5.8 s.
- Zap: a thin bright bolt (white core, gold glow, a pulse running down it), a flash and sparks where it lands.
- Testing: top-row 1 resets (new chain, space back, door relocked). `target`/`where(i)` kept for the multiplayer
  version.
- Earlier this session: portal home door-sized, on the floor, no lamp; far-wall z-fighting fixed (seam backing
  12 mm back with a depth offset, camera near 0.1).

## Delete checklist (Dec 13, after Nate's happy with the new base)
- `Studio\rooms\mansion\plan.js`, `kit.js`, `props.js` (the old themed maze; nothing loads them any more).
  `house.js` was replaced in place.
- Lessons kept from the old build: surfaces at exactly the same height flicker (offset them); never stretch one
  picture over a big surface (tile it); Nate: no room names on the walls.
