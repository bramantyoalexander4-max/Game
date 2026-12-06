# Touchline Manager

A football management game that runs in the browser. It has no dependencies and no build step, and works on phones and desktops.

Take charge of a club and manage the squad, tactics, transfers and finances across as many seasons as the board allows. There are two game worlds:

- **Europe 2025/26:** 286 real clubs in 17 leagues across 16 countries, all running at the same time:
  - England (Premier League and Championship, 3 up, 3 down), Spain, Italy, France, Germany, the Netherlands and Portugal, with about 2,800 real players as of the start of the 2025/26 season.
  - Turkey, Belgium, Greece, Czechia, Denmark, Norway, Azerbaijan, Cyprus and Kazakhstan, with real club lists. Only the big clubs' best-known players are real; the rest of each squad is generated.
  - Each country has its own cup.
  - You can manage **any club or any national team**.
  - **Champions League:** the real 36-club 2025/26 field, as at the start of 2025/26. It has an 8-game league phase, then a knockout play-off, round of 16, quarter-finals, semi-finals and final. Knockout ties are single matches, a simplification.
  - **Qualification:** from the second season, the top 5 in England and Spain and the top 4 in Italy, Germany and France, the top 2 in the Netherlands, Portugal, Turkey and Belgium, and the champions of Greece, Czechia, Denmark, Norway, Azerbaijan and Cyprus qualify.
  - **Simplifications:** only England has a second tier, so the other leagues have no relegation. Smaller leagues play each other 3 or 4 times. A season is 65 weeks, plus 7 tournament weeks in tournament summers. Nationalities are best-known and may contain mistakes; generated players get random nationalities, mostly local.
- **National teams (Europe world):** every player has a nationality, and 52 nations can field a team (37 are selectable at the start).
  - Pick "A national team" on the start screen to manage a country: call up 23 players, set tactics and play 6 matches during the international breaks.
  - Each summer there's a tournament: the World Cup in 2026 and 2030, the Euros in 2028. Qualifying groups of 4 lead to a 24-team finals with 6 groups, then a round of 16. There are no tournaments in odd years, so those seasons are friendlies.
  - The federation sets a target from your world ranking. Missing it by one stage earns a warning; a second miss, or missing by two stages, gets you sacked.
  - In club careers the internationals run in the background, and you can follow them in League → International.
- **World 2025/26:** everything in the Europe world, plus Scotland, Austria, Switzerland, Brazil, Argentina, the USA (MLS), Mexico, Saudi Arabia, Japan, South Korea and Indonesia (Super League). That's 27 countries and 488 clubs.
  - Each country has its own cup, and every club and national team is manageable.
  - Stars include Messi at Inter Miami, Neymar at Santos, Ronaldo and Benzema in Saudi Arabia, and Son at LAFC. Squads outside the big leagues are mostly generated.
  - It's the biggest world, so it runs slower on older phones.
- **Copa Libertadores and AFC Champions League (World world):** 16 clubs each, qualifying through their leagues.
  - The Libertadores takes 8 clubs from Brazil and 8 from Argentina. The AFC Champions League takes 4 each from Saudi Arabia, Japan, South Korea and Indonesia.
  - Four groups of four, home and away, then quarter-finals, semi-finals and a final.
  - They're played in the same weeks as the Champions League, so the season doesn't get longer.
- **Indonesia:** an 18-club Super League. The national team uses its naturalised internationals (Idzes, Audero, Paes, Verdonk, Diks, Hilgers, Romeny, Haye and others).
- **👑 Legends market (Transfers → Legends):** 45 all-time greats at their peak (age 27), such as Pelé, Maradona, Ronaldinho, Beckham, Zidane, Ronaldo Nazário, Cruyff and Maldini.
  - Each legend can be signed once per career, and only by you.
  - Legends cost **Legend Points**, not money. You earn points by winning: +3 a win, +1 a draw, +60 a league title, +40 promotion, +30 a domestic cup, +80 the Champions League, +60 a Libertadores or AFC title, +15 Champions League qualification, +25 for beating the board's target, and +15 when your player wins the Golden Boy. Prices run from 40 points (Bambang Pamungkas) to 296 (Pelé, Maradona).
  - Legends age normally, but they have retired from international football and are never called up.
  - The ratings are playful estimates of each player at his best.
