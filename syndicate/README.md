# Nightshift Syndicate

A turn-based crime game that runs in the browser. Like Touchline Manager, it has no dependencies and no build step. Open `syndicate/index.html` to play. Your game saves automatically in the browser.

You start in Port Ardent with one rookie, $1,500 and a $3,000 debt to the moneylender Mother Kestrel. Build a crew, steal cars and pull heists in five cities, and keep the police off your back. You win by emptying the Meridian Casino vault in Cinder Bay. If you're arrested three times, the game is over.

## How it plays

- **Nights:** each crew member can do one job a night. Press **End night** to pay wages, let cars cool down and heat drop, face raids and debt collectors, and get fresh targets.
- **Stealing cars:** every car has security layers depending on its class: door or chain lock, alarm, steering lock, ignition, immobilizer and GPS tracker. Sometimes a witness turns up too. At each step you choose an approach, either quiet and slow or loud and fast. You see the chance of success and how much it raises the alert meter. At 100% alert the police arrive and you have to escape: drive (only once the engine is running), run, or fight.
- **Heists:** corner stores, pawn shops, armored vans, jewelers, banks, and finally the casino vault. You need more crew and more reputation as they get bigger. Grab as much as you dare before you leave. A getaway car from your garage lets you drive away.
- **Crew:** your crew has five skills: Wheels, Locks, Tech, Muscle and Cool. They improve as people succeed at things. Hire people at the Lantern bar, and pay their wages every night. Injured crew can be treated at the clinic, and arrested crew can be bailed out by the lawyer.
- **Garage:** each city has its own garage. You can sell cars to the fence, but hot cars fetch less and tracked cars are refused. You can also chop cars for parts, respray them (which cools them and removes trackers), repair or tune them, or deliver them to buyers who have placed orders.
- **Town:** the hardware store sells tools that boost particular approaches. Safehouses make raids rarer. You can borrow from Mother Kestrel, and race at the Underpass for prize money or pink slips.
- **Heat:** every crime raises the city's heat. High heat makes alerts rise faster and brings police raids that seize hot cars and cash.

## Vehicle photos

Every vehicle in the game is shown with a real photo from Wikimedia Commons, under CC BY, CC BY-SA or public-domain licenses. The photos were cropped to the card shape; the real makes and models in them appear under the game's fictional names, and the game isn't affiliated with any manufacturer. The photographer, license and source for each photo are listed on the Log tab and in `img/cars/CREDITS.md`. If a photo is missing, the game falls back to the drawn car.

## Sound

All sound effects and music are synthesized in the browser with the Web Audio API, so there are no audio files. Effects include lock picks, smashing glass, engines starting, alarms, a police siren that loops while you escape, the cash register and the cell door. The music is a slow synth loop. Tap the speaker button at the top to turn effects or music on and off. The game starts audio on your first tap, because browsers don't allow sound before then.

## Android app

`syndicate/android/` is a small native Android project with the app ID `com.nightshift.syndicate`, so it installs alongside Touchline Manager. It shows the game in a full-screen WebView and keeps saves on the phone. It also vibrates on alarms and arrests, and pauses the sound when the app goes to the background. The back button closes dialogs, but not a job that's still in progress. The game files are copied from `syndicate/` at build time.

```
cd syndicate/android
# needs a JDK 17+ and the Android SDK (platform 34, build-tools 34); set ANDROID_HOME or syndicate/android/local.properties
./gradlew assembleDebug            # → app/build/outputs/apk/debug/app-debug.apk
```

For a release build, create `syndicate/android/release.keystore` (alias `nightshift`) and set `NIGHTSHIFT_STORE_PASSWORD` and `NIGHTSHIFT_KEY_PASSWORD` before running `./gradlew assembleRelease`. Keystores are git-ignored.

## Files

- `engine.js`: the rules and game state. It has no DOM code, so it also runs under Node.
- `art.js`: the drawings (city skylines, district streets, heist storefronts and fallback cars), built as SVG in code.
- `img/cars/`: the vehicle photos (720×330 JPEGs), plus `credits.js` (shown in the game) and `CREDITS.md`.
- `sound.js`: the synthesized sound effects, police siren and music.
- `ui.js`, `style.css`, `index.html`: the browser interface, built mobile-first.
- `android/`: the Android app wrapper.
- `tests/play.test.js`: a headless bot that plays many nights and checks the game state stays valid. Run it with `node syndicate/tests/play.test.js [seed] [nights]`.

All names, cities, cars and text are original to this game.
