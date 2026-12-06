// Static rules data for Hexlands. No DOM, so the engine can run headless in Node.
(function () {
  const TERRAIN = {
    ocean:    { name: 'Ocean',     food: 1, prod: 0, gold: 1, move: 1, def: 0,    water: true,  color: '#1d4e7a' },
    coast:    { name: 'Coast',     food: 1, prod: 0, gold: 1, move: 1, def: 0,    water: true,  color: '#2f7bb0' },
    grass:    { name: 'Grassland', food: 2, prod: 0, gold: 0, move: 1, def: 0,    color: '#6aa84f' },
    plains:   { name: 'Plains',    food: 1, prod: 1, gold: 0, move: 1, def: 0,    color: '#b5b35c' },
    desert:   { name: 'Desert',    food: 0, prod: 0, gold: 0, move: 1, def: 0,    color: '#e2cf8f' },
    tundra:   { name: 'Tundra',    food: 1, prod: 0, gold: 0, move: 1, def: 0,    color: '#8f9e8a' },
    snow:     { name: 'Snow',      food: 0, prod: 0, gold: 0, move: 1, def: 0,    color: '#e8eef2' },
    forest:   { name: 'Forest',    food: 1, prod: 1, gold: 0, move: 2, def: 0.25, color: '#3d7a3a' },
    hills:    { name: 'Hills',     food: 0, prod: 2, gold: 0, move: 2, def: 0.25, color: '#9c8a5a' },
    mountain: { name: 'Mountains', food: 0, prod: 0, gold: 0, move: 99, def: 0,   impassable: true, color: '#7d7770' },
  };

  // Bonus resources: where they appear and what they add.
  const RESOURCES = {
    wheat:  { name: 'Wheat',  icon: '🌾', on: ['plains', 'grass'],   food: 1 },
    cattle: { name: 'Cattle', icon: '🐄', on: ['grass'],             food: 1, prod: 1 },
    fish:   { name: 'Fish',   icon: '🐟', on: ['coast'],             food: 2 },
    deer:   { name: 'Deer',   icon: '🦌', on: ['forest', 'tundra'],  food: 1 },
    stone:  { name: 'Stone',  icon: '🪨', on: ['plains', 'desert', 'hills'], prod: 1 },
    horses: { name: 'Horses', icon: '🐎', on: ['plains', 'grass'],   prod: 1 },
    iron:   { name: 'Iron',   icon: '⚙️', on: ['hills', 'tundra'],   prod: 2 },
    gold:   { name: 'Gold',   icon: '🪙', on: ['hills', 'desert'],   gold: 3 },
    gems:   { name: 'Gems',   icon: '💎', on: ['forest', 'hills'],   gold: 3 },
    spices: { name: 'Spices', icon: '🌶️', on: ['grass', 'forest'],   gold: 2, food: 1 },
    oasis:  { name: 'Oasis',  icon: '🌴', on: ['desert'],            food: 3, gold: 1 },
  };

  // Worker improvements.
  const IMPROVEMENTS = {
    farm:   { name: 'Farm',        icon: '🌱', on: ['grass', 'plains', 'desert', 'tundra'], food: 1, turns: 4, tech: 'agriculture' },
    mine:   { name: 'Mine',        icon: '⛏️', on: ['hills'], prod: 2, turns: 5, tech: 'mining' },
    lumber: { name: 'Lumber Mill', icon: '🪓', on: ['forest'], prod: 1, gold: 1, turns: 5, tech: 'construction' },
    quarry: { name: 'Quarry',      icon: '🧱', res: ['stone', 'iron', 'gold', 'gems'], prod: 1, gold: 1, turns: 5, tech: 'masonry' },
  };

  // cls: civ (civilian), recon, melee, mounted, ranged, siege
  const UNITS = {
    settler:   { name: 'Settler',   icon: '🏕️', cls: 'civ',     cost: 60,  str: 0,  moves: 2, desc: 'Founds a new city. Costs 1 population.' },
    worker:    { name: 'Worker',    icon: '🔨', cls: 'civ',     cost: 40,  str: 0,  moves: 2, desc: 'Builds farms, mines and other improvements.' },
    scout:     { name: 'Scout',     icon: '🧭', cls: 'recon',   cost: 25,  str: 4,  moves: 3, sight: 3, desc: 'Fast explorer that sees further.' },
    warrior:   { name: 'Warrior',   icon: '🪓', cls: 'melee',   cost: 30,  str: 8,  moves: 2, obs: 'iron_working' },
    archer:    { name: 'Archer',    icon: '🏹', cls: 'ranged',  cost: 40,  str: 5,  rstr: 8,  range: 2, moves: 2, tech: 'archery', obs: 'gunpowder' },
    spearman:  { name: 'Spearman',  icon: '🔱', cls: 'melee',   cost: 45,  str: 11, moves: 2, tech: 'bronze_working', antiMounted: true, obs: 'gunpowder' },
    horseman:  { name: 'Horseman',  icon: '🐴', cls: 'mounted', cost: 55,  str: 12, moves: 4, tech: 'animal_husbandry', obs: 'chivalry' },
    swordsman: { name: 'Swordsman', icon: '⚔️', cls: 'melee',   cost: 70,  str: 14, moves: 2, tech: 'iron_working', obs: 'gunpowder' },
    catapult:  { name: 'Catapult',  icon: '🪨', cls: 'siege',   cost: 75,  str: 6,  rstr: 14, range: 2, moves: 2, tech: 'mathematics', obs: 'metallurgy' },
    knight:    { name: 'Knight',    icon: '🏇', cls: 'mounted', cost: 110, str: 20, moves: 4, tech: 'chivalry', obs: 'combustion' },
    crossbow:  { name: 'Crossbowman', icon: '🎯', cls: 'ranged', cost: 100, str: 12, rstr: 18, range: 2, moves: 2, tech: 'engineering', obs: 'rifling' },
    musketman: { name: 'Musketman', icon: '💂', cls: 'melee',   cost: 140, str: 24, moves: 2, tech: 'gunpowder', obs: 'rifling' },
    cannon:    { name: 'Cannon',    icon: '💣', cls: 'siege',   cost: 170, str: 10, rstr: 26, range: 2, moves: 2, tech: 'metallurgy', obs: 'ballistics' },
    rifleman:  { name: 'Rifleman',  icon: '🪖', cls: 'melee',   cost: 220, str: 34, moves: 2, tech: 'rifling' },
    cavalry:   { name: 'Cavalry',   icon: '🐎', cls: 'mounted', cost: 230, str: 34, moves: 4, tech: 'railroad', obs: 'combustion' },
    gatling:   { name: 'Machine Gun', icon: '🔫', cls: 'ranged', cost: 280, str: 30, rstr: 40, range: 1, moves: 2, tech: 'electricity' },
    artillery: { name: 'Artillery', icon: '🎇', cls: 'siege',   cost: 300, str: 16, rstr: 44, range: 3, moves: 2, tech: 'ballistics' },
    infantry:  { name: 'Infantry',  icon: '🎖️', cls: 'melee',   cost: 330, str: 50, moves: 2, tech: 'replaceable_parts' },
    // Ships: built in coastal cities, move only on water and into your own cities.
    galley:    { name: 'Galley',    icon: '⛵', cls: 'naval',   cost: 50,  str: 9,  moves: 3, tech: 'sailing', coastOnly: true, obs: 'industrialization', desc: 'Coastal warship. Cannot enter deep ocean.' },
    frigate:   { name: 'Frigate',   icon: '⛴️', cls: 'naval',   cost: 140, str: 18, rstr: 22, range: 2, moves: 5, tech: 'navigation', obs: 'electricity', desc: 'Cannon broadsides from 2 tiles, on any water.' },
    ironclad:  { name: 'Ironclad',  icon: '🚢', cls: 'naval',   cost: 240, str: 42, moves: 4, tech: 'industrialization', obs: 'combustion', desc: 'Armoured steam warship.' },
    battleship:{ name: 'Battleship',icon: '🛳️', cls: 'naval',   cost: 380, str: 50, rstr: 62, range: 3, moves: 5, tech: 'electricity', desc: 'Long-range guns that pound coasts and cities.' },
    destroyer: { name: 'Destroyer', icon: '🚤', cls: 'naval',   cost: 360, str: 64, moves: 7, tech: 'combustion', desc: 'Fast hunter of ships.' },
    tank:      { name: 'Tank',      icon: '🛡️', cls: 'mounted', cost: 400, str: 66, moves: 5, tech: 'combustion' },
  };

  // Flat yields, percentage boosts and upkeep.
  const BUILDINGS = {
    monument:   { name: 'Monument',   icon: '🗿', cost: 40,  upkeep: 0, culture: 2, desc: '+2 culture' },
    granary:    { name: 'Granary',    icon: '🏺', cost: 60,  upkeep: 1, food: 2, tech: 'pottery', desc: '+2 food' },
    barracks:   { name: 'Barracks',   icon: '🛡️', cost: 70,  upkeep: 1, tech: 'bronze_working', desc: 'New units start as veterans' },
    walls:      { name: 'Walls',      icon: '🧱', cost: 70,  upkeep: 1, defense: 6, hp: 50, tech: 'masonry', desc: '+6 city strength, +50 city HP' },
    library:    { name: 'Library',    icon: '📜', cost: 80,  upkeep: 1, sci: 2, sciPct: 0.2, tech: 'writing', desc: '+2 science, +20% science' },
    temple:     { name: 'Temple',     icon: '⛩️', cost: 90,  upkeep: 1, culture: 3, gold: 1, tech: 'philosophy', desc: '+3 culture, +1 gold' },
    harbor:     { name: 'Harbor',     icon: '⚓', cost: 90,  upkeep: 1, waterFood: 1, gold: 1, tech: 'sailing', coastal: true, desc: '+1 food from water tiles, ships start as veterans' },
    market:     { name: 'Market',     icon: '🏪', cost: 100, upkeep: 0, gold: 2, goldPct: 0.25, tech: 'currency', desc: '+2 gold, +25% gold' },
    aqueduct:   { name: 'Aqueduct',   icon: '🚰', cost: 110, upkeep: 1, food: 2, growth: 0.25, tech: 'construction', desc: '+2 food, keeps 25% food on growth' },
    workshop:   { name: 'Workshop',   icon: '🛠️', cost: 120, upkeep: 1, prod: 2, prodPct: 0.15, tech: 'engineering', desc: '+2 production, +15% production' },
    castle:     { name: 'Castle',     icon: '🏰', cost: 140, upkeep: 1, defense: 8, hp: 50, tech: 'chivalry', needs: 'walls', desc: '+8 city strength, +50 city HP' },
    university: { name: 'University', icon: '🎓', cost: 170, upkeep: 2, sci: 2, sciPct: 0.4, tech: 'education', needs: 'library', desc: '+2 science, +40% science' },
    bank:       { name: 'Bank',       icon: '🏦', cost: 190, upkeep: 0, gold: 3, goldPct: 0.3, tech: 'banking', needs: 'market', desc: '+3 gold, +30% gold' },
    theatre:    { name: 'Theatre',    icon: '🎭', cost: 200, upkeep: 2, culture: 5, tech: 'printing_press', desc: '+5 culture' },
    observatory:{ name: 'Observatory',icon: '🔭', cost: 220, upkeep: 2, sci: 3, sciPct: 0.3, tech: 'astronomy', desc: '+3 science, +30% science' },
    factory:    { name: 'Factory',    icon: '🏭', cost: 300, upkeep: 3, prod: 4, prodPct: 0.3, tech: 'industrialization', needs: 'workshop', desc: '+4 production, +30% production' },
    hospital:   { name: 'Hospital',   icon: '🏥', cost: 280, upkeep: 2, food: 4, tech: 'medicine', desc: '+4 food' },
    stock:      { name: 'Stock Exchange', icon: '📈', cost: 320, upkeep: 0, gold: 5, goldPct: 0.3, tech: 'economics', needs: 'bank', desc: '+5 gold, +30% gold' },
    power:      { name: 'Power Plant', icon: '⚡', cost: 360, upkeep: 3, prod: 3, prodPct: 0.3, tech: 'electricity', needs: 'factory', desc: '+3 production, +30% production' },
    lab:        { name: 'Research Lab', icon: '🧪', cost: 400, upkeep: 3, sci: 5, sciPct: 0.5, tech: 'computers', needs: 'university', desc: '+5 science, +50% science' },
  };

  // Wonders: one per world.
  const WONDERS = {
    sun_obelisk:   { name: 'Sun Obelisk',      icon: '☀️', cost: 160, tech: 'masonry',     culture: 4, prod: 2, desc: '+2 production, +4 culture' },
    hanging_vines: { name: 'Terraced Gardens', icon: '🌿', cost: 190, tech: 'pottery',     allFood: 1, desc: '+1 food in every city you own' },
    scroll_hall:   { name: 'Hall of Scrolls',  icon: '📚', cost: 230, tech: 'writing',     sci: 6, sciPct: 0.25, desc: '+6 science, +25% science here' },
    bronze_giant:  { name: 'Bronze Giant',     icon: '🗽', cost: 230, tech: 'bronze_working', gold: 6, desc: '+6 gold' },
    great_wall:    { name: 'Endless Rampart',  icon: '🏯', cost: 260, tech: 'construction', allDefense: 4, desc: '+4 strength in every city you own' },
    star_tower:    { name: 'Star Tower',       icon: '🌌', cost: 420, tech: 'astronomy',   sci: 8, sciPct: 0.5, desc: '+8 science, +50% science here' },
    grand_bazaar:  { name: 'Grand Bazaar',     icon: '🕌', cost: 400, tech: 'banking',     allGold: 2, desc: '+2 gold in every city you own' },
    iron_works:    { name: 'Iron Foundry',     icon: '🔥', cost: 600, tech: 'industrialization', prod: 10, prodPct: 0.25, desc: '+10 production, +25% production here' },
    world_net:     { name: 'World Network',    icon: '🌐', cost: 900, tech: 'computers',   allSci: 4, desc: '+4 science in every city you own' },
  };

  const PROJECTS = {
    starship: { name: 'Starship', icon: '🚀', cost: 1600, tech: 'space_flight', desc: 'Launch a colony ship to the stars and win the game' },
  };

  // Tech tree. col = column in the tree view.
  const TECHS = [
    { id: 'agriculture',      name: 'Agriculture',       col: 0, cost: 0,    req: [] },
    { id: 'pottery',          name: 'Pottery',           col: 1, cost: 25,   req: ['agriculture'] },
    { id: 'mining',           name: 'Mining',            col: 1, cost: 25,   req: ['agriculture'] },
    { id: 'archery',          name: 'Archery',           col: 1, cost: 30,   req: ['agriculture'] },
    { id: 'animal_husbandry', name: 'Animal Husbandry',  col: 1, cost: 30,   req: ['agriculture'] },
    { id: 'writing',          name: 'Writing',           col: 2, cost: 55,   req: ['pottery'] },
    { id: 'sailing',          name: 'Sailing',           col: 2, cost: 55,   req: ['pottery'] },
    { id: 'masonry',          name: 'Masonry',           col: 2, cost: 50,   req: ['mining'] },
    { id: 'bronze_working',   name: 'Bronze Working',    col: 2, cost: 55,   req: ['mining'] },
    { id: 'mathematics',      name: 'Mathematics',       col: 3, cost: 95,   req: ['writing', 'archery'] },
    { id: 'currency',         name: 'Currency',          col: 3, cost: 95,   req: ['writing', 'bronze_working'] },
    { id: 'philosophy',       name: 'Philosophy',        col: 3, cost: 100,  req: ['writing'] },
    { id: 'iron_working',     name: 'Iron Working',      col: 3, cost: 100,  req: ['bronze_working'] },
    { id: 'construction',     name: 'Construction',      col: 4, cost: 160,  req: ['masonry', 'mathematics'] },
    { id: 'chivalry',         name: 'Chivalry',          col: 4, cost: 180,  req: ['iron_working', 'animal_husbandry'] },
    { id: 'education',        name: 'Education',         col: 4, cost: 180,  req: ['philosophy', 'currency'] },
    { id: 'engineering',      name: 'Engineering',       col: 5, cost: 260,  req: ['construction'] },
    { id: 'banking',          name: 'Banking',           col: 5, cost: 280,  req: ['education'] },
    { id: 'astronomy',        name: 'Astronomy',         col: 5, cost: 280,  req: ['education', 'sailing'] },
    { id: 'gunpowder',        name: 'Gunpowder',         col: 6, cost: 380,  req: ['engineering', 'chivalry'] },
    { id: 'navigation',       name: 'Navigation',        col: 6, cost: 360,  req: ['astronomy'] },
    { id: 'printing_press',   name: 'Printing Press',    col: 6, cost: 380,  req: ['banking'] },
    { id: 'metallurgy',       name: 'Metallurgy',        col: 7, cost: 520,  req: ['gunpowder'] },
    { id: 'economics',        name: 'Economics',         col: 7, cost: 520,  req: ['printing_press'] },
    { id: 'scientific_method',name: 'Scientific Method', col: 7, cost: 560,  req: ['astronomy', 'printing_press'] },
    { id: 'industrialization',name: 'Industrialization', col: 8, cost: 720,  req: ['economics', 'scientific_method'] },
    { id: 'rifling',          name: 'Rifling',           col: 8, cost: 720,  req: ['metallurgy', 'scientific_method'] },
    { id: 'medicine',         name: 'Medicine',          col: 8, cost: 700,  req: ['scientific_method'] },
    { id: 'railroad',         name: 'Railroad',          col: 9, cost: 950,  req: ['industrialization'] },
    { id: 'electricity',      name: 'Electricity',       col: 9, cost: 950,  req: ['industrialization', 'medicine'] },
    { id: 'ballistics',       name: 'Ballistics',        col: 10, cost: 1200, req: ['rifling', 'railroad'] },
    { id: 'replaceable_parts',name: 'Replaceable Parts', col: 10, cost: 1200, req: ['railroad', 'electricity'] },
    { id: 'combustion',       name: 'Combustion',        col: 11, cost: 1500, req: ['replaceable_parts', 'ballistics'] },
    { id: 'computers',        name: 'Computers',         col: 11, cost: 1500, req: ['electricity'] },
    { id: 'rocketry',         name: 'Rocketry',          col: 12, cost: 1900, req: ['combustion', 'computers'] },
    { id: 'space_flight',     name: 'Space Flight',      col: 13, cost: 2400, req: ['rocketry'] },
  ];

  const ERAS = ['Ancient', 'Ancient', 'Ancient', 'Classical', 'Classical', 'Medieval', 'Medieval', 'Renaissance', 'Renaissance', 'Industrial', 'Industrial', 'Modern', 'Modern', 'Space'];

  // Invented civilizations.
  const CIVS = [
    { name: 'Aurelian Empire',   leader: 'Empress Valeria', color: '#d4a017', cities: ['Aurelia', 'Solmara', 'Gildhaven', 'Vesperon', 'Corvina', 'Lumenta', 'Ostrava', 'Calyra', 'Merovia', 'Tessalon', 'Brightmoor', 'Halcyra'] },
    { name: 'Kingdom of Valdor', leader: 'King Aldric',     color: '#c0392b', cities: ['Valdor', 'Redhollow', 'Stonegate', 'Thornwick', 'Emberfall', 'Ashford', 'Grimhold', 'Wolfden', 'Kestrel', 'Duncarrow', 'Highmere', 'Brackenridge'] },
    { name: 'Thalassa League',   leader: 'Admiral Nerys',   color: '#2980b9', cities: ['Thalassa', 'Coralis', 'Pearlport', 'Saltmere', 'Wavecrest', 'Tidehaven', 'Marisol', 'Brinewood', 'Seafall', 'Kelpwater', 'Azurine', 'Gullreach'] },
    { name: 'Jade Dynasty',      leader: 'Emperor Lin Shao', color: '#27ae60', cities: ['Jadecourt', 'Lotus Gate', 'Misthollow', 'Pine Terrace', 'Silkriver', 'Cloudpeak', 'Bamboo Vale', 'Lanternford', 'Crane Isle', 'Moonwell', 'Tealeaf', 'Dragonback'] },
    { name: 'Krag Horde',        leader: 'Warlord Draven',  color: '#8e44ad', cities: ['Kragmar', 'Bonefield', 'Iron Steppe', 'Skullrock', 'Dustwind', 'Blackhorn', 'Ravenmaw', 'Gorehill', 'Stormtusk', 'Ashen Camp', 'Hollowfang', 'Duskridge'] },
    { name: 'Sunreach Sultanate',leader: 'Sultana Imara',   color: '#e67e22', cities: ['Sunreach', 'Amberdune', 'Saffra', 'Oasis Mir', 'Goldsand', 'Zahrabad', 'Palmyrra', 'Qadira', 'Mirage', 'Dunewatch', 'Cinnabar', 'Sandsong'] },
    { name: 'Frostholm Clans',   leader: 'Jarl Sigrun',     color: '#16a085', cities: ['Frostholm', 'Icewater', 'Hrimgard', 'Snowmere', 'Fjordheim', 'Whitepeak', 'Elkstead', 'Glacierhold', 'Northwatch', 'Rimefell', 'Bearford', 'Aurorvik'] },
  ];
  const BARB = { name: 'Barbarians', leader: 'Raiders', color: '#444444', cities: [] };

  const DIFFICULTY = {
    easy:   { name: 'Settler',  ai: 0.85, combat: 1.0, barb: 0.6 },
    normal: { name: 'Chieftain', ai: 1.0, combat: 1.0, barb: 1.0 },
    hard:   { name: 'Emperor',  ai: 1.3,  combat: 1.0, barb: 1.2 },
  };

  const SIZES = {
    small:  { name: 'Small',  w: 40, h: 26 },
    medium: { name: 'Medium', w: 52, h: 34 },
    large:  { name: 'Large',  w: 66, h: 42 },
  };

  globalThis.CivData = { TERRAIN, RESOURCES, IMPROVEMENTS, UNITS, BUILDINGS, WONDERS, PROJECTS, TECHS, ERAS, CIVS, BARB, DIFFICULTY, SIZES };
})();
