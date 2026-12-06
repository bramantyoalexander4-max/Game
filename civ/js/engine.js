// Hexlands engine: game state, map generation, rules and AI. No DOM.
(function () {
  const D = globalThis.CivData;
  const TECH = {};
  D.TECHS.forEach((t) => { TECH[t.id] = t; });

  let S = null;            // the game state (plain JSON)
  let occ = new Map();     // tile index -> array of unit ids (rebuilt, not saved)
  const listeners = [];    // UI hooks: fn(event, data)

  function emit(ev, data) { listeners.forEach((f) => f(ev, data)); }

  // ---------- random ----------
  function mulberry(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rand() {
    S.rng = (S.rng + 0x6D2B79F5) | 0;
    let t = Math.imul(S.rng ^ (S.rng >>> 15), 1 | S.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const randInt = (n) => Math.floor(rand() * n);
  const pick = (arr) => arr[randInt(arr.length)];

  // ---------- hex grid (odd-r offset, pointy top) ----------
  const DIRS_EVEN = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
  const DIRS_ODD = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];
  const col = (i) => i % S.W;
  const row = (i) => Math.floor(i / S.W);
  function neighbor(i, k) {
    const c = col(i), r = row(i);
    const d = (r & 1 ? DIRS_ODD : DIRS_EVEN)[k];
    const nc = c + d[0], nr = r + d[1];
    if (nc < 0 || nr < 0 || nc >= S.W || nr >= S.H) return -1;
    return nr * S.W + nc;
  }
  function neighbors(i) {
    const out = [];
    for (let k = 0; k < 6; k++) { const n = neighbor(i, k); if (n >= 0) out.push(n); }
    return out;
  }
  function cube(i) {
    const c = col(i), r = row(i);
    const x = c - (r - (r & 1)) / 2;
    return [x, -x - r, r];
  }
  function dist(a, b) {
    const A = cube(a), B = cube(b);
    return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2]));
  }
  function within(i, rad) {
    const out = [];
    const c = col(i), r = row(i);
    for (let rr = Math.max(0, r - rad); rr <= Math.min(S.H - 1, r + rad); rr++) {
      for (let cc = Math.max(0, c - rad - 1); cc <= Math.min(S.W - 1, c + rad + 1); cc++) {
        const j = rr * S.W + cc;
        if (dist(i, j) <= rad) out.push(j);
      }
    }
    return out;
  }

  // ---------- lookups ----------
  const T = (i) => S.tiles[i];
  const terr = (i) => D.TERRAIN[S.tiles[i].t];
  const isWater = (i) => !!terr(i).water;
  const isLand = (i) => !terr(i).water;
  const civ = (id) => S.civs[id];
  const player = () => S.civs[S.player];
  const unitById = (id) => S.unitMap ? S.unitMap[id] : S.units.find((u) => u.id === id);
  const cityById = (id) => S.cities.find((c) => c.id === id);
  const cityAt = (i) => { const t = S.tiles[i]; return t.cityHere != null ? cityById(t.cityHere) : null; };
  const UT = (u) => D.UNITS[u.type];
  const isCivilian = (u) => UT(u).cls === 'civ';
  const isMilitary = (u) => UT(u).cls !== 'civ';
  const isNaval = (u) => UT(u).cls === 'naval';
  const isLandMil = (u) => isMilitary(u) && !isNaval(u);
  // stacking layers: one land military, one civilian and one ship per tile
  const layer = (u) => (isNaval(u) ? 'n' : isMilitary(u) ? 'm' : 'c');
  const hasTech = (c, id) => !id || !!c.techs[id];
  const citiesOf = (cid) => S.cities.filter((c) => c.owner === cid);
  const unitsOf = (cid) => S.units.filter((u) => u.owner === cid);
  function unitsAt(i) {
    const ids = occ.get(i);
    if (!ids) return [];
    return ids.map((id) => S.unitMap[id]).filter(Boolean);
  }
  function rebuildOcc() {
    occ = new Map();
    S.unitMap = {};
    S.units.forEach((u) => {
      S.unitMap[u.id] = u;
      if (!occ.has(u.idx)) occ.set(u.idx, []);
      occ.get(u.idx).push(u.id);
    });
  }
  function occRemove(u) {
    const a = occ.get(u.idx);
    if (!a) return;
    const k = a.indexOf(u.id);
    if (k >= 0) a.splice(k, 1);
    if (!a.length) occ.delete(u.idx);
  }
  function occAdd(u) {
    if (!occ.has(u.idx)) occ.set(u.idx, []);
    occ.get(u.idx).push(u.id);
  }

  function atWar(a, b) {
    if (a === b) return false;
    const A = S.civs[a], B = S.civs[b];
    if (!A || !B) return false;
    if (A.isBarb || B.isBarb) return true;
    return !!A.war[b];
  }

  // ---------- noise / map generation ----------
  function valueNoise(W, H, cell, r) {
    const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2;
    const g = [];
    for (let i = 0; i < gw * gh; i++) g.push(r());
    const out = new Float32Array(W * H);
    const sm = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const fx = (x + (y & 1) * 0.5) / cell, fy = y / cell;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = sm(fx - x0), ty = sm(fy - y0);
        const a = g[y0 * gw + x0], b = g[y0 * gw + x0 + 1], c = g[(y0 + 1) * gw + x0], d = g[(y0 + 1) * gw + x0 + 1];
        out[y * W + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      }
    }
    return out;
  }

  function generateMap(W, H, seed) {
    const r = mulberry(seed * 7 + 13);
    const n1 = valueNoise(W, H, 9, r), n2 = valueNoise(W, H, 4.5, r), n3 = valueNoise(W, H, 2.2, r);
    const m1 = valueNoise(W, H, 7, r), m2 = valueNoise(W, H, 3, r);
    const t1 = valueNoise(W, H, 6, r);
    const elev = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let e = n1[i] * 0.6 + n2[i] * 0.28 + n3[i] * 0.12;
        const ex = Math.min(x, W - 1 - x) / (W * 0.14);
        const ey = Math.min(y, H - 1 - y) / (H * 0.14);
        const edge = Math.min(1, ex) * Math.min(1, ey);
        e = e * (0.35 + 0.65 * edge) + (edge < 0.5 ? -0.15 * (0.5 - edge) : 0);
        elev[i] = e;
      }
    }
    const sorted = Array.from(elev).sort((a, b) => a - b);
    const sea = sorted[Math.floor(sorted.length * 0.56)];
    const landVals = sorted.filter((v) => v > sea);
    const mount = landVals[Math.floor(landVals.length * 0.95)];
    const hill = landVals[Math.floor(landVals.length * 0.80)];
    const tiles = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const e = elev[i];
        let t;
        if (e <= sea) t = 'ocean';
        else {
          const lat = Math.abs(y - (H - 1) / 2) / ((H - 1) / 2);
          const temp = 1 - lat + (t1[i] - 0.5) * 0.35;
          const moist = m1[i] * 0.7 + m2[i] * 0.3;
          if (e >= mount) t = 'mountain';
          else if (e >= hill) t = temp < 0.12 ? 'snow' : 'hills';
          else if (temp < 0.12) t = 'snow';
          else if (temp < 0.28) t = moist > 0.6 ? 'forest' : 'tundra';
          else if (temp > 0.62 && moist < 0.38) t = 'desert';
          else if (moist > 0.62) t = 'forest';
          else if (moist > 0.45) t = 'grass';
          else t = r() < 0.5 ? 'plains' : 'grass';
        }
        tiles.push({ t, res: null, imp: null, owner: -1, city: -1, cityHere: null, camp: false });
      }
    }
    // coasts
    const tmpS = { W, H };
    const nb = (i) => {
      const c = i % W, rr = Math.floor(i / W);
      return (rr & 1 ? DIRS_ODD : DIRS_EVEN).map(([dc, dr]) => {
        const nc = c + dc, nr = rr + dr;
        return nc < 0 || nr < 0 || nc >= W || nr >= H ? -1 : nr * W + nc;
      }).filter((n) => n >= 0);
    };
    tiles.forEach((tile, i) => {
      if (tile.t === 'ocean' && nb(i).some((n) => !D.TERRAIN[tiles[n].t].water)) tile.coastTmp = true;
    });
    tiles.forEach((tile) => { if (tile.coastTmp) { tile.t = 'coast'; } delete tile.coastTmp; });
    // resources
    const resKeys = Object.keys(D.RESOURCES);
    tiles.forEach((tile) => {
      if (tile.t === 'ocean' || tile.t === 'mountain' || tile.t === 'snow') return;
      if (r() < (tile.t === 'coast' ? 0.08 : 0.13)) {
        const opts = resKeys.filter((k) => D.RESOURCES[k].on.includes(tile.t));
        if (opts.length) tile.res = opts[Math.floor(r() * opts.length)];
      }
    });
    void tmpS;
    return tiles;
  }

  // Connected land regions; returns array of region ids per tile.
  function landRegions() {
    const reg = new Int32Array(S.tiles.length).fill(-1);
    let id = 0;
    const sizes = [];
    for (let i = 0; i < S.tiles.length; i++) {
      if (reg[i] >= 0 || !isLand(i) || terr(i).impassable) continue;
      const stack = [i]; reg[i] = id; let n = 0;
      while (stack.length) {
        const j = stack.pop(); n++;
        neighbors(j).forEach((k) => { if (reg[k] < 0 && isLand(k) && !terr(k).impassable) { reg[k] = id; stack.push(k); } });
      }
      sizes.push(n); id++;
    }
    return { reg, sizes };
  }

  function siteScore(i, owner) {
    if (!isLand(i) || terr(i).impassable) return -1;
    let s = 0;
    within(i, 2).forEach((j) => {
      const t = T(j);
      if (t.owner >= 0 && t.owner !== owner) { s -= 1; return; }
      const y = baseYield(j);
      s += y.food * 1.3 + y.prod * 1.0 + y.gold * 0.5;
      if (t.t === 'mountain' || t.t === 'snow') s -= 0.5;
    });
    const base = T(i).t;
    if (base === 'hills') s += 2;
    if (base === 'desert' || base === 'snow' || base === 'tundra') s -= 3;
    if (neighbors(i).some((n) => isWater(n))) s += 3;
    return s;
  }

  // ---------- new game ----------
  function newGame(opts) {
    opts = opts || {};
    const size = D.SIZES[opts.size || 'medium'];
    const nAI = Math.max(1, Math.min(6, opts.ais == null ? 4 : opts.ais));
    const seed = opts.seed || Math.floor(Math.random() * 1e9);
    S = {
      version: 1, seed, rng: seed ^ 0x5bd1e995, turn: 1, W: size.w, H: size.h,
      tiles: null, civs: [], units: [], cities: [], nextId: 1, player: 0,
      log: [], difficulty: opts.difficulty || 'normal', size: opts.size || 'medium',
      wonders: {}, gameOver: null, offers: [], maxTurns: 330, starship: null,
    };
    for (let attempt = 0; attempt < 20; attempt++) {
      S.tiles = generateMap(S.W, S.H, seed + attempt * 101);
      const { reg, sizes } = landRegions();
      const biggest = sizes.indexOf(Math.max(...sizes));
      if (sizes[biggest] < S.W * S.H * 0.18) continue;
      // choose start positions on the biggest landmass
      const cands = [];
      S.tiles.forEach((t, i) => {
        if (reg[i] !== biggest) return;
        if (!['grass', 'plains', 'hills', 'forest'].includes(t.t)) return;
        const r = row(i);
        if (r < 3 || r > S.H - 4) return;
        cands.push({ i, s: siteScore(i, -1) });
      });
      cands.sort((a, b) => b.s - a.s);
      const good = cands.slice(0, Math.max(20, Math.floor(cands.length * 0.45)));
      const starts = [];
      const n = nAI + 1;
      starts.push(good[Math.floor(rand() * Math.min(10, good.length))].i);
      while (starts.length < n) {
        let best = null, bestV = -1;
        good.forEach((c) => {
          const md = Math.min(...starts.map((s) => dist(s, c.i)));
          const v = md * 4 + c.s * 0.3;
          if (md >= 5 && v > bestV) { bestV = v; best = c.i; }
        });
        if (best == null) break;
        starts.push(best);
      }
      if (starts.length < n) continue;
      // shuffle so the player is not always first pick
      for (let k = starts.length - 1; k > 0; k--) { const j = randInt(k + 1); [starts[k], starts[j]] = [starts[j], starts[k]]; }
      const civIdx = opts.civ == null ? 0 : opts.civ;
      const pool = D.CIVS.map((c, k) => k).filter((k) => k !== civIdx);
      for (let k = pool.length - 1; k > 0; k--) { const j = randInt(k + 1); [pool[k], pool[j]] = [pool[j], pool[k]]; }
      const chosen = [civIdx].concat(pool.slice(0, nAI));
      chosen.forEach((ci, k) => {
        const def = D.CIVS[ci];
        S.civs.push(makeCiv(k, def, k !== 0));
      });
      S.civs.push(Object.assign(makeCiv(S.civs.length, D.BARB, true), { isBarb: true }));
      S.barb = S.civs.length - 1;
      rebuildOcc();
      starts.forEach((s, k) => {
        addUnit(k, 'settler', s);
        const adj = neighbors(s).filter((j) => isLand(j) && !terr(j).impassable);
        addUnit(k, 'warrior', adj.length ? adj[0] : s);
        addUnit(k, 'scout', adj.length > 1 ? adj[1] : s);
        if (k !== 0 && S.difficulty === 'hard') addUnit(k, 'warrior', adj.length > 2 ? adj[2] : s);
      });
      // a few barbarian camps far from everyone
      for (let k = 0; k < Math.round((nAI + 1) * 1.2); k++) spawnCamp(starts, 8);
      S.civs.forEach((c) => { c.met[S.player] = c.id === S.player; });
      computeVisibility(S.player);
      // AIs found their capital at once
      S.civs.forEach((c) => { if (c.isAI && !c.isBarb) aiTurn(c, true); });
      addLog(`You lead the ${player().name}. Found your first city!`, 'good');
      return S;
    }
    throw new Error('map generation failed');
  }

  function makeCiv(id, def, isAI) {
    return {
      id, name: def.name, leader: def.leader, color: def.color, cityNames: def.cities.slice(), nameIdx: 0,
      isAI, isBarb: false, alive: true, gold: 0, sci: 0, research: null, goal: null,
      techs: { agriculture: true }, explored: [], war: {}, peaceTurn: {}, met: {},
      capital: null, origCapital: null, aggression: 0.6 + rand() * 0.9, warSince: {},
      kills: 0, lost: 0,
    };
  }

  function spawnCamp(avoid, minD) {
    for (let tries = 0; tries < 200; tries++) {
      const i = randInt(S.tiles.length);
      if (!isLand(i) || terr(i).impassable || T(i).owner >= 0 || T(i).camp) continue;
      if (unitsAt(i).length) continue;
      if (avoid.some((a) => dist(a, i) < minD)) continue;
      if (S.cities.some((c) => dist(c.idx, i) < 6)) continue;
      if (S.civs[S.player] && S.civs[S.player].visible && S.civs[S.player].visible[i]) continue;
      T(i).camp = true;
      T(i).campTimer = 3 + randInt(5);
      addUnit(S.barb, rand() < 0.5 ? 'warrior' : 'archer', i);
      return i;
    }
    return -1;
  }

  // ---------- units ----------
  function addUnit(owner, type, idx) {
    const u = { id: S.nextId++, type, owner, idx, hp: 100, moves: D.UNITS[type].moves, fort: false, sleep: false, path: null, build: null, xp: 0, vet: 0, auto: null };
    S.units.push(u);
    S.unitMap[u.id] = u;
    occAdd(u);
    return u;
  }
  function removeUnit(u) {
    occRemove(u);
    const k = S.units.indexOf(u);
    if (k >= 0) S.units.splice(k, 1);
    delete S.unitMap[u.id];
    emit('unitRemoved', u);
  }
  function setUnitIdx(u, idx) {
    occRemove(u);
    u.idx = idx;
    occAdd(u);
  }
  function unitSight(u) { return UT(u).sight || 2; }

  function canEnter(u, idx, final) {
    if (idx < 0) return false;
    const tr = terr(idx);
    if (tr.impassable) return false;
    const c = civ(u.owner);
    const city = cityAt(idx);
    if (isNaval(u)) {
      if (!tr.water && !(city && city.owner === u.owner)) return false;
      if (UT(u).coastOnly && S.tiles[idx].t === 'ocean') return false;
    } else {
      if (tr.water && !hasTech(c, 'sailing') && !c.isBarb) return false;
      if (tr.water && c.isBarb) return false;
    }
    if (city && city.owner !== u.owner) return false; // capture handled by attack
    const here = unitsAt(idx);
    for (const o of here) {
      if (o.owner !== u.owner) {
        // can step on lone enemy civilians at war (captures them)
        if (isMilitary(u) && isCivilian(o) && atWar(u.owner, o.owner) && !here.some((x) => isMilitary(x))) continue;
        return false;
      }
      if (final && layer(o) === layer(u) && o !== u) return false;
    }
    return true;
  }
  function stepCost(u, from, to) {
    if (isNaval(u)) return 1;
    const wf = isWater(from), wt = isWater(to);
    if (wf !== wt) return 99; // embark / disembark ends the move
    return terr(to).move;
  }

  // A* path. Returns tile list excluding start, or null.
  function findPath(u, goal, opts) {
    opts = opts || {};
    if (goal === u.idx) return [];
    const attack = opts.attack;
    const maxNodes = opts.max || 4000;
    const open = [[0, u.idx]];
    const g = new Map([[u.idx, 0]]);
    const from = new Map();
    let n = 0;
    const full = UT(u).moves;
    while (open.length && n < maxNodes) {
      // pop smallest f
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, cur] = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      n++;
      if (cur === goal) break;
      const gc = g.get(cur);
      for (const nb of neighbors(cur)) {
        const isGoal = nb === goal;
        if (isGoal && attack) {
          // reaching an attack target only requires the target be adjacent
        } else if (!canEnter(u, nb, isGoal)) continue;
        let c = stepCost(u, cur, nb);
        if (c >= 99) c = full; // costs the rest of a turn
        const ng = gc + c;
        if (!g.has(nb) || ng < g.get(nb)) {
          g.set(nb, ng);
          from.set(nb, cur);
          open.push([ng + dist(nb, goal), nb]);
        }
      }
    }
    if (!from.has(goal)) return null;
    const path = [];
    let c = goal;
    while (c !== u.idx) { path.push(c); c = from.get(c); }
    return path.reverse();
  }

  // Tiles reachable this turn (for highlighting).
  function reachable(u) {
    const out = new Map();
    if (u.moves <= 0) return out;
    const best = new Map([[u.idx, u.moves]]);
    const q = [u.idx];
    while (q.length) {
      const cur = q.shift();
      const left = best.get(cur);
      if (left <= 0) continue;
      for (const nb of neighbors(cur)) {
        if (!canEnter(u, nb, false)) continue;
        const c = stepCost(u, cur, nb);
        const rem = Math.max(0, left - c);
        if (!best.has(nb) || best.get(nb) < rem) {
          best.set(nb, rem);
          if (canEnter(u, nb, true)) out.set(nb, rem);
          q.push(nb);
        }
      }
    }
    return out;
  }

  // Moves a unit one step. Returns false if it could not.
  function stepUnit(u, to) {
    if (u.moves <= 0) return false;
    if (dist(u.idx, to) !== 1) return false;
    const last = !u.path || u.path.length <= 1;
    if (!canEnter(u, to, false)) return false;
    const c = stepCost(u, u.idx, to);
    // don't end a move on a tile shared with a same-kind unit
    const willEnd = c >= u.moves || last;
    if (willEnd && !canEnter(u, to, true)) return false;
    // capture enemy civilians
    unitsAt(to).filter((o) => o.owner !== u.owner).forEach((o) => {
      const prev = o.owner;
      if (o.type === 'settler') {
        removeUnit(o);
        if (!civ(u.owner).isBarb) addUnit(u.owner, 'worker', to).moves = 0;
      } else if (civ(u.owner).isBarb) {
        removeUnit(o);
      } else {
        o.owner = u.owner; o.moves = 0; o.path = null; o.build = null; o.auto = null;
      }
      notifyIf(prev, u.owner, `A ${D.UNITS[o.type].name} was captured!`);
    });
    setUnitIdx(u, to);
    u.moves = c >= 99 ? 0 : Math.max(0, u.moves - c);
    u.fort = false;
    u.build = null;
    // clear barbarian camps
    if (T(to).camp && isMilitary(u) && !civ(u.owner).isBarb) {
      T(to).camp = false;
      civ(u.owner).gold += 30;
      if (u.owner === S.player) addLog('Barbarian camp destroyed! +30 gold', 'good');
    }
    if (u.owner === S.player || civ(u.owner).isAI === false) computeVisibility(u.owner);
    else maybeMeet(u);
    return true;
  }
  function maybeMeet(u) {
    const p = player();
    if (p.visible && p.visible[u.idx] && !p.met[u.owner] && !civ(u.owner).isBarb) meet(S.player, u.owner);
  }
  function notifyIf(victim, by, msg) {
    if (victim === S.player) addLog(msg, 'bad');
    else if (by === S.player) addLog(msg.replace('was captured', 'was captured by you'), 'good');
  }

  // Follow the unit's stored path as far as moves allow.
  function followPath(u) {
    let moved = false;
    const trail = [u.idx];
    while (u.path && u.path.length && u.moves > 0) {
      const next = u.path[0];
      if (!stepUnit(u, next)) { u.path = null; break; }
      trail.push(u.idx);
      u.path.shift();
      moved = true;
    }
    if (u.path && !u.path.length) u.path = null;
    // never end up sharing a tile with a unit of the same kind: back up
    const stacked = () => unitsAt(u.idx).some((o) => o !== u && o.owner === u.owner && layer(o) === layer(u));
    while (stacked() && trail.length > 1) {
      trail.pop();
      setUnitIdx(u, trail[trail.length - 1]);
      u.path = null;
    }
    return moved;
  }

  function moveTo(u, goal) {
    const path = findPath(u, goal);
    if (!path || !path.length) return false;
    u.path = path; u.sleep = false; u.fort = false; u.auto = null;
    followPath(u);
    return true;
  }

  // ---------- combat ----------
  function cityStrength(city) {
    const c = civ(city.owner);
    let best = 8;
    Object.keys(D.UNITS).forEach((k) => { const ut = D.UNITS[k]; if ((ut.cls === 'melee') && hasTech(c, ut.tech)) best = Math.max(best, ut.str); });
    let s = 5 + city.pop * 1.2 + best * 0.6;
    Object.keys(city.buildings).forEach((b) => { if (D.BUILDINGS[b] && D.BUILDINGS[b].defense) s += D.BUILDINGS[b].defense; });
    if (ownsWonder(city.owner, 'great_wall')) s += 4;
    if (city.capital) s += 2;
    const gar = unitsAt(city.idx).find((x) => isLandMil(x) && x.owner === city.owner);
    if (gar) s += (UT(gar).str || 0) * 0.25;
    return s;
  }
  function cityMaxHp(city) {
    let hp = 200;
    Object.keys(city.buildings).forEach((b) => { if (D.BUILDINGS[b] && D.BUILDINGS[b].hp) hp += D.BUILDINGS[b].hp; });
    return hp;
  }
  function unitStrength(u, role, other, idx) {
    const ut = UT(u);
    let s = role === 'ranged' ? ut.rstr : ut.str;
    if (!s) return 0.5;
    s *= 0.5 + 0.5 * u.hp / 100;
    s *= 1 + 0.12 * u.vet;
    if (role === 'def') {
      const tr = terr(idx);
      if (isNaval(u)) { /* ships fight normally on water */ }
      else if (tr.water) s *= 0.4;
      else {
        s *= 1 + tr.def;
        if (u.fort) s *= 1.25;
        if (cityAt(idx)) s *= 1.25;
      }
    }
    if (other && other.unit && ut.antiMounted && UT(other.unit).cls === 'mounted') s *= 1.5;
    if (role !== 'def' && other && other.city && ut.cls === 'siege') s *= 2;
    if (role !== 'def' && other && other.city && ut.cls === 'mounted') s *= 0.75;
    if (other && other.unit && civ(other.unit.owner).isBarb && !civ(u.owner).isBarb) s *= 1.25;
    const c = civ(u.owner);
    if (c.isAI && !c.isBarb) s *= S.difficulty === 'hard' ? 1.1 : S.difficulty === 'easy' ? 0.9 : 1;
    return s;
  }
  function dmg(A, Dd) {
    const d = (A - Dd) / Math.max(A, Dd, 0.01);
    return 30 * Math.exp(1.3 * d);
  }

  // What would happen if u attacked tile idx? (expected values, no randomness)
  function attackPreview(u, idx) {
    const ut = UT(u);
    const ranged = !!ut.rstr;
    const city = cityAt(idx);
    const enemy = city && city.owner !== u.owner ? null : unitsAt(idx).filter((o) => o.owner !== u.owner);
    if (city && city.owner !== u.owner) {
      const A = unitStrength(u, ranged ? 'ranged' : 'att', { city }, u.idx);
      const Dd = cityStrength(city);
      const toDef = dmg(A, Dd) * 1.6;
      const toAtt = ranged ? 0 : dmg(Dd, A);
      return { kind: 'city', city, A, D: Dd, toDef, toAtt, ranged, defHp: city.hp, defMax: cityMaxHp(city), capture: !ranged && city.hp - toDef <= 0 };
    }
    if (!enemy || !enemy.length) return null;
    const def = enemy.find(isMilitary) || enemy[0];
    if (isCivilian(def)) return { kind: 'capture', def, A: 1, D: 0, toDef: 100, toAtt: 0, ranged };
    const A = unitStrength(u, ranged ? 'ranged' : 'att', { unit: def }, u.idx);
    const Dd = unitStrength(def, 'def', { unit: u }, idx);
    return { kind: 'unit', def, A, D: Dd, toDef: dmg(A, Dd), toAtt: ranged ? 0 : dmg(Dd, A), ranged, defHp: def.hp, defMax: 100 };
  }

  function canAttack(u, idx) {
    if (!isMilitary(u) || u.moves <= 0 || u.attacked) return false;
    const ut = UT(u);
    const city = cityAt(idx);
    const enemyCity = city && city.owner !== u.owner;
    const enemies = unitsAt(idx).filter((o) => o.owner !== u.owner);
    if (!enemyCity && !enemies.length) return false;
    const owner = enemyCity ? city.owner : enemies[0].owner;
    if (ut.rstr) {
      if (dist(u.idx, idx) > ut.range) return false;
      if (!enemyCity && !enemies.some(isMilitary)) return false;
      return true;
    }
    if (dist(u.idx, idx) !== 1) return false;
    if (isNaval(u)) return isWater(idx) || enemyCity;
    if (isWater(idx) !== isWater(u.idx) && !enemyCity) return false;
    if (isWater(u.idx)) return false;
    void owner;
    return true;
  }
  function targetOwner(idx, u) {
    const city = cityAt(idx);
    if (city && city.owner !== u.owner) return city.owner;
    const e = unitsAt(idx).find((o) => o.owner !== u.owner);
    return e ? e.owner : null;
  }

  // Resolves an attack. Returns a result object for the UI.
  function attack(u, idx) {
    if (!canAttack(u, idx)) return { ok: false };
    const owner = targetOwner(idx, u);
    if (owner == null) return { ok: false };
    if (!atWar(u.owner, owner)) return { ok: false, needWar: owner };
    const p = attackPreview(u, idx);
    if (!p) return { ok: false };
    const r1 = 0.8 + rand() * 0.4, r2 = 0.8 + rand() * 0.4;
    const res = { ok: true, from: u.idx, to: idx, attacker: u.id, kind: p.kind };
    u.moves = 0; u.fort = false; u.path = null; u.attacked = true;
    if (p.kind === 'capture') {
      // move onto the civilian to capture it
      u.moves = 1; u.attacked = false;
      stepUnit(u, idx);
      u.moves = 0;
      res.captured = true;
      return res;
    }
    if (p.kind === 'city') {
      const city = p.city;
      let d = Math.round(p.toDef * r1);
      const barb = civ(u.owner).isBarb;
      if (p.ranged || barb) d = Math.min(d, city.hp - 1);
      city.hp = Math.max(0, city.hp - d);
      city.lastHit = S.turn;
      res.toDef = d;
      if (!p.ranged) {
        const back = Math.round(p.toAtt * r2);
        u.hp -= back; res.toAtt = back;
      }
      if (u.hp <= 0) {
        res.attackerDied = true;
        civ(u.owner).lost++;
        removeUnit(u);
        if (u.owner === S.player) addLog(`Your ${UT(u).name} died attacking ${city.name}.`, 'bad');
      } else {
        gainXp(u);
        if (city.hp <= 0 && !p.ranged) {
          captureCity(city, u);
          res.capturedCity = true;
        }
      }
      if (city.owner === S.player && !res.capturedCity && city.warned !== S.turn) { city.warned = S.turn; addLog(`${city.name} is under attack!`, 'bad'); }
      return res;
    }
    const def = p.def;
    const d1 = Math.round(p.toDef * r1);
    def.hp -= d1; res.toDef = d1;
    def.fort = false;
    if (!p.ranged) {
      const d2 = Math.round(p.toAtt * r2);
      u.hp -= d2; res.toAtt = d2;
    }
    if (def.hp <= 0) {
      res.defenderDied = true;
      civ(def.owner).lost++;
      civ(u.owner).kills++;
      if (def.owner === S.player) addLog(`Your ${UT(def).name} was destroyed.`, 'bad');
      else if (u.owner === S.player) addLog(`Enemy ${UT(def).name} destroyed!`, 'good');
      removeUnit(def);
    } else gainXp(def);
    if (u.hp <= 0) {
      res.attackerDied = true;
      civ(u.owner).lost++;
      civ(def.owner).kills++;
      if (u.owner === S.player) addLog(`Your ${UT(u).name} died in battle.`, 'bad');
      removeUnit(u);
    } else {
      gainXp(u);
      // melee winners advance into an emptied tile
      if (res.defenderDied && !p.ranged) {
        const left = unitsAt(idx).filter((o) => o.owner !== u.owner);
        if (!left.some(isMilitary) && !cityAt(idx) && (isNaval(u) ? isWater(idx) : isWater(idx) === isWater(u.idx)) && canEnter(u, idx, true)) {
          u.moves = 1; u.attacked = false;
          stepUnit(u, idx);
          u.attacked = true;
          u.moves = 0;
        }
      }
    }
    return res;
  }
  function gainXp(u) {
    u.xp++;
    const v = Math.min(3, Math.floor(u.xp / 3));
    if (v > u.vet) { u.vet = v; if (u.owner === S.player) addLog(`Your ${UT(u).name} was promoted (rank ${v}).`, 'good'); }
  }

  function cityRangedAttack(city, idx) {
    if (city.fired || dist(city.idx, idx) > 2) return { ok: false };
    const e = unitsAt(idx).filter((o) => atWar(city.owner, o.owner) && isMilitary(o));
    if (!e.length) return { ok: false };
    const def = e[0];
    const A = cityStrength(city) * 0.9;
    const Dd = unitStrength(def, 'def', null, idx);
    const d = Math.round(dmg(A, Dd) * (0.8 + rand() * 0.4));
    def.hp -= d;
    city.fired = true;
    const res = { ok: true, from: city.idx, to: idx, toDef: d, city: true };
    if (def.hp <= 0) {
      res.defenderDied = true;
      if (def.owner === S.player) addLog(`Your ${UT(def).name} was destroyed by ${city.name}.`, 'bad');
      removeUnit(def);
    }
    return res;
  }

  function captureCity(city, u) {
    const oldOwner = city.owner;
    const newOwner = u.owner;
    const oc = civ(oldOwner), nc = civ(newOwner);
    // units in the city: military die, civilians are captured
    unitsAt(city.idx).forEach((o) => { if (o.owner !== newOwner) { if (isMilitary(o)) removeUnit(o); else { o.owner = newOwner; o.path = null; o.auto = null; o.build = null; } } });
    city.owner = newOwner;
    city.pop = Math.max(1, city.pop - 1);
    city.hp = Math.round(cityMaxHp(city) * 0.25);
    city.build = null; city.prod = 0; city.food = 0;
    delete city.buildings.walls; delete city.buildings.castle;
    if (city.capital) { city.capital = false; }
    city.unrest = 3;
    S.tiles.forEach((t) => { if (t.city === city.id) t.owner = newOwner; });
    u.moves = 1; u.attacked = false;
    setUnitIdx(u, city.idx);
    u.moves = 0; u.attacked = true;
    const msg = `${city.name} was captured by the ${nc.name}!`;
    if (newOwner === S.player) addLog(`You captured ${city.name}!`, 'good');
    else if (oldOwner === S.player) addLog(msg, 'bad');
    else addLog(msg, 'info');
    // new capital for the old owner
    if (!citiesOf(oldOwner).some((c) => c.capital)) {
      const left = citiesOf(oldOwner).sort((a, b) => b.pop - a.pop);
      if (left.length) { left[0].capital = true; oc.capital = left[0].id; }
    }
    if (newOwner === S.player || oldOwner === S.player) computeVisibility(S.player);
    checkElimination(oldOwner, newOwner);
    emit('cityCaptured', city);
  }

  function checkElimination(cid, by) {
    const c = civ(cid);
    if (!c.alive || c.isBarb) return;
    if (citiesOf(cid).length) return;
    if (S.turn > 1 && unitsOf(cid).some((u) => u.type === 'settler') && citiesOf(cid).length === 0 && c.everHadCity !== true) return;
    c.alive = false;
    unitsOf(cid).forEach((u) => removeUnit(u));
    S.civs.forEach((o) => { delete o.war[cid]; });
    if (cid === S.player) {
      S.gameOver = { win: false, type: 'conquest', text: `Your civilization has fallen to the ${by != null ? civ(by).name : 'enemy'}.` };
    } else addLog(`The ${c.name} has been destroyed!`, by === S.player ? 'good' : 'info');
  }

  // ---------- diplomacy ----------
  function meet(a, b) {
    if (a === b) return;
    if (civ(a).met[b]) return;
    civ(a).met[b] = true; civ(b).met[a] = true;
    if (a === S.player) addLog(`You have met the ${civ(b).name}, led by ${civ(b).leader}.`, 'info');
  }
  function declareWar(a, b) {
    if (a === b || atWar(a, b)) return;
    const A = civ(a), B = civ(b);
    A.war[b] = true; B.war[a] = true;
    A.warSince[b] = S.turn; B.warSince[a] = S.turn;
    A.met[b] = true; B.met[a] = true;
    if (b === S.player) addLog(`⚔️ The ${A.name} declared war on you!`, 'bad');
    else if (a === S.player) addLog(`You declared war on the ${B.name}.`, 'bad');
    else if (player().met[a] || player().met[b]) addLog(`The ${A.name} declared war on the ${B.name}.`, 'info');
    emit('war', { a, b });
  }
  function makePeace(a, b) {
    if (!atWar(a, b) || civ(a).isBarb || civ(b).isBarb) return;
    const A = civ(a), B = civ(b);
    delete A.war[b]; delete B.war[a];
    A.peaceTurn[b] = S.turn; B.peaceTurn[a] = S.turn;
    // units left inside the other's borders go home
    S.units.forEach((u) => {
      if ((u.owner === a && T(u.idx).owner === b) || (u.owner === b && T(u.idx).owner === a)) {
        const home = citiesOf(u.owner).sort((x, y) => dist(x.idx, u.idx) - dist(y.idx, u.idx))[0];
        if (home) {
          const spot = freeSpotNear(home.idx, u);
          if (spot >= 0) setUnitIdx(u, spot);
        }
      }
    });
    if (a === S.player || b === S.player) addLog(`Peace with the ${civ(a === S.player ? b : a).name}.`, 'good');
    else if (player().met[a] || player().met[b]) addLog(`The ${A.name} and the ${B.name} made peace.`, 'info');
  }
  function power(cid) {
    let p = 0;
    S.units.forEach((u) => { if (u.owner === cid && isMilitary(u)) p += (UT(u).str + (UT(u).rstr || 0) * 0.7) * (0.4 + 0.6 * u.hp / 100); });
    citiesOf(cid).forEach((c) => { p += cityStrength(c) * 0.5; });
    return p;
  }
  // Would AI cid accept peace with the player?
  function peaceAcceptable(aiId, otherId) {
    const A = civ(aiId);
    const since = A.warSince[otherId] || 0;
    if (S.turn - since < 6) return { ok: false, why: 'We have only just begun this war.' };
    const mine = power(aiId), theirs = power(otherId);
    const ratio = mine / Math.max(1, theirs);
    const recentLoss = A.lostCityTurn && S.turn - A.lostCityTurn < 12;
    if (ratio < 1.1 || recentLoss || S.turn - since > 30) return { ok: true };
    return { ok: false, why: 'Our armies are stronger. We will fight on.' };
  }
  function proposePeace(target) {
    const r = peaceAcceptable(target, S.player);
    if (r.ok) makePeace(S.player, target);
    return r;
  }
  function answerOffer(k, yes) {
    const o = S.offers[k];
    if (!o) return;
    S.offers.splice(k, 1);
    if (o.type === 'peace' && yes) makePeace(S.player, o.from);
  }

  // ---------- yields ----------
  function baseYield(i) {
    const t = S.tiles[i];
    const tr = D.TERRAIN[t.t];
    const y = { food: tr.food, prod: tr.prod, gold: tr.gold, sci: 0 };
    if (t.res) { const r = D.RESOURCES[t.res]; y.food += r.food || 0; y.prod += r.prod || 0; y.gold += r.gold || 0; }
    if (t.imp) { const im = D.IMPROVEMENTS[t.imp]; y.food += im.food || 0; y.prod += im.prod || 0; y.gold += im.gold || 0; }
    return y;
  }
  function tileYield(i, city) {
    const y = baseYield(i);
    if (city) {
      if (isWater(i) && city.buildings.harbor) y.food += 1;
      if (i === city.idx) { y.food = Math.max(2, y.food); y.prod = Math.max(1, y.prod) + 1; y.gold += 1; }
      if (civ(city.owner).techs.electricity && y.prod > 0 && !isWater(i)) y.prod += 0; // placeholder for future roads
    }
    return y;
  }
  function cityTiles(city) {
    return within(city.idx, 3).filter((j) => j !== city.idx && T(j).city === city.id);
  }
  function enemyOn(i, owner) {
    return unitsAt(i).some((u) => u.owner !== owner && isMilitary(u) && atWar(owner, u.owner));
  }
  function assignWorkers(city) {
    const tiles = cityTiles(city).filter((j) => !enemyOn(j, city.owner));
    const focus = city.focus || 'balanced';
    const w = { balanced: [1.25, 1.1, 0.6], food: [2.2, 0.8, 0.4], prod: [0.9, 2, 0.4], gold: [0.8, 0.8, 1.8] }[focus];
    const scored = tiles.map((j) => {
      const y = tileYield(j, city);
      return { j, s: y.food * w[0] + y.prod * w[1] + y.gold * w[2] + (y.food + y.prod + y.gold === 0 ? -5 : 0) };
    }).sort((a, b) => b.s - a.s);
    city.worked = scored.slice(0, city.pop).map((x) => x.j);
    // make sure the city doesn't starve if it can avoid it
    let food = tileYield(city.idx, city).food + city.worked.reduce((a, j) => a + tileYield(j, city).food, 0);
    if (food < city.pop * 2) {
      const unused = scored.slice(city.pop).map((x) => x.j);
      for (let k = city.worked.length - 1; k >= 0 && food < city.pop * 2; k--) {
        const cur = city.worked[k];
        let bestJ = -1, bestF = tileYield(cur, city).food;
        unused.forEach((j) => { const f = tileYield(j, city).food; if (f > bestF) { bestF = f; bestJ = j; } });
        if (bestJ >= 0) {
          food += bestF - tileYield(cur, city).food;
          unused.splice(unused.indexOf(bestJ), 1, cur);
          city.worked[k] = bestJ;
        }
      }
    }
  }
  function ownsWonder(cid, w) { const ci = S.wonders[w]; if (ci == null) return false; const c = cityById(ci); return !!c && c.owner === cid; }

  function cityYields(city) {
    assignWorkers(city);
    const y = tileYield(city.idx, city);
    let food = y.food, prod = y.prod, gold = y.gold, sci = 1 + city.pop * 0.6, culture = 1;
    city.worked.forEach((j) => { const t = tileYield(j, city); food += t.food; prod += t.prod; gold += t.gold; });
    let sciPct = 0, goldPct = 0, prodPct = 0;
    const apply = (b) => {
      food += b.food || 0; prod += b.prod || 0; gold += b.gold || 0; sci += b.sci || 0; culture += b.culture || 0;
      sciPct += b.sciPct || 0; goldPct += b.goldPct || 0; prodPct += b.prodPct || 0;
    };
    Object.keys(city.buildings).forEach((k) => { if (D.BUILDINGS[k]) apply(D.BUILDINGS[k]); else if (D.WONDERS[k]) apply(D.WONDERS[k]); });
    if (city.capital) { prod += 2; gold += 3; sci += 3; culture += 1; }
    // empire-wide wonders
    Object.keys(S.wonders).forEach((w) => {
      if (!ownsWonder(city.owner, w)) return;
      const W = D.WONDERS[w];
      food += W.allFood || 0; gold += W.allGold || 0; sci += W.allSci || 0;
    });
    const c = civ(city.owner);
    let mult = 1;
    if (c.isAI) mult = D.DIFFICULTY[S.difficulty].ai;
    if (city.unrest > 0) { prod *= 0.5; sci *= 0.5; gold *= 0.5; }
    prod = prod * (1 + prodPct) * mult;
    sci = sci * (1 + sciPct) * mult;
    gold = gold * (1 + goldPct);
    const upkeep = Object.keys(city.buildings).reduce((a, k) => a + ((D.BUILDINGS[k] && D.BUILDINGS[k].upkeep) || 0), 0);
    return {
      food, prod, gold, sci, culture, upkeep,
      surplus: food - city.pop * 2,
    };
  }
  function growthNeeded(pop) { return Math.floor(15 + 6 * (pop - 1) + Math.pow(pop - 1, 1.8)); }
  function cultureNeeded(city) {
    const n = S.tiles.reduce((a, t) => a + (t.city === city.id ? 1 : 0), 0);
    return Math.floor(12 + 4 * Math.pow(Math.max(0, n - 6), 1.25));
  }

  // ---------- empire totals ----------
  function empire(cid) {
    let gold = 0, sci = 0, upkeep = 0;
    citiesOf(cid).forEach((c) => { const y = cityYields(c); gold += y.gold; sci += y.sci; upkeep += y.upkeep; });
    const units = unitsOf(cid).length;
    const free = 3 + citiesOf(cid).length * 1.5;
    const unitUpkeep = Math.max(0, Math.ceil((units - free) * (0.7 + S.turn / 400)));
    return { gold: gold - upkeep - unitUpkeep, grossGold: gold, sci, upkeep, unitUpkeep };
  }

  // ---------- production ----------
  function itemCost(item, cid) {
    if (item.kind === 'unit') return D.UNITS[item.id].cost;
    if (item.kind === 'bld') return D.BUILDINGS[item.id].cost;
    if (item.kind === 'wonder') return D.WONDERS[item.id].cost;
    if (item.kind === 'proj') return D.PROJECTS[item.id].cost;
    void cid;
    return 0;
  }
  function itemDef(item) {
    return item.kind === 'unit' ? D.UNITS[item.id] : item.kind === 'bld' ? D.BUILDINGS[item.id] : item.kind === 'wonder' ? D.WONDERS[item.id] : D.PROJECTS[item.id];
  }
  function isCoastal(city) { return neighbors(city.idx).some((n) => isWater(n)); }
  function buildOptions(city) {
    const c = civ(city.owner);
    const out = [];
    Object.keys(D.UNITS).forEach((k) => {
      const u = D.UNITS[k];
      if (!hasTech(c, u.tech)) return;
      if (u.obs && hasTech(c, u.obs)) return;
      if (u.cls === 'naval' && !isCoastal(city)) return;
      out.push({ kind: 'unit', id: k });
    });
    Object.keys(D.BUILDINGS).forEach((k) => {
      const b = D.BUILDINGS[k];
      if (city.buildings[k] || !hasTech(c, b.tech)) return;
      if (b.needs && !city.buildings[b.needs]) return;
      if (b.coastal && !isCoastal(city)) return;
      out.push({ kind: 'bld', id: k });
    });
    Object.keys(D.WONDERS).forEach((k) => {
      const w = D.WONDERS[k];
      if (S.wonders[k] != null || !hasTech(c, w.tech)) return;
      out.push({ kind: 'wonder', id: k });
    });
    Object.keys(D.PROJECTS).forEach((k) => {
      const p = D.PROJECTS[k];
      if (!hasTech(c, p.tech)) return;
      if (S.starship && S.starship.owner === city.owner) return;
      out.push({ kind: 'proj', id: k });
    });
    return out;
  }
  function setProduction(city, item) {
    if (city.build && item && city.build.kind === item.kind && city.build.id === item.id) return;
    city.build = item;
  }
  function buyCost(city) {
    if (!city.build) return 0;
    if (city.build.kind === 'wonder' || city.build.kind === 'proj') return 0;
    const rem = itemCost(city.build) - city.prod;
    if (rem <= 0) return 0;
    return Math.round(rem * 2.2 + 10);
  }
  function buy(city) {
    const cost = buyCost(city);
    const c = civ(city.owner);
    if (!cost || c.gold < cost) return false;
    c.gold -= cost;
    city.prod = itemCost(city.build);
    city.bought = true;
    return true;
  }
  function freeSpotNear(idx, u) {
    const cand = [idx].concat(neighbors(idx), within(idx, 2), within(idx, 4));
    const naval = isNaval(u);
    for (const j of cand) {
      if (terr(j).impassable) continue;
      const city = cityAt(j);
      if (city && city.owner !== u.owner) continue;
      if (naval) {
        if (!isWater(j) && !city) continue;
        if (UT(u).coastOnly && T(j).t === 'ocean') continue;
        if (T(j).owner >= 0 && T(j).owner !== u.owner && j !== idx) continue;
      } else if (isWater(j)) continue;
      const here = unitsAt(j);
      if (here.some((o) => o.owner !== u.owner)) continue;
      if (here.some((o) => o !== u && layer(o) === layer(u))) continue;
      return j;
    }
    return -1;
  }
  function completeItem(city) {
    const it = city.build;
    const c = civ(city.owner);
    const cost = itemCost(it);
    if (it.kind === 'unit') {
      const ut = D.UNITS[it.id];
      if (it.id === 'settler' && city.pop < 2) return false;
      const probe = { owner: city.owner, type: it.id, idx: city.idx };
      const spot = freeSpotNear(city.idx, Object.assign(probe, { id: -1 }));
      if (spot < 0) return false;
      const u = addUnit(city.owner, it.id, spot);
      if (ut.cls === 'naval' ? city.buildings.harbor : (city.buildings.barracks && ut.cls !== 'civ')) { u.xp = 3; u.vet = 1; }
      if (it.id === 'settler') city.pop -= 1;
      if (city.owner === S.player) addLog(`${city.name} trained a ${ut.name}.`, 'info');
    } else if (it.kind === 'bld') {
      city.buildings[it.id] = true;
      if (city.owner === S.player) addLog(`${city.name} built a ${D.BUILDINGS[it.id].name}.`, 'info');
      if (D.BUILDINGS[it.id].hp) city.hp += D.BUILDINGS[it.id].hp;
    } else if (it.kind === 'wonder') {
      if (S.wonders[it.id] != null) { city.build = null; return false; }
      S.wonders[it.id] = city.id;
      city.buildings[it.id] = true;
      const w = D.WONDERS[it.id];
      addLog(city.owner === S.player ? `🏛️ You completed the ${w.name} in ${city.name}!` : `The ${c.name} completed the ${w.name}.`, city.owner === S.player ? 'good' : 'info');
      // others lose their progress
      S.cities.forEach((o) => { if (o !== city && o.build && o.build.kind === 'wonder' && o.build.id === it.id) { o.build = null; if (o.owner === S.player) addLog(`${o.name} can no longer build the ${w.name}.`, 'bad'); } });
    } else if (it.kind === 'proj') {
      S.starship = { owner: city.owner, turn: S.turn };
      city.prod -= cost;
      city.build = null;
      return true;
    }
    city.prod -= cost;
    const repeat = it.kind === 'unit' && city.repeat;
    if (!repeat) city.build = null;
    return true;
  }

  // ---------- cities ----------
  function canFound(idx, cid) {
    if (!isLand(idx) || terr(idx).impassable) return false;
    if (T(idx).owner >= 0 && T(idx).owner !== cid) return false;
    if (S.cities.some((c) => dist(c.idx, idx) < 3)) return false;
    if (T(idx).camp) return false;
    return true;
  }
  function foundCity(u) {
    if (u.type !== 'settler' || !canFound(u.idx, u.owner)) return null;
    const c = civ(u.owner);
    const name = c.nameIdx < c.cityNames.length ? c.cityNames[c.nameIdx] : `${c.cityNames[c.nameIdx % c.cityNames.length]} ${Math.floor(c.nameIdx / c.cityNames.length) + 1}`;
    c.nameIdx++;
    const first = !citiesOf(u.owner).length && !c.everHadCity;
    const city = {
      id: S.nextId++, name, owner: u.owner, origOwner: u.owner, idx: u.idx, pop: 1, food: 0, prod: 0, culture: 0,
      build: null, buildings: {}, hp: 200, capital: first, origCapital: first, founded: S.turn, worked: [], focus: 'balanced',
      repeat: false, fired: false, unrest: 0,
    };
    if (!citiesOf(u.owner).some((x) => x.capital)) city.capital = true;
    S.cities.push(city);
    c.everHadCity = true;
    if (first) { c.capital = city.id; c.origCapital = city.id; }
    T(u.idx).cityHere = city.id;
    claimTile(u.idx, city);
    neighbors(u.idx).forEach((j) => { if (T(j).owner < 0) claimTile(j, city); });
    removeUnit(u);
    assignWorkers(city);
    if (city.owner === S.player) { addLog(`${city.name} was founded.`, 'good'); computeVisibility(S.player); }
    emit('cityFounded', city);
    return city;
  }
  function claimTile(j, city) {
    const t = T(j);
    t.owner = city.owner; t.city = city.id;
    if (t.camp) t.camp = false;
  }
  function growBorders(city) {
    // best unowned tile next to this city's territory, within 3
    let best = -1, bestS = -1e9;
    within(city.idx, 3).forEach((j) => {
      if (T(j).owner >= 0) return;
      if (!neighbors(j).some((n) => T(n).city === city.id)) return;
      const y = baseYield(j);
      const s = y.food * 1.2 + y.prod + y.gold * 0.8 + (T(j).res ? 2 : 0) - dist(city.idx, j) * 0.5 + rand() * 0.3;
      if (s > bestS) { bestS = s; best = j; }
    });
    if (best >= 0) { claimTile(best, city); return true; }
    return false;
  }
  function processCity(city) {
    const c = civ(city.owner);
    const y = cityYields(city);
    // food
    city.food += y.surplus;
    if (city.food >= growthNeeded(city.pop)) {
      const keep = city.buildings.aqueduct ? 0.25 : 0;
      city.food = Math.floor(growthNeeded(city.pop) * keep) + (city.food - growthNeeded(city.pop));
      city.pop++;
      if (city.owner === S.player && city.pop % 3 === 0) addLog(`${city.name} has grown to ${city.pop}.`, 'info');
    } else if (city.food < 0) {
      if (city.pop > 1) { city.pop--; if (city.owner === S.player) addLog(`${city.name} is starving!`, 'bad'); }
      city.food = 0;
    }
    // production
    city.prod += y.prod;
    if (city.build && city.prod >= itemCost(city.build)) completeItem(city);
    if (!city.build) city.prod = Math.min(city.prod, 60 + city.pop * 10);
    // culture
    city.culture += y.culture;
    const need = cultureNeeded(city);
    if (city.culture >= need) { if (growBorders(city)) city.culture -= need; else city.culture = need; }
    // heal
    city.hp = Math.min(cityMaxHp(city), city.hp + 20);
    city.fired = false;
    if (city.unrest > 0) city.unrest--;
    void c;
  }

  // ---------- research ----------
  function techAvailable(c, id) {
    const t = TECH[id];
    return !c.techs[id] && t.req.every((r) => c.techs[r]);
  }
  function techCost(c, id) {
    const n = S.civs.filter((o) => o.alive && !o.isBarb && o.techs[id]).length;
    const base = TECH[id].cost;
    return Math.round(base * (1 - Math.min(0.3, n * 0.06)) * (S.size === 'small' ? 0.9 : S.size === 'large' ? 1.15 : 1));
  }
  function setResearch(c, id) {
    if (!TECH[id] || c.techs[id]) return;
    if (techAvailable(c, id)) { c.research = id; c.goal = null; return; }
    c.goal = id;
    c.research = nextToward(c, id);
  }
  function nextToward(c, goal) {
    // cheapest available prerequisite on the way to goal
    const need = new Set();
    const walk = (id) => { if (c.techs[id] || need.has(id)) return; need.add(id); TECH[id].req.forEach(walk); };
    walk(goal);
    let best = null;
    need.forEach((id) => { if (techAvailable(c, id) && (!best || TECH[id].cost < TECH[best].cost)) best = id; });
    return best;
  }
  function processResearch(c, sci) {
    c.sci += sci;
    if (!c.research) return;
    const cost = techCost(c, c.research);
    if (c.sci >= cost) {
      c.sci -= cost;
      const done = c.research;
      c.techs[done] = true;
      c.research = null;
      if (c.id === S.player) { addLog(`🔬 Research complete: ${TECH[done].name}.`, 'good'); emit('tech', done); }
      if (c.goal && !c.techs[c.goal]) c.research = nextToward(c, c.goal);
      else c.goal = null;
    }
  }
  function unlocksOf(id) {
    const out = [];
    Object.keys(D.UNITS).forEach((k) => { if (D.UNITS[k].tech === id) out.push({ kind: 'unit', id: k }); });
    Object.keys(D.BUILDINGS).forEach((k) => { if (D.BUILDINGS[k].tech === id) out.push({ kind: 'bld', id: k }); });
    Object.keys(D.WONDERS).forEach((k) => { if (D.WONDERS[k].tech === id) out.push({ kind: 'wonder', id: k }); });
    Object.keys(D.PROJECTS).forEach((k) => { if (D.PROJECTS[k].tech === id) out.push({ kind: 'proj', id: k }); });
    Object.keys(D.IMPROVEMENTS).forEach((k) => { if (D.IMPROVEMENTS[k].tech === id) out.push({ kind: 'imp', id: k }); });
    if (id === 'sailing') out.push({ kind: 'note', text: 'Units can embark on water' });
    return out;
  }
  function era(c) {
    let m = 0;
    Object.keys(c.techs).forEach((t) => { m = Math.max(m, TECH[t].col); });
    return D.ERAS[m];
  }

  // ---------- workers ----------
  function improvementsFor(idx, cid) {
    const t = T(idx);
    const c = civ(cid);
    if (isWater(idx) || terr(idx).impassable) return [];
    return Object.keys(D.IMPROVEMENTS).filter((k) => {
      const im = D.IMPROVEMENTS[k];
      if (!hasTech(c, im.tech)) return false;
      if (t.imp === k) return false;
      if (im.res) return t.res && im.res.includes(t.res);
      if (t.res && ['stone', 'iron', 'gold', 'gems'].includes(t.res) && k !== 'quarry' && c.techs.masonry) return false;
      return im.on.includes(t.t);
    });
  }
  function startBuild(u, imp) {
    if (u.type !== 'worker') return false;
    if (T(u.idx).owner !== u.owner && T(u.idx).owner >= 0) return false;
    if (!improvementsFor(u.idx, u.owner).includes(imp)) return false;
    u.build = { imp, left: D.IMPROVEMENTS[imp].turns };
    u.path = null; u.fort = false; u.sleep = false;
    u.moves = 0;
    return true;
  }
  function progressBuild(u) {
    if (!u.build) return;
    u.build.left--;
    u.moves = 0;
    if (u.build.left <= 0) {
      T(u.idx).imp = u.build.imp;
      if (u.owner === S.player) addLog(`${D.IMPROVEMENTS[u.build.imp].name} completed.`, 'info');
      u.build = null;
    }
  }

  // ---------- visibility ----------
  function computeVisibility(cid) {
    const c = civ(cid);
    if (!c.explored || c.explored.length !== S.tiles.length) c.explored = new Array(S.tiles.length).fill(0);
    const vis = new Uint8Array(S.tiles.length);
    const see = (i, r) => within(i, r).forEach((j) => { vis[j] = 1; c.explored[j] = 1; });
    S.units.forEach((u) => { if (u.owner === cid) see(u.idx, unitSight(u)); });
    S.cities.forEach((ct) => { if (ct.owner === cid) see(ct.idx, 2); });
    S.tiles.forEach((t, j) => { if (t.owner === cid) { vis[j] = 1; c.explored[j] = 1; } });
    c.visible = vis;
    if (cid === S.player) {
      S.units.forEach((u) => { if (vis[u.idx] && u.owner !== cid && !civ(u.owner).isBarb) meet(cid, u.owner); });
      S.cities.forEach((ct) => { if (vis[ct.idx] && ct.owner !== cid) meet(cid, ct.owner); });
    }
    return vis;
  }

  // ---------- log ----------
  function addLog(text, kind) {
    S.log.push({ turn: S.turn, text, kind: kind || 'info' });
    if (S.log.length > 200) S.log.splice(0, S.log.length - 200);
    emit('log', { text, kind });
  }

  // ---------- turn flow ----------
  function healUnit(u) {
    if (u.hp >= 100) return;
    const city = cityAt(u.idx);
    const owner = T(u.idx).owner;
    let h = 10;
    if (city && city.owner === u.owner) h = 25;
    else if (owner === u.owner) h = 15;
    u.hp = Math.min(100, u.hp + h);
  }
  function startTurnUnits(cid) {
    S.units.forEach((u) => {
      if (u.owner !== cid) return;
      if (!u.acted && !u.build && u.moves === UT(u).moves) healUnit(u);
      if (!u.acted && u.moves === UT(u).moves && isMilitary(u) && !u.fort && u.sleep) u.fort = true;
      u.moves = UT(u).moves;
      u.acted = false;
      u.attacked = false;
      if (u.build) progressBuild(u);
    });
  }

  // Player presses End Turn.
  function endTurn() {
    if (S.gameOver) return;
    const p = player();
    S.units.forEach((u) => { if (u.owner === S.player && u.moves < UT(u).moves) u.acted = true; });
    // AI turns
    S.civs.forEach((c) => {
      if (!c.alive || c.id === S.player) return;
      if (c.isBarb) barbTurn(c); else aiTurn(c, false);
    });
    // cities, research and gold for everyone
    S.civs.forEach((c) => {
      if (!c.alive || c.isBarb) return;
      const e = empire(c.id);
      citiesOf(c.id).forEach(processCity);
      processResearch(c, e.sci);
      c.gold += e.gold;
      if (c.gold < 0) {
        const mil = unitsOf(c.id).filter(isMilitary);
        if (mil.length) {
          const u = mil.sort((a, b) => UT(a).cost - UT(b).cost)[0];
          if (c.id === S.player) addLog(`Out of gold! Your ${UT(u).name} was disbanded.`, 'bad');
          removeUnit(u);
        }
        c.gold = 0;
      }
    });
    // barbarian camps spawn raiders; new camps appear
    S.tiles.forEach((t, i) => {
      if (!t.camp) return;
      t.campTimer = (t.campTimer || 5) - 1;
      if (t.campTimer <= 0) {
        t.campTimer = Math.round((7 + randInt(6)) / D.DIFFICULTY[S.difficulty].barb);
        const near = within(i, 3).filter((j) => unitsAt(j).some((u) => u.owner === S.barb)).length;
        if (near < 3) {
          const spot = [i].concat(neighbors(i)).find((j) => isLand(j) && !terr(j).impassable && !unitsAt(j).length && !cityAt(j));
          if (spot != null) {
            const best = barbUnitType();
            addUnit(S.barb, best, spot);
          }
        }
      }
    });
    if (S.turn % 12 === 0 && S.tiles.filter((t) => t.camp).length < S.civs.length * 1.5 && S.turn < 220) {
      spawnCamp(S.cities.map((c) => c.idx), 6);
    }
    S.turn++;
    // new turn
    S.civs.forEach((c) => { if (c.alive) startTurnUnits(c.id); });
    // player's automated units
    unitsOf(S.player).forEach((u) => {
      if (u.auto === 'work') aiWorker(u);
      else if (u.auto === 'explore') autoExplore(u);
      else if (u.path) followPath(u);
    });
    computeVisibility(S.player);
    checkVictory();
    if (p.research == null) {
      const avail = D.TECHS.filter((t) => techAvailable(p, t.id));
      if (!avail.length) p.research = null;
    }
    emit('turn', S.turn);
  }

  function barbUnitType() {
    // barbarians keep up loosely with the average civ
    const avgCol = S.civs.filter((c) => c.alive && !c.isBarb).reduce((a, c) => a + Object.keys(c.techs).reduce((m, t) => Math.max(m, TECH[t].col), 0), 0) / Math.max(1, S.civs.length - 1);
    if (avgCol >= 9) return pick(['rifleman', 'cavalry']);
    if (avgCol >= 6) return pick(['musketman', 'knight', 'crossbow']);
    if (avgCol >= 4) return pick(['swordsman', 'horseman', 'archer']);
    if (avgCol >= 2) return pick(['warrior', 'spearman', 'archer', 'horseman']);
    return pick(['warrior', 'warrior', 'archer']);
  }

  function score(cid) {
    const c = civ(cid);
    const cities = citiesOf(cid);
    const pop = cities.reduce((a, x) => a + x.pop, 0);
    const land = S.tiles.reduce((a, t) => a + (t.owner === cid ? 1 : 0), 0);
    const techs = Object.keys(c.techs).length;
    const wonders = Object.keys(S.wonders).filter((w) => ownsWonder(cid, w)).length;
    return Math.round(pop * 4 + cities.length * 10 + techs * 6 + wonders * 25 + land * 0.5);
  }
  function checkVictory() {
    if (S.gameOver) return;
    const p = player();
    if (!p.alive) return;
    if (S.starship) {
      const w = S.starship.owner === S.player;
      S.gameOver = { win: w, type: 'science', text: w ? 'Your starship has launched for a new world. A science victory!' : `The ${civ(S.starship.owner).name} launched a starship first.` };
      return;
    }
    const rivals = S.civs.filter((c) => !c.isBarb && c.id !== S.player);
    // domination: hold every original capital (or everyone else gone)
    const caps = S.cities.filter((c) => c.origCapital);
    const liveRivals = rivals.filter((c) => c.alive);
    if (!liveRivals.length || (caps.length === S.civs.length - 1 && caps.every((c) => c.owner === S.player))) {
      S.gameOver = { win: true, type: 'domination', text: 'Every rival capital flies your banner. A domination victory!' };
      return;
    }
    for (const r of liveRivals) {
      if (caps.length === S.civs.length - 1 && caps.every((c) => c.owner === r.id)) {
        S.gameOver = { win: false, type: 'domination', text: `The ${r.name} has conquered the world.` };
        return;
      }
    }
    if (S.turn > S.maxTurns) {
      const scores = S.civs.filter((c) => !c.isBarb && c.alive).map((c) => ({ id: c.id, s: score(c.id) })).sort((a, b) => b.s - a.s);
      const w = scores[0].id === S.player;
      S.gameOver = { win: w, type: 'score', text: w ? `Time is up and your score of ${scores[0].s} leads the world. A score victory!` : `Time is up. The ${civ(scores[0].id).name} has the highest score (${scores[0].s}).` };
    }
  }

  // ---------- AI ----------
  function bestUnitOf(c, classes) {
    let best = null;
    Object.keys(D.UNITS).forEach((k) => {
      const u = D.UNITS[k];
      if (!classes.includes(u.cls) || !hasTech(c, u.tech) || (u.obs && hasTech(c, u.obs))) return;
      const v = (u.str || 0) + (u.rstr || 0);
      if (!best || v > (D.UNITS[best].str + (D.UNITS[best].rstr || 0))) best = k;
    });
    return best;
  }
  function nearestEnemyDist(cid, idx) {
    let best = 99;
    S.cities.forEach((c) => { if (c.owner !== cid) best = Math.min(best, dist(c.idx, idx)); });
    return best;
  }
  function threatNear(cid, idx, r) {
    let n = 0;
    within(idx, r).forEach((j) => unitsAt(j).forEach((u) => { if (u.owner !== cid && isMilitary(u) && atWar(cid, u.owner)) n++; }));
    return n;
  }
  function findCitySite(u) {
    const c = civ(u.owner);
    let best = -1, bestV = -1e9;
    const cities = citiesOf(u.owner);
    const near = within(u.idx, 9);
    near.forEach((j) => {
      if (!canFound(j, u.owner)) return;
      if (S.cities.some((x) => dist(x.idx, j) < 4)) return;
      if (cities.length && !cities.some((x) => dist(x.idx, j) <= 8)) return;
      if (threatNear(u.owner, j, 2) > 0) return;
      const s = siteScore(j, u.owner) - dist(u.idx, j) * 1.2;
      if (s > bestV) { bestV = s; best = j; }
    });
    void c;
    return best;
  }
  function aiChooseProduction(city) {
    const c = civ(city.owner);
    const mine = unitsOf(c.id);
    const cities = citiesOf(c.id);
    const mil = mine.filter(isMilitary).length;
    const atWarAny = S.civs.some((o) => o.alive && !o.isBarb && atWar(c.id, o.id));
    const threat = threatNear(c.id, city.idx, 4);
    const garrison = unitsAt(city.idx).some((u) => u.owner === c.id && isLandMil(u));
    const melee = bestUnitOf(c, ['melee', 'mounted']);
    const ranged = bestUnitOf(c, ['ranged']);
    const siege = bestUnitOf(c, ['siege']);
    const settlers = mine.filter((u) => u.type === 'settler').length + cities.filter((x) => x.build && x.build.id === 'settler').length;
    const workers = mine.filter((u) => u.type === 'worker').length + cities.filter((x) => x.build && x.build.id === 'worker').length;
    const opts = buildOptions(city);
    const can = (kind, id) => opts.some((o) => o.kind === kind && o.id === id);
    const targetCities = { small: 5, medium: 7, large: 9 }[S.size] + (c.aggression < 0.9 ? 1 : 0);
    const militaryCity = (k) => ({ kind: 'unit', id: k });

    if (can('proj', 'starship')) return { kind: 'proj', id: 'starship' };
    if (threat > 0 && !garrison) return militaryCity(rand() < 0.6 ? melee : (ranged || melee));
    if (threat > 1) return militaryCity(rand() < 0.5 ? (ranged || melee) : melee);
    if (!garrison && mil < cities.length * 2) return militaryCity(rand() < 0.5 && ranged ? ranged : melee);
    const navalOpts = opts.filter((o) => o.kind === 'unit' && D.UNITS[o.id].cls === 'naval').map((o) => o.id);
    const ships = mine.filter(isNaval).length;
    const coastal = cities.filter(isCoastal).length;
    const navyWanted = () => navalOpts.length && ships < Math.ceil(coastal * (atWarAny ? 0.8 : 0.4));
    const navalPick = () => {
      const best = (f) => navalOpts.filter(f).sort((a, b) => D.UNITS[b].str - D.UNITS[a].str)[0];
      const r = best((k) => D.UNITS[k].rstr), m = best((k) => !D.UNITS[k].rstr);
      return r && (rand() < 0.5 || !m) ? r : m;
    };
    if (atWarAny && navyWanted() && rand() < 0.3) return { kind: 'unit', id: navalPick() };
    if (atWarAny && mil < cities.length * 2.5 + 3) {
      const r = rand();
      return militaryCity(r < 0.25 && siege ? siege : r < 0.5 && ranged ? ranged : melee);
    }
    if (mil < Math.min(2, cities.length + 1)) return militaryCity(melee);
    if (city.pop >= 2 && cities.length + settlers < targetCities && settlers < 2 && S.turn < 240 && (cities.length < 2 || rand() < 0.7)) return { kind: 'unit', id: 'settler' };
    if (workers < Math.ceil(cities.length * 0.8)) return { kind: 'unit', id: 'worker' };
    const pref = ['monument', 'granary', 'library', 'walls', 'market', 'harbor', 'temple', 'aqueduct', 'barracks', 'workshop', 'university', 'castle', 'bank', 'observatory', 'factory', 'theatre', 'hospital', 'stock', 'power', 'lab'];
    // wonders sometimes, in good production cities
    const wonders = opts.filter((o) => o.kind === 'wonder');
    if (wonders.length && city.capital && rand() < 0.35) return pick(wonders);
    for (const b of pref) {
      if (!can('bld', b)) continue;
      if (b === 'walls' && nearestEnemyDist(c.id, city.idx) > 10 && !atWarAny) continue;
      if (b === 'castle' && !atWarAny && rand() < 0.6) continue;
      if (b === 'barracks' && rand() < 0.5) continue;
      return { kind: 'bld', id: b };
    }
    if (wonders.length) return pick(wonders);
    if (navyWanted()) return { kind: 'unit', id: navalPick() };
    if (mil < cities.length * 3) return militaryCity(rand() < 0.4 && ranged ? ranged : melee);
    return { kind: 'unit', id: 'worker' };
  }
  function aiResearch(c) {
    if (c.research) return;
    const avail = D.TECHS.filter((t) => techAvailable(c, t.id));
    if (!avail.length) return;
    // prefer cheap techs, with a nudge toward the space race late
    avail.sort((a, b) => techCost(c, a.id) * (0.8 + rand() * 0.5) - techCost(c, b.id) * (0.8 + rand() * 0.5));
    c.research = avail[0].id;
  }
  function aiDiplomacy(c) {
    const myP = power(c.id);
    S.civs.forEach((o) => {
      if (o === c || !o.alive || o.isBarb) return;
      if (atWar(c.id, o.id)) {
        const since = S.turn - (c.warSince[o.id] || 0);
        if (since < 10) return;
        const r = peaceAcceptable(c.id, o.id);
        if (!r.ok) return;
        if (o.id === S.player) {
          if (rand() < 0.12 && !S.offers.some((x) => x.from === c.id)) S.offers.push({ type: 'peace', from: c.id, turn: S.turn });
        } else if (peaceAcceptable(o.id, c.id).ok && rand() < 0.15) makePeace(c.id, o.id);
        return;
      }
      if (S.turn < 35) return;
      if (S.turn - (c.peaceTurn[o.id] || -99) < 20) return;
      const wars = S.civs.filter((x) => x.alive && !x.isBarb && atWar(c.id, x.id)).length;
      if (wars > 0) return;
      const theirP = power(o.id);
      let closest = 99;
      citiesOf(c.id).forEach((a) => citiesOf(o.id).forEach((b) => { closest = Math.min(closest, dist(a.idx, b.idx)); }));
      if (closest > 13) return;
      const chance = 0.02 * c.aggression * (S.difficulty === 'hard' ? 1.5 : S.difficulty === 'easy' ? 0.6 : 1);
      if (myP > theirP * 1.5 && rand() < chance) declareWar(c.id, o.id);
    });
  }

  function aiTurn(c, opening) {
    if (!c.alive) return;
    if (!opening) aiDiplomacy(c);
    aiResearch(c);
    const mine = unitsOf(c.id).slice();
    mine.forEach((u) => { if (S.unitMap[u.id]) aiUnit(u); });
    citiesOf(c.id).forEach((city) => {
      if (!city.build || (city.build.kind === 'unit' && rand() < 0.02)) city.build = aiChooseProduction(city);
      // ranged city defense
      within(city.idx, 2).forEach((j) => { if (!city.fired && enemyOn(j, c.id)) cityRangedAttack(city, j); });
      // buy defenders when threatened
      if (threatNear(c.id, city.idx, 3) > 0 && city.build && city.build.kind === 'unit' && isMilitaryType(city.build.id)) {
        const cost = buyCost(city);
        if (cost && c.gold > cost + 20) buy(city);
      }
    });
    if (c.gold > 300) {
      const cities = citiesOf(c.id).filter((x) => x.build && x.build.kind === 'bld');
      if (cities.length) { const city = pick(cities); const cost = buyCost(city); if (cost && c.gold > cost + 120) buy(city); }
    }
  }
  const isMilitaryType = (t) => D.UNITS[t].cls !== 'civ';

  function aiUnit(u) {
    const c = civ(u.owner);
    if (u.type === 'settler') return aiSettler(u);
    if (u.type === 'worker') return aiWorker(u);
    if (u.type === 'scout') return autoExplore(u, true);
    if (isNaval(u)) return aiNaval(u);
    aiMilitary(u, c);
  }
  function aiSettler(u) {
    const c = civ(u.owner);
    if (!citiesOf(u.owner).length && !c.everHadCity) {
      // capital: found right away unless the spot is awful
      if (canFound(u.idx, u.owner)) { foundCity(u); return; }
    }
    if (u.target != null && (!canFound(u.target, u.owner) || S.cities.some((x) => dist(x.idx, u.target) < 4))) u.target = null;
    if (u.target == null) u.target = findCitySite(u);
    if (u.target == null || u.target < 0) {
      u.target = null;
      u.idle = (u.idle || 0) + 1;
      if (u.idle > 8 && canFound(u.idx, u.owner)) foundCity(u);
      else if (u.idle > 15) removeUnit(u);
      return;
    }
    if (u.idx === u.target) { foundCity(u); return; }
    const path = findPath(u, u.target);
    if (!path) { u.target = null; return; }
    u.path = path;
    followPath(u);
    if (u.idx === u.target && u.moves > 0) foundCity(u);
  }
  function aiWorker(u) {
    if (!S.unitMap[u.id]) return;
    if (u.build) return;
    const cid = u.owner;
    if (threatNear(cid, u.idx, 2) > 0) {
      const home = citiesOf(cid).sort((a, b) => dist(a.idx, u.idx) - dist(b.idx, u.idx))[0];
      if (home && home.idx !== u.idx) { const p = findPath(u, home.idx); if (p) { u.path = p; followPath(u); } }
      return;
    }
    const opts = improvementsFor(u.idx, cid);
    if (T(u.idx).owner === cid && opts.length && worthImproving(u.idx)) { startBuild(u, pickImp(u.idx, opts)); return; }
    let best = -1, bestV = -1e9;
    citiesOf(cid).forEach((city) => {
      cityTiles(city).forEach((j) => {
        if (dist(u.idx, j) > 12) return;
        const o = improvementsFor(j, cid);
        if (!o.length || !worthImproving(j)) return;
        if (S.units.some((w) => w !== u && w.type === 'worker' && (w.idx === j && w.build || w.workTarget === j))) return;
        if (threatNear(cid, j, 2) > 0) return;
        let v = 10 - dist(u.idx, j) + (city.worked.includes(j) ? 4 : 0) + (T(j).res ? 3 : 0);
        if (v > bestV) { bestV = v; best = j; }
      });
    });
    if (best < 0) { u.workTarget = null; if (u.owner !== S.player) u.fort = true; return; }
    u.workTarget = best;
    if (best === u.idx) { startBuild(u, pickImp(best, improvementsFor(best, cid))); return; }
    const path = findPath(u, best);
    if (!path) { u.workTarget = null; return; }
    u.path = path;
    followPath(u);
    if (u.idx === best && u.moves > 0) startBuild(u, pickImp(best, improvementsFor(best, cid)));
  }
  function worthImproving(j) {
    const t = T(j);
    if (!t.imp) return true;
    return t.imp === 'farm' && t.res && ['stone', 'gold', 'gems', 'iron'].includes(t.res);
  }
  function pickImp(j, opts) {
    if (opts.includes('quarry')) return 'quarry';
    if (opts.includes('mine')) return 'mine';
    if (opts.includes('lumber')) return 'lumber';
    return opts[0];
  }
  function autoExplore(u, ai) {
    if (!S.unitMap[u.id]) return;
    const c = civ(u.owner);
    if (ai) {
      // AI scouts wander toward unknown-to-them land; they know the map, so just roam a while then guard
      if (S.turn > 40) { u.type === 'scout' && rand() < 0.05 ? removeUnit(u) : (u.fort = true); return; }
      const dests = within(u.idx, 8).filter((j) => isLand(j) && canEnter(u, j, true) && T(j).owner < 0);
      if (!dests.length) return;
      const d = pick(dests);
      const p = findPath(u, d);
      if (p) { u.path = p; followPath(u); }
      return;
    }
    if (!c.explored || !c.explored.length) computeVisibility(u.owner);
    // BFS to the nearest known tile bordering unexplored land
    const seen = new Set([u.idx]);
    const q = [u.idx];
    let target = -1;
    while (q.length && seen.size < 3000) {
      const cur = q.shift();
      if (cur !== u.idx && canEnter(u, cur, true) && neighbors(cur).some((n) => !c.explored[n])) { target = cur; break; }
      neighbors(cur).forEach((n) => { if (!seen.has(n) && c.explored[n] && canEnter(u, n, false)) { seen.add(n); q.push(n); } });
    }
    if (target < 0) { u.auto = null; if (u.owner === S.player) addLog('Nothing left to explore nearby.', 'info'); return; }
    const p = findPath(u, target);
    if (!p) { u.auto = null; return; }
    u.path = p;
    followPath(u);
    u.path = null;
  }

  function tryBestAttack(u, radius) {
    const ut = UT(u);
    if (!isMilitary(u) || u.moves <= 0) return false;
    let best = null, bestV = -1e9;
    const range = ut.rstr ? ut.range : 1;
    within(u.idx, range).forEach((j) => {
      if (j === u.idx || !canAttack(u, j)) return;
      const own = targetOwner(j, u);
      if (own == null || !atWar(u.owner, own)) return;
      const p = attackPreview(u, j);
      if (!p) return;
      let v;
      if (p.kind === 'capture') v = 50;
      else if (p.kind === 'city') {
        if (civ(u.owner).isBarb && p.city.hp <= 1) return;
        if (!p.ranged && p.toAtt >= u.hp - 5) return;
        v = p.capture ? 200 : p.toDef - p.toAtt * 1.5 + (p.ranged ? 10 : -10);
        if (!p.ranged && p.city.hp > p.defMax * 0.4 && u.hp < 70) return;
      } else {
        const kills = p.toDef >= p.defHp;
        if (!p.ranged && p.toAtt >= u.hp - 5 && !kills) return;
        v = (kills ? 60 : 0) + p.toDef - p.toAtt * 1.3;
      }
      if (v > bestV) { bestV = v; best = j; }
    });
    void radius;
    if (best != null && bestV > 0) { attack(u, best); return true; }
    return false;
  }

  function aiMilitary(u, c) {
    if (!S.unitMap[u.id]) return;
    const ut = UT(u);
    const city = cityAt(u.idx);
    const myCities = citiesOf(u.owner);
    // 1. attacks in reach
    if (tryBestAttack(u)) return;
    // 2. heal when hurt
    if (u.hp < 45) {
      if (city && city.owner === u.owner) { u.fort = true; return; }
      const home = myCities.sort((a, b) => dist(a.idx, u.idx) - dist(b.idx, u.idx))[0];
      if (home && dist(home.idx, u.idx) < 8) {
        const p = findPath(u, home.idx);
        if (p) { u.path = p; followPath(u); return; }
      }
      u.fort = true; return;
    }
    // 3. garrison duty: keep one unit in each city
    if (city && city.owner === u.owner) {
      const others = unitsAt(u.idx).filter((x) => x.owner === u.owner && isLandMil(x) && x !== u);
      if (!others.length && (u.garrison || !myCities.some((x) => x !== city && !unitsAt(x.idx).some((y) => y.owner === u.owner && isLandMil(y))))) {
        u.garrison = true; u.fort = true;
        return;
      }
    }
    if (!u.garrison) {
      const empty = myCities.filter((x) => !unitsAt(x.idx).some((y) => y.owner === u.owner && isLandMil(y)));
      if (empty.length) {
        const tgt = empty.sort((a, b) => dist(a.idx, u.idx) - dist(b.idx, u.idx))[0];
        if (dist(tgt.idx, u.idx) < 12) {
          const p = findPath(u, tgt.idx);
          if (p) { u.path = p; followPath(u); if (u.idx === tgt.idx) { u.garrison = true; u.fort = true; } return; }
        }
      }
    } else if (!city || city.owner !== u.owner) u.garrison = false;
    if (u.garrison) { u.fort = true; return; }
    // 4. defend: enemies near my cities
    let target = null, td = 1e9;
    myCities.forEach((ct) => {
      within(ct.idx, 4).forEach((j) => {
        if (unitsAt(j).some((e) => e.owner !== u.owner && isMilitary(e) && atWar(u.owner, e.owner))) {
          const d = dist(u.idx, j);
          if (d < td) { td = d; target = j; }
        }
      });
    });
    // 5. war: march on the nearest enemy city
    if (target == null) {
      const enemies = S.civs.filter((o) => o.alive && !o.isBarb && atWar(u.owner, o.id)).map((o) => o.id);
      if (enemies.length) {
        let best = null, bd = 1e9;
        S.cities.forEach((ct) => { if (enemies.includes(ct.owner)) { const d = dist(ct.idx, u.idx); if (d < bd) { bd = d; best = ct; } } });
        if (best && bd < 25) {
          // gather a bit before the assault
          const army = S.units.filter((x) => x.owner === u.owner && isMilitary(x) && !x.garrison && dist(x.idx, best.idx) < bd + 3).length;
          if (army >= 3 || bd > 4) target = best.idx;
        }
      }
    }
    // 6. clear barbarian camps nearby
    if (target == null) {
      let bd = 9;
      within(u.idx, 8).forEach((j) => { if (T(j).camp) { const d = dist(j, u.idx); if (d < bd) { bd = d; target = j; } } });
    }
    if (target != null) {
      const range = ut.rstr ? ut.range : 1;
      if (dist(u.idx, target) <= range) { u.fort = true; return; }
      let p = findPath(u, target, { attack: true });
      if (p && p.length) {
        // stop before the target; ranged units stop at range
        const stopAt = p.findIndex((j) => dist(j, target) <= range);
        p = p.slice(0, stopAt >= 0 ? stopAt + 1 : p.length);
        if (p.length && p[p.length - 1] === target && (cityAt(target) || unitsAt(target).some((e) => e.owner !== u.owner))) p.pop();
        u.path = p;
        followPath(u);
        tryBestAttack(u);
        return;
      }
    }
    // 7. idle: sit near home
    if (!city && myCities.length) {
      const home = myCities.sort((a, b) => dist(a.idx, u.idx) - dist(b.idx, u.idx))[0];
      if (dist(home.idx, u.idx) > 3) {
        const p = findPath(u, home.idx);
        if (p) { u.path = p.slice(0, Math.max(1, p.length - 1)); followPath(u); return; }
      }
    }
    u.fort = true;
    void c;
  }

  // Ships: strike what they can, hunt enemies at sea and bombard enemy coastal cities at war, otherwise guard a home port.
  function aiNaval(u) {
    if (!S.unitMap[u.id]) return;
    if (tryBestAttack(u)) return;
    const myCities = citiesOf(u.owner);
    const home = myCities.filter(isCoastal).sort((a, b) => dist(a.idx, u.idx) - dist(b.idx, u.idx))[0];
    if (u.hp < 50) {
      if (home && u.idx !== home.idx) { const p = findPath(u, home.idx); if (p) { u.path = p; followPath(u); return; } }
      u.fort = true; return;
    }
    const enemies = S.civs.filter((o) => o.alive && atWar(u.owner, o.id)).map((o) => o.id);
    let target = null, td = 16;
    if (enemies.length) {
      within(u.idx, 10).forEach((j) => {
        if (!isWater(j)) return;
        if (unitsAt(j).some((e) => enemies.includes(e.owner) && isMilitary(e))) { const d = dist(j, u.idx); if (d < td) { td = d; target = j; } }
      });
      if (target == null) {
        S.cities.forEach((ct) => {
          if (!enemies.includes(ct.owner) || civ(ct.owner).isBarb || !isCoastal(ct)) return;
          const d = dist(ct.idx, u.idx);
          if (d < td) { td = d; target = ct.idx; }
        });
      }
    }
    if (target != null) {
      const range = UT(u).rstr ? UT(u).range : 1;
      if (dist(u.idx, target) > range) {
        let p = findPath(u, target, { attack: true, max: 3000 });
        if (p && p.length) {
          const stop = p.findIndex((j) => dist(j, target) <= range);
          p = p.slice(0, stop >= 0 ? stop + 1 : p.length);
          if (p.length && p[p.length - 1] === target) p.pop();
          u.path = p;
          followPath(u);
          tryBestAttack(u);
          return;
        }
      }
    }
    // peacetime: sit near a home port
    if (home && dist(home.idx, u.idx) > 2) {
      const p = findPath(u, home.idx);
      if (p) { u.path = p; followPath(u); return; }
    }
    u.fort = true;
  }

  function barbTurn(c) {
    const mine = unitsOf(c.id).slice();
    mine.forEach((u) => {
      if (!S.unitMap[u.id]) return;
      if (tryBestAttack(u)) return;
      // hunt the nearest target within 7
      let target = null, td = 8;
      within(u.idx, 7).forEach((j) => {
        const ct = cityAt(j);
        const has = (ct && ct.owner !== u.owner) || unitsAt(j).some((e) => e.owner !== u.owner);
        if (has) { const d = dist(j, u.idx); if (d < td) { td = d; target = j; } }
      });
      if (target != null) {
        const p = findPath(u, target, { attack: true, max: 600 });
        if (p && p.length) {
          p.pop();
          u.path = p.slice(0, 3);
          followPath(u);
          tryBestAttack(u);
          return;
        }
      }
      // wander
      const opts = neighbors(u.idx).filter((j) => canEnter(u, j, true));
      if (opts.length && rand() < 0.5) { u.path = [pick(opts)]; followPath(u); }
    });
    // keep barbarians from piling up forever
    if (unitsOf(c.id).length > 40) unitsOf(c.id).slice(0, 5).forEach(removeUnit);
  }

  // ---------- player helpers ----------
  function unitsNeedingOrders() {
    return unitsOf(S.player).filter((u) => u.moves > 0 && !u.fort && !u.sleep && !u.build && !u.path && !u.auto && u.skipTurn !== S.turn);
  }
  function citiesNeedingProduction() {
    return citiesOf(S.player).filter((c) => !c.build);
  }
  function fortify(u) { u.fort = isMilitary(u); u.sleep = true; u.path = null; u.auto = null; }
  function wake(u) { u.fort = false; u.sleep = false; }
  function skip(u) { u.skipTurn = S.turn; }
  function disband(u) { removeUnit(u); computeVisibility(u.owner); }
  function setAuto(u, mode) {
    u.auto = mode; u.sleep = false; u.fort = false; u.path = null;
    if (mode === 'work') aiWorker(u); else if (mode === 'explore') autoExplore(u);
    computeVisibility(u.owner);
  }

  // ---------- save / load ----------
  function serialize() {
    const copy = Object.assign({}, S);
    delete copy.unitMap;
    copy.civs = S.civs.map((c) => { const o = Object.assign({}, c); delete o.visible; return o; });
    return JSON.stringify(copy);
  }
  function load(json) {
    S = typeof json === 'string' ? JSON.parse(json) : json;
    rebuildOcc();
    computeVisibility(S.player);
    return S;
  }

  globalThis.Civ = {
    D, TECH,
    get state() { return S; },
    on: (f) => listeners.push(f),
    newGame, load, serialize, endTurn,
    // geometry
    neighbors, neighbor, dist, within, col, row,
    // lookups
    civ, player, unitsAt, cityAt, cityById, unitById, citiesOf, unitsOf, isWater, terr, atWar, hasTech,
    // units
    findPath, reachable, moveTo, followPath, canAttack, attackPreview, attack, canFound, foundCity,
    improvementsFor, startBuild, fortify, wake, skip, disband, setAuto, isMilitary, isCivilian, targetOwner,
    unitsNeedingOrders, citiesNeedingProduction,
    // cities
    cityYields, tileYield, baseYield, growthNeeded, cultureNeeded, buildOptions, setProduction, itemCost, itemDef, buyCost, buy,
    cityStrength, cityMaxHp, cityRangedAttack, assignWorkers,
    // research
    techAvailable, techCost, setResearch, unlocksOf, era,
    // empire & diplomacy
    empire, score, power, declareWar, makePeace, proposePeace, answerOffer, meet,
    computeVisibility, addLog, isNaval, layer,
    _aiTurn: (c) => aiTurn(c, false),
  };
})();
