// Nightshift Syndicate: game rules and state. No DOM code lives here, so it also runs under Node for tests.
(function (root) {
  'use strict';

  const SAVE_KEY = 'nightshift-syndicate-v1';
  let S = null;

  // ---------- helpers ----------
  function rnd() {
    S.seed = (S.seed + 0x6D2B79F5) >>> 0;
    let t = S.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const uid = (p) => p + (S.nextId++);

  // ---------- data ----------
  const SKILLS = ['wheels', 'locks', 'tech', 'muscle', 'cool'];
  const SKILL_NAMES = { wheels: 'Wheels', locks: 'Locks', tech: 'Tech', muscle: 'Muscle', cool: 'Cool' };

  const BACKGROUNDS = {
    wheelman: { name: 'Wheelman', skill: 'wheels', blurb: 'Grew up racing the ring roads. Best behind the wheel.' },
    locksmith: { name: 'Locksmith', skill: 'locks', blurb: 'Apprenticed at a key cutter. No lock stays shut for long.' },
    hacker: { name: 'Hacker', skill: 'tech', blurb: 'Lives in wiring looms and firmware.' },
    bruiser: { name: 'Bruiser', skill: 'muscle', blurb: 'When finesse fails, there is always the crowbar.' },
    grifter: { name: 'Grifter', skill: 'cool', blurb: 'Talks past guards, witnesses and the occasional cop.' },
  };

  const CITIES = [
    { id: 'ardent', name: 'Port Ardent', rep: 0, price: 1.0, police: 1.0, blurb: 'A rusting harbor town. Easy marks and lazy cops.',
      districts: [['Saltworks Docks', 'docks'], ['Old Chandlery', 'oldtown'], ['Linden Park', 'suburbs'], ['Harbor Center', 'downtown'], ['Cliffside', 'hills']] },
    { id: 'halverton', name: 'Halverton', rep: 15, price: 1.1, police: 1.1, blurb: 'A mill city gone upmarket. Money is moving in.',
      districts: [['Canal Yards', 'docks'], ['Brick Row', 'oldtown'], ['Elmwood', 'suburbs'], ['Exchange Square', 'downtown'], ['Kingsridge', 'hills']] },
    { id: 'sable', name: 'Sable Springs', rep: 30, price: 1.25, police: 1.2, blurb: 'A desert resort town full of rental supercars.',
      districts: [['Freight Junction', 'docks'], ['Mission Street', 'oldtown'], ['Palm Terraces', 'suburbs'], ['The Strip', 'downtown'], ['Mesa Estates', 'hills']] },
    { id: 'duskmoor', name: 'Duskmoor', rep: 50, price: 1.35, police: 1.3, blurb: 'Fog, old money and a police chief who wants a promotion.',
      districts: [['Ironworks Quay', 'docks'], ['Gaslight Lanes', 'oldtown'], ['Hollow Green', 'suburbs'], ['Crown Plaza', 'downtown'], ['Ravenhill', 'hills']] },
    { id: 'cinder', name: 'Cinder Bay', rep: 75, price: 1.5, police: 1.45, blurb: 'Home of the Meridian Casino and the biggest vault on the coast.',
      districts: [['Ember Wharf', 'docks'], ['Lantern Quarter', 'oldtown'], ['Seabright', 'suburbs'], ['Meridian Boulevard', 'downtown'], ['Summit Point', 'hills']] },
  ];
  const cityDef = (id) => CITIES.find((c) => c.id === id);
  const cityIdx = (id) => CITIES.findIndex((c) => c.id === id);

  const DISTRICT_TYPES = {
    docks: { wealth: 1.2, patrol: 0.8, heists: ['store', 'van'], spots: ['behind a container stack', 'in a loading bay', 'by the night ferry ramp', 'under a gantry crane'] },
    oldtown: { wealth: 2, patrol: 1.0, heists: ['store', 'pawn'], spots: ['in a cobbled alley', 'outside a late bar', 'by a laundromat', 'under a broken streetlight'] },
    suburbs: { wealth: 2.6, patrol: 0.9, heists: ['store', 'pawn'], spots: ['in a driveway', 'on a quiet cul-de-sac', 'outside a school gym', 'by a church hall'] },
    downtown: { wealth: 3.4, patrol: 1.35, heists: ['jewel', 'bank'], spots: ['in a hotel garage', 'on a valet stand', 'outside an office tower', 'in a metered bay'] },
    hills: { wealth: 4.2, patrol: 1.2, heists: ['jewel', 'pawn'], spots: ['behind an electric gate', 'in a villa carport', 'outside a country club', 'on a private drive'] },
  };

  const MODELS = [
    { id: 'zip', name: 'Nori Zip 125', cls: 'Scooter', value: 2400, speed: 4, tier: 1, bike: true },
    { id: 'mule', name: 'Kessler Mule', cls: 'Van', value: 4200, speed: 3, tier: 1 },
    { id: 'pico', name: 'Orsa Pico', cls: 'Hatchback', value: 5200, speed: 4, tier: 1 },
    { id: 'strada', name: 'Valk Strada', cls: 'Sedan', value: 9500, speed: 5, tier: 2 },
    { id: 'ranger', name: 'Brennan Ranger', cls: 'Pickup', value: 11500, speed: 5, tier: 2 },
    { id: 'hauler', name: 'Tarsk Hauler', cls: 'Truck', value: 16000, speed: 2, tier: 2 },
    { id: 'kite', name: 'Hoshi Kite R', cls: 'Sport bike', value: 15000, speed: 9, tier: 3, bike: true },
    { id: 'corsa', name: 'Ferro Corsa', cls: 'Coupe', value: 23000, speed: 7, tier: 3 },
    { id: 'tundra', name: 'Albion Tundra', cls: 'SUV', value: 27000, speed: 5, tier: 3 },
    { id: 'regent', name: 'Albion Regent', cls: 'Luxury', value: 40000, speed: 6, tier: 4 },
    { id: 'marlowe', name: 'Marlowe GT', cls: 'Sports', value: 56000, speed: 8, tier: 4 },
    { id: 'vento', name: 'Aurelio Vento', cls: 'Supercar', value: 125000, speed: 10, tier: 5 },
    { id: 'phantom', name: 'Sterling Nocturne', cls: 'Limousine', value: 98000, speed: 6, tier: 5 },
  ];
  const modelDef = (id) => MODELS.find((m) => m.id === id);

  const TOOLS = {
    picks: { name: 'Lock pick set', price: 350, desc: '+15% when picking locks.' },
    wirekit: { name: 'Hotwire kit', price: 450, desc: '+15% when hotwiring an ignition.' },
    puller: { name: 'Slide hammer', price: 300, desc: '+15% when punching out an ignition.' },
    scanner: { name: 'Alarm scanner', price: 900, desc: '+15% bypassing alarms and laser grids.' },
    saw: { name: 'Cordless saw', price: 650, desc: '+15% cutting chains and wheel locks.' },
    sniffer: { name: 'Tracker sniffer', price: 2200, desc: '+15% finding hidden GPS trackers.' },
    radio: { name: 'Police scanner', price: 1800, desc: 'You hear the patrols coming: all alert gains are 20% lower.' },
    cloner: { name: 'Fob cloner', price: 4500, desc: '+15% beating engine immobilizers.' },
    looper: { name: 'Camera looper', price: 3000, desc: '+15% looping security cameras.' },
    vest: { name: 'Kevlar vests', price: 2500, desc: '+15% when taking control by force. Halves injuries.' },
    drill: { name: 'Safe drill', price: 4000, desc: '+15% cracking safes quietly.' },
    lance: { name: 'Thermal lance', price: 9000, desc: '+15% burning through safes.' },
  };

  // Steps of an operation. Each option: skill used (null = no check), d = difficulty modifier,
  // noise/time feed the alert meter, tool gives a bonus, risky options can injure on failure.
  const STEPS = {
    door: { name: 'Door lock', text: 'The doors are locked.', opts: [
      { k: 'pick', label: 'Pick the lock', skill: 'locks', d: 0, noise: 3, time: 10, tool: 'picks' },
      { k: 'smash', label: 'Smash a window', skill: 'muscle', d: -3, noise: 20, time: 3, dmg: 6, risky: true }] },
    chain: { name: 'Chain lock', text: 'A heavy chain loops the back wheel round a lamppost.', opts: [
      { k: 'cut', label: 'Cut the chain', skill: 'muscle', d: -1, noise: 12, time: 7, tool: 'saw' },
      { k: 'pick', label: 'Pick the padlock', skill: 'locks', d: 1, noise: 2, time: 12, tool: 'picks' }] },
    alarm: { name: 'Alarm', text: 'A blinking LED on the dash: the alarm is armed.', opts: [
      { k: 'bypass', label: 'Bypass the sensors', skill: 'tech', d: 0, noise: 2, time: 12, tool: 'scanner' },
      { k: 'rip', label: 'Rip out the siren', skill: 'muscle', d: -1, noise: 14, time: 5, dmg: 3 }] },
    wheellock: { name: 'Steering lock', text: 'A steel bar clamps the steering wheel.', opts: [
      { k: 'saw', label: 'Saw through the bar', skill: 'muscle', d: -1, noise: 12, time: 8, tool: 'saw' },
      { k: 'pick', label: 'Pick it open', skill: 'locks', d: 1, noise: 2, time: 14, tool: 'picks' }] },
    ignition: { name: 'Ignition', text: 'No key. Time to start it the hard way.', opts: [
      { k: 'hotwire', label: 'Hotwire it', skill: 'tech', d: 0, noise: 2, time: 12, tool: 'wirekit' },
      { k: 'punch', label: 'Punch the cylinder', skill: 'muscle', d: -2, noise: 9, time: 6, tool: 'puller', dmg: 4 }] },
    immobilizer: { name: 'Immobilizer', text: 'The engine turns over and dies. The immobilizer wants its key.', opts: [
      { k: 'clone', label: 'Clone the key fob', skill: 'tech', d: 1, noise: 1, time: 14, tool: 'cloner' },
      { k: 'reflash', label: 'Reflash the engine computer', skill: 'tech', d: 3, noise: 3, time: 20 }] },
    tracker: { name: 'GPS tracker', text: 'Cars like this often carry a hidden GPS tracker.', opts: [
      { k: 'sweep', label: 'Sweep the car for it', skill: 'tech', d: 0, noise: 1, time: 14, tool: 'sniffer' },
      { k: 'ignore', label: 'Risk it and go', skill: null, noise: 0, time: 0, tracked: true }] },
    witness: { name: 'Witness', text: 'Someone walking a dog has stopped to watch you.', opts: [
      { k: 'talk', label: '"Locked my keys in, again."', skill: 'cool', d: 0, noise: 0, time: 6 },
      { k: 'wait', label: 'Walk off and wait it out', skill: null, noise: 0, time: 22 },
      { k: 'scare', label: 'Scare them off', skill: 'muscle', d: -2, noise: 16, time: 4 }] },

    h_entry: { name: 'Getting in', text: 'Staff, a few customers, and a door between you and them.', opts: [
      { k: 'walk', label: 'Walk in like a customer', skill: 'cool', d: 0, noise: 1, time: 6 },
      { k: 'back', label: 'Pick the back door', skill: 'locks', d: 0, noise: 3, time: 10, tool: 'picks' },
      { k: 'force', label: 'Kick in the side door', skill: 'muscle', d: -1, noise: 14, time: 4, risky: true }] },
    h_cams: { name: 'Cameras', text: 'Domes in every corner, recording to a box in the back.', opts: [
      { k: 'loop', label: 'Loop the camera feed', skill: 'tech', d: 0, noise: 0, time: 10, tool: 'looper' },
      { k: 'rush', label: 'Masks on, ignore them', skill: null, noise: 18, time: 2 }] },
    h_room: { name: 'The room', text: 'Everyone inside needs to stay calm and away from the panic button.', opts: [
      { k: 'command', label: 'Take control by force', skill: 'muscle', d: 0, noise: 10, time: 5, tool: 'vest', risky: true },
      { k: 'talk', label: 'Keep it polite and quick', skill: 'cool', d: 1, noise: 2, time: 8 }] },
    h_safe: { name: 'The safe', text: 'The real money sits behind a steel door.', opts: [
      { k: 'crack', label: 'Crack the combination', skill: 'locks', d: 1, noise: 2, time: 18, tool: 'drill' },
      { k: 'cut', label: 'Cut it open', skill: 'muscle', d: 0, noise: 14, time: 12, tool: 'lance', risky: true }] },
    h_case: { name: 'Display cases', text: 'Rings and watches under toughened glass.', opts: [
      { k: 'smash', label: 'Hammer the glass', skill: 'muscle', d: -2, noise: 16, time: 3 },
      { k: 'pick', label: 'Pick the case locks', skill: 'locks', d: 0, noise: 3, time: 9, tool: 'picks' }] },
    h_ambush: { name: 'The van', text: 'The armored van takes the same back road every night.', opts: [
      { k: 'block', label: 'Box it in with your car', skill: 'wheels', d: 0, noise: 8, time: 5, risky: true },
      { k: 'jam', label: 'Jam its radio and fake a breakdown', skill: 'tech', d: 1, noise: 3, time: 9, tool: 'radio' }] },
    h_laser: { name: 'Laser grid', text: 'A web of beams guards the vault corridor.', opts: [
      { k: 'map', label: 'Map and kill the beams', skill: 'tech', d: 1, noise: 0, time: 14, tool: 'scanner' },
      { k: 'crawl', label: 'Thread through them', skill: 'cool', d: 1, noise: 0, time: 16 }] },
    h_grab: { name: 'The haul', text: 'Every extra minute is more money and more sirens.', grab: true, opts: [
      { k: 'grab', label: 'Grab more', skill: null, noise: 5, time: 8, grab: true },
      { k: 'leave', label: 'Leave now', skill: null, noise: 0, time: 0, leave: true }] },

    escape: { name: 'Cops!', text: 'Blue lights at the end of the street. Get out now.', opts: [
      { k: 'drive', label: 'Floor it', skill: 'wheels', d: 0, noise: 0, time: 0, drive: true },
      { k: 'run', label: 'Split up and run', skill: 'cool', d: 1, noise: 0, time: 0 },
      { k: 'fight', label: 'Fight through', skill: 'muscle', d: 2, noise: 0, time: 0, tool: 'vest', risky: true }] },
  };

  const HEISTS = {
    store: { name: 'Corner store', rep: 0, crew: 1, level: 2, loot: [400, 1200], heat: 6, repGain: 1, steps: ['h_entry', 'h_room', 'h_grab'] },
    pawn: { name: 'Pawn shop', rep: 8, crew: 2, level: 3, loot: [2200, 5500], heat: 10, repGain: 3, steps: ['h_entry', 'h_cams', 'h_room', 'h_safe', 'h_grab'] },
    van: { name: 'Armored van', rep: 25, crew: 3, level: 5, loot: [10000, 22000], heat: 18, repGain: 6, steps: ['h_ambush', 'h_room', 'h_safe', 'h_grab'] },
    jewel: { name: 'Jewelry boutique', rep: 35, crew: 2, level: 6, loot: [14000, 32000], heat: 16, repGain: 6, steps: ['h_entry', 'h_cams', 'h_room', 'h_case', 'h_grab'] },
    bank: { name: 'Savings bank', rep: 55, crew: 3, level: 7, loot: [35000, 80000], heat: 25, repGain: 10, steps: ['h_entry', 'h_cams', 'h_room', 'h_safe', 'h_grab'] },
    vault: { name: 'The Meridian Casino vault', rep: 90, crew: 4, level: 9, loot: [450000, 650000], heat: 40, repGain: 25, final: true,
      steps: ['h_entry', 'h_cams', 'h_room', 'h_laser', 'h_safe', 'h_grab'] },
  };

  const FIRST = ['Danny', 'Marta', 'Vic', 'Rosa', 'Theo', 'June', 'Calvin', 'Ines', 'Rory', 'Dee', 'Oskar', 'Lena', 'Mack', 'Priya', 'Sol', 'Hattie', 'Benny', 'Yusuf', 'Clem', 'Nadia', 'Ike', 'Greta', 'Lou', 'Tamsin'];
  const NICK = ['Sparks', 'Ghost', 'Tiny', 'Two-Tone', 'Velvet', 'Wrench', 'Echo', 'Lucky', 'Static', 'Brick', 'Whisper', 'Doc', 'Gears', 'Kettle', 'Ratchet', 'Moth'];
  const LAST = ['Kowalski', 'Reyes', 'Hart', 'Okafor', 'Lindqvist', 'Moreau', 'Bianchi', 'Doyle', 'Santos', 'Novak', 'Crane', 'Achterberg', 'Pike', 'Vance', 'Mbeki', 'Ferreira'];

  const SAFEHOUSE = [
    { name: 'No safehouse', cost: 0 },
    { name: 'Rented bedsit', cost: 4000 },
    { name: 'Warehouse loft', cost: 12000 },
    { name: 'Fortified compound', cost: 30000 },
  ];

  // ---------- state helpers ----------
  const city = () => S.cities[S.city];
  const crewById = (id) => S.crew.find((c) => c.id === id);
  const boss = () => S.crew.find((c) => c.boss);
  const available = (c) => c.status === 'ok' && !c.acted;
  const hasTool = (t) => !!S.tools[t];
  function log(t) { S.log.unshift({ n: S.night, t }); if (S.log.length > 120) S.log.length = 120; }
  function repLevel() { return Math.floor(S.rep); }

  function makeCrew(name, bg, level, isBoss) {
    const b = BACKGROUNDS[bg];
    const skills = {};
    SKILLS.forEach((s) => { skills[s] = clamp(1 + ri(0, 1) + Math.floor(level / 2), 1, 10); });
    skills[b.skill] = clamp(skills[b.skill] + 2 + level + (isBoss ? 1 : ri(0, 1)), 1, 9);
    const total = SKILLS.reduce((a, s) => a + skills[s], 0);
    const xp = {}; SKILLS.forEach((s) => { xp[s] = 0; });
    return { id: uid('c'), name, bg, boss: !!isBoss, skills, xp, status: 'ok', nights: 0, acted: false,
      wage: isBoss ? 0 : 15 + total * 6, fee: isBoss ? 0 : 200 + total * 70 };
  }
  function randomName() { return `${pick(FIRST)} "${pick(NICK)}" ${pick(LAST)}`; }

  function newGame(name, bg, seed) {
    S = {
      v: 1, seed: (seed >>> 0) || ((Date.now() ^ 0x5bd1e995) >>> 0), nextId: 1, night: 1, cash: 1500, rep: 0, strikes: 0,
      city: 'ardent', crew: [], tools: {}, cities: {}, debt: { amount: 3000, due: 10 }, contracts: [], recruits: [],
      log: [], op: null, won: false, over: false, pink: null,
      stats: { cars: 0, heists: 0, earned: 0, arrests: 0, races: 0, raceWins: 0 },
    };
    CITIES.forEach((c) => { S.cities[c.id] = { heat: 0, garage: [], slots: 2, safe: 0, districts: [] }; });
    S.crew.push(makeCrew(name || 'You', BACKGROUNDS[bg] ? bg : 'wheelman', 2, true));
    const rookie = makeCrew(randomName(), pick(Object.keys(BACKGROUNDS).filter((k) => k !== bg)), 0, false);
    S.crew.push(rookie);
    genTargets();
    refreshRecruits();
    while (S.contracts.length < 3) S.contracts.push(makeContract());
    log(`You arrive in Port Ardent with ${money(S.cash)}, one rookie (${rookie.name}) and a ${money(S.debt.amount)} debt to Mother Kestrel, due on night ${S.debt.due}.`);
    return S;
  }

  // ---------- targets ----------
  function pickModel(wealth, ci) {
    const center = wealth + ci * 0.35;
    const weights = MODELS.map((m) => Math.exp(-Math.pow(m.tier - center, 2) / 1.4));
    let r = rnd() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < MODELS.length; i++) { r -= weights[i]; if (r <= 0) return MODELS[i]; }
    return MODELS[MODELS.length - 1];
  }
  function layersFor(m) {
    const t = m.tier; const L = [];
    if (m.bike) {
      L.push('chain');
      if (t >= 3 && rnd() < 0.5) L.push('alarm');
      L.push('ignition');
      if (t >= 3 && rnd() < 0.4) L.push('tracker');
    } else {
      L.push('door');
      if (t >= 2 || rnd() < 0.3) L.push('alarm');
      if (t >= 2 && rnd() < 0.12 * t) L.push('wheellock');
      L.push('ignition');
      if (t >= 3 && rnd() < 0.25 + 0.2 * (t - 3)) L.push('immobilizer');
      if (t >= 2 && rnd() < 0.15 * t) L.push('tracker');
    }
    return L.map((id) => ({ id, d: clamp(Math.round(t * 1.5 + rnd() * 2 + (id === 'immobilizer' ? 1 : 0)), 1, 10) }));
  }
  function genTargets() {
    const ci = cityIdx(S.city);
    const def = cityDef(S.city);
    city().districts = def.districts.map(([name, type], di) => {
      const dt = DISTRICT_TYPES[type];
      const cars = [];
      for (let i = 0; i < 3; i++) {
        const m = pickModel(dt.wealth, ci);
        cars.push({ id: uid('t'), model: m.id, cond: ri(55, 100), spot: pick(dt.spots), layers: layersFor(m), done: false });
      }
      let ht = pick(dt.heists);
      if (S.city === 'cinder' && type === 'downtown') ht = 'vault';
      return { name, type, cars, heist: { id: uid('h'), type: ht, done: false } };
    });
    const pm = pickModel(2.5 + ci * 0.5, ci);
    S.pink = { model: pm.id, cond: ri(70, 100), wheels: clamp(3 + ci + ri(0, 3), 1, 10), paint: uid('p') };
  }
  function findTarget(id) {
    for (const [di, d] of city().districts.entries()) {
      const c = d.cars.find((x) => x.id === id);
      if (c) return { kind: 'car', t: c, d, di };
      if (d.heist.id === id) return { kind: 'heist', t: d.heist, d, di };
    }
    return null;
  }

  // ---------- operations ----------
  function alertMult(dtype) {
    const dt = DISTRICT_TYPES[dtype];
    return dt.patrol * cityDef(S.city).police * (1 + city().heat / 150) * (hasTool('radio') ? 0.8 : 1);
  }
  function partyMembers(op) { return op.party.map(crewById).filter((c) => c && c.status === 'ok'); }
  function bestAt(op, skill) {
    let best = null;
    partyMembers(op).forEach((c) => { if (!best || c.skills[skill] > best.skills[skill]) best = c; });
    return best;
  }
  function chanceOf(skillVal, diff, bonus) { return clamp(Math.round(55 + 9 * (skillVal - diff) + bonus), 5, 97); }

  function startOp(targetId, partyIds, getawayId) {
    if (S.op) return { ok: false, msg: 'Finish the current job first.' };
    const f = findTarget(targetId);
    if (!f || f.t.done) return { ok: false, msg: 'That target is gone.' };
    const party = partyIds.map(crewById).filter((c) => c && available(c));
    if (!party.length) return { ok: false, msg: 'Pick at least one available crew member.' };
    const op = { kind: f.kind, target: targetId, dtype: f.d.type, district: f.d.name, party: party.map((c) => c.id),
      i: 0, alert: Math.round(city().heat / 5), steps: [], escape: false, loot: 0, grabs: 0, dmg: 0, tracked: false,
      getaway: null, log: [], status: 'active', result: null };
    if (f.kind === 'car') {
      if (party.length > 2) return { ok: false, msg: 'Two people at most on a car job.' };
      if (city().garage.length >= city().slots) return { ok: false, msg: 'Your garage here is full. Sell a car or buy a slot first.' };
      const m = modelDef(f.t.model);
      op.title = `${m.name} ${f.t.spot}`;
      op.steps = f.t.layers.map((l) => ({ id: l.id, d: l.d }));
      if (rnd() < 0.25) op.steps.splice(ri(0, op.steps.length - 1), 0, { id: 'witness', d: clamp(Math.round(DISTRICT_TYPES[f.d.type].wealth + 2), 1, 10) });
    } else {
      const h = HEISTS[f.t.type];
      if (S.rep < h.rep) return { ok: false, msg: `You need ${h.rep} reputation for this job.` };
      if (party.length < h.crew) return { ok: false, msg: `This job needs at least ${h.crew} crew.` };
      if (party.length > 4) return { ok: false, msg: 'Four people at most on a heist.' };
      op.title = `${h.name}, ${f.d.name}`;
      op.steps = h.steps.map((id) => ({ id, d: h.level }));
      op.maxLoot = ri(h.loot[0], h.loot[1]) * cityDef(S.city).price;
      if (getawayId) {
        const car = city().garage.find((c) => c.id === getawayId);
        if (car) op.getaway = car.id;
      }
      if (h.steps.includes('h_ambush') && !op.getaway) return { ok: false, msg: 'You need a getaway car from your garage to box in the van.' };
    }
    party.forEach((c) => { c.acted = true; });
    S.op = op;
    op.log.push(`${party.map((c) => c.name.split(' ')[0]).join(' and ')} ${party.length > 1 ? 'head' : 'heads'} out to ${f.d.name}.`);
    return { ok: true };
  }

  function curStep(op) { return op.escape ? { id: 'escape', d: escapeDiff(op) } : op.steps[op.i]; }
  function escapeDiff(op) { return clamp(Math.round(2 + alertMult(op.dtype) * 2.2 + cityIdx(S.city) * 0.6), 1, 10); }
  function running(op) {
    if (op.kind === 'car') return !op.steps.slice(op.i).some((s) => s.id === 'ignition' || s.id === 'immobilizer');
    return !!op.getaway;
  }
  function driveBonus(op) {
    if (op.kind === 'car') { const m = modelDef(findTarget(op.target).t.model); return m.speed * 3; }
    const car = city().garage.find((c) => c.id === op.getaway);
    return car ? (modelDef(car.model).speed + car.tune) * 3 : 0;
  }

  // Options for the current step, with chances worked out for the UI.
  function options(op) {
    op = op || S.op;
    if (!op || op.status !== 'active') return [];
    const st = curStep(op); const def = STEPS[st.id];
    return def.opts.map((o) => {
      const r = Object.assign({}, o);
      if (o.drive && !running(op)) { r.disabled = op.kind === 'car' ? 'The engine is not running yet.' : 'No getaway car.'; }
      if (o.grab && op.grabs >= 4) r.disabled = 'Nothing left to take.';
      if (o.leave && op.grabs === 0) r.disabled = 'Grab something first, or call it off.';
      if (o.skill) {
        const who = bestAt(op, o.skill);
        const bonus = (o.tool && hasTool(o.tool) ? 15 : 0) + (o.drive ? driveBonus(op) : 0);
        r.who = who ? who.name : null;
        r.skillVal = who ? who.skills[o.skill] : 0;
        r.chance = chanceOf(r.skillVal, st.d + (o.d || 0), bonus);
        r.toolUsed = o.tool && hasTool(o.tool) ? TOOLS[o.tool].name : null;
      } else r.chance = 100;
      r.alertGain = Math.round((o.noise + o.time * 0.5) * alertMult(op.dtype));
      return r;
    });
  }

  function gainXp(c, skill, diff) {
    c.xp[skill] += 1 + diff / 4;
    const need = c.skills[skill] * 3;
    if (c.skills[skill] < 10 && c.xp[skill] >= need) {
      c.xp[skill] -= need; c.skills[skill]++;
      return `${c.name.split(' ')[0]} improves ${SKILL_NAMES[skill]} to ${c.skills[skill]}.`;
    }
    return null;
  }
  function injure(c, nights) {
    if (!c || c.status !== 'ok') return null;
    if (hasTool('vest') && rnd() < 0.5) return `${c.name.split(' ')[0]}'s vest stops the worst of it.`;
    c.status = 'hurt'; c.nights = nights;
    return `${c.name} is hurt and out for ${nights} nights.`;
  }
  function arrest(c) {
    c.status = 'jail'; c.nights = ri(3, 6) + (c.boss ? 2 : 0);
    S.stats.arrests++;
    S.rep = Math.max(0, S.rep - 2);
    let msg = `${c.name} is arrested: ${c.nights} nights inside unless the lawyer posts bail.`;
    if (c.boss) {
      S.strikes++;
      msg += ` That's strike ${S.strikes} of 3.`;
      if (S.strikes >= 3) { S.over = true; msg += ' Three strikes: the judge throws away the key.'; }
    }
    log(msg);
    return msg;
  }

  function choose(k) {
    const op = S.op;
    if (!op || op.status !== 'active') return { ok: false };
    const st = curStep(op);
    const o = options(op).find((x) => x.k === k);
    if (!o || o.disabled) return { ok: false, msg: o && o.disabled };
    const lines = [];
    op.alert += o.alertGain;

    if (o.leave) return finish(op, 'clean', lines);
    if (o.grab) {
      const chunk = Math.round(op.maxLoot / 4 * (0.8 + rnd() * 0.4));
      op.loot += chunk; op.grabs++;
      lines.push(`You bag another ${money(chunk)}. Total ${money(op.loot)}.`);
    } else if (!o.skill) {
      if (o.tracked) { op.tracked = true; lines.push('You leave the tracker where it is, if there is one.'); }
      else lines.push(`${o.label}: done.`);
      if (!op.escape) op.i++;
    } else {
      const who = bestAt(op, o.skill);
      const ok = rnd() * 100 < o.chance;
      if (op.escape) return resolveEscape(op, o, ok, who, lines);
      if (ok) {
        lines.push(`${who.name.split(' ')[0]}: ${o.label.toLowerCase()}, success.`);
        const up = gainXp(who, o.skill, st.d + (o.d || 0)); if (up) lines.push(up);
        if (o.dmg) op.dmg += o.dmg;
        op.i++;
      } else {
        op.alert += Math.round((8 + o.noise / 2) * alertMult(op.dtype));
        lines.push(`${who.name.split(' ')[0]} fails to ${o.label.toLowerCase()}. It got louder.`);
        if (o.risky && rnd() < 0.3) { const m = injure(who, ri(2, 4)); if (m) lines.push(m); }
      }
    }
    if (op.alert >= 100 && !op.escape) {
      op.escape = true; op.alert = 100;
      lines.push('Somebody called it in. Patrol cars are on the way!');
    } else if (!op.escape && op.i >= op.steps.length) {
      return finish(op, 'clean', lines);
    }
    if (partyMembers(op).length === 0) return finish(op, 'fail', lines);
    op.log.push(...lines);
    return { ok: true, lines };
  }

  function resolveEscape(op, o, ok, who, lines) {
    if (ok) {
      lines.push(`${who.name.split(' ')[0]}: ${o.label.toLowerCase()}. You lose them!`);
      gainXp(who, o.skill, escapeDiff(op));
      if (o.drive) return finish(op, 'chased', lines);
      return finish(op, 'onfoot', lines);
    }
    const members = partyMembers(op);
    const caught = pick(members);
    if (rnd() < 0.35) {
      lines.push(`${caught.name.split(' ')[0]} goes over a fence and gets away, but drops everything.`);
      const m = injure(caught, ri(1, 3)); if (m) lines.push(m);
      return finish(op, 'fail', lines);
    }
    lines.push(arrest(caught));
    if (o.k === 'fight') { const other = members.find((c) => c !== caught); if (other) { const m = injure(other, ri(2, 4)); if (m) lines.push(m); } }
    return finish(op, 'busted', lines);
  }

  function finish(op, how, lines) {
    const f = findTarget(op.target);
    const c = city();
    const res = { how, title: op.title, cash: 0, car: null, rep: 0, heat: 0 };
    if (f) f.t.done = true;
    let heat = Math.round(op.alert / 8);
    if (op.kind === 'car') {
      const m = modelDef(f.t.model);
      heat += 2 + m.tier;
      if (how === 'clean' || how === 'chased') {
        const car = { id: uid('v'), model: m.id, cond: clamp(f.t.cond - op.dmg - (how === 'chased' ? ri(5, 15) : 0), 10, 100),
          hot: how === 'chased' ? 5 : 3, tracked: op.tracked && f.t.layers.some((l) => l.id === 'tracker'), tune: 0, paint: f.t.id };
        c.garage.push(car);
        res.car = car; res.rep = m.tier; S.stats.cars++;
        lines.push(`The ${m.name} is in your garage (condition ${car.cond}%).`);
      } else if (how === 'onfoot') lines.push(`You got away, but the ${m.name} stays behind.`);
      else lines.push(`The ${m.name} stays where it was.`);
    } else {
      const h = HEISTS[f.t.type];
      heat += h.heat;
      let loot = op.loot;
      if (how === 'onfoot') loot = Math.round(loot * 0.6);
      if (how === 'busted') loot = Math.round(loot * 0.3);
      if (how === 'fail') loot = 0;
      S.cash += loot; S.stats.earned += loot; res.cash = loot;
      if (loot > 0) { res.rep = h.repGain; S.stats.heists++; }
      if (op.getaway && (how === 'chased' || how === 'busted')) {
        const car = c.garage.find((x) => x.id === op.getaway);
        if (car) { car.hot = Math.max(car.hot, 4); car.cond = clamp(car.cond - ri(5, 15), 10, 100); }
      }
      if (loot > 0) lines.push(`You walk away with ${money(loot)}.`);
      if (h.final && loot > 0 && how !== 'busted') {
        S.won = true; res.won = true;
        lines.push('The Meridian vault is empty. Every crew on the coast will be telling this story for years.');
      }
    }
    if (how === 'chased' || how === 'busted') heat += 10;
    c.heat = clamp(c.heat + heat, 0, 100);
    S.rep += res.rep;
    res.heat = heat;
    op.status = 'done'; op.result = res;
    op.log.push(...lines);
    log(`${op.title}: ${({ clean: 'clean job', chased: 'got away after a chase', onfoot: 'escaped on foot', busted: 'went wrong', fail: 'failed' })[how]}.${res.cash ? ' ' + money(res.cash) + '.' : ''}`);
    return { ok: true, lines, done: true };
  }

  function abort() {
    const op = S.op;
    if (!op || op.status !== 'active') return { ok: false };
    if (op.escape) return { ok: false, msg: 'Too late to walk away. The police are here.' };
    const f = findTarget(op.target);
    if (op.i > 0 || op.grabs > 0) { if (f) f.t.done = true; city().heat = clamp(city().heat + 3, 0, 100); }
    if (op.kind === 'heist' && op.loot > 0) return finish(op, 'clean', ['You cut it short and leave with what you have.']);
    op.status = 'done'; op.result = { how: 'abort', title: op.title, cash: 0, rep: 0, heat: 0 };
    op.log.push('You call it off and slip away.');
    log(`${op.title}: called off.`);
    return { ok: true, done: true };
  }
  function closeOp() { if (S.op && S.op.status === 'done') S.op = null; }

  // ---------- garage ----------
  function carValue(car) { return modelDef(car.model).value * car.cond / 100 * (1 + 0.08 * car.tune) * cityDef(S.city).price; }
  function findCar(id) { return city().garage.find((c) => c.id === id); }
  function removeCar(id) { const g = city().garage; g.splice(g.findIndex((c) => c.id === id), 1); }
  function quote(id) {
    const car = findCar(id); if (!car) return null;
    const v = carValue(car); const m = modelDef(car.model);
    return {
      fence: car.tracked ? null : Math.round(v * (car.hot > 0 ? 0.45 : 0.65)),
      chop: Math.round(v * 0.35),
      respray: Math.max(300, Math.round(m.value * 0.08)),
      repair: car.cond >= 100 ? 0 : Math.max(150, Math.round((100 - car.cond) * m.value * 0.003)),
      tune: car.tune >= 3 ? null : Math.max(800, Math.round(m.value * 0.1 * (car.tune + 1))),
    };
  }
  function sellCar(id, how) {
    const car = findCar(id); const q = quote(id);
    if (!car) return { ok: false };
    const price = how === 'chop' ? q.chop : q.fence;
    if (price == null) return { ok: false, msg: 'The fence finds the tracker and wants nothing to do with it. Chop it or sweep it at the body shop.' };
    S.cash += price; S.stats.earned += price; removeCar(id);
    const m = modelDef(car.model);
    log(`${how === 'chop' ? 'Chopped' : 'Sold'} the ${m.name} for ${money(price)}.`);
    return { ok: true, msg: `${m.name} ${how === 'chop' ? 'stripped for parts' : 'sold'}: ${money(price)}.` };
  }
  function service(id, what) {
    const car = findCar(id); const q = quote(id);
    if (!car) return { ok: false };
    const cost = q[what];
    if (cost == null || cost === 0) return { ok: false, msg: 'Nothing to do.' };
    if (S.cash < cost) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= cost;
    if (what === 'respray') { car.hot = 0; car.tracked = false; car.paint = `${car.id}-r${S.night}-${S.nextId++}`; }
    if (what === 'repair') car.cond = 100;
    if (what === 'tune') car.tune++;
    return { ok: true, msg: `${({ respray: 'New paint, new plates, tracker gone.', repair: 'Good as new.', tune: `Tuned to stage ${car.tune}.` })[what]}` };
  }
  function buySlot() {
    const cost = 2500 * (city().slots - 1);
    if (city().slots >= 8) return { ok: false, msg: 'This garage is as big as it gets.' };
    if (S.cash < cost) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= cost; city().slots++;
    return { ok: true, msg: `Garage space here: ${city().slots} cars.` };
  }
  const slotCost = () => 2500 * (city().slots - 1);

  // ---------- contracts ----------
  function makeContract() {
    const ci = cityIdx(S.city);
    const m = pickModel(2 + ci * 0.5 + rnd() * 1.5, ci);
    const byClass = rnd() < 0.5;
    const fixers = ['Mother Kestrel', 'Salazar the Fixer', 'A man in a grey Regent', 'The Brennan brothers', 'Auntie Fen'];
    return { id: uid('k'), from: pick(fixers), cls: byClass ? m.cls : null, model: byClass ? null : m.id,
      mult: byClass ? 1.4 : 1.8, due: S.night + ri(4, 8) };
  }
  function contractFits(k, car) { return !car.tracked && (k.model ? car.model === k.model : modelDef(car.model).cls === k.cls); }
  function deliver(contractId, carId) {
    const k = S.contracts.find((x) => x.id === contractId); const car = findCar(carId);
    if (!k || !car) return { ok: false };
    if (!contractFits(k, car)) return { ok: false, msg: car.tracked ? 'The buyer will not touch a tracked car.' : 'That is not what they asked for.' };
    const pay = Math.round(carValue(car) * k.mult);
    S.cash += pay; S.stats.earned += pay; S.rep += 2; removeCar(carId);
    S.contracts = S.contracts.filter((x) => x !== k);
    log(`Delivered a ${modelDef(car.model).name} to ${k.from} for ${money(pay)}.`);
    return { ok: true, msg: `${k.from} pays ${money(pay)}. (+2 rep)` };
  }

  // ---------- crew & town ----------
  function refreshRecruits() {
    const lvl = Math.min(6, Math.floor(S.rep / 15));
    S.recruits = [0, 1, 2].map(() => makeCrew(randomName(), pick(Object.keys(BACKGROUNDS)), ri(Math.max(0, lvl - 1), lvl + 1), false));
  }
  function hire(id) {
    const r = S.recruits.find((x) => x.id === id);
    if (!r) return { ok: false };
    if (S.crew.length >= 6) return { ok: false, msg: 'Six is the most you can keep together.' };
    if (S.cash < r.fee) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= r.fee; r.acted = true; S.crew.push(r); S.recruits = S.recruits.filter((x) => x !== r);
    log(`Hired ${r.name}.`);
    return { ok: true, msg: `${r.name} joins the crew. They start tomorrow night.` };
  }
  function fire(id) {
    const c = crewById(id);
    if (!c || c.boss) return { ok: false };
    if (S.op && S.op.party.includes(id)) return { ok: false, msg: 'Not in the middle of a job.' };
    S.crew = S.crew.filter((x) => x !== c);
    log(`${c.name} leaves the crew.`);
    return { ok: true, msg: `${c.name} is gone.` };
  }
  const healCost = (c) => 300 * c.nights;
  const bailCost = (c) => Math.round(900 * c.nights * (c.boss ? 2 : 1) * (1 + cityIdx(S.city) * 0.2));
  function heal(id) {
    const c = crewById(id); if (!c || c.status !== 'hurt') return { ok: false };
    const cost = healCost(c); if (S.cash < cost) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= cost; c.status = 'ok'; c.nights = 0; c.acted = true;
    return { ok: true, msg: `${c.name} is patched up and back tomorrow.` };
  }
  function bail(id) {
    const c = crewById(id); if (!c || c.status !== 'jail') return { ok: false };
    const cost = bailCost(c); if (S.cash < cost) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= cost; c.status = 'ok'; c.nights = 0; c.acted = true;
    city().heat = clamp(city().heat + 4, 0, 100);
    return { ok: true, msg: `The lawyer gets ${c.name} out. They are back tomorrow.` };
  }
  function buyTool(id) {
    const t = TOOLS[id]; if (!t || S.tools[id]) return { ok: false };
    if (S.cash < t.price) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= t.price; S.tools[id] = true;
    return { ok: true, msg: `Bought: ${t.name}.` };
  }
  function upgradeSafehouse() {
    const c = city(); const next = SAFEHOUSE[c.safe + 1];
    if (!next) return { ok: false, msg: 'Already the best in town.' };
    if (S.cash < next.cost) return { ok: false, msg: 'Not enough cash.' };
    S.cash -= next.cost; c.safe++;
    return { ok: true, msg: `Moved into a ${next.name.toLowerCase()}.` };
  }
  function lendLimit() { return Math.max(0, 2000 + Math.floor(S.rep) * 150 - S.debt.amount); }
  function borrow(amount) {
    amount = Math.floor(amount);
    if (amount <= 0 || amount > lendLimit()) return { ok: false, msg: 'Mother Kestrel will not lend that much.' };
    if (S.debt.amount <= 0) S.debt.due = S.night + 8;
    S.cash += amount; S.debt.amount += Math.round(amount * 1.25);
    log(`Borrowed ${money(amount)}. You owe ${money(S.debt.amount)} by night ${S.debt.due}.`);
    return { ok: true, msg: `You owe ${money(S.debt.amount)} by night ${S.debt.due}.` };
  }
  function repay(amount) {
    amount = Math.min(Math.floor(amount), S.debt.amount, Math.floor(S.cash));
    if (amount <= 0) return { ok: false, msg: 'Nothing to pay.' };
    S.cash -= amount; S.debt.amount -= amount;
    if (S.debt.amount <= 0) { S.debt.amount = 0; log('Debt to Mother Kestrel paid off.'); }
    return { ok: true, msg: S.debt.amount ? `Paid ${money(amount)}. ${money(S.debt.amount)} left.` : 'Debt cleared. Mother Kestrel smiles.' };
  }

  // ---------- racing ----------
  const RACES = {
    club: { name: 'Back-street sprint', fee: 500, prize: 1600, opp: [40, 70], rep: 1 },
    pro: { name: 'Canal Run invitational', fee: 2500, prize: 8000, opp: [60, 95], rep: 3, minRep: 10 },
    pink: { name: 'Pink slips', fee: 0, prize: 0, rep: 4, minRep: 5 },
  };
  function carScore(car, wheels) { const m = modelDef(car.model); return m.speed * car.cond / 100 * 8 + car.tune * 6 + wheels * 6; }
  function raceOdds(kind, carId, driverId) {
    const car = findCar(carId); const d = crewById(driverId);
    if (!car || !d) return 0;
    const me = carScore(car, d.skills.wheels);
    let lo, hi;
    if (kind === 'pink') { const opp = carScore(S.pink, S.pink.wheels); lo = opp; hi = opp + 25; } else { lo = RACES[kind].opp[0]; hi = RACES[kind].opp[1]; }
    // Chance that me + U(0,25) beats U(lo,hi), on a 20x20 grid.
    let wins = 0;
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { if (me + (i + 0.5) * 1.25 > lo + (j + 0.5) / 20 * (hi - lo)) wins++; }
    return Math.round(wins / 4);
  }
  function race(kind, carId, driverId) {
    const r = RACES[kind]; const car = findCar(carId); const d = crewById(driverId);
    if (!r || !car || !d) return { ok: false, msg: 'Pick a car and a driver.' };
    if (!available(d)) return { ok: false, msg: `${d.name} cannot race tonight.` };
    if (r.minRep && S.rep < r.minRep) return { ok: false, msg: `You need ${r.minRep} reputation to get in.` };
    if (kind === 'pink' && !S.pink) return { ok: false, msg: 'No one wants to bet a car tonight.' };
    if (S.cash < r.fee) return { ok: false, msg: 'Not enough cash for the entry fee.' };
    S.cash -= r.fee; d.acted = true; S.stats.races++;
    const me = carScore(car, d.skills.wheels) + rnd() * 25;
    const opp = kind === 'pink' ? carScore(S.pink, S.pink.wheels) + rnd() * 25 : r.opp[0] + rnd() * (r.opp[1] - r.opp[0]);
    car.cond = clamp(car.cond - ri(2, 8), 10, 100);
    if (car.hot > 0) city().heat = clamp(city().heat + 4, 0, 100);
    const up = gainXp(d, 'wheels', 5);
    const win = me > opp;
    let msg;
    if (win) {
      S.stats.raceWins++; S.rep += r.rep;
      if (kind === 'pink') {
        const won = { id: uid('v'), model: S.pink.model, cond: S.pink.cond, hot: 0, tracked: false, tune: 0, paint: S.pink.paint };
        const m = modelDef(won.model);
        if (city().garage.length < city().slots) { city().garage.push(won); msg = `${d.name} wins! The ${m.name} is yours.`; }
        else { const cash = Math.round(m.value * won.cond / 100 * 0.5); S.cash += cash; msg = `${d.name} wins! No room in the garage, so you sell the ${m.name} on the spot for ${money(cash)}.`; }
        S.pink = null;
      } else { S.cash += r.prize; S.stats.earned += r.prize; msg = `${d.name} wins by a nose. Prize: ${money(r.prize)}.`; }
    } else if (kind === 'pink') {
      removeCar(car.id);
      msg = `${d.name} loses, and hands over the keys to the ${modelDef(car.model).name}.`;
    } else msg = `${d.name} finishes behind. Entry fee gone.`;
    if (up) msg += ' ' + up;
    log(`${r.name}: ${msg}`);
    return { ok: true, win, msg };
  }

  // ---------- travel ----------
  function travelCost() { return 150 * S.crew.filter((c) => c.status !== 'jail').length; }
  function canTravel(id) { const d = cityDef(id); return d && S.rep >= d.rep && id !== S.city; }
  function travel(id) {
    if (S.op) return { ok: false, msg: 'Finish the job first.' };
    if (!canTravel(id)) return { ok: false, msg: 'Not yet.' };
    const cost = travelCost();
    if (S.cash < cost) return { ok: false, msg: 'Not enough cash for the tickets.' };
    S.cash -= cost;
    S.city = id;
    log(`The crew takes the night train to ${cityDef(id).name}.`);
    const ev = endNight();
    ev.unshift(`You arrive in ${cityDef(id).name}. ${cityDef(id).blurb}`);
    return { ok: true, events: ev };
  }

  // ---------- night cycle ----------
  function endNight() {
    const ev = [];
    if (S.op) { if (S.op.status === 'active') abort(); S.op = null; }
    // wages
    const wages = S.crew.filter((c) => !c.boss && c.status !== 'jail').reduce((a, c) => a + c.wage, 0);
    if (wages > 0) {
      if (S.cash >= wages) { S.cash -= wages; ev.push(`Wages paid: ${money(wages)}.`); }
      else {
        S.cash = Math.max(0, S.cash);
        const leaving = pick(S.crew.filter((c) => !c.boss));
        S.crew = S.crew.filter((c) => c !== leaving);
        ev.push(`You can't cover wages. ${leaving.name} walks out.`);
      }
    }
    // statuses
    S.crew.forEach((c) => {
      c.acted = false;
      if (c.status !== 'ok' && --c.nights <= 0) { ev.push(c.status === 'jail' ? `${c.name} is released.` : `${c.name} has recovered.`); c.status = 'ok'; c.nights = 0; }
    });
    // garages
    CITIES.forEach((cd) => {
      const c = S.cities[cd.id];
      c.garage.slice().forEach((car) => {
        if (car.hot > 0) car.hot--;
        if (car.tracked && rnd() < 0.35) {
          c.garage = c.garage.filter((x) => x !== car);
          c.heat = clamp(c.heat + 8, 0, 100);
          ev.push(`Police follow a GPS tracker to your ${cd.name} garage and tow away the ${modelDef(car.model).name}.`);
        }
      });
    });
    // raids
    const c = city();
    const raid = clamp((c.heat - 35) / 120 - c.safe * 0.08, 0, 0.6);
    if (rnd() < raid) {
      const seized = c.garage.filter((x) => x.hot > 0);
      c.garage = c.garage.filter((x) => x.hot <= 0);
      const lost = Math.round(S.cash * (0.15 - c.safe * 0.04));
      S.cash -= lost;
      ev.push(`POLICE RAID! They take ${money(lost)}${seized.length ? ` and ${seized.length} hot car${seized.length > 1 ? 's' : ''}` : ''}.`);
      const exposed = S.crew.filter((x) => x.status === 'ok');
      if (c.safe < 2 && exposed.length && rnd() < 0.5 - c.safe * 0.2) ev.push(arrest(pick(exposed)));
      c.heat = clamp(c.heat - 25, 0, 100);
    }
    CITIES.forEach((cd) => { const x = S.cities[cd.id]; x.heat = clamp(x.heat - (5 + x.safe * 2 + (cd.id === S.city ? 0 : 3)), 0, 100); });
    // debt
    if (S.debt.amount > 0 && S.night + 1 >= S.debt.due) {
      S.debt.amount = Math.round(S.debt.amount * 1.2);
      S.debt.due = S.night + 1 + 4;
      const victim = pick(S.crew.filter((x) => x.status === 'ok')) || null;
      ev.push(`Mother Kestrel's collectors pay a visit. The debt grows to ${money(S.debt.amount)}, due night ${S.debt.due}.`);
      if (victim) { victim.status = 'hurt'; victim.nights = 3; ev.push(`${victim.name} takes a beating and is out for 3 nights.`); }
    }
    // contracts
    S.contracts = S.contracts.filter((k) => { if (k.due <= S.night) { ev.push(`${k.from}'s order expired.`); return false; } return true; });
    while (S.contracts.length < 3) S.contracts.push(makeContract());
    ev.forEach((e) => log(e));
    S.night++;
    if (S.night % 3 === 0) refreshRecruits();
    genTargets();
    if (!ev.length) ev.push('A quiet day. Nobody comes knocking.');
    return ev;
  }

  // ---------- persistence ----------
  function save(storage) { try { (storage || root.localStorage).setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }
  function load(storage) {
    try {
      const raw = (storage || root.localStorage).getItem(SAVE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1) return false;
      S = s; return true;
    } catch (e) { return false; }
  }
  function wipe(storage) { try { (storage || root.localStorage).removeItem(SAVE_KEY); } catch (e) { /* ignore */ } S = null; }

  const api = {
    get state() { return S; },
    SKILLS, SKILL_NAMES, BACKGROUNDS, CITIES, DISTRICT_TYPES, MODELS, TOOLS, STEPS, HEISTS, SAFEHOUSE, RACES,
    money, cityDef, cityIdx, modelDef, city, crewById, boss, available, hasTool,
    newGame, startOp, options, choose, abort, closeOp, curStep, running,
    carValue, quote, sellCar, service, buySlot, slotCost, contractFits, deliver,
    hire, fire, heal, bail, healCost, bailCost, buyTool, upgradeSafehouse, lendLimit, borrow, repay,
    race, raceOdds, travel, travelCost, canTravel, endNight, save, load, wipe, repLevel,
  };
  root.Syndicate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
