// Chop Shop Nights: pure game rules (no DOM). Shared by the game and the tests.
(function (G) {
  'use strict';

  const TILE = 32;        // pixels per tile
  const PERIOD = 10;      // a road (3 tiles) plus a block (7 tiles)
  const ROAD = 3;
  const BLOCKS = 7;       // blocks per side
  const SIZE = BLOCKS * PERIOD + ROAD; // tiles per side
  const NODES = BLOCKS + 1;            // intersections per side
  const T = { ROAD: 0, WALK: 1, BUILD: 2, GRASS: 3, LOT: 4 };

  const NIGHTS = 10;
  const START_DEBT = 50000;
  const INTEREST = 0.05;   // per night, on what's still owed
  const BAIL = 1500;
  const NIGHT_MINUTES = 480; // 21:00 to 05:00
  const CHOP_CAPACITY = 4;   // cars the chop shop takes per night
  const TIP_PRICE = 300;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // immob: 0 none, 1 needs a Hotwire kit, 2 needs an ECU bypass
  const MODELS = [
    { id: 'varo', name: 'Varo Hatch', value: 900, lock: 1, alarm: 0.10, immob: 0, len: 44, wid: 21, accel: 230, top: 290, weight: 5, colors: ['#c94f3d', '#3d7fc9', '#d8d2c4', '#5aa05a', '#e0b03a'] },
    { id: 'bramble', name: 'Bramble Wagon', value: 1500, lock: 1, alarm: 0.25, immob: 0, len: 54, wid: 24, accel: 200, top: 280, weight: 4, colors: ['#6b5b45', '#3f5d4a', '#8a8f96', '#a33b3b'] },
    { id: 'kestrel', name: 'Kestrel Sedan', value: 2400, lock: 2, alarm: 0.40, immob: 0, len: 52, wid: 23, accel: 250, top: 320, weight: 4, colors: ['#2f3e5c', '#b8bcc2', '#1d1d22', '#7b2234'] },
    { id: 'ironside', name: 'Ironside Pickup', value: 3200, lock: 2, alarm: 0.45, immob: 1, len: 58, wid: 26, accel: 220, top: 300, weight: 3, colors: ['#d16a1f', '#444b52', '#e8e4da', '#2b5f8a'] },
    { id: 'tamarind', name: 'Tamarind Coupe', value: 4800, lock: 3, alarm: 0.60, immob: 1, len: 50, wid: 23, accel: 310, top: 370, weight: 2, colors: ['#e3e3e3', '#c21f3a', '#1f8a7a', '#f0c419'] },
    { id: 'orion', name: 'Orion GT', value: 8500, lock: 4, alarm: 0.80, immob: 1, len: 54, wid: 24, accel: 360, top: 420, weight: 1.2, colors: ['#ff6a00', '#141414', '#2e64ff', '#d9d9d9'] },
    { id: 'halcyon', name: 'Halcyon S8', value: 15000, lock: 5, alarm: 0.95, immob: 2, len: 60, wid: 25, accel: 340, top: 440, weight: 0.6, colors: ['#0c0c10', '#e8e8ec', '#3a3f4a', '#5c1020'] },
  ];
  const POLICE_MODEL = { id: 'police', name: 'Patrol car', value: 0, lock: 9, alarm: 0, immob: 2, len: 54, wid: 24, accel: 300, top: 330, weight: 0, colors: ['#e9edf2'] };

  const TOOLS = {
    picks: [
      { name: 'Bent wire picks', price: 0, desc: 'Better than nothing.' },
      { name: 'Pro pick set', price: 700, desc: 'Wider sweet spot on every pin.' },
      { name: 'Master pick set', price: 2200, desc: 'Makes high-security locks manageable.' },
    ],
    jammer: [
      { name: 'No jammer', price: 0, desc: '' },
      { name: 'Alarm jammer', price: 1200, desc: 'Stops 60% of alarms when the door opens.' },
      { name: 'Signal ghost', price: 3500, desc: 'Stops 90% of alarms when the door opens.' },
    ],
    hotwire: [
      { name: 'No wiring tools', price: 0, desc: '' },
      { name: 'Hotwire kit', price: 1500, desc: 'Starts cars with a basic immobiliser.' },
      { name: 'ECU bypass', price: 4500, desc: 'Starts anything, faster.' },
    ],
    hoodie: [
      { name: 'Bright jacket', price: 0, desc: '' },
      { name: 'Dark hoodie', price: 500, desc: 'Police spot you on foot from a third less distance.' },
    ],
    shoes: [
      { name: 'Old trainers', price: 0, desc: '' },
      { name: 'Running shoes', price: 400, desc: 'Run 25% faster on foot.' },
    ],
  };

  function newSave(seed) {
    return {
      v: 1,
      seed: seed >>> 0,
      night: 1,
      nights: NIGHTS,
      debt: START_DEBT,
      cash: 0,
      tools: { picks: 0, jammer: 0, hotwire: 0, hoodie: 0, shoes: 0 },
      tip: false,
      stats: { stolen: 0, sold: 0, earned: 0, busts: 0, best: 0, bestName: '' },
      over: null, // 'win' | 'lose'
      last: null,  // summary of the last night
    };
  }

  function nextTool(save, kind) {
    const tier = save.tools[kind];
    return TOOLS[kind][tier + 1] || null;
  }

  function buyTool(save, kind) {
    const next = nextTool(save, kind);
    if (!next) return { ok: false, msg: 'Already have the best.' };
    if (save.cash < next.price) return { ok: false, msg: 'Not enough cash.' };
    save.cash -= next.price;
    save.tools[kind] += 1;
    return { ok: true, msg: 'Bought ' + next.name + '.' };
  }

  function buyTip(save) {
    if (save.tip) return { ok: false, msg: 'You already have a tip for tonight.' };
    if (save.cash < TIP_PRICE) return { ok: false, msg: 'Not enough cash.' };
    save.cash -= TIP_PRICE;
    save.tip = true;
    return { ok: true, msg: 'A fence whispers where tonight\'s best car is parked.' };
  }

  function pay(save, amount) {
    amount = Math.min(Math.floor(amount), save.cash, save.debt);
    if (amount <= 0) return { ok: false, msg: 'Nothing to pay.' };
    save.cash -= amount;
    save.debt -= amount;
    if (save.debt <= 0) { save.debt = 0; save.over = 'win'; }
    return { ok: true, msg: 'Paid $' + amount.toLocaleString('en-US') + '.' };
  }

  // Called when a night ends. result: { earned, sold, stolen, busted }
  function endNight(save, result) {
    const r = Object.assign({ earned: 0, sold: 0, stolen: 0, busted: false, best: 0, bestName: '' }, result);
    save.stats.sold += r.sold;
    save.stats.stolen += r.stolen;
    save.stats.earned += r.earned;
    if (r.best > save.stats.best) { save.stats.best = r.best; save.stats.bestName = r.bestName; }
    let bail = 0, bailToDebt = 0;
    if (r.busted) {
      save.stats.busts += 1;
      bail = BAIL;
      const fromCash = Math.min(save.cash, bail);
      save.cash -= fromCash;
      bailToDebt = bail - fromCash;
      save.debt += bailToDebt;
    }
    const interest = Math.round(save.debt * INTEREST);
    save.debt += interest;
    save.night += 1;
    save.tip = false;
    save.last = { night: save.night - 1, earned: r.earned, sold: r.sold, busted: r.busted, bail, bailToDebt, interest, reason: r.reason || '' };
    return save.last;
  }

  // Called on the final day when the player faces the lender.
  function settle(save) {
    if (save.debt > 0 && save.cash > 0) pay(save, save.cash);
    save.over = save.debt <= 0 ? 'win' : 'lose';
    return save.over;
  }

  function isFinalDay(save) { return save.night > save.nights; }

  // Lockpicking: a needle sweeps 0..1; press inside [start, start+width] to set a pin.
  function pickParams(lock, picksTier) {
    return {
      width: Math.max(0.06, 0.20 + 0.08 * picksTier - 0.025 * lock),
      speed: 0.6 + 0.26 * lock, // full sweeps per second
      pins: lock,
    };
  }
  function missAlarmChance(model) { return model.alarm * 0.3; }
  function openAlarmChance(model, jammerTier) { return model.alarm * (1 - [0, 0.6, 0.9][jammerTier]); }
  function canHotwire(model, hotwireTier) { return hotwireTier >= model.immob; }
  function hotwireTime(model, hotwireTier) {
    if (!model.immob) return 0;
    return Math.max(1.5, 4.5 - (hotwireTier - model.immob) * 1.5 + model.lock * 0.3);
  }

  function sellPrice(car) {
    const p = car.value * car.condition * (1 - car.damage) * (car.reported ? 0.85 : 1);
    return Math.max(0, Math.round(p / 10) * 10);
  }

  function clockText(minutes) {
    const total = (21 * 60 + Math.floor(minutes)) % (24 * 60);
    const h = Math.floor(total / 60), m = total % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  // ---------- map ----------
  function genMap(seed) {
    const rand = rng(seed ^ 0x9e3779b9);
    const tiles = new Uint8Array(SIZE * SIZE);
    const blockType = []; // per block: 'build' | 'grass' | 'hideout' | 'chop'
    for (let by = 0; by < BLOCKS; by++) for (let bx = 0; bx < BLOCKS; bx++) blockType.push('build');
    const corners = [[1, 1], [5, 1], [1, 5], [5, 5]];
    const hc = corners[Math.floor(rand() * 4)];
    const cc = [BLOCKS - 1 - hc[0], BLOCKS - 1 - hc[1]]; // opposite corner
    blockType[hc[1] * BLOCKS + hc[0]] = 'hideout';
    blockType[cc[1] * BLOCKS + cc[0]] = 'chop';
    let parks = 0;
    while (parks < 4) {
      const i = Math.floor(rand() * BLOCKS * BLOCKS);
      if (blockType[i] === 'build') { blockType[i] = 'grass'; parks++; }
    }

    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const px = x % PERIOD, py = y % PERIOD;
        let t;
        if (px < ROAD || py < ROAD || x >= BLOCKS * PERIOD || y >= BLOCKS * PERIOD) t = T.ROAD;
        else if (px === ROAD || px === PERIOD - 1 || py === ROAD || py === PERIOD - 1) t = T.WALK;
        else {
          const bt = blockType[Math.floor(y / PERIOD) * BLOCKS + Math.floor(x / PERIOD)];
          t = bt === 'build' ? T.BUILD : bt === 'grass' ? T.GRASS : T.LOT;
        }
        tiles[y * SIZE + x] = t;
      }
    }

    function blockRect(bx, by) {
      const x0 = (bx * PERIOD + ROAD) * TILE, y0 = (by * PERIOD + ROAD) * TILE;
      return { x0, y0, x1: x0 + (PERIOD - ROAD) * TILE, y1: y0 + (PERIOD - ROAD) * TILE, bx, by };
    }

    // Buildings: split each building block's 5x5 core into 1-3 roofs for looks.
    const roofs = [];
    const palette = ['#3b3f4a', '#45403b', '#3a4540', '#4a3b3f', '#383c47', '#4b4538', '#3f3a4a'];
    for (let by = 0; by < BLOCKS; by++) for (let bx = 0; bx < BLOCKS; bx++) {
      if (blockType[by * BLOCKS + bx] !== 'build') continue;
      const x0 = bx * PERIOD + ROAD + 1, y0 = by * PERIOD + ROAD + 1;
      const parts = [];
      const r = rand();
      if (r < 0.35) parts.push([0, 0, 5, 5]);
      else if (r < 0.7) { const s = 2 + Math.floor(rand() * 2); parts.push([0, 0, s, 5], [s, 0, 5 - s, 5]); }
      else { const s = 2 + Math.floor(rand() * 2); parts.push([0, 0, 5, s], [0, s, 2, 5 - s], [2, s, 3, 5 - s]); }
      for (const p of parts) {
        const units = [];
        const n = Math.floor(rand() * 3);
        for (let k = 0; k < n; k++) units.push({ u: rand(), v: rand(), s: 0.5 + rand() * 0.5 });
        roofs.push({ x: (x0 + p[0]) * TILE, y: (y0 + p[1]) * TILE, w: p[2] * TILE, h: p[3] * TILE, color: palette[Math.floor(rand() * palette.length)], units });
      }
    }

    const trees = [];
    for (let by = 0; by < BLOCKS; by++) for (let bx = 0; bx < BLOCKS; bx++) {
      if (blockType[by * BLOCKS + bx] !== 'grass') continue;
      const b = blockRect(bx, by);
      for (let k = 0; k < 7; k++) trees.push({ x: b.x0 + 40 + rand() * (b.x1 - b.x0 - 80), y: b.y0 + 40 + rand() * (b.y1 - b.y0 - 80), r: 10 + rand() * 10 });
    }

    // Street lamps: on sidewalk corners near each intersection, some broken.
    const lamps = [];
    for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) {
      const cx = (i * PERIOD + 1.5) * TILE, cy = (j * PERIOD + 1.5) * TILE;
      const off = 2.0 * TILE;
      const dx = rand() < 0.5 ? -1 : 1, dy = rand() < 0.5 ? -1 : 1;
      lamps.push({ x: cx + dx * off, y: cy + dy * off, on: rand() > 0.28 });
      // mid-block lamp on the horizontal road to the right
      if (i < BLOCKS && rand() < 0.45) lamps.push({ x: cx + 5 * TILE, y: cy + (rand() < 0.5 ? -off : off), on: rand() > 0.3 });
      if (j < BLOCKS && rand() < 0.45) lamps.push({ x: cx + (rand() < 0.5 ? -off : off), y: cy + 5 * TILE, on: rand() > 0.3 });
    }

    // Parking spots: curb lanes of each road segment, 3 per side.
    const spots = [];
    for (let j = 0; j < NODES; j++) for (let i = 0; i < BLOCKS; i++) {
      const x0 = (i * PERIOD + ROAD) * TILE;
      for (const lane of [0, 2]) {
        if (j === 0 && lane === 0) continue;
        if (j === BLOCKS && lane === 2) continue;
        const y = (j * PERIOD + lane) * TILE + TILE / 2;
        for (const off of [42, 112, 182]) spots.push({ x: x0 + off, y, a: lane === 0 ? Math.PI : 0 });
      }
    }
    for (let i = 0; i < NODES; i++) for (let j = 0; j < BLOCKS; j++) {
      const y0 = (j * PERIOD + ROAD) * TILE;
      for (const lane of [0, 2]) {
        if (i === 0 && lane === 0) continue;
        if (i === BLOCKS && lane === 2) continue;
        const x = (i * PERIOD + lane) * TILE + TILE / 2;
        for (const off of [42, 112, 182]) spots.push({ x, y: y0 + off, a: lane === 0 ? Math.PI / 2 : -Math.PI / 2 });
      }
    }

    return {
      size: SIZE, tiles, blockType, roofs, trees, lamps, spots,
      hideout: blockRect(hc[0], hc[1]),
      chop: blockRect(cc[0], cc[1]),
    };
  }

  function tileAt(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= map.size || ty >= map.size) return T.BUILD;
    return map.tiles[ty * map.size + tx];
  }
  function tileAtPx(map, x, y) { return tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)); }
  function solidPx(map, x, y) { return tileAtPx(map, x, y) === T.BUILD; }
  function inRect(r, x, y) { return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; }

  function nodePos(i, j) { return { x: (i * PERIOD + 1.5) * TILE, y: (j * PERIOD + 1.5) * TILE }; }
  function nearestNode(x, y) {
    const c = (v) => Math.max(0, Math.min(BLOCKS, Math.round((v / TILE - 1.5) / PERIOD)));
    return { i: c(x), j: c(y) };
  }
  // Next intersection on the way from node a to node b (grid streets, so no search needed).
  function stepToward(a, b) {
    const dx = b.i - a.i, dy = b.j - a.j;
    if (!dx && !dy) return { i: a.i, j: a.j };
    if (Math.abs(dx) >= Math.abs(dy)) return { i: a.i + Math.sign(dx), j: a.j };
    return { i: a.i, j: a.j + Math.sign(dy) };
  }

  function pickModel(rand, night) {
    // Later nights bring slightly more valuable cars out.
    const boost = 1 + (night - 1) * 0.08;
    const weights = MODELS.map((m, k) => m.weight * (k >= 4 ? boost : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (let k = 0; k < MODELS.length; k++) { r -= weights[k]; if (r <= 0) return MODELS[k]; }
    return MODELS[0];
  }

  // Parked cars for a night: plain data, the game adds physics fields.
  function spawnParked(map, seed, night) {
    const rand = rng(seed * 31 + night * 977);
    const cars = [];
    for (const s of map.spots) {
      if (rand() > 0.42) continue;
      const m = pickModel(rand, night);
      cars.push({
        model: m,
        x: s.x, y: s.y, a: s.a, // parked facing the lane's direction
        color: m.colors[Math.floor(rand() * m.colors.length)],
        value: Math.round(m.value * (0.85 + rand() * 0.3) / 10) * 10,
        condition: 0.65 + rand() * 0.35,
      });
    }
    // Make sure every night has at least one luxury car somewhere.
    if (!cars.some((c) => c.model.lock >= 4) && cars.length) {
      const c = cars[Math.floor(rand() * cars.length)];
      c.model = MODELS[5];
      c.color = c.model.colors[Math.floor(rand() * c.model.colors.length)];
      c.value = c.model.value;
    }
    return cars;
  }

  function policeCount(night) { return Math.min(6, 2 + Math.floor((night - 1) / 2)); }

  G.CS = {
    TILE, PERIOD, ROAD, BLOCKS, SIZE, NODES, T, NIGHTS, START_DEBT, INTEREST, BAIL, NIGHT_MINUTES, CHOP_CAPACITY, TIP_PRICE,
    MODELS, POLICE_MODEL, TOOLS,
    rng, newSave, nextTool, buyTool, buyTip, pay, endNight, settle, isFinalDay,
    pickParams, missAlarmChance, openAlarmChance, canHotwire, hotwireTime, sellPrice, clockText,
    genMap, tileAt, tileAtPx, solidPx, inRect, nodePos, nearestNode, stepToward, spawnParked, policeCount,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
