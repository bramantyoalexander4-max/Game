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

## Files

- `engine.js`: the rules and game state. It has no DOM code, so it also runs under Node.
- `art.js`: all the drawings (cars, city skylines, district streets and heist storefronts), built as SVG in code, so there are no image files.
- `ui.js`, `style.css`, `index.html`: the browser interface, built mobile-first.
- `tests/play.test.js`: a headless bot that plays many nights and checks the game state stays valid. Run it with `node syndicate/tests/play.test.js [seed] [nights]`.

All names, cities, cars and text are original to this game.
