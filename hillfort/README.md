# Hillfort Clans

A village-building and conquest strategy game for the browser. No dependencies, no build step: open `index.html`.

- Upgrade 14 buildings: Great Hall, Woodcutters, Clay Pit, Iron Mine, Farm, Storehouse, Hiding Pit, Barracks, Palisade, Forge, Market, Stable, Siege Workshop and Elder Council.
- Train 11 units: Pikeman, Shieldbearer, Raider, Bowman, Outrider, Horseman, Horse Archer, Lancer, Ram, Trebuchet and Chieftain.
- Raid abandoned villages for loot, scout before you strike, and use Chieftains to lower a village's loyalty until it joins you.
- 3 to 8 computer clans build, raid and conquer on their own, and attack you once your days of peace run out.
- Win by holding half of all villages or wiping out every rival clan.
- Game speed from 1× to 300×; the game saves itself in the browser.

`engine.js` holds the rules and works without a page; `node hillfort/test.js` runs the world for a few game weeks and checks it stays sound.

## Android app

`android-hillfort/` wraps the game in a full-screen WebView; saves stay on the phone. The game files are copied from `hillfort/` at build time.

```
cd android-hillfort
# needs a JDK 17+ and the Android SDK (platform 34, build-tools 34); set ANDROID_HOME or android-hillfort/local.properties
./gradlew assembleDebug            # → app/build/outputs/apk/debug/app-debug.apk
```

For a release build, create `android-hillfort/release.keystore` (alias `hillfort`) and set `HILLFORT_STORE_PASSWORD` and `HILLFORT_KEY_PASSWORD` before running `./gradlew assembleRelease`.
