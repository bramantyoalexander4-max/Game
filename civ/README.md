# Hexlands

An original turn-based civilization game that runs in the browser, on phones and desktops. No dependencies and no build step: open `civ/index.html`.

- **Hex map** generated fresh each game: oceans, coasts, grassland, plains, desert, tundra, snow, forests, hills and mountains, with 11 bonus resources and barbarian camps.
- **Cities** grow with food, build with production, and push their borders out with culture. Citizens work tiles automatically, with a focus you can set. Buy anything except wonders with gold.
- **Workers** build farms, mines, lumber mills and quarries, or can be automated.
- **35 technologies** from Agriculture to Space Flight across six eras, 19 units, 20 buildings and 9 one-per-world wonders. Pick a far technology and everything it needs is queued.
- **Combat** with strength, HP, terrain and fortify bonuses, ranged and siege units, spearmen against mounted units, veteran ranks, embarking after Sailing, city walls, city bombardment and city capture.
- **Up to 6 AI rivals** that expand, research, build wonders, garrison, declare war when they're stronger, march on cities and offer peace.
- **Victory** by holding every original capital, launching the Starship first, or the best score at turn 330.
- Saves itself to the browser at the end of every turn.

Controls: tap or click a unit, then tap where to go or what to attack. Drag to pan, pinch or scroll to zoom. Keys: Enter (end turn / next thing that needs you), N next unit, F fortify, Space skip, B found city, T technology, arrows pan, +/- zoom.

## Files

- `js/data.js`: terrain, resources, units, buildings, wonders, techs and civilizations.
- `js/engine.js`: game state, map generation, rules and AI. No DOM, so it runs in Node.
- `js/ui.js`: canvas map rendering, input and panels.
- `tests/sim.test.js`: lets the AI play every civ, yours included, and checks invariants each turn and a save round trip. Run `node civ/tests/sim.test.js [seed] [turns] [small|medium|large]`.
