/* Hillfort Clans — game engine (no DOM). Works in the browser and in Node. */
(function (root) {
  'use strict';

  const RES = ['wood', 'clay', 'iron'];
  const RES_NAME = { wood: 'Timber', clay: 'Clay', iron: 'Iron' };

  // cost = base * cf^(level-1); time (game seconds) = time * tf^(level-1) * 0.95^hallLevel
  const BUILD = {
    hall:     { name: 'Great Hall',     max: 20, cost: [90, 80, 70],     cf: 1.26, time: 600,   tf: 1.2,  pop: 5,  pts: 10, req: {}, desc: 'The seat of your chief. Each level speeds up construction by 5% and unlocks new buildings.' },
    wood:     { name: 'Woodcutters',    max: 25, cost: [50, 60, 40],     cf: 1.25, time: 300,   tf: 1.2,  pop: 5,  pts: 6,  req: {}, desc: 'Fells timber in the surrounding forest.' },
    clay:     { name: 'Clay Pit',       max: 25, cost: [65, 50, 40],     cf: 1.25, time: 300,   tf: 1.2,  pop: 5,  pts: 6,  req: {}, desc: 'Digs clay for walls and huts.' },
    iron:     { name: 'Iron Mine',      max: 25, cost: [75, 65, 70],     cf: 1.25, time: 330,   tf: 1.2,  pop: 6,  pts: 6,  req: {}, desc: 'Smelts iron for weapons.' },
    farm:     { name: 'Farm',           max: 25, cost: [45, 40, 30],     cf: 1.3,  time: 400,   tf: 1.2,  pop: 0,  pts: 5,  req: {}, desc: 'Feeds your people. Buildings and troops need population room.' },
    store:    { name: 'Storehouse',     max: 25, cost: [60, 50, 40],     cf: 1.27, time: 350,   tf: 1.2,  pop: 0,  pts: 6,  req: {}, desc: 'Holds your resources. Production stops when it is full.' },
    cache:    { name: 'Hiding Pit',     max: 10, cost: [50, 60, 50],     cf: 1.25, time: 200,   tf: 1.2,  pop: 2,  pts: 5,  req: {}, desc: 'Hides some of each resource from raiders.' },
    barracks: { name: 'Barracks',       max: 20, cost: [200, 170, 90],   cf: 1.26, time: 900,   tf: 1.2,  pop: 7,  pts: 12, req: { hall: 3 }, desc: 'Trains foot soldiers. Higher levels train faster.' },
    wall:     { name: 'Palisade',       max: 20, cost: [50, 100, 20],    cf: 1.26, time: 1000,  tf: 1.2,  pop: 5,  pts: 8,  req: { barracks: 1 }, desc: 'Each level adds 5% to defence and a flat bonus. Rams knock it down.' },
    forge:    { name: 'Forge',          max: 20, cost: [220, 180, 240],  cf: 1.26, time: 1200,  tf: 1.2,  pop: 8,  pts: 12, req: { hall: 5, barracks: 1 }, desc: 'Forges better weapons. Its level unlocks new units.' },
    market:   { name: 'Market',         max: 15, cost: [100, 100, 100],  cf: 1.26, time: 900,   tf: 1.2,  pop: 10, pts: 8,  req: { hall: 3, store: 2 }, desc: 'Trade one resource for another and send carts to your other villages.' },
    stable:   { name: 'Stable',         max: 15, cost: [270, 240, 260],  cf: 1.26, time: 1800,  tf: 1.2,  pop: 8,  pts: 16, req: { hall: 10, barracks: 5, forge: 5 }, desc: 'Trains riders. Higher levels train faster.' },
    workshop: { name: 'Siege Workshop', max: 10, cost: [300, 240, 260],  cf: 1.26, time: 2400,  tf: 1.2,  pop: 8,  pts: 20, req: { hall: 10, forge: 10 }, desc: 'Builds rams and trebuchets.' },
    council:  { name: 'Elder Council',  max: 1,  cost: [8000, 10000, 8000], cf: 2, time: 10000, tf: 1, pop: 80, pts: 512, req: { hall: 10, forge: 10, market: 3 }, desc: 'Lets you raise Chieftains, who win over other villages.' },
  };
  const BUILD_KEYS = Object.keys(BUILD);

  // def = [vs foot, vs riders, vs archers]; speed = game minutes per tile
  const UNITS = {
    pike:   { name: 'Pikeman',      cls: 'inf',   cost: [50, 30, 10],    pop: 1,   att: 10,  def: [15, 45, 20],    speed: 18, carry: 25, b: 'barracks', bl: 1,  forge: 0,  time: 150,  desc: 'Cheap defender, strong against riders.' },
    shield: { name: 'Shieldbearer', cls: 'inf',   cost: [30, 30, 70],    pop: 1,   att: 25,  def: [50, 15, 40],    speed: 22, carry: 15, b: 'barracks', bl: 1,  forge: 1,  time: 220,  desc: 'Sturdy defender against foot and archers.' },
    axe:    { name: 'Raider',       cls: 'inf',   cost: [60, 30, 40],    pop: 1,   att: 40,  def: [10, 5, 10],     speed: 18, carry: 10, b: 'barracks', bl: 1,  forge: 2,  time: 200,  desc: 'Axe-wielding attacker. Weak in defence.' },
    bow:    { name: 'Bowman',       cls: 'arch',  cost: [100, 30, 60],   pop: 1,   att: 15,  def: [50, 40, 5],     speed: 18, carry: 10, b: 'barracks', bl: 5,  forge: 5,  time: 250,  desc: 'Defends well from behind the palisade.' },
    scout:  { name: 'Outrider',     cls: 'scout', cost: [50, 50, 20],    pop: 2,   att: 0,   def: [2, 1, 2],       speed: 9,  carry: 0,  b: 'stable',   bl: 1,  forge: 5,  time: 180,  desc: 'Spies on villages: resources, buildings and troops.' },
    rider:  { name: 'Horseman',     cls: 'cav',   cost: [125, 100, 250], pop: 4,   att: 130, def: [30, 40, 30],    speed: 10, carry: 80, b: 'stable',   bl: 3,  forge: 7,  time: 360,  desc: 'Fast raider with big saddlebags.' },
    harch:  { name: 'Horse Archer', cls: 'arch',  cost: [250, 100, 150], pop: 5,   att: 120, def: [40, 30, 50],    speed: 10, carry: 50, b: 'stable',   bl: 5,  forge: 10, time: 450,  desc: 'Mounted archer. Shoots past shields.' },
    lancer: { name: 'Lancer',       cls: 'cav',   cost: [200, 150, 600], pop: 6,   att: 150, def: [200, 80, 180],  speed: 11, carry: 50, b: 'stable',   bl: 10, forge: 15, time: 600,  desc: 'Heavy rider, good at both attack and defence.' },
    ram:    { name: 'Ram',          cls: 'siege', cost: [300, 200, 200], pop: 5,   att: 2,   def: [20, 50, 20],    speed: 30, carry: 0,  b: 'workshop', bl: 1,  forge: 10, time: 900,  desc: 'Batters down the palisade.' },
    treb:   { name: 'Trebuchet',    cls: 'siege', cost: [320, 400, 100], pop: 8,   att: 100, def: [100, 50, 100],  speed: 30, carry: 0,  b: 'workshop', bl: 2,  forge: 12, time: 1200, desc: 'Smashes a building of your choice.' },
    chief:  { name: 'Chieftain',    cls: 'chief', cost: [12000, 15000, 12000], pop: 100, att: 30, def: [100, 50, 100], speed: 35, carry: 0, b: 'council', bl: 1, forge: 0, time: 3600, desc: 'Lowers loyalty by 20–35 when he wins. At 0 the village is yours.' },
  };
  const UNIT_KEYS = Object.keys(UNITS);
  const RECRUIT_BUILDINGS = ['barracks', 'stable', 'workshop', 'council'];

  const DAY = 86400, HOUR = 3600;
  const DIFF = {
    easy:   { aiProd: 0.8, grace: 5 * DAY, aggr: 0.6 },
    normal: { aiProd: 1.0, grace: 3 * DAY, aggr: 1.0 },
    hard:   { aiProd: 1.3, grace: 1.5 * DAY, aggr: 1.5 },
  };

  const TRIBES = [
    ['Raven Clan', '#e04848'], ['Boar Kin', '#e0a030'], ['Stag Folk', '#9a5ad8'], ['Wolf Riders', '#d55ab0'],
    ['Otter Tribe', '#30b8b0'], ['Bear Clan', '#a8743c'], ['Hawk Kin', '#e2d04a'], ['Viper Folk', '#78c040'],
  ];
  const SYL1 = ['Ard', 'Bryn', 'Caer', 'Dun', 'Ess', 'Fal', 'Gal', 'Hol', 'Kil', 'Lan', 'Mor', 'Nor', 'Oak', 'Pen', 'Rath', 'Skel', 'Tor', 'Var', 'Wyn', 'Ash', 'Bal', 'Cor', 'Dro', 'Eld'];
  const SYL2 = ['more', 'wick', 'ford', 'stead', 'holm', 'by', 'garth', 'ley', 'mere', 'ton', 'hill', 'crag', 'dale', 'fen', 'barrow', 'thorp', 'brook', 'moor'];

  // ---------- helpers ----------
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rint = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const emptyUnits = () => Object.fromEntries(UNIT_KEYS.map(k => [k, 0]));
  const sumUnits = u => UNIT_KEYS.reduce((s, k) => s + (u[k] || 0), 0);

  function costOf(b, lvl) { const d = BUILD[b]; return d.cost.map(c => Math.round(c * Math.pow(d.cf, lvl - 1))); }
  function buildTime(v, b, lvl) { const d = BUILD[b]; return Math.round(d.time * Math.pow(d.tf, lvl - 1) * Math.pow(0.95, v.b.hall)); }
  function prodOf(lvl) { return lvl <= 0 ? 20 : Math.round(80 * Math.pow(1.163, lvl - 1)); }
  function capOf(v) { return Math.round(1000 * Math.pow(1.23, Math.max(0, v.b.store - 1))); }
  function hiddenOf(v) { return v.b.cache ? Math.round(150 * Math.pow(1.33, v.b.cache - 1)) : 0; }
  function popMax(v) { return Math.min(30000, Math.round(240 * Math.pow(1.172, Math.max(0, v.b.farm - 1)))); }
  function buildPop(v) { let p = 0; for (const k of BUILD_KEYS) p += v.b[k] * BUILD[k].pop; return p; }
  function bPoints(v) {
    let p = 0;
    for (const k of BUILD_KEYS) { const d = BUILD[k]; for (let l = 1; l <= v.b[k]; l++) p += Math.round(d.pts * Math.pow(1.2, l - 1)); }
    return p;
  }
  function wallBonus(lvl) { return { mult: 1 + 0.05 * lvl, flat: 25 * lvl }; }

  function rate(state, v) { // per hour
    const own = v.owner ? state.owners[v.owner] : null;
    const m = (own && own.ai ? DIFF[state.diff].aiProd : 1) * (v.owner ? 1 : 0.6);
    return RES.map(r => prodOf(v.b[r]) * m);
  }

  function unitsOutFrom(state, v) {
    let n = 0;
    for (const m of state.moves) if (m.from === v.id && m.owner === v.owner && m.kind !== 'trade') n += popOf(m.units);
    return n;
  }
  function popOf(units) { let p = 0; for (const k of UNIT_KEYS) p += (units[k] || 0) * UNITS[k].pop; return p; }
  function queuedPop(v) {
    let p = 0;
    for (const b of RECRUIT_BUILDINGS) for (const q of v.rq[b]) p += q.n * UNITS[q.u].pop;
    for (const q of v.bq) p += BUILD[q.b].pop;
    return p;
  }
  function popUsed(state, v) { return buildPop(v) + popOf(v.units) + unitsOutFrom(state, v) + queuedPop(v); }

  function levelWithQueue(v, b) { let l = v.b[b]; for (const q of v.bq) if (q.b === b) l = Math.max(l, q.lvl); return l; }

  function reqsMet(v, b) {
    const req = BUILD[b].req;
    for (const k in req) if (v.b[k] < req[k]) return false;
    return true;
  }
  function canAfford(v, cost, n = 1) { return RES.every((r, i) => v.res[r] >= cost[i] * n - 1e-6); }
  function pay(v, cost, n = 1) { RES.forEach((r, i) => { v.res[r] -= cost[i] * n; }); }
  function refund(state, v, cost, n = 1) { const cap = capOf(v); RES.forEach((r, i) => { v.res[r] = Math.min(cap, v.res[r] + cost[i] * n); }); }

  function maxQueue(state, v) { return v.owner === 'p' ? 4 : 2; }

  function buildCheck(state, v, b) {
    const d = BUILD[b];
    const next = levelWithQueue(v, b) + 1;
    if (next > d.max) return { ok: false, why: 'Fully built' };
    if (!reqsMet(v, b)) return { ok: false, why: 'Needs ' + Object.entries(d.req).filter(([k, l]) => v.b[k] < l).map(([k, l]) => BUILD[k].name + ' ' + l).join(', ') };
    if (v.bq.length >= maxQueue(state, v)) return { ok: false, why: 'Queue full' };
    const cost = costOf(b, next);
    if (RES.some((r, i) => cost[i] > capOf(v))) return { ok: false, why: 'Storehouse too small', cost, next };
    if (d.pop && popUsed(state, v) + d.pop > popMax(v)) return { ok: false, why: 'Farm too small', cost, next };
    if (!canAfford(v, cost)) return { ok: false, why: 'Not enough resources', cost, next, short: true };
    return { ok: true, cost, next };
  }

  function build(state, vid, b) {
    const v = state.villages[vid];
    const c = buildCheck(state, v, b);
    if (!c.ok) return c;
    pay(v, c.cost);
    v.bq.push({ b, lvl: c.next, cost: c.cost, left: buildTime(v, b, c.next), dur: buildTime(v, b, c.next) });
    return c;
  }

  function cancelBuild(state, vid, idx) {
    const v = state.villages[vid];
    const q = v.bq[idx];
    if (!q) return;
    // cancelling also removes later queued levels of the same building
    const drop = v.bq.filter((x, i) => i >= idx && x.b === q.b);
    for (const x of drop) refund(state, v, x.cost);
    v.bq = v.bq.filter(x => !drop.includes(x));
  }

  function unitCheck(state, v, u) {
    const d = UNITS[u];
    if (v.b[d.b] < d.bl) return { ok: false, why: 'Needs ' + BUILD[d.b].name + ' ' + d.bl };
    if (v.b.forge < d.forge) return { ok: false, why: 'Needs Forge ' + d.forge };
    return { ok: true };
  }
  function recruitTime(v, u) { const d = UNITS[u]; return Math.max(5, d.time * Math.pow(0.93, v.b[d.b] - 1)); }
  function maxRecruit(state, v, u) {
    if (!unitCheck(state, v, u).ok) return 0;
    const d = UNITS[u];
    let n = Infinity;
    RES.forEach((r, i) => { n = Math.min(n, Math.floor(v.res[r] / d.cost[i])); });
    n = Math.min(n, Math.floor((popMax(v) - popUsed(state, v)) / d.pop));
    return Math.max(0, n);
  }
  function recruit(state, vid, u, n) {
    const v = state.villages[vid];
    n = Math.floor(n);
    if (!(n > 0)) return { ok: false, why: 'Enter a number' };
    const c = unitCheck(state, v, u); if (!c.ok) return c;
    if (n > maxRecruit(state, v, u)) return { ok: false, why: 'Not enough resources or farm room' };
    const d = UNITS[u];
    pay(v, d.cost, n);
    const per = recruitTime(v, u);
    v.rq[d.b].push({ u, n, per, left: per });
    return { ok: true };
  }
  function cancelRecruit(state, vid, b, idx) {
    const v = state.villages[vid];
    const q = v.rq[b][idx];
    if (!q) return;
    refund(state, v, UNITS[q.u].cost, q.n);
    v.rq[b].splice(idx, 1);
  }

  // ---------- map & movement ----------
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function slowest(units) {
    let s = 0;
    for (const k of UNIT_KEYS) if (units[k] > 0) s = Math.max(s, UNITS[k].speed);
    return s;
  }
  function travelTime(a, b, units) { return Math.round(dist(a, b) * slowest(units) * 60); }
  const TRADE_SPEED = 6; // minutes per tile
  function cartCap(v) { return v.b.market * 1000; }

  function send(state, fromId, toId, units, kind, target) {
    const a = state.villages[fromId], b = state.villages[toId];
    if (!a || !b || a === b) return { ok: false, why: 'Pick another village' };
    const u = emptyUnits();
    let total = 0;
    for (const k of UNIT_KEYS) {
      const n = Math.max(0, Math.min(a.units[k], Math.floor(units[k] || 0)));
      u[k] = n; total += n;
    }
    if (!total) return { ok: false, why: 'Choose some troops' };
    if (kind === 'support' && b.owner !== a.owner) return { ok: false, why: 'You can only reinforce your own villages' };
    if (kind === 'attack' && b.owner === a.owner) return { ok: false, why: 'That is your own village' };
    if (kind === 'attack' && b.owner === 'p' && a.owner !== 'p' && state.time < state.protectUntil) return { ok: false, why: 'Protected' };
    for (const k of UNIT_KEYS) a.units[k] -= u[k];
    const t = travelTime(a, b, u);
    const m = { id: state.nextId++, kind, owner: a.owner, from: a.id, to: b.id, units: u, loot: [0, 0, 0], depart: state.time, arrive: state.time + t, target: target || null };
    state.moves.push(m);
    return { ok: true, move: m };
  }

  function recall(state, id) {
    const m = state.moves.find(x => x.id === id);
    if (!m || m.owner !== 'p' || (m.kind !== 'attack' && m.kind !== 'support')) return { ok: false };
    const gone = state.time - m.depart;
    m.kind = 'return';
    const to = m.to; m.to = m.from; m.from = to;
    m.depart = state.time; m.arrive = state.time + gone;
    return { ok: true };
  }

  function sendTrade(state, fromId, toId, amounts) {
    const a = state.villages[fromId], b = state.villages[toId];
    if (!a || !b || a === b || b.owner !== a.owner) return { ok: false, why: 'Carts can only go to your own villages' };
    const amt = amounts.map(x => Math.max(0, Math.floor(x || 0)));
    const total = amt.reduce((s, x) => s + x, 0);
    if (!total) return { ok: false, why: 'Enter an amount' };
    if (total > cartCap(a) - cartsBusy(state, a)) return { ok: false, why: 'Not enough carts (' + (cartCap(a) - cartsBusy(state, a)) + ' free)' };
    if (!canAfford(a, amt)) return { ok: false, why: 'Not enough resources' };
    pay(a, amt);
    const t = Math.round(dist(a, b) * TRADE_SPEED * 60);
    state.moves.push({ id: state.nextId++, kind: 'trade', owner: a.owner, from: a.id, to: b.id, units: emptyUnits(), loot: amt, load: total, depart: state.time, arrive: state.time + t });
    return { ok: true };
  }
  function cartsBusy(state, v) {
    let n = 0;
    for (const m of state.moves) if (m.kind === 'trade' && m.from === v.id) n += m.load;
    return n;
  }
  function exchangeRate(v) { return 0.6 + 0.025 * v.b.market; }
  function exchange(state, vid, fromR, toR, amount) {
    const v = state.villages[vid];
    amount = Math.floor(amount);
    if (!v.b.market) return { ok: false, why: 'Build a Market first' };
    if (fromR === toR || !(amount > 0)) return { ok: false, why: 'Enter an amount' };
    if (v.res[fromR] < amount) return { ok: false, why: 'Not enough ' + RES_NAME[fromR] };
    const get = Math.floor(amount * exchangeRate(v));
    v.res[fromR] -= amount;
    v.res[toR] = Math.min(capOf(v), v.res[toR] + get);
    return { ok: true, get };
  }

  // ---------- combat ----------
  function levelsBroken(n, lvl, base, per) {
    let lost = 0;
    while (lvl - lost > 0) {
      const need = base + (lvl - lost) * per;
      if (n < need) break;
      n -= need; lost++;
    }
    return lost;
  }

  function fight(att, def, wall, luck) {
    const A = { inf: 0, cav: 0, arch: 0 };
    for (const k of UNIT_KEYS) {
      const u = UNITS[k]; const n = att[k] || 0;
      if (!n || u.cls === 'scout') continue;
      const c = u.cls === 'cav' ? 'cav' : u.cls === 'arch' ? 'arch' : 'inf';
      A[c] += n * u.att;
    }
    const aRaw = A.inf + A.cav + A.arch;
    const aTot = aRaw * (1 + luck);
    const f = aRaw > 0 ? [A.inf / aRaw, A.cav / aRaw, A.arch / aRaw] : [1, 0, 0];
    // rams weaken the palisade during the fight
    const ramDrop = Math.min(wall, Math.floor(levelsBroken(att.ram || 0, wall, 2, 1) / 2 + (att.ram || 0) / 40));
    const effWall = Math.max(0, wall - ramDrop);
    let dRaw = 20;
    for (const k of UNIT_KEYS) {
      const u = UNITS[k]; const n = def[k] || 0;
      if (!n || u.cls === 'scout') continue;
      dRaw += n * (u.def[0] * f[0] + u.def[1] * f[1] + u.def[2] * f[2]);
    }
    const wb = wallBonus(effWall);
    const dTot = dRaw * wb.mult + wb.flat;
    const win = aTot > dTot;
    const r = win ? Math.pow(dTot / aTot, 1.5) : Math.pow(aTot / dTot, 1.5);
    const attLoss = emptyUnits(), defLoss = emptyUnits();
    for (const k of UNIT_KEYS) {
      if (k === 'scout') continue;
      attLoss[k] = win ? Math.round((att[k] || 0) * r) : (att[k] || 0);
      defLoss[k] = win ? (def[k] || 0) : Math.round((def[k] || 0) * r);
    }
    return { win, attLoss, defLoss, aTot: Math.round(aTot), dTot: Math.round(dTot), effWall, luck };
  }

  function scoutFight(attS, defS) {
    if (!attS) return { lost: 0, ok: false };
    if (attS > defS) return { lost: defS ? Math.round(attS * Math.pow(defS / attS, 1.5)) : 0, ok: true };
    return { lost: attS, ok: false };
  }

  function lootFrom(v, capacity) {
    const hid = hiddenOf(v);
    const avail = RES.map(r => Math.max(0, Math.floor(v.res[r] - hid)));
    const take = [0, 0, 0];
    let left = capacity;
    for (let pass = 0; pass < 3 && left > 0; pass++) {
      const open = [0, 1, 2].filter(i => avail[i] - take[i] > 0);
      if (!open.length) break;
      const share = Math.floor(left / open.length);
      if (share <= 0) break;
      for (const i of open) { const t = Math.min(share, avail[i] - take[i]); take[i] += t; left -= t; }
    }
    RES.forEach((r, i) => { v.res[r] -= take[i]; });
    return take;
  }

  function addReport(state, rep) {
    rep.id = state.nextId++;
    rep.time = state.time;
    rep.read = false;
    state.reports.unshift(rep);
    if (state.reports.length > 200) state.reports.length = 200;
  }

  function ownerName(state, id) { return id ? state.owners[id].name : 'Abandoned'; }

  function changeOwner(state, v, newOwner) {
    const old = v.owner;
    for (const b of RECRUIT_BUILDINGS) v.rq[b] = [];
    v.bq = [];
    v.owner = newOwner;
    v.loyalty = 25;
    if (old && state.owners[old].ai) state.owners[old].lostAt = state.time;
    if (newOwner === 'p' && state.current == null) state.current = v.id;
    if (old === 'p' && state.current === v.id) {
      const mine = state.villages.filter(x => x.owner === 'p');
      state.current = mine.length ? mine[0].id : null;
    }
  }

  function resolveAttack(state, m) {
    const v = state.villages[m.to];
    const from = state.villages[m.from];
    const luck = rnd(-0.15, 0.15);
    const defBefore = { ...v.units };
    const wallBefore = v.b.wall;
    const sc = scoutFight(m.units.scout, v.units.scout);
    const hasArmy = UNIT_KEYS.some(k => k !== 'scout' && m.units[k] > 0);
    let res = null;
    const attBefore = { ...m.units };
    if (hasArmy) {
      res = fight(m.units, v.units, v.b.wall, luck);
      for (const k of UNIT_KEYS) { m.units[k] -= res.attLoss[k]; v.units[k] -= res.defLoss[k]; }
    }
    m.units.scout -= sc.lost;
    const attackerWon = hasArmy ? res.win : sc.ok;
    const intel = sc.ok && m.units.scout > 0 ? { res: RES.map(r => Math.floor(v.res[r])), b: { ...v.b }, units: { ...v.units } } : null;

    let wallLost = 0, cat = null, loot = [0, 0, 0], loyalty = null, conquered = false;
    if (hasArmy) {
      const ramsLeft = m.units.ram || 0;
      const ramPower = res.win ? ramsLeft : Math.round((attBefore.ram || 0) * 0.25);
      wallLost = levelsBroken(ramPower, v.b.wall, 2, 1);
      v.b.wall -= wallLost;
      const trebs = res.win ? (m.units.treb || 0) : Math.round((attBefore.treb || 0) * 0.25);
      if (trebs > 0) {
        let tgt = m.target && BUILD[m.target] ? m.target : pick(BUILD_KEYS.filter(k => v.b[k] > 0 && k !== 'council'));
        if (tgt) {
          const minLvl = (tgt === 'hall' || tgt === 'farm' || tgt === 'store') ? 1 : 0;
          const n = Math.min(v.b[tgt] - minLvl, levelsBroken(trebs, v.b[tgt], 4, 1.5));
          if (n > 0) v.b[tgt] -= n;
          cat = { b: tgt, lost: Math.max(0, n) };
        }
      }
      if (res.win) {
        let carry = 0;
        for (const k of UNIT_KEYS) carry += (m.units[k] || 0) * UNITS[k].carry;
        loot = lootFrom(v, carry);
        m.loot = loot;
        if (m.units.chief > 0 && v.owner !== m.owner) {
          let drop = 0;
          for (let i = 0; i < m.units.chief; i++) drop += rint(20, 35);
          const before = v.loyalty;
          v.loyalty -= drop;
          loyalty = { before: Math.round(before), after: Math.max(0, Math.round(v.loyalty)) };
          if (v.loyalty <= 0) conquered = true;
        }
      }
    }

    const oldOwner = v.owner;
    const sum = {
      from: m.from, to: m.to, attacker: m.owner, defender: oldOwner, attackerWon, luck: Math.round(luck * 100),
      att: attBefore, attLoss: hasArmy ? res.attLoss : emptyUnits(), def: defBefore, defLoss: hasArmy ? res.defLoss : emptyUnits(),
      wall: wallBefore, wallLost, cat, loot, loyalty, conquered, intel, scoutsLost: sc.lost, aTot: res && res.aTot, dTot: res && res.dTot,
    };
    sum.attLoss.scout = sc.lost;

    if (conquered) {
      m.units.chief = Math.max(0, m.units.chief - 1);
      changeOwner(state, v, m.owner);
      for (const k of UNIT_KEYS) { v.units[k] = m.units[k]; m.units[k] = 0; }
      if (m.owner === 'p' && state.current == null) state.current = v.id;
      if (m.owner !== 'p' && oldOwner !== 'p') addReport(state, { kind: 'news', title: `${ownerName(state, m.owner)} took ${v.name} from ${ownerName(state, oldOwner)}`, data: null });
    }

    if (m.owner === 'p') {
      const kind = !hasArmy ? 'scout' : conquered ? 'conquest' : attackerWon ? 'win' : 'loss';
      const t = conquered ? `${v.name} is now yours!` : !hasArmy ? `Scouts reached ${v.name}` : `${from.name} attacks ${v.name}`;
      addReport(state, { kind, title: t, data: sum, side: 'att' });
    }
    if (oldOwner === 'p') {
      const kind = conquered ? 'lost' : attackerWon ? 'loss' : 'win';
      const t = conquered ? `${v.name} has fallen to ${ownerName(state, m.owner)}` : `${ownerName(state, m.owner)} attacked ${v.name}`;
      const shown = { ...sum, att: (attackerWon || !hasArmy) ? sum.att : null, intel: null };
      addReport(state, { kind, title: t, data: shown, side: 'def' });
    }

    // send the survivors home
    if (sumUnits(m.units) > 0) {
      m.kind = 'return';
      const back = travelTime(v, from, m.units);
      m.depart = state.time;
      m.arrive = state.time + back;
      m.to = m.from; m.from = v.id;
    } else {
      m.done = true;
    }
  }

  function arrive(state, m) {
    const v = state.villages[m.to];
    if (m.kind === 'trade') {
      if (v.owner === m.owner) { const cap = capOf(v); RES.forEach((r, i) => { v.res[r] = Math.min(cap, v.res[r] + m.loot[i]); }); }
      m.done = true; return;
    }
    if (m.kind === 'return' || m.kind === 'support') {
      if (v.owner === m.owner) {
        for (const k of UNIT_KEYS) v.units[k] += m.units[k];
        if (m.kind === 'return') { const cap = capOf(v); RES.forEach((r, i) => { v.res[r] = Math.min(cap, v.res[r] + m.loot[i]); }); }
        m.done = true;
      } else if (m.kind === 'support') {
        m.kind = 'attack'; resolveAttack(state, m);
      } else {
        m.done = true; // home is gone; the troops scatter
      }
      return;
    }
    if (m.kind === 'attack') {
      if (v.owner === m.owner) { for (const k of UNIT_KEYS) v.units[k] += m.units[k]; m.done = true; return; }
      resolveAttack(state, m);
    }
  }

  // ---------- village & world creation ----------
  function makeVillage(state, x, y, owner, levels) {
    const b = Object.fromEntries(BUILD_KEYS.map(k => [k, 0]));
    Object.assign(b, { hall: 1, wood: 1, clay: 1, iron: 1, farm: 1, store: 1 }, levels || {});
    const v = {
      id: state.villages.length, x, y, owner, name: villageName(state),
      b, units: emptyUnits(), res: { wood: 500, clay: 500, iron: 500 },
      bq: [], rq: Object.fromEntries(RECRUIT_BUILDINGS.map(k => [k, []])),
      loyalty: 100, ai: { next: rnd(0, 600), raid: 0 },
    };
    state.villages.push(v);
    return v;
  }
  function villageName(state) {
    for (let i = 0; i < 50; i++) {
      const n = pick(SYL1) + pick(SYL2);
      if (!state.villages.some(v => v.name === n)) return n;
    }
    return pick(SYL1) + pick(SYL2) + ' ' + rint(2, 99);
  }

  function newGame(opts) {
    opts = Object.assign({ name: 'Your Clan', diff: 'normal', tribes: 6, size: 36, barbs: 70 }, opts || {});
    const N = opts.size;
    const state = {
      version: 1, time: 8 * HOUR, diff: opts.diff, size: N, nextId: 1, current: 0, speed: 60,
      owners: { p: { id: 'p', name: opts.name, color: '#3d8bff', ai: false } },
      villages: [], moves: [], reports: [], terrain: [], over: null,
      protectUntil: 8 * HOUR + DIFF[opts.diff].grace,
    };
    // terrain: g grass, f forest, h hill, w water
    const seeds = [];
    for (let i = 0; i < 14; i++) seeds.push({ x: rnd(0, N), y: rnd(0, N), t: pick(['f', 'f', 'f', 'h', 'h', 'w']), r: rnd(1.5, 4) });
    for (let y = 0; y < N; y++) {
      const row = [];
      for (let x = 0; x < N; x++) {
        let t = 'g';
        for (const s of seeds) if (Math.hypot(s.x - x, s.y - y) < s.r + rnd(-0.6, 0.6)) t = s.t;
        if (t === 'g' && Math.random() < 0.06) t = 'f';
        row.push(t);
      }
      state.terrain.push(row);
    }
    const free = (x, y, d) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1 && state.terrain[y][x] !== 'w' &&
      state.villages.every(v => Math.hypot(v.x - x, v.y - y) >= d);
    const place = (d, near) => {
      for (let i = 0; i < 4000; i++) {
        const x = near ? Math.round(near.x + rnd(-near.r, near.r)) : rint(1, N - 2);
        const y = near ? Math.round(near.y + rnd(-near.r, near.r)) : rint(1, N - 2);
        if (free(x, y, d)) { state.terrain[y][x] = 'g'; return { x, y }; }
      }
      for (let i = 0; i < 4000; i++) { const x = rint(1, N - 2), y = rint(1, N - 2); if (free(x, y, 1.5)) { state.terrain[y][x] = 'g'; return { x, y }; } }
      return null;
    };
    const p = place(0, { x: N / 2, y: N / 2, r: N / 5 });
    const home = makeVillage(state, p.x, p.y, 'p');
    home.name = opts.villageName || 'Hillfort';
    const tribes = TRIBES.slice(0, Math.max(1, Math.min(8, opts.tribes)));
    tribes.forEach(([name, color], i) => {
      const id = 'a' + (i + 1);
      state.owners[id] = { id, name, color, ai: true, style: pick(['raider', 'raider', 'builder', 'balanced']) };
      const ang = (i / tribes.length) * Math.PI * 2 + rnd(-0.3, 0.3);
      const at = place(8, { x: N / 2 + Math.cos(ang) * N * 0.34, y: N / 2 + Math.sin(ang) * N * 0.34, r: 3 });
      const v = makeVillage(state, at.x, at.y, id);
      if (opts.diff === 'hard') Object.assign(v.b, { wood: 3, clay: 3, iron: 3 });
    });
    for (let i = 0; i < opts.barbs; i++) {
      const at = place(2.2);
      if (!at) break;
      const far = dist(at, home) / N;
      const lv = Math.round(rnd(0, 4) + far * 10);
      const v = makeVillage(state, at.x, at.y, null, {
        hall: Math.max(1, Math.round(lv * 0.6)), wood: lv + rint(0, 3), clay: lv + rint(0, 3), iron: lv + rint(0, 2),
        farm: Math.max(1, lv), store: Math.max(1, lv), wall: Math.max(0, Math.round(lv / 3) - 1), cache: rint(0, 2), barracks: lv > 4 ? 1 : 0,
      });
      v.units.pike = Math.round(lv * rnd(2, 5));
      v.units.shield = Math.round(lv * rnd(1, 3));
      v.res = { wood: 300 + lv * 150, clay: 300 + lv * 150, iron: 300 + lv * 120 };
    }
    // the home village gets a head start
    home.res = { wood: 750, clay: 750, iron: 750 };
    return state;
  }

  // ---------- simulation ----------
  function stepVillage(state, v, dt) {
    const cap = capOf(v);
    const r = rate(state, v);
    RES.forEach((k, i) => { if (v.res[k] < cap) v.res[k] = Math.min(cap, v.res[k] + r[i] * dt / HOUR); });
    if (v.loyalty < 100) v.loyalty = Math.min(100, v.loyalty + dt / HOUR);
    if (v.bq.length) {
      const q = v.bq[0];
      q.left -= dt;
      if (q.left <= 0) {
        v.b[q.b] = Math.max(v.b[q.b], q.lvl);
        v.bq.shift();
        if (v.owner === 'p') state.events.push({ type: 'built', v: v.id, b: q.b, lvl: q.lvl });
      }
    }
    for (const b of RECRUIT_BUILDINGS) {
      const queue = v.rq[b];
      let t = dt;
      while (queue.length && t > 0) {
        const q = queue[0];
        if (q.left > t) { q.left -= t; t = 0; break; }
        t -= q.left;
        v.units[q.u]++; q.n--;
        q.left = q.per;
        if (q.n <= 0) queue.shift();
      }
    }
  }

  function barbGrowth(state, v) {
    // abandoned villages slowly rebuild their garrison
    const target = bPoints(v) / 6;
    if (v.units.pike < target) v.units.pike += 1;
    if (v.units.shield < target / 2 && Math.random() < 0.5) v.units.shield += 1;
  }

  function tick(state, dt) {
    state.events = state.events || [];
    if (state.over) return;
    while (dt > 0) {
      const step = Math.min(dt, 30);
      dt -= step;
      state.time += step;
      for (const v of state.villages) {
        stepVillage(state, v, step);
        if (v.owner && state.owners[v.owner].ai) {
          v.ai.next -= step;
          if (v.ai.next <= 0) { v.ai.next = rnd(500, 800); aiThink(state, v); }
        } else if (!v.owner) {
          v.ai.next -= step;
          if (v.ai.next <= 0) { v.ai.next = rnd(1800, 3000); barbGrowth(state, v); }
        }
      }
      const due = state.moves.filter(m => m.arrive <= state.time).sort((a, b) => a.arrive - b.arrive);
      for (const m of due) if (!m.done) arrive(state, m);
      if (due.length) state.moves = state.moves.filter(m => !m.done);
      checkOver(state);
      if (state.over) return;
    }
  }

  function checkOver(state) {
    const counts = ownerCounts(state);
    if (!counts.p) { state.over = 'lost'; return; }
    const total = state.villages.length;
    const aiLeft = Object.values(state.owners).filter(o => o.ai && counts[o.id]).length;
    if (!aiLeft) state.over = 'won';
    else if (counts.p >= Math.ceil(total * 0.5)) state.over = 'won';
  }
  function ownerCounts(state) {
    const c = {};
    for (const v of state.villages) if (v.owner) c[v.owner] = (c[v.owner] || 0) + 1;
    return c;
  }

  function ranking(state) {
    const rows = Object.values(state.owners).map(o => ({ id: o.id, name: o.name, color: o.color, villages: 0, points: 0 }));
    const by = Object.fromEntries(rows.map(r => [r.id, r]));
    for (const v of state.villages) if (v.owner) { by[v.owner].villages++; by[v.owner].points += bPoints(v); }
    return rows.sort((a, b) => b.points - a.points);
  }

  // ---------- AI ----------
  const AI_ORDER = [
    ['wood', 2], ['clay', 2], ['iron', 2], ['wood', 3], ['clay', 3], ['farm', 2], ['store', 2], ['iron', 3], ['hall', 3], ['barracks', 1],
    ['wood', 5], ['clay', 5], ['iron', 4], ['store', 4], ['farm', 4], ['wall', 2], ['hall', 5], ['forge', 2], ['barracks', 3],
    ['wood', 8], ['clay', 8], ['iron', 7], ['farm', 7], ['store', 7], ['forge', 5], ['wall', 5], ['cache', 2], ['hall', 8], ['barracks', 5],
    ['wood', 11], ['clay', 11], ['iron', 10], ['farm', 10], ['store', 10], ['hall', 10], ['forge', 7], ['stable', 3], ['market', 3], ['forge', 10], ['council', 1],
    ['wood', 14], ['clay', 14], ['iron', 13], ['farm', 13], ['store', 13], ['forge', 10], ['workshop', 1], ['stable', 6], ['wall', 10],
    ['wood', 17], ['clay', 17], ['iron', 16], ['farm', 16], ['store', 16], ['hall', 15], ['market', 5], ['forge', 15], ['barracks', 10],
    ['farm', 19], ['store', 19], ['wood', 21], ['clay', 21], ['iron', 21], ['stable', 10], ['wall', 15], ['workshop', 4],
    ['farm', 23], ['store', 22], ['hall', 20], ['wood', 25], ['clay', 25], ['iron', 25], ['farm', 25], ['store', 25], ['forge', 20], ['wall', 20],
    ['barracks', 20], ['stable', 15], ['workshop', 10], ['market', 15], ['cache', 10],
  ];

  function strength(units, kind) {
    let s = 0;
    for (const k of UNIT_KEYS) {
      const u = UNITS[k];
      if (kind === 'att') { if (['axe', 'rider', 'harch', 'lancer', 'ram', 'treb'].includes(k)) s += units[k] * u.att; }
      else s += units[k] * (u.def[0] + u.def[1] + u.def[2]) / 3;
    }
    return s;
  }
  function defenceOf(v) { const wb = wallBonus(v.b.wall); return (20 + strength(v.units, 'def')) * wb.mult + wb.flat; }

  function aiPlan(state, v) {
    const out = [];
    const cap = capOf(v);
    if (popUsed(state, v) > popMax(v) * 0.85 && levelWithQueue(v, 'farm') < 25) out.push('farm');
    if (RES.some(r => v.res[r] > cap * 0.9) && levelWithQueue(v, 'store') < 25) out.push('store');
    // lift the weakest mine when one resource lags far behind
    const lv = RES.map(r => levelWithQueue(v, r));
    const minL = Math.min(...lv), maxL = Math.max(...lv);
    if (maxL - minL >= 2) out.push(RES[lv.indexOf(minL)]);
    for (const [b, l] of AI_ORDER) {
      if (out.length >= 5) break;
      if (levelWithQueue(v, b) < l && reqsMet(v, b) && !out.includes(b)) {
        const c = costOf(b, levelWithQueue(v, b) + 1);
        out.push(RES.some((r, i) => c[i] > cap) ? 'store' : b);
      }
    }
    return out;
  }

  function aiRecruit(state, v, style, spare) {
    const busy = RECRUIT_BUILDINGS.reduce((s, b) => s + v.rq[b].length, 0);
    if (busy >= 4) return;
    const off = style === 'raider' ? 0.75 : style === 'builder' ? 0.35 : 0.55;
    const options = [];
    const want = (u, w) => {
      if (!unitCheck(state, v, u).ok) return;
      const d = UNITS[u];
      let n = Infinity;
      RES.forEach((k, i) => { n = Math.min(n, Math.floor(spare[i] / d.cost[i])); });
      n = Math.min(n, maxRecruit(state, v, u), 80);
      if (n > 0) options.push([u, w * Math.sqrt(n * d.pop), n]);
    };
    want('pike', 1 - off); want('shield', (1 - off) * 0.8); want('bow', (1 - off) * 0.5);
    want('axe', off); want('rider', off * 1.3); want('harch', off * 0.4); want('lancer', 0.3);
    if (v.units.scout < 5) want('scout', 0.2);
    if (v.units.ram < 20 && (v.units.axe + v.units.rider) > 100) want('ram', off * 0.6);
    if (!options.length) return;
    let tw = options.reduce((s, o) => s + o[1], 0), r = Math.random() * tw, ch = options[0];
    for (const o of options) { r -= o[1]; if (r <= 0) { ch = o; break; } }
    recruit(state, v.id, ch[0], ch[2]);
  }

  function aiThink(state, v) {
    const own = state.owners[v.owner];
    const style = own.style;
    const cap = capOf(v);
    const troopPop = popOf(v.units) + unitsOutFrom(state, v);
    const ratio = style === 'raider' ? 1.5 : style === 'builder' ? 0.7 : 1.1;
    const troopsFirst = v.b.barracks > 0 && troopPop < buildPop(v) * ratio;
    // 0. trade away surplus at the market
    if (v.b.market) {
      const lo = RES.reduce((m, r) => v.res[r] < v.res[m] ? r : m, 'wood');
      const hi = RES.reduce((m, r) => v.res[r] > v.res[m] ? r : m, 'wood');
      if (v.res[hi] > 2 * v.res[lo] + 500) exchange(state, v.id, hi, lo, (v.res[hi] - v.res[lo]) / 3);
    }
    // 1. buildings: the next few steps of the plan, cheapest first
    let nextCost = [0, 0, 0];
    const chiefsOut = state.moves.reduce((n, m) => n + (m.owner === v.owner && m.from === v.id ? m.units.chief : 0), 0);
    const saving = v.b.council > 0 && v.units.chief + v.rq.council.length + chiefsOut < 1;
    const chiefCost = UNITS.chief.cost;
    const savingHard = saving && !canAfford(v, chiefCost) && RES.every((r, i) => chiefCost[i] <= cap);
    if (v.bq.length < maxQueue(state, v) && (!savingHard || Math.random() < 0.15)) {
      const plan = aiPlan(state, v);
      for (const b of plan) {
        const c = buildCheck(state, v, b);
        if (c.ok) { build(state, v.id, b); break; }
        if (c.why === 'Farm too small') { if (buildCheck(state, v, 'farm').ok) build(state, v.id, 'farm'); break; }
        if (c.short) { nextCost = c.cost; break; }
      }
    }
    // 2. troops from what is left over
    if (saving && maxRecruit(state, v, 'chief') > 0) recruit(state, v.id, 'chief', 1);
    else if (!saving || RES.some(r => v.res[r] > cap * 0.95)) {
      const share = troopsFirst ? 0.8 : RES.some(r => v.res[r] > cap * 0.6) ? 0.5 : 0;
      if (share > 0) aiRecruit(state, v, style, RES.map((r, i) => Math.max(0, v.res[r] - (troopsFirst ? 0 : nextCost[i])) * share));
    }
    // 3. raids and conquest
    aiAttack(state, v, own);
  }

  function aiAttack(state, v, own) {
    const outgoing = state.moves.filter(m => m.from === v.id && m.owner === v.owner && m.kind === 'attack').length;
    if (outgoing >= 3) return;
    const aggr = DIFF[state.diff].aggr;
    const offUnits = {};
    for (const k of ['axe', 'rider', 'harch', 'lancer', 'ram', 'treb', 'chief']) offUnits[k] = v.units[k];
    const att = strength(offUnits, 'att');
    if (att < 300) return;
    const cands = state.villages.filter(t => t.owner !== v.owner && dist(t, v) < 14)
      .filter(t => !state.moves.some(m => m.owner === v.owner && m.to === t.id && m.kind === 'attack'))
      .filter(t => !(t.owner === 'p' && state.time < state.protectUntil));
    if (!cands.length) return;
    // conquest attempt with a chieftain
    if (v.units.chief > 0) {
      const tgt = cands.filter(t => defenceOf(t) * 1.4 < att * 0.9).sort((a, b) => scoreTarget(state, v, a, own) - scoreTarget(state, v, b, own))[0];
      if (tgt) { send(state, v.id, tgt.id, { ...offUnits }, 'attack', 'wall'); return; }
    }
    // a big hit on a rival when strong enough
    const strong = Math.random() < 0.35 * aggr;
    const pool = cands.map(t => ({ t, d: defenceOf(t), s: scoreTarget(state, v, t, own) }))
      .filter(c => c.d * (strong ? 1.6 : 2.5) < att)
      .sort((a, b) => a.s - b.s);
    const pickT = pool.find(c => strong ? c.t.owner : !c.t.owner) || pool[0];
    if (!pickT) return;
    if (Math.random() > 0.6 * aggr + 0.3) return;
    const units = {};
    if (strong && pickT.t.owner) Object.assign(units, offUnits, { chief: 0 });
    else {
      // send just enough raiders, keep the rest at home
      const need = pickT.d * 2.5;
      let got = 0;
      for (const k of ['rider', 'axe', 'harch', 'lancer']) {
        if (got >= need) break;
        const per = UNITS[k].att;
        const n = Math.min(v.units[k], Math.ceil((need - got) / per));
        units[k] = n; got += n * per;
      }
    }
    send(state, v.id, pickT.t.id, units, 'attack', 'wall');
  }
  function scoreTarget(state, v, t, own) {
    let s = dist(v, t) * 10 + defenceOf(t) / 50;
    if (t.owner === 'p') s -= 15 * DIFF[state.diff].aggr;
    if (!t.owner) s -= 5;
    return s;
  }

  // AI tribes also expand from their capital when they have chiefs; nothing else needed.

  const api = {
    RES, RES_NAME, BUILD, BUILD_KEYS, UNITS, UNIT_KEYS, RECRUIT_BUILDINGS, DIFF, DAY, HOUR, TRADE_SPEED,
    newGame, tick, build, cancelBuild, buildCheck, recruit, cancelRecruit, maxRecruit, unitCheck, recruitTime,
    send, recall, sendTrade, exchange, exchangeRate, cartCap, cartsBusy,
    costOf, buildTime, prodOf, rate, capOf, hiddenOf, popMax, popUsed, bPoints, dist, travelTime, slowest,
    ranking, ownerCounts, ownerName, emptyUnits, sumUnits, levelWithQueue, fight, defenceOf, wallBonus,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HF = api;
})(this);
