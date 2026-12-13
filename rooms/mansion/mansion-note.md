# Mansion — pickup note

**What it is:** a Big Walk–style maze mansion on the Haven site. Its green portal is on the Gallery's portal wall, bottom row, left end (`?room=mansion`). Firebase rules have a `mansion/presence` block.

**Next (Dec 13):** Nate is starting a new chat to rebuild the mansion a bit differently. Ask him what he wants changed before building.

**What's built (floor 1 base frame, Dec 12–13):**
- A symmetrical house on a 7 × 5 grid of 6 m rooms. The Grand Foyer is front center (columns hold up a coffered ceiling, checkered marble, red damask). The Stair Hall is back center.
- The 26 themed rooms form a maze. Only one way leads through, and the path from the foyer to the stairs passes 25 rooms. The maze comes from a fixed seed, so it's the same for everyone.
- Stairs are hidden until you first walk into the Stair Hall, then they rise. Top-row 1 shows or hides them for testing. Floor 2's doors are locked because floor 2 isn't built.
- Walk with WASD, run with Shift, jump with Space. Doors swing open as anyone walks up.
- Furniture is built in code: bookcases, fireplaces, sofas, dining sets, card tables, desks, pianos, grandfather clocks (real time, swinging pendulum), statues, plants, topiary, globes, pews.

**Nate's calls so far:**
- No room names on the walls. They're switched off with `NAMES_ON_WALLS` in `house.js`.
- The paintings are six code-drawn stand-ins (all hills and a moon) and repeat too much. Real paintings from Kindroid were offered; Nate hasn't answered yet.

**Fixed along the way (so they don't come back):**
- Surfaces sitting at exactly the same height flicker. Step bodies, landings and planter soil now sit under or over their caps.
- Furniture wood (`furnMat`) is different from the wall paneling (`woodMat`).
- Only wood, marble and brass get a random grain offset per part. Pictures (dials, paintings, the moon dial, the globe) never do.
- Paintings show their picture exactly once.
- The red damask (`evenPic`) has its lighting evened out and is mirror-tiled, so it has no seams.

**Files (rooms/mansion):**
- `plan.js`: the floor plan, themes and maze
- `kit.js`: materials and drawn pictures
- `props.js`: furniture
- `house.js`: walls, doors, stairs and lights
- `mansion.js`: the room (walking, people, chat)

**Ideas Nate has floated (not decided):**
- Puzzles in the rooms that split people up so they work together like Big Walk
- Floors 2 and 3
- Maybe ruins or landscapes outside that change when you bring something out of the mansion