- **Nations League:** in years without a World Cup or Euro, European national teams play the Nations League instead of friendlies.
  - Leagues A, B and C have groups of 4 over the 6 international breaks.
  - Group winners go up and bottom sides go down, in equal numbers so the leagues keep their size.
  - The 4 League A group winners play Finals (semi-finals and a final) in the summer.
  - Other nations play friendlies.
- **England only:** just the Premier League and Championship.
- **Fictional:** 24 invented clubs in two divisions of 12, with randomly generated players.

> The real-football data in `data/` (`england.js`, `spain.js`, `italy.js`, `france.js`, `germany.js`, `netherlands.js`, `portugal.js`, `others.js`, `world.js`, `europe.js`, `nations.js`, `legends.js`) is an unofficial, best-effort snapshot. Squads may be out of date (transfers after summer 2025 aren't included), ages are approximate, and the ratings are editorial estimates rather than official figures. Partially known squads, mostly smaller clubs, are topped up with generated players. No club crests or logos are used, only names and kit colours. Edit the file to update squads or ratings: each player is `"Name|POS|age|rating|potential"`.


## Also in this repo: War Council

`war/index.html` is a separate, standalone turn-based war game. Open it in any browser; it needs no build step.

- **48 real nations across history:**
  - **Ancient world:** Rome, Carthage, Sparta, Athens, Macedon, Ancient Egypt, Persia, the Han Dynasty and Goguryeo.
  - **Middle Ages:** the Ming Dynasty, the Mongol Empire, the Vikings, the Kingdom of England, Byzantium, the Abbasid Caliphate, Kamakura Japan, Majapahit, Srivijaya, the Chola Empire, the Khmer Empire, Dai Viet, Mali, the Aztecs and the Inca, plus Majapahit's rivals Kediri, Singhasari, the Sunda Kingdom and Bedahulu Bali, and the Malacca Sultanate, Maynila and the Rajahnate of Cebu.
  - **Age of empires:** the British, French, Russian, Spanish and Ottoman Empires, and Prussia, plus Joseon Korea, Ayutthaya, the Mughal and Maratha Empires, the Demak, Mataram, Aceh and Maguindanao Sultanates, the Portuguese Empire, the Dutch Republic and the Philippine Republic.
- **Real-world maps:** battles are drawn on a real map of the world (Natural Earth, public domain), centred on the two capitals, and in battle royale every nation sits at its real capital.
- **Pictures:** every nation, hero and relic has a picture (flags, portraits, paintings and artefacts from Wikimedia Commons). Authors and licences are listed under *Picture credits* at the bottom of the page.
- **Two modes, one tap to start:** choose Battle royale or Rival war, then choose your nation.
- **Battle royale (the default):** your nation and 15 others drawn from every age share one map. Any nation can attack any other. Each season you can make one diplomatic move with any nation (propose an alliance, send a gift, demand tribute, propose peace, declare war or end an alliance) and give one order (attack the nation you've chosen, recruit, fortify, build farms and markets, or rest). AI nations do the same to each other and to you: they sign alliances, demand tribute, call on you to join their wars, declare war, make peace and conquer each other. Allies fight beside each other against a shared enemy. Winning battles takes provinces; a nation with no provinces left is conquered, and the conqueror takes its land and half its treasury. There is no time limit: the war goes on until only one nation is left. If only you and your allies remain, you choose whether to divide the world between you (an alliance victory) or fight on; once you fight on, alliances break and old allies turn on each other until one nation stands. AI alliances also break apart when they have no one else left to fight. Heroes, relics and nation stories all carry over.
- **Distance matters:** every nation sits at its real capital, and the distance between capitals (in km) shapes the war:
  - An attack loses strength the farther it marches, down to half strength across the world. Seafaring nations (the Vikings, England, Britain, Portugal, Spain, the Dutch, Srivijaya, Majapahit, Malacca, Demak, Aceh, Athens and Carthage) lose only half as much.
  - Long campaigns cost gold for supplies, and a far-off victory takes at most one province.
  - AI nations mostly quarrel with, ally with and attack their neighbours. They rarely declare war across the world, and far-off wars end in peace sooner.
  - Neighbours start with border tensions, while distant nations start a little friendlier. Allies far from a battle send less help.
  - The nation panel shows each nation's distance, attack strength and supply cost. In Rival war, the nations that get drawn in are usually your neighbours.
- **Terrain and seasons:** every battle is fought on real ground in a real season, and both shape the fight:
  - **Terrain:** each nation's homeland has a terrain: open plains, hills, mountains, forests, steppe, desert, jungle, rivers and marshes, or coasts and islands. Defenders get a bonus in mountains (+20%), jungle (+15%), marshes (+12%), hills and forests (+10%). Invaders who come from the same kind of land lose only half of that. Cavalry armies (the Mongols, Persia, the Abbasids, Mughals, Ottomans, Marathas, Mali, Macedon and Goguryeo) fight better on steppe, plains and desert and worse in jungle, marsh and mountains. Sea powers attack coasts and islands more easily.
  - **Seasons (temperate lands):** spring mud slows armies on plains, steppe, forest and marsh; summer is the campaigning season (+5%), except in the desert, where invaders suffer from the heat; winter costs attackers 12–20% of their strength and adds losses. It costs half that for northern nations, and nothing for Russia and the Inca, whose traits ignore winter.
  - **Seasons (the tropics):** the dry season favours attackers, and the monsoon rains (summer and autumn) cost 10–15%, or half that for tropical nations.
  - **Where you see it:** the nation panel (and in Rival war, the orders card) tells you the ground and the season and what they do to your attacks and the enemy's. AI nations also wait for good weather and avoid bad ground. Battle scenes show the terrain (mountains, forests, jungle, dunes, marshes, coast), with snow in winter, rain in the monsoon and heat haze in desert summers.
  - **Rival war:** the front runs through the enemy's land while you hold more than half, and through your own land otherwise.
- **Fleets, sea routes and naval battles:**
  - Every coastal nation has a fleet. The great sea powers, such as Britain, the Dutch, Portugal, Spain, Athens, Carthage, Srivijaya, Majapahit and Malacca, start with large ones. Mali has no port.
  - Nations on different landmasses (Britain, Japan, Java, Sumatra, Bali, Luzon, Cebu, Mindanao, the Americas and Eurasia with Africa) can only reach each other by sea. Coastal nations on the same landmass can also choose to sail instead of march: sea travel is faster, but the army must win at sea first and land on a hostile shore.
  - **Battle royale orders:** *Invade by sea* (a sea battle, then a landing), *Blockade* (fight their fleet and seize their trade) and *Build ships*.
  - **Sea battles:** they are fought in the waters between the two nations (the Mediterranean, the North Sea, the Java Sea, the Strait of Malacca, the South China Sea, the Korea Strait and so on). Sea powers fight better at sea, and allied fleets nearby join in. Winter storms and typhoon season hurt invasion fleets. A beaten invasion fleet drowns part of its army.
  - **Rebellions:** conquered provinces remember who they belonged to. Every season each group of them may revolt. The risk is higher when there are many of them, when the old nation still exists and wants them back, when they are far away or across the sea, when the conquest is recent, when the garrison is thin and when support at home is low. The nation panel shows each nation's conquered provinces and revolt risk, and the season report shows yours.
    - When your lands revolt you choose: *crush the revolt* (a chance based on your army, and it costs troops), *grant self-rule and lower taxes* (gold for six quiet seasons) or *let them go*.
    - New order: *Garrison the conquered lands* (20 gold, no revolts for three seasons).
    - Rebels who win go back to their old nation. If that nation was conquered, it rises again (once) and goes to war with its conqueror. Your own lost provinces can also rise against whoever took them and come back to you.
    - Retaking your own lost provinces frees them, and they stop counting as conquered lands.
  - **Footholds:** once you take a province from a nation across the sea, you hold a foothold on its landmass. From then on you can attack it, and every other nation on that landmass, by land, marching from the foothold at 95% strength with no supply cost, and can take more than one province at a time even far from home. Conquering a nation gives you all of its land as a foothold, along with any footholds it held elsewhere. AI nations use footholds too, and an enemy that beats you back by land wears your foothold down.
  - Conquering a coastal nation gives you its ports and half its ships. AI nations build ships to reach enemies across the sea, blockade weaker fleets and invade by sea.
  - The map shows your sea lanes, and the nation panel shows the route and both fleets. Fleets cost a little upkeep.
  - **Rival war:** two new orders, *Fight for the sea* (win to blockade their ports for two seasons) and *Build ships*. When the rival lies across the sea, whoever rules the sea lands more troops.
  - Sea battles have their own animated scene: galleys with oars, junks and cogs, or galleons with gun ports. Ships fire arrows or cannon, catch fire and sink, with rain in stormy seasons.
- **Trade and the world economy (battle royale):**
  - Every nation makes two real goods. For example: Han silk and grain, Ming porcelain and silk, Majapahit spices and rice, Mali gold and ivory, the Aztecs cacao and gold, Inca silver and gold, Persian carpets and horses, Russian furs and timber, Portuguese sugar and wine, Malaccan spices and tin. There are 22 goods in all.
  - Nations at peace can open trade routes through diplomacy, by land or by sea. Each route brings gold every season, more for goods you lack and for long, exotic routes. Each nation has 2 routes, plus 1 with a port and 1 for every 6 farms-and-markets.
  - Imported goods have effects:
    - luxuries (silk, spices, porcelain, gems, cacao, sugar, wine, furs, carpets, ivory, purple dye) raise public support
    - gold and silver add bullion income
    - horses, steel and tin make the army stronger
    - grain, rice and olive oil feed the people
    - cotton and wool add income and support
    - timber makes ships cheaper
  - **World market:** prices follow scarcity. Goods made by few surviving nations are dearer, and booms and crashes ("Spice prices soar", "prices crash") last a few seasons.
  - **Trade, war and diplomacy:** war ends trade between the two sides, and a won blockade cuts the loser's sea trade for two seasons. Trade partners grow friendlier every season and rarely go to war with each other.
  - **AI trade:** AI nations open routes with each other and offer routes to you; you can accept, ask them to pay for the privilege, or decline.
  - **Where you see it:** a Trade panel lists your routes, what you buy and sell, the income, your imports' effects and the world prices. Gold lines on the map show every trade route.
- **Rival war:** the war starts at once against your nation's historical rival (Rome against Carthage, Sparta against Athens, Majapahit against the Mongols and so on).
- **Anybody can be an ally, anybody can join the enemy:** during the war any of the 48 nations may get involved. Nations offer alliances, threaten to join the enemy, waver and can be bribed to switch sides, or ask for help and leave if you refuse. An ally adds 7% battle power, 1.2k troops a season and half of its own trait; an enemy ally makes the enemy 7% stronger and adds 1.2k enemy troops a season. An Alliances panel shows who stands with whom.
- **A unique trait for every nation:** for example Roman roads (extra troops and defence), Mongol horse archers (stronger raids), Byzantium's Theodosian Walls (you lose ground more slowly when near defeat), Russia's General Winter (no winter penalty, and winter kills enemy troops) and the gold of Mali.
- **144 heroes, each with a passive bonus and an ability only they have:**
  - Each historical nation has three real heroes. The first leads from the start, the second joins in season 5 and the third in season 10.
  - Examples: Julius Caesar (Crossing the Rubicon), Hannibal (Cannae encirclement), Leonidas (The last stand, which costs his life), Alexander the Great, Genghis Khan, Gajah Mada (Sumpah Palapa), Hayam Wuruk, Raden Wijaya, Dapunta Hyang Sri Jayanasa (Siddhayatra), Napoleon (Sun of Austerlitz), Nelson (Trafalgar), Yi Sun-sin (Turtle ships at Hansan), Tran Hung Dao (Stakes of Bach Dang), Sultan Agung (Siege of Batavia), Keumalahayati, Cut Nyak Dhien, Fatahillah, Ken Arok, Hang Tuah, Lapulapu (Battle of Mactan), Sultan Kudarat, Andrés Bonifacio, Antonio Luna, Afonso de Albuquerque, Shivaji, Akbar, Mansa Musa, Frederick the Great and Mehmed the Conqueror.
  - Battle abilities are used in that season's fight. Other abilities take effect at once. Each recharges over a few seasons, and some heroes can fall in battle.
- **35 legendary relics hidden across the land:** Excalibur, the Spear of Destiny, the Ring of Solomon, the Holy Grail, the Golden Fleece, Mjölnir, Kusanagi, the Keris Mpu Gandring and Taming Sari, the Kampilan of Lapulapu, the Gold of El Dorado and more. Rumours send you after one near a town on the map: search with scholars, send veterans or buy from a merchant who may be selling a fake. Relics are hidden deeper when they lie behind enemy lines, and great victories can uncover one in the ruins. Each relic gives a lasting bonus, and a relic that returns to its homeland lifts morale and support.
- **Animated battles:** soldiers of each era (hoplites and legionaries, knights, archers and cavalry, musket lines and cannon) march, shoot, clash and fall on the battlefield. Raids burn supply wagons, dig-in battles have palisades, and heroes lead the charge in a gold cape. You can skip any battle.
- **Sound effects:** horns, war drums, arrow volleys, musket and cannon fire, galloping horses, clashing steel, burning wagons, and victory or defeat fanfares. All sounds are synthesised in the browser, and a header button turns them off.
- **Each nation has its own character:** capital, towns, generals, a spy, a hero, starting resources, army quality, and an era of weapons (catapults, trebuchets or cannon). Starting armies are calibrated over thousands of simulated games so that every nation, with its trait and heroes, has a fair chance.

### War Council on Android

`war/android/` is a native Android app for War Council. It shows the game full screen, works offline (the fonts are bundled), keeps your save on the phone, vibrates on battles and relic finds, follows the phone's dark mode, and the Back button skips a battle that is playing.

```
cd war/android
# needs a JDK 17+ and the Android SDK (platform 34, build-tools 34); set ANDROID_HOME or war/android/local.properties
./gradlew assembleDebug            # → app/build/outputs/apk/debug/app-debug.apk
```

The GitHub Actions workflow `War Council Android APK` builds the same APK on every push that changes `war/`, and attaches it to the run as `war-council-apk`. To install it, copy the APK to the phone, open it and allow installs from that source. A release build signs with `war/android/release.keystore` (alias `warcouncil`) and the `WARCOUNCIL_STORE_PASSWORD` and `WARCOUNCIL_KEY_PASSWORD` environment variables.
- **About 80 events, each with 3 choices:**
  - One signature event per historical nation, such as Rome's bread and games, Sparta's three hundred at the pass, Gajah Mada's Palapa oath, Japan's divine wind and Russia's General Winter.
  - Story chains that return seasons later:
    - a sick heir, then a succession crisis, then a pretender
    - an ambitious general who may stage a coup
    - a captured prince: a hostage, or a friend who may broker peace
    - the Red Hand bandits
    - an enemy defector who may be a plant
    - a civil war in the enemy's land
    - a merchant caravan and the guild that follows it
    - a comet omen
    - a double agent
    - a foreign alliance or royal marriage
    - debts, revolts and more
- **Orders for the front each season:** offensive, hold, dig in or raid. The campaign map shows the front line moving.
- **Six things to manage:** troops, gold, food, army morale, public support and diplomacy.
- **12 endings:** conquest, three kinds of peace, surrender, the fall of your capital, revolution, mutiny, a coup, bankruptcy, the army collapsing, or an armistice after 28 seasons.
- Keys 1 to 4 pick a choice, and progress is saved in the browser.

## Play

Open `index.html` in a browser, or serve the folder (for example `python3 -m http.server`) and visit it. Progress saves automatically to the browser's local storage after every matchday. Saves are gzip-compressed where the browser supports it.

## Features

- **Live match engine:** minute-by-minute commentary with possession and shots. You can pause, change speed, switch mentality and make up to 5 substitutions mid-match. Quick sim is also available. Goals get a full-screen celebration (the match pauses briefly at normal speeds), and your phone vibrates — a long buzz pattern for your goals, a short one for goals against. Live matches also have sound: a crowd murmur throughout, the referee's whistle at kick-off, half-time and full-time, an "ooh" for near misses, jeers for red cards, a huge roar and horns for your goals, and a groan for goals against. All sounds are generated in the browser, so no audio files are needed. The menu screens have relaxed background music, generated live so each loop has a fresh melody; it fades out when a live match starts and comes back afterwards. Vibration, match sounds and menu music can each be switched off under Club → Game.
- **Tactics:** the Tactics screen has three tabs.
  - **Team:** 6 formations, each with a **familiarity** rating. It grows every match you play a formation and fades for the others; an unfamiliar formation costs up to 6% of your strength.
  - **Instructions:** mentality plus six team instructions: pressing, tempo, width, defensive line, attack focus (middle / mixed / flanks) and transition (counter-attack). One-tap **presets** (Balanced, Gegenpress, Tiki-taka, Wing play, Counter-attack, Park the bus) set them all at once.
  - **Roles:** every position has a role, such as wing-back, ball-playing defender, holding midfielder, box-to-box, playmaker, winger, target man, poacher, pressing forward, false nine or sweeper keeper. Roles shift attack, midfield and defence, decide who shoots and who creates, change how fast players tire, and work best with the right instructions (wingers need width, a target man wants crosses from the flanks, a false nine likes the middle).
  - **Matchups:** styles counter each other. Attacking down the flanks beats a narrow team, a high line is exposed by direct balls and counter-attacks (less so with a sweeper keeper), a deep block shuts out counters but can be picked apart patiently, and a high press punishes slow build-up but is bypassed by direct passing. Every AI team has its own style, and a **scouting report** for your next opponent shows what works for and against you, with the assistant's suggestions.
  - **In the match:** the 📋 Tactics & subs button pauses the game and opens one panel where you can change formation, mentality, every instruction, player roles and substitutions, and swap players' positions on the pitch. AI teams chase games they're losing and protect leads late on. Out-of-position players are penalised.
- **Inbox:** player names in messages are links. Tap one to open that player's card (your own players, rivals, transfer targets and wonderkids alike).
- **Squad:** player ratings, potential, age, fitness, morale, injuries, and goals and assists.
- **Transfers:** buy from rival clubs or sign free agents, take offers for your players, or release them. Players turn down clubs below their level.
- **Finances:** wages, TV and commercial income, gate receipts and prize money. Going more than £5M into debt gets you fired.
- **Two divisions:** 24 clubs in two divisions of 12. Each season the bottom 2 of Division 1 swap places with the top 2 of Division 2.
- **Shield Cup:** a 5-round knockout for all 24 clubs, played between league matchdays. The 8 top-rated Division 1 clubs get a first-round bye, draws go to penalties, and every round won pays prize money. Winning it saves your job after a bad league season.
- **Seasons:** 22 league matchdays (a double round-robin) plus the cup rounds. Players age, develop and retire, and youth players join each year. Club reputations shift with results, and the board judges you against its expectation.
- **Contracts:** every player has a deal running to a set season. In a player's last 2 seasons you can offer an extension, choosing the length and wage (lowball, meet his demand, or generous). Rejected offers block talks for 3 weeks. Expired contracts mean the player leaves on a free. Rival clubs renew or lose their own players too, and sell players in their final year cheaply.
- **Youth academy:** an upgradeable academy (levels 1-5) takes in new 15-16-year-old prospects each summer. Higher levels bring more and better prospects, faster development and more accurate potential estimates, at higher running costs. Promote prospects to the first team, or lose them at 19.
- **Wonderkids:** rare players aged 21 or under with elite potential (84–96), marked 🌟. A few start at clubs across both divisions, and more come through rival youth intakes and your academy (higher academy levels find more). Every player has a personality (Professional, Determined, Balanced, Temperamental or Lazy) that speeds up or slows down development. Lazy talents can lose potential. Regular playing time makes young players develop faster, and benched wonderkids get frustrated. Rival players' potential is only a rumoured range until you pay for a scout report. Big clubs bid for your wonderkids (accept or reject on the Home screen) and buy them from smaller rivals. A Golden Boy award goes to the best player aged 21 or under each season.
- **Training intensity:** harder training gives faster development but more injuries and slower recovery.

## Android app

`android/` is a small native Android project. It shows the game in a full-screen WebView, and saves are kept on the phone. The game files are copied from the repository root at build time, so there's only one copy of the game.

```
cd android
# needs a JDK 17+ and the Android SDK (platform 34, build-tools 34); set ANDROID_HOME or android/local.properties
./gradlew assembleDebug            # → app/build/outputs/apk/debug/app-debug.apk
```

For a release build, create `android/release.keystore` (alias `touchline`) and set `TOUCHLINE_STORE_PASSWORD` and `TOUCHLINE_KEY_PASSWORD` before running `./gradlew assembleRelease`. Keystores are git-ignored.

## Code

- `data/*.js`: the real-football country packs, registered on `TM_COUNTRIES`, and the Champions League pack, `TM_CONTINENTAL`. The engine builds the game worlds from whichever packs are loaded.
- `js/engine.js`: the game rules and simulation. It doesn't touch the DOM and runs under Node.
- `js/ui.js`: rendering and input.
- `tests/sim.test.js`: a headless smoke test that plays 5 full seasons and checks the table, the cup and promotion/relegation. Run it with `node tests/sim.test.js [clubIndex] [seed] [fictional|england|europe|world] [NATION_CODE]`. Pass a nation code such as ESP to test national-team mode.
