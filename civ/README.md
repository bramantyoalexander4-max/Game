# Hexlands

An original turn-based civilization game that runs in the browser, on phones and desktops. No dependencies and no build step: open `civ/index.html`.

- **Hex map** generated fresh each game: oceans, coasts, grassland, plains, desert, tundra, snow, forests, hills and mountains, with 11 bonus resources and barbarian camps.
- **Cities** grow with food, build with production, and push their borders out with culture. Citizens work tiles automatically, with a focus you can set. Buy anything except wonders with gold.
- **Workers** build farms, mines, lumber mills and quarries, or can be automated.
- **35 technologies** from Agriculture to Space Flight across six eras, 19 units, 20 buildings and 9 one-per-world wonders. Pick a far technology and everything it needs is queued.
- **Navies:** Galleys (coast only), Frigates with 2-tile broadsides, Ironclads, Destroyers and Battleships. Ships are built in coastal cities, sail only on water and into your own cities, shell coasts and cities, and sink embarked troops. A Harbor makes new ships veterans. The AI builds and uses fleets too.
- **Combat** with strength, HP, terrain and fortify bonuses, ranged and siege units, spearmen against mounted units, veteran ranks, embarking after Sailing, city walls, city bombardment and city capture.
- **Up to 6 AI rivals** that expand, research, build wonders, garrison, declare war when they're stronger, march on cities and offer peace.
- **Victory** by holding every original capital, launching the Starship first, or the best score at turn 330.
- Saves itself to the browser at the end of every turn.

Controls: tap or click a unit, then tap where to go or what to attack. Drag to pan, pinch or scroll to zoom. Keys: Enter (end turn / next thing that needs you), N next unit, F fortify, Space skip, B found city, T technology, arrows pan, +/- zoom.

## Android app

`civ/android/` is a small native Android project that shows the game in a full-screen WebView, with saves kept on the phone, fonts bundled so it works offline, and the back button closing open panels. The game files are copied from `civ/` at build time.

```sh
cd civ/android
# needs a JDK 17+ and the Android SDK (platform 34, build-tools 34); set ANDROID_HOME or civ/android/local.properties
gradle assembleDebug        # or ./gradlew assembleDebug
# -> app/build/outputs/apk/debug/app-debug.apk
```

For a release build, create `civ/android/release.keystore` (alias `hexlands`) and set `HEXLANDS_STORE_PASSWORD` and `HEXLANDS_KEY_PASSWORD` before running `assembleRelease`. Keystores are git-ignored.

## Files

- `js/data.js`: terrain, resources, units, buildings, wonders, techs and civilizations.
- `js/engine.js`: game state, map generation, rules and AI. No DOM, so it runs in Node.
- `js/ui.js`: canvas map rendering, input and panels.
- `fonts/`: Cinzel and Alegreya Sans (SIL Open Font License).
- `tests/sim.test.js`: lets the AI play every civ, yours included, and checks invariants each turn and a save round trip. Run `node civ/tests/sim.test.js [seed] [turns] [small|medium|large]`.
