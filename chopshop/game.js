// Chop Shop Nights: rendering, input, physics, police and screens.
(function () {
  'use strict';
  const CS = window.CS, T = CS.T, TILE = CS.TILE;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const SAVE_KEY = 'chopshop.v1';
  const LENDER = 'Mr. Vell';

  // ---------- canvas ----------
  const canvas = $('view'), ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas'), dctx = dark.getContext('2d');
  const mini = $('minimap'), mctx = mini.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.floor(innerWidth * DPR); H = Math.floor(innerHeight * DPR);
    canvas.width = W; canvas.height = H;
    dark.width = Math.ceil(W / 2); dark.height = Math.ceil(H / 2);
  }
  addEventListener('resize', resize);
  resize();

  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => clamp(Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f), 0, 255);
    return 'rgb(' + ch(n >> 16) + ',' + ch((n >> 8) & 255) + ',' + ch(n & 255) + ')';
  }

  // Soft round light sprites (white for cutting the darkness, tinted for glows).
  function sprite(color) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, color); gr.addColorStop(0.45, color.replace(/[\d.]+\)$/, '0.45)')); gr.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c;
  }
  const SPR = {
    light: sprite('rgba(255,255,255,1)'), warm: sprite('rgba(255,190,90,0.55)'), red: sprite('rgba(255,40,40,0.9)'),
    blue: sprite('rgba(40,90,255,0.9)'), green: sprite('rgba(60,255,140,0.6)'), amber: sprite('rgba(255,160,20,0.85)'), violet: sprite('rgba(120,120,255,0.6)'),
  };

  // ---------- sound (all generated, no files) ----------
  const Sound = {
    ac: null, nodes: null, on: localStorage.getItem('chopshop.sound') !== 'off',
    init() {
      if (this.ac || !this.on) return;
      try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      const ac = this.ac, master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
      const mk = (type) => { const o = ac.createOscillator(); o.type = type; const g = ac.createGain(); g.gain.value = 0; o.connect(g); o.start(); return { o, g }; };
      const eng = mk('sawtooth'); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; eng.g.connect(lp); lp.connect(master);
      const siren = mk('sine'); siren.g.connect(master);
      const alarm = mk('square'); const al = ac.createBiquadFilter(); al.type = 'lowpass'; al.frequency.value = 1800; alarm.g.connect(al); al.connect(master);
      this.nodes = { master, eng, siren, alarm };
    },
    set(name, freq, gain) {
      if (!this.nodes) return;
      const t = this.ac.currentTime, n = this.nodes[name];
      if (freq) n.o.frequency.setTargetAtTime(freq, t, 0.03);
      n.g.gain.setTargetAtTime(gain, t, 0.06);
    },
    blip(freq, dur, type, vol, slide) {
      if (!this.nodes) return;
      const ac = this.ac, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.nodes.master); o.start(t); o.stop(t + dur + 0.05);
    },
    chime() { this.blip(660, 0.15, 'triangle', 0.15); setTimeout(() => this.blip(990, 0.25, 'triangle', 0.15), 110); },
    cash() { [880, 1320, 1760].forEach((f, k) => setTimeout(() => this.blip(f, 0.18, 'triangle', 0.14), k * 70)); },
    silence() { if (this.nodes) ['eng', 'siren', 'alarm'].forEach((n) => this.set(n, 0, 0)); },
    toggle() {
      this.on = !this.on; localStorage.setItem('chopshop.sound', this.on ? 'on' : 'off');
      if (!this.on) { this.silence(); if (this.ac) this.ac.suspend(); }
      else if (this.ac) this.ac.resume(); else this.init();
    },
  };

  // Vibration: the Android app passes it to the phone; browsers use the Vibration API.
  function vibrate(pattern) {
    const p = Array.isArray(pattern) ? pattern : [pattern];
    try {
      if (window.ChopShopNative) window.ChopShopNative.vibrate(JSON.stringify(p));
      else if (navigator.vibrate) navigator.vibrate(p);
    } catch (e) { /* not supported */ }
  }

  // ---------- input ----------
  const keys = {};
  let actionQueued = false;
  addEventListener('keydown', (e) => {
    Sound.init();
    const k = e.key.toLowerCase();
    if (state === 'night' && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys[k] && (k === 'e' || k === ' ' || k === 'enter') && state === 'night') { actionQueued = true; e.preventDefault(); }
    if (k === 'escape' || k === 'p') {
      if (state === 'night' && world && world.mg && k === 'escape') cancelMinigame('Stopped.');
      else if (state === 'night' || state === 'paused') togglePause();
    }
    keys[k] = true;
  });
  addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  const stickEl = $('stick'), knob = $('knob');
  const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0, r: 60 };
  function moveStick(e) {
    let dx = (e.clientX - stick.cx) / stick.r, dy = (e.clientY - stick.cy) / stick.r;
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    stick.x = dx; stick.y = dy;
    knob.style.transform = 'translate(' + dx * stick.r + 'px,' + dy * stick.r + 'px)';
  }
  stickEl.addEventListener('pointerdown', (e) => {
    Sound.init(); e.preventDefault();
    const r = stickEl.getBoundingClientRect(); stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; stick.r = r.width * 0.43;
    stick.id = e.pointerId; stickEl.setPointerCapture(e.pointerId); moveStick(e);
  });
  stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
  const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick);
  $('btn-action').addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); actionQueued = true; vibrate(10); });
  $('btn-pause').addEventListener('click', () => togglePause());
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'night') togglePause(); });

  function moveInput() {
    let x = 0, y = 0;
    if (keys.a || keys.arrowleft) x -= 1;
    if (keys.d || keys.arrowright) x += 1;
    if (keys.w || keys.arrowup) y -= 1;
    if (keys.s || keys.arrowdown) y += 1;
    const keyboard = x || y;
    if (!keyboard && stick.id !== null) { x = stick.x; y = stick.y; }
    return { x, y, keyboard: !!keyboard, mag: Math.min(1, Math.hypot(x, y)) };
  }

  // ---------- saves ----------
  let save = null;
  function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage full or blocked */ } }

  // ---------- map cache ----------
  let mapCache = { seed: null };
  function getMap(seed) {
    if (mapCache.seed !== seed) {
      const map = CS.genMap(seed);
      mapCache = { seed, map, img: renderMap(map), mini: renderMini(map) };
    }
    return mapCache;
  }

  function renderMap(map) {
    const S = map.size * TILE;
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const rand = CS.rng(map.size * 7 + 1);
    g.fillStyle = '#23252b'; g.fillRect(0, 0, S, S);
    // asphalt grain
    for (let k = 0; k < 9000; k++) { g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)'; g.fillRect(rand() * S, rand() * S, 2, 2); }
    for (let ty = 0; ty < map.size; ty++) for (let tx = 0; tx < map.size; tx++) {
      const t = map.tiles[ty * map.size + tx], x = tx * TILE, y = ty * TILE;
      if (t === T.WALK) { g.fillStyle = '#3c3d43'; g.fillRect(x, y, TILE, TILE); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1); }
      else if (t === T.GRASS) { g.fillStyle = (tx + ty) % 2 ? '#1d3224' : '#1f3526'; g.fillRect(x, y, TILE, TILE); }
      else if (t === T.LOT) { g.fillStyle = '#2d2b29'; g.fillRect(x, y, TILE, TILE); }
      else if (t === T.BUILD) { g.fillStyle = '#18191e'; g.fillRect(x, y, TILE, TILE); }
    }
    // curbs around each block
    for (let by = 0; by < CS.BLOCKS; by++) for (let bx = 0; bx < CS.BLOCKS; bx++) {
      const x0 = (bx * CS.PERIOD + CS.ROAD) * TILE, y0 = (by * CS.PERIOD + CS.ROAD) * TILE, s = (CS.PERIOD - CS.ROAD) * TILE;
      g.strokeStyle = '#6a6b70'; g.lineWidth = 3; g.strokeRect(x0 + 1.5, y0 + 1.5, s - 3, s - 3); g.lineWidth = 1;
    }
    // lane markings and crossings
    g.strokeStyle = 'rgba(214,176,60,0.75)'; g.lineWidth = 2; g.setLineDash([16, 14]);
    for (let j = 0; j < CS.NODES; j++) for (let i = 0; i < CS.BLOCKS; i++) {
      const yy = (j * CS.PERIOD + 1.5) * TILE, x0 = (i * CS.PERIOD + CS.ROAD) * TILE;
      g.beginPath(); g.moveTo(x0 + 8, yy); g.lineTo(x0 + 7 * TILE - 8, yy); g.stroke();
      const xx = (j * CS.PERIOD + 1.5) * TILE, y0 = (i * CS.PERIOD + CS.ROAD) * TILE;
      g.beginPath(); g.moveTo(xx, y0 + 8); g.lineTo(xx, y0 + 7 * TILE - 8); g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = 'rgba(220,220,220,0.18)';
    for (let j = 0; j < CS.NODES; j++) for (let i = 0; i < CS.NODES; i++) {
      const x0 = i * CS.PERIOD * TILE, y0 = j * CS.PERIOD * TILE, w = CS.ROAD * TILE;
      for (let k = 0; k < 6; k++) {
        if (i < CS.BLOCKS) g.fillRect(x0 + w + 2, y0 + 6 + k * 15, 10, 8);
        if (j < CS.BLOCKS) g.fillRect(x0 + 6 + k * 15, y0 + w + 2, 8, 10);
      }
    }
    // roofs
    for (const r of map.roofs) {
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(r.x + 4, r.y + 4, r.w, r.h);
      g.fillStyle = r.color; g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = shade(r.color, 0.18); g.lineWidth = 3; g.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6); g.lineWidth = 1;
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      for (const u of r.units) {
        const ux = r.x + 12 + u.u * (r.w - 46), uy = r.y + 12 + u.v * (r.h - 46), s = 16 + u.s * 14;
        g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(ux + 3, uy + 3, s, s);
        g.fillStyle = '#5d626d'; g.fillRect(ux, uy, s, s);
        g.strokeStyle = '#3a3e47'; g.beginPath(); g.arc(ux + s / 2, uy + s / 2, s * 0.32, 0, Math.PI * 2); g.stroke();
      }
    }
    // trees
    for (const t of map.trees) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(t.x + 4, t.y + 5, t.r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#183b22'; g.beginPath(); g.arc(t.x, t.y, t.r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#24522f'; g.beginPath(); g.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2); g.fill();
    }
    // lots: parking bays and painted names
    for (const [lot, name, col] of [[map.chop, 'CHOP SHOP', '#3fdc7a'], [map.hideout, 'HOME', '#6f8cff']]) {
      const x0 = lot.x0 + TILE, y0 = lot.y0 + TILE, s = 5 * TILE;
      g.strokeStyle = 'rgba(230,230,230,0.35)'; g.lineWidth = 2;
      for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(x0 + 8 + k * 34, y0 + 4); g.lineTo(x0 + 8 + k * 34, y0 + 54); g.stroke(); }
      g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(x0 + 2, y0 + 2, s - 4, s - 4); g.lineWidth = 1;
      g.fillStyle = col; g.globalAlpha = 0.55; g.font = 'bold 22px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, x0 + s / 2, y0 + s * 0.62); g.globalAlpha = 1;
    }
    // lamp posts
    for (const l of map.lamps) { g.fillStyle = '#16171b'; g.beginPath(); g.arc(l.x, l.y, 5, 0, Math.PI * 2); g.fill(); g.fillStyle = l.on ? '#c9b98a' : '#55555a'; g.beginPath(); g.arc(l.x, l.y, 3, 0, Math.PI * 2); g.fill(); }
    return c;
  }

  function renderMini(map) {
    const s = 4, c = document.createElement('canvas'); c.width = c.height = map.size * s;
    const g = c.getContext('2d');
    const col = { [T.ROAD]: '#3b3e4b', [T.WALK]: '#272932', [T.BUILD]: '#121318', [T.GRASS]: '#1b3a24', [T.LOT]: '#2a2a2a' };
    for (let ty = 0; ty < map.size; ty++) for (let tx = 0; tx < map.size; tx++) { g.fillStyle = col[map.tiles[ty * map.size + tx]]; g.fillRect(tx * s, ty * s, s, s); }
    const k = s / TILE;
    g.fillStyle = '#1f7a45'; g.fillRect(map.chop.x0 * k, map.chop.y0 * k, (map.chop.x1 - map.chop.x0) * k, (map.chop.y1 - map.chop.y0) * k);
    g.fillStyle = '#2b4a9a'; g.fillRect(map.hideout.x0 * k, map.hideout.y0 * k, (map.hideout.x1 - map.hideout.x0) * k, (map.hideout.y1 - map.hideout.y0) * k);
    g.font = 'bold 18px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText('$', (map.chop.x0 + map.chop.x1) / 2 * k, (map.chop.y0 + map.chop.y1) / 2 * k);
    g.fillText('H', (map.hideout.x0 + map.hideout.x1) / 2 * k, (map.hideout.y0 + map.hideout.y1) / 2 * k);
    return c;
  }

  // ---------- night state ----------
  let state = 'title'; // title | day | night | paused | end
  let world = null;

  function makeCar(model, x, y, a, color) {
    return {
      model, x, y, a, speed: 0, color, value: model.value, condition: 1, damage: 0,
      locked: true, wired: !model.immob, started: false, stolen: false, reported: false, reportAt: Infinity,
      alarmT: 0, police: false, mass: 3, top: model.top, accel: model.accel, tip: false, lights: false,
    };
  }

  function startNight() {
    const mc = getMap(save.seed), map = mc.map;
    const cars = CS.spawnParked(map, save.seed, save.night).map((p) => Object.assign(makeCar(p.model, p.x, p.y, p.a, p.color), { value: p.value, condition: p.condition }));
    if (save.tip) { let best = null; for (const c of cars) if (!best || c.value > best.value) best = c; if (best) best.tip = true; }
    const home = map.hideout;
    const px = (home.x0 + home.x1) / 2, py = (home.y0 + home.y1) / 2;
    world = {
      map, mc, cars, police: [], parts: [],
      player: { x: px, y: py, r: 9, car: null, face: -Math.PI / 2, step: 0 },
      time: 0, heat: 0, seenT: 99, chaseT: 0, lastSeen: null, spawnT: 0,
      earned: 0, sold: 0, stolen: 0, best: 0, bestName: '',
      mg: null, bustT: 0, ramCd: 0, shake: 0, cam: { x: px, y: py, z: 1 }, hudT: 0,
    };
    for (let k = 0; k < CS.policeCount(save.night); k++) spawnCop(false);
    actionQueued = false;
    setState('night');
    toast(save.night === 1
      ? 'Find a parked car, pick the lock, and drive it to the CHOP SHOP (green $ on the map).'
      : 'Night ' + save.night + '. The chop shop takes ' + CS.CHOP_CAPACITY + ' cars tonight.', 5);
  }

  function focus() { const p = world.player; return p.car ? p.car : p; }

  // ---------- police ----------
  function neighbours(n) {
    const out = [];
    if (n.i > 0) out.push({ i: n.i - 1, j: n.j });
    if (n.i < CS.BLOCKS) out.push({ i: n.i + 1, j: n.j });
    if (n.j > 0) out.push({ i: n.i, j: n.j - 1 });
    if (n.j < CS.BLOCKS) out.push({ i: n.i, j: n.j + 1 });
    return out;
  }
  const sameNode = (a, b) => a && b && a.i === b.i && a.j === b.j;
  function chooseAfter(cop) {
    if (cop.mode === 'patrol') {
      const opts = neighbours(cop.to).filter((n) => !sameNode(n, cop.from));
      return opts[Math.floor(Math.random() * opts.length)] || cop.from;
    }
    return CS.stepToward(cop.to, cop.goal || cop.to);
  }
  function spawnCop(chasing) {
    const f = focus();
    for (let tries = 0; tries < 60; tries++) {
      const i = Math.floor(Math.random() * CS.NODES), j = Math.floor(Math.random() * CS.NODES);
      const pos = CS.nodePos(i, j);
      if (Math.hypot(pos.x - f.x, pos.y - f.y) < 850) continue;
      if (world.cars.some((c) => Math.hypot(c.x - pos.x, c.y - pos.y) < 70)) continue;
      const cop = makeCar(CS.POLICE_MODEL, pos.x, pos.y, 0, '#e9edf2');
      Object.assign(cop, { police: true, mass: 2.5, started: true, lights: true, mode: 'patrol', from: null, to: { i, j }, stuck: 0, rev: 0, linger: 0, seeing: false });
      cop.from = { i, j };
      cop.to = neighbours(cop.from)[Math.floor(Math.random() * neighbours(cop.from).length)];
      cop.after = chooseAfter(cop);
      const t = CS.nodePos(cop.to.i, cop.to.j); cop.a = Math.atan2(t.y - pos.y, t.x - pos.x);
      if (chasing && world.lastSeen) setRoute(cop, 'chase', world.lastSeen);
      world.police.push(cop); world.cars.push(cop);
      return cop;
    }
    return null;
  }
  function setRoute(cop, mode, point) {
    cop.mode = mode; cop.point = { x: point.x, y: point.y }; cop.final = false; cop.linger = 0; cop.lost = false;
    cop.goal = CS.nearestNode(point.x, point.y);
    cop.from = CS.nearestNode(cop.x, cop.y); cop.to = cop.from; cop.after = CS.stepToward(cop.to, cop.goal);
  }

  function toPatrol(cop) {
    cop.mode = 'patrol'; cop.final = false; cop.linger = 0; cop.goal = null;
    cop.from = CS.nearestNode(cop.x, cop.y); cop.to = cop.from; cop.after = chooseAfter(cop);
  }

  function updateCop(cop, dt) {
    const p = focus();
    const chaseTop = 270 + world.heat * 22;
    if (cop.mode === 'chase' && cop.seeing) {
      const d = Math.hypot(p.x - cop.x, p.y - cop.y);
      // Pull up next to a suspect on foot (or a stopped car) to make the arrest.
      const stopping = world.player.car ? Math.abs(world.player.car.speed) < 40 && d < 95 : d < 60;
      if (stopping) drive(cop, cop.speed > 5 ? -1 : 0, 0, dt);
      else steerTo(cop, p.x, p.y, Math.min(chaseTop, 90 + d * 1.2), dt);
      cop.lost = true;
      return;
    }
    if (cop.mode === 'chase' && cop.lost) { cop.lost = false; setRoute(cop, 'chase', world.lastSeen || p); }
    if (cop.mode !== 'patrol' && cop.final) {
      // At the right intersection: drive to the exact spot, look around, then move on.
      cop.finalT += dt;
      const d = Math.hypot(cop.x - cop.point.x, cop.y - cop.point.y);
      if (d > 50 && cop.linger === 0 && cop.finalT < 8) steerTo(cop, cop.point.x, cop.point.y, 160, dt);
      else {
        cop.linger += dt; drive(cop, 0, 0, dt);
        if (cop.linger > 3) {
          const ls = world.lastSeen;
          if (cop.mode === 'chase' && world.heat > 0 && ls && Math.hypot(ls.x - cop.point.x, ls.y - cop.point.y) > 80) setRoute(cop, 'chase', ls);
          else toPatrol(cop);
        }
      }
      return;
    }
    const tp = CS.nodePos(cop.to.i, cop.to.j);
    const d = Math.hypot(tp.x - cop.x, tp.y - cop.y);
    if (d < 44) {
      if (cop.mode !== 'patrol' && sameNode(cop.to, cop.goal)) { cop.final = true; cop.finalT = 0; cop.linger = 0; return; }
      const prev = cop.from; cop.from = cop.to; cop.to = cop.after || chooseAfter(cop);
      if (sameNode(cop.to, cop.from)) cop.to = neighbours(cop.from).find((n) => !sameNode(n, prev)) || neighbours(cop.from)[0];
      cop.after = chooseAfter(cop);
      return;
    }
    // Slow down before an intersection where the route turns.
    let top = cop.mode === 'patrol' ? 170 : chaseTop;
    if (cop.after && !sameNode(cop.after, cop.to)) {
      const straight = (cop.after.i - cop.to.i) * (cop.to.i - cop.from.i) + (cop.after.j - cop.to.j) * (cop.to.j - cop.from.j) > 0;
      if (!straight) top = Math.min(top, 110 + d * 0.9);
    }
    steerTo(cop, tp.x, tp.y, top, dt);
  }

  function steerTo(car, tx, ty, top, dt) {
    const want = Math.atan2(ty - car.y, tx - car.x), d = angDiff(want, car.a);
    let throttle = Math.abs(d) > 1.0 ? 0.4 : 1, steer = clamp(d * 2.5, -1, 1);
    if (car.speed > top) throttle = 0;
    if (car.rev > 0) { car.rev -= dt; throttle = -1; steer = -steer; }
    else if (throttle > 0 && Math.abs(car.speed) < 18) { car.stuck += dt; if (car.stuck > 0.9) { car.rev = 0.7; car.stuck = 0; } }
    else car.stuck = 0;
    drive(car, throttle, steer, dt);
  }

  // ---------- car physics ----------
  function carPoints(car, x, y, a) {
    const c = Math.cos(a), s = Math.sin(a), l = car.model.len / 2 - 1, w = car.model.wid / 2 - 1;
    const pts = [[l, w], [l, -w], [-l, w], [-l, -w], [0, w], [0, -w], [l, 0], [-l, 0]];
    return pts.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
  }
  function carHits(car, x, y, a) { return carPoints(car, x, y, a).some(([px, py]) => CS.solidPx(world.map, px, py)); }

  function drive(car, throttle, steer, dt) {
    if (!dt) return;
    const tt = CS.tileAtPx(world.map, car.x, car.y);
    let top = car.top * (tt === T.GRASS ? 0.45 : tt === T.WALK ? 0.85 : 1) * (1 - car.damage * 0.5);
    if (car.damage >= 0.8) top = 45;
    if (throttle > 0) car.speed += (car.speed < 0 ? 650 : car.accel) * throttle * dt;
    else if (throttle < 0) car.speed += (car.speed > 0 ? 650 : car.accel * 0.6) * throttle * dt;
    else car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), (car.started ? 170 : 500) * dt);
    if (car.speed > top) car.speed = Math.max(top, car.speed - 500 * dt);
    if (car.speed < -top * 0.45) car.speed = -top * 0.45;
    const sf = clamp(Math.abs(car.speed) / 90, 0, 1) * Math.sign(car.speed);
    const na = car.a + steer * 2.7 * sf * dt;
    if (na !== car.a && !carHits(car, car.x, car.y, na)) car.a = na;
    moveCar(car, Math.cos(car.a) * car.speed * dt, Math.sin(car.a) * car.speed * dt);
  }
  function moveCar(car, dx, dy) {
    if (!dx && !dy) return;
    if (!carHits(car, car.x + dx, car.y + dy, car.a)) { car.x += dx; car.y += dy; return; }
    const sp = Math.abs(car.speed);
    if (!carHits(car, car.x + dx, car.y, car.a)) { car.x += dx; car.speed *= 0.93; return; }
    if (!carHits(car, car.x, car.y + dy, car.a)) { car.y += dy; car.speed *= 0.93; return; }
    if (sp > 120) {
      car.damage = Math.min(0.85, car.damage + (sp - 120) / 2600 * (car.police ? 0.25 : 1));
      if (car === world.player.car) { world.shake = Math.min(14, sp / 25); Sound.blip(80, 0.25, 'sawtooth', 0.25, -30); sparks(car.x + Math.cos(car.a) * car.model.len / 2, car.y + Math.sin(car.a) * car.model.len / 2); }
    }
    car.speed *= -0.3;
  }
  function circles(c) {
    const off = c.model.len * 0.25, r = c.model.wid * 0.52, cx = Math.cos(c.a) * off, cy = Math.sin(c.a) * off;
    return [{ x: c.x + cx, y: c.y + cy, r }, { x: c.x - cx, y: c.y - cy, r }];
  }
  function pushCar(c, dx, dy) { if (!carHits(c, c.x + dx, c.y + dy, c.a)) { c.x += dx; c.y += dy; return true; } return false; }

  function collideCars() {
    const cars = world.cars;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (Math.abs(a.x - b.x) > 80 || Math.abs(a.y - b.y) > 80) continue;
        if (!a.speed && !b.speed) continue;
        let hit = false;
        for (const sa of circles(a)) for (const sb of circles(b)) {
          const dx = sb.x - sa.x, dy = sb.y - sa.y, d = Math.hypot(dx, dy), min = sa.r + sb.r;
          if (d >= min || d < 0.01) continue;
          const o = min - d, nx = dx / d, ny = dy / d, tot = a.mass + b.mass, fa = b.mass / tot, fb = a.mass / tot;
          const movedA = pushCar(a, -nx * o * fa, -ny * o * fa), movedB = pushCar(b, nx * o * fb, ny * o * fb);
          if (!movedA) pushCar(b, nx * o * fa, ny * o * fa);
          if (!movedB) pushCar(a, -nx * o * fb, -ny * o * fb);
          hit = true;
        }
        if (hit) carsHit(a, b);
      }
    }
  }
  function carsHit(a, b) {
    const va = [Math.cos(a.a) * a.speed, Math.sin(a.a) * a.speed], vb = [Math.cos(b.a) * b.speed, Math.sin(b.a) * b.speed];
    const rel = Math.hypot(va[0] - vb[0], va[1] - vb[1]);
    if (rel < 50) return;
    const pc = world.player.car;
    for (const c of [a, b]) {
      c.speed *= 0.55;
      if (rel > 130) c.damage = Math.min(0.85, c.damage + rel / 4500 * (c.police ? 0.3 : 1));
    }
    if (a === pc || b === pc) {
      world.shake = Math.min(12, rel / 30);
      Sound.blip(70, 0.2, 'sawtooth', 0.28, -20);
      const other = a === pc ? b : a;
      if (other.police && rel > 120 && world.ramCd <= 0) {
        world.ramCd = 3; addHeat(1, 'You rammed a patrol car!');
        world.lastSeen = { x: pc.x, y: pc.y }; world.seenT = 0;
      } else if (!other.police && !other.started && rel > 150 && Math.random() < other.model.alarm * 0.6) triggerAlarm(other);
    }
  }

  // ---------- player on foot ----------
  function footBlocked(x, y, r) {
    for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) if (CS.solidPx(world.map, x + ox, y + oy)) return true;
    return false;
  }
  function updateFoot(dt, inp) {
    const p = world.player;
    const speed = 150 * (save.tools.shoes ? 1.25 : 1);
    if (inp.mag > 0.15 && !world.mg) {
      const n = Math.hypot(inp.x, inp.y) || 1, m = inp.keyboard ? 1 : inp.mag;
      const dx = inp.x / n * speed * m * dt, dy = inp.y / n * speed * m * dt;
      if (!footBlocked(p.x + dx, p.y, p.r)) p.x += dx;
      if (!footBlocked(p.x, p.y + dy, p.r)) p.y += dy;
      p.face = Math.atan2(inp.y, inp.x); p.step += dt * 10 * m;
    }
    for (const c of world.cars) {
      if (Math.abs(c.x - p.x) > 60 || Math.abs(c.y - p.y) > 60) continue;
      for (const s of circles(c)) {
        const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), min = s.r + p.r;
        if (d < min && d > 0.01) { const nx = p.x + dx / d * (min - d), ny = p.y + dy / d * (min - d); if (!footBlocked(nx, ny, p.r)) { p.x = nx; p.y = ny; } }
      }
    }
  }

  function updatePlayerCar(dt, inp) {
    const c = world.player.car;
    let throttle = 0, steer = 0;
    if (inp.keyboard) {
      throttle = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
      steer = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    } else if (inp.mag > 0.2) {
      // Touch: point the stick where you want to go.
      const want = Math.atan2(inp.y, inp.x), d = angDiff(want, c.a);
      if (Math.abs(d) < 2.0 || c.speed > 60) { throttle = inp.mag; steer = clamp(d * 2.2, -1, 1); }
      else { throttle = -inp.mag; steer = clamp(-angDiff(want, c.a + Math.PI) * 2.2, -1, 1); }
    }
    if (world.mg) { throttle = 0; steer = 0; }
    drive(c, throttle, steer, dt);
    world.player.x = c.x; world.player.y = c.y;
    if (c.damage > 0.45 && Math.random() < c.damage * 0.5) world.parts.push({ x: c.x - Math.cos(c.a) * 10, y: c.y - Math.sin(c.a) * 10, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, t: 0, life: 1.4, kind: 'smoke' });
  }

  function sparks(x, y) {
    for (let k = 0; k < 10; k++) world.parts.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, t: 0, life: 0.35, kind: 'spark' });
  }

  // ---------- actions ----------
  function nearCar() {
    const p = world.player; let best = null, bd = 46;
    for (const c of world.cars) {
      if (c === p.car) continue;
      // distance from the player to the car's outline, roughly
      const ca = Math.cos(-c.a), sa = Math.sin(-c.a), dx = p.x - c.x, dy = p.y - c.y;
      const u = dx * ca - dy * sa, v = dx * sa + dy * ca;
      const ex = Math.max(0, Math.abs(u) - c.model.len / 2), ey = Math.max(0, Math.abs(v) - c.model.wid / 2);
      const d = Math.hypot(ex, ey) + 10;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  function promptInfo() {
    const p = world.player, map = world.map;
    if (world.mg) return null;
    if (p.car) {
      const c = p.car;
      if (CS.inRect(map.chop, c.x, c.y) && c.stolen) {
        if (world.heat > 0) return { text: 'Lose the police first: the chop shop won\'t open', act: null };
        if (world.sold >= CS.CHOP_CAPACITY) return { text: 'Chop shop is full tonight. Head home.', act: null };
        if (Math.abs(c.speed) > 60) return { text: 'Stop to sell the car', act: null };
        return { text: 'Sell for ' + fmt(CS.sellPrice(c)), act: 'sell' };
      }
      if (Math.abs(c.speed) < 80) return { text: 'Get out', act: 'exit' };
      return null;
    }
    const c = nearCar();
    if (c) {
      if (c.police) return null;
      if (c.locked) return { text: 'Pick the lock', act: 'pick' };
      return { text: c.wired ? 'Get in' : 'Hotwire', act: 'enter', car: c };
    }
    if (CS.inRect(map.hideout, p.x, p.y)) {
      if (world.heat > 0) return { text: 'Lose the police before you go home', act: null };
      return { text: 'End the night', act: 'home' };
    }
    return null;
  }

  function doAction() {
    if (world.mg) { mgPress(); return; }
    const info = promptInfo();
    if (!info || !info.act) return;
    const p = world.player;
    if (info.act === 'sell') sellCar(p.car);
    else if (info.act === 'exit') exitCar();
    else if (info.act === 'pick') startPick(nearCar());
    else if (info.act === 'enter') enterCar(nearCar());
    else if (info.act === 'home') finishNight(false, 'home');
  }

  function startPick(c) {
    const pp = CS.pickParams(c.model.lock, save.tools.picks);
    world.mg = { type: 'pick', car: c, pin: 0, pins: pp.pins, width: pp.width, speed: pp.speed, needle: 0, dir: 1, zone: 0, misses: 0 };
    newZone(world.mg);
    if (!CS.canHotwire(c.model, save.tools.hotwire)) toast('Warning: this car has an immobiliser. You\'ll need ' + CS.TOOLS.hotwire[c.model.immob].name + ' to start it.', 3.5);
    Sound.blip(300, 0.05, 'square', 0.08);
  }
  function newZone(mg) {
    let z;
    do { z = Math.random() * (1 - mg.width); } while (Math.abs(z + mg.width / 2 - mg.needle) < 0.25);
    mg.zone = z;
  }
  function mgPress() {
    const mg = world.mg;
    if (mg.type !== 'pick') return;
    if (mg.needle >= mg.zone && mg.needle <= mg.zone + mg.width) {
      mg.pin++; Sound.blip(1500, 0.05, 'square', 0.1);
      if (mg.pin >= mg.pins) return pickSuccess(mg.car);
      mg.speed *= 1.06; newZone(mg);
    } else {
      mg.misses++; Sound.blip(170, 0.15, 'sawtooth', 0.15); world.shake = 3;
      vibrate(40);
      if (Math.random() < CS.missAlarmChance(mg.car.model)) triggerAlarm(mg.car);
    }
  }
  function pickSuccess(c) {
    world.mg = null; c.locked = false; Sound.chime();
    if (Math.random() < CS.openAlarmChance(c.model, save.tools.jammer)) triggerAlarm(c);
    else if (save.tools.jammer && c.model.alarm >= 0.3) toast('Door open. The jammer killed the alarm.');
    enterCar(c);
  }
  function enterCar(c) {
    if (!c) return;
    if (!c.wired) {
      if (!CS.canHotwire(c.model, save.tools.hotwire)) { toast('Immobiliser. You need ' + CS.TOOLS.hotwire[c.model.immob].name + ' to start this one.', 3); return; }
      world.mg = { type: 'wire', car: c, t: 0, need: CS.hotwireTime(c.model, save.tools.hotwire) };
      Sound.blip(220, 0.08, 'square', 0.08);
      return;
    }
    const p = world.player;
    p.car = c; c.started = true; c.lights = true; c.mass = 1.6;
    if (!c.stolen) {
      c.stolen = true; world.stolen++;
      c.reportAt = world.time + 30 + Math.random() * 70;
      toast('Got the ' + c.model.name + '. Drive it to the chop shop.' + (c.tip ? ' (The tipped-off car!)' : ''));
    }
  }
  function exitCar() {
    const p = world.player, c = p.car;
    for (const side of [-1, 1]) {
      const off = c.model.wid / 2 + 14;
      const x = c.x + Math.cos(c.a + side * Math.PI / 2) * off, y = c.y + Math.sin(c.a + side * Math.PI / 2) * off;
      if (!footBlocked(x, y, p.r)) { p.x = x; p.y = y; p.car = null; c.speed = 0; c.mass = 3; return; }
    }
    toast('No room to open the door here.');
  }
  function sellCar(c) {
    const price = CS.sellPrice(c);
    save.cash += price; world.earned += price; world.sold++;
    if (price > world.best) { world.best = price; world.bestName = c.model.name; }
    world.cars.splice(world.cars.indexOf(c), 1);
    world.player.car = null;
    Sound.cash(); vibrate([30, 40, 30]);
    toast('Sold the ' + c.model.name + ' for ' + fmt(price) + '. (' + world.sold + '/' + CS.CHOP_CAPACITY + ' tonight)', 3);
  }
  function cancelMinigame(msg) { world.mg = null; if (msg) toast(msg); }

  function triggerAlarm(c) {
    if (c.alarmT > 0) return;
    c.alarmT = 22; c.reported = true;
    toast('Car alarm!', 2);
    vibrate([80, 60, 80]);
    // The nearest free patrols come to look.
    const free = world.police.filter((k) => k.mode !== 'chase').sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    free.slice(0, 2).forEach((k) => { if (Math.hypot(k.x - c.x, k.y - c.y) < 1600) setRoute(k, 'investigate', c); });
  }

  function addHeat(n, msg) {
    const before = world.heat;
    world.heat = Math.min(5, world.heat + n);
    if (world.heat > before && msg) toast(msg);
    for (const k of world.police) if (world.lastSeen && k.mode !== 'chase') setRoute(k, 'chase', world.lastSeen);
  }

  function los(ax, ay, bx, by) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 14);
    for (let k = 1; k < n; k++) { const t = k / n; if (CS.solidPx(world.map, ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
    return true;
  }
  function litAt(x, y) { return world.map.lamps.some((l) => l.on && Math.abs(l.x - x) < 120 && Math.abs(l.y - y) < 120 && Math.hypot(l.x - x, l.y - y) < 120); }

  function updateDetection(dt) {
    const p = world.player, f = focus();
    const alarmNear = world.cars.some((c) => c.alarmT > 0 && Math.hypot(c.x - f.x, c.y - f.y) < 90);
    const crime = world.heat > 0 || (world.mg && !p.car) || (p.car && p.car.reported) || alarmNear;
    let range = p.car ? 330 : 240 * (save.tools.hoodie ? 0.67 : 1) * (litAt(p.x, p.y) ? 1.3 : 0.8);
    let anySeen = false;
    for (const cop of world.police) {
      cop.seeing = false;
      const dx = f.x - cop.x, dy = f.y - cop.y, d = Math.hypot(dx, dy);
      const behind = Math.abs(angDiff(Math.atan2(dy, dx), cop.a)) > 1.8;
      const r = range * (behind ? 0.5 : 1);
      if (d > r || !los(cop.x, cop.y, f.x, f.y)) continue;
      if (!crime) continue;
      cop.seeing = true; anySeen = true;
      if (cop.mode !== 'chase') cop.mode = 'chase';
    }
    if (anySeen) {
      if (world.heat === 0) {
        world.heat = 1; world.chaseT = 0;
        toast('Spotted! Lose the police: break their line of sight.', 3);
        Sound.blip(900, 0.3, 'square', 0.12, -400);
        if (world.mg && !p.car) cancelMinigame();
      }
      world.lastSeen = { x: f.x, y: f.y }; world.seenT = 0;
      world.chaseT += dt;
      if (world.chaseT > 20) { world.chaseT = 0; addHeat(1, 'More units are joining the chase.'); }
      world.routeT = (world.routeT || 0) - dt;
      if (world.routeT <= 0) {
        world.routeT = 2;
        for (const k of world.police) if (!k.seeing && (k.mode === 'chase' || Math.hypot(k.x - f.x, k.y - f.y) < 1400)) setRoute(k, 'chase', world.lastSeen);
      }
    } else if (world.heat > 0) {
      world.seenT += dt;
      // Units that have lost sight head for the last known position.
      if (world.seenT > 9 + world.heat * 1.5) {
        world.heat -= 1; world.seenT = 0;
        if (world.heat === 0) {
          toast('You lost them.', 2.5); Sound.chime();
          for (const k of world.police) toPatrol(k);
        }
      }
    }
    // Reinforcements while wanted, and they drift away afterwards.
    const base = CS.policeCount(save.night), want = base + (world.heat > 0 ? world.heat : 0);
    world.spawnT -= dt;
    if (world.police.length < want && world.spawnT <= 0) { spawnCop(true); world.spawnT = 5; }
    if (world.heat === 0 && world.police.length > base && world.spawnT <= 0) {
      const far = world.police.find((k) => Math.hypot(k.x - f.x, k.y - f.y) > 1000);
      if (far) { world.police.splice(world.police.indexOf(far), 1); world.cars.splice(world.cars.indexOf(far), 1); }
      world.spawnT = 3;
    }
    // Getting caught.
    let close = false;
    if (world.heat > 0) for (const k of world.police) {
      const d = Math.hypot(k.x - f.x, k.y - f.y);
      if (p.car ? d < 78 && Math.abs(p.car.speed) < 45 : d < 62) close = true;
    }
    world.bustT = close ? world.bustT + dt : Math.max(0, world.bustT - dt * 2);
    if (world.bustT > (p.car ? 1.6 : 0.5)) finishNight(true, 'busted');
  }

  // ---------- main update ----------
  function update(dt) {
    const w = world, p = w.player;
    w.time += dt * CS.NIGHT_MINUTES / 360; // a night lasts six real minutes
    if (w.time >= CS.NIGHT_MINUTES) return finishNight(false, 'dawn');
    w.ramCd -= dt;
    const inp = moveInput();

    if (w.mg) {
      const mg = w.mg;
      if (inp.mag > 0.6 && !p.car) { cancelMinigame('Stopped.'); }
      else if (mg.type === 'pick') {
        mg.needle += mg.dir * mg.speed * dt;
        if (mg.needle > 1) { mg.needle = 2 - mg.needle; mg.dir = -1; }
        if (mg.needle < 0) { mg.needle = -mg.needle; mg.dir = 1; }
      } else if (mg.type === 'wire') {
        mg.t += dt;
        if (Math.random() < dt * 6) Sound.blip(200 + Math.random() * 400, 0.03, 'square', 0.05);
        if (mg.t >= mg.need) { mg.car.wired = true; w.mg = null; Sound.blip(60, 0.5, 'sawtooth', 0.2, 40); enterCar(mg.car); }
      }
    }
    if (actionQueued) { actionQueued = false; doAction(); if (!world) return; }

    if (p.car) updatePlayerCar(dt, inp); else updateFoot(dt, inp);
    for (const cop of w.police) updateCop(cop, dt);
    for (const c of w.cars) {
      if (c === p.car || c.police) continue;
      if (c.speed) drive(c, 0, 0, dt);
      if (c.alarmT > 0) c.alarmT -= dt;
      if (c.stolen && !c.reported && w.time >= c.reportAt) {
        c.reported = true;
        if (c === p.car) toast('Radio: your ' + c.model.name + ' has been reported stolen. Patrols will recognise it.', 3.5);
      }
    }
    if (p.car && p.car.alarmT > 0) p.car.alarmT -= dt;
    collideCars();
    updateDetection(dt);
    if (!world) return;

    for (const q of w.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; }
    w.parts = w.parts.filter((q) => q.t < q.life);
    w.shake = Math.max(0, w.shake - dt * 30);

    // camera
    const f = focus(), lead = p.car ? 0.4 : 0;
    const tx = f.x + (p.car ? Math.cos(p.car.a) * p.car.speed * lead : 0), ty = f.y + (p.car ? Math.sin(p.car.a) * p.car.speed * lead : 0);
    w.cam.x += (tx - w.cam.x) * Math.min(1, dt * 5); w.cam.y += (ty - w.cam.y) * Math.min(1, dt * 5);
    const targetZ = Math.min(W, H) / ((p.car ? 600 + Math.abs(p.car.speed) * 0.6 : 500));
    w.cam.z += (targetZ - w.cam.z) * Math.min(1, dt * 2.5);

    updateAudio();
  }

  function updateAudio() {
    if (!Sound.nodes) return;
    const w = world, f = focus(), t = performance.now() / 1000;
    if (w.player.car) Sound.set('eng', 45 + Math.abs(w.player.car.speed) * 0.28, 0.07); else Sound.set('eng', 0, 0);
    let nearCop = Infinity;
    if (w.heat > 0) for (const k of w.police) nearCop = Math.min(nearCop, Math.hypot(k.x - f.x, k.y - f.y));
    if (nearCop < 1300) Sound.set('siren', 700 + 260 * Math.sin(t * 5), 0.07 * (1 - nearCop / 1300)); else Sound.set('siren', 0, 0);
    let nearAlarm = Infinity;
    for (const c of w.cars) if (c.alarmT > 0) nearAlarm = Math.min(nearAlarm, Math.hypot(c.x - f.x, c.y - f.y));
    if (nearAlarm < 1000) Sound.set('alarm', Math.floor(t * 3) % 2 ? 620 : 830, 0.08 * (1 - nearAlarm / 1000)); else Sound.set('alarm', 0, 0);
  }

  function finishNight(busted, reason) {
    const w = world;
    world = null;
    Sound.silence();
    if (busted) { Sound.blip(500, 0.6, 'square', 0.12, -300); vibrate([200, 100, 200]); }
    CS.endNight(save, { earned: w.earned, sold: w.sold, stolen: w.stolen, busted, best: w.best, bestName: w.bestName, reason });
    writeSave();
    showDay();
  }

  // ---------- rendering ----------
  function drawCar(c, t) {
    const L = c.model.len, Wd = c.model.wid;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, -L / 2 + 3, -Wd / 2 + 3, L, Wd, 6); ctx.fill();
    ctx.fillStyle = c.color; rr(ctx, -L / 2, -Wd / 2, L, Wd, 6); ctx.fill();
    if (c.police) { ctx.fillStyle = '#1b2340'; ctx.fillRect(-L * 0.22, -Wd / 2, L * 0.44, Wd); }
    ctx.fillStyle = 'rgba(15,22,34,0.9)';
    rr(ctx, L * 0.06, -Wd / 2 + 3, L * 0.16, Wd - 6, 2); ctx.fill();
    if (c.model.id === 'ironside') {
      rr(ctx, -L * 0.08, -Wd / 2 + 3, L * 0.06, Wd - 6, 1); ctx.fill();
      ctx.fillStyle = shade(c.color, -0.45); ctx.fillRect(-L / 2 + 3, -Wd / 2 + 3, L * 0.4, Wd - 6);
      ctx.fillStyle = shade(c.color, 0.1); rr(ctx, -L * 0.02, -Wd / 2 + 3, L * 0.09, Wd - 6, 2); ctx.fill();
    } else {
      rr(ctx, -L * 0.36, -Wd / 2 + 3, L * 0.12, Wd - 6, 2); ctx.fill();
      ctx.fillStyle = shade(c.color, c.police ? -0.1 : 0.12);
      rr(ctx, -L * 0.23, -Wd / 2 + 3, L * 0.28, Wd - 6, 3); ctx.fill();
    }
    if (c.police) {
      const on = Math.floor(t * 8) % 2;
      ctx.fillStyle = on ? '#ff3a3a' : '#5a1010'; ctx.fillRect(-4, -Wd / 2 + 3, 6, Wd / 2 - 3);
      ctx.fillStyle = on ? '#1a2a60' : '#3a6aff'; ctx.fillRect(-4, 0, 6, Wd / 2 - 3);
    }
    ctx.fillStyle = c.lights ? '#fff6d0' : '#8a8a80'; ctx.fillRect(L / 2 - 3, -Wd / 2 + 2, 3, 5); ctx.fillRect(L / 2 - 3, Wd / 2 - 7, 3, 5);
    ctx.fillStyle = c.lights || c.speed < -5 ? '#ff3030' : '#6a1a1a'; ctx.fillRect(-L / 2, -Wd / 2 + 2, 3, 5); ctx.fillRect(-L / 2, Wd / 2 - 7, 3, 5);
    if (c.damage > 0.25) { ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L * 0.3, -Wd * 0.3); ctx.lineTo(L * 0.42, 0); ctx.lineTo(L * 0.28, Wd * 0.25); ctx.stroke(); }
    if (c.alarmT > 0 && Math.floor(t * 4) % 2) { ctx.fillStyle = '#ffb020'; ctx.fillRect(L / 2 - 5, -Wd / 2, 5, 5); ctx.fillRect(L / 2 - 5, Wd / 2 - 5, 5, 5); ctx.fillRect(-L / 2, -Wd / 2, 5, 5); ctx.fillRect(-L / 2, Wd / 2 - 5, 5, 5); }
    ctx.restore();
  }

  function drawPlayer(p) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.face);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(2, 3, 10, 9, 0, 0, Math.PI * 2); ctx.fill();
    const sw = Math.sin(p.step) * 4;
    ctx.fillStyle = '#20222a'; ctx.beginPath(); ctx.arc(sw, -5, 3.2, 0, Math.PI * 2); ctx.arc(-sw, 5, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = save.tools.hoodie ? '#2b2f3d' : '#c8642a';
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = save.tools.hoodie ? '#1c1f29' : '#a24e1f'; ctx.beginPath(); ctx.arc(1, 0, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d7b08c'; ctx.beginPath(); ctx.arc(3.5, 0, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function render(t) {
    const w = world, z = w.cam.z;
    const sx = (Math.random() - 0.5) * w.shake * DPR, sy = (Math.random() - 0.5) * w.shake * DPR;
    const ox = W / 2 - w.cam.x * z + sx, oy = H / 2 - w.cam.y * z + sy;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#07080f'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(z, 0, 0, z, ox, oy);
    const vx0 = -ox / z, vy0 = -oy / z, vw = W / z, vh = H / z;
    const img = w.mc.img, S = img.width;
    const ix = clamp(vx0, 0, S), iy = clamp(vy0, 0, S), ix1 = clamp(vx0 + vw, 0, S), iy1 = clamp(vy0 + vh, 0, S);
    if (ix1 > ix && iy1 > iy) ctx.drawImage(img, ix, iy, ix1 - ix, iy1 - iy, ix, iy, ix1 - ix, iy1 - iy);
    const vis = (x, y, m) => x > vx0 - m && x < vx0 + vw + m && y > vy0 - m && y < vy0 + vh + m;

    for (const q of w.parts) if (q.kind === 'smoke') { const k = q.t / q.life; ctx.fillStyle = 'rgba(90,90,95,' + (0.45 * (1 - k)) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, 5 + k * 14, 0, Math.PI * 2); ctx.fill(); }
    for (const c of w.cars) if (c !== w.player.car && vis(c.x, c.y, 60)) drawCar(c, t);
    if (w.player.car) drawCar(w.player.car, t); else drawPlayer(w.player);
    for (const q of w.parts) if (q.kind === 'spark') { ctx.fillStyle = '#ffd27a'; ctx.fillRect(q.x, q.y, 3, 3); }

    // Darkness with lights cut out of it (half resolution).
    const hs = 0.5;
    dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.globalCompositeOperation = 'source-over';
    dctx.fillStyle = 'rgba(4,6,18,0.86)'; dctx.fillRect(0, 0, dark.width, dark.height);
    dctx.globalCompositeOperation = 'destination-out';
    dctx.setTransform(z * hs, 0, 0, z * hs, ox * hs, oy * hs);
    const cut = (x, y, r, a) => { dctx.globalAlpha = a; dctx.drawImage(SPR.light, x - r, y - r, r * 2, r * 2); };
    for (const l of w.map.lamps) if (l.on && vis(l.x, l.y, 200)) cut(l.x, l.y, 190, 0.95);
    for (const lot of [w.map.chop, w.map.hideout]) { const cx = (lot.x0 + lot.x1) / 2, cy = (lot.y0 + lot.y1) / 2; if (vis(cx, cy, 300)) cut(cx, cy, 260, 0.8); }
    const pf = focus(); cut(pf.x, pf.y, 120, 0.5);
    for (const c of w.cars) {
      if (!c.lights || !vis(c.x, c.y, 300)) continue;
      const fx = c.x + Math.cos(c.a) * c.model.len / 2, fy = c.y + Math.sin(c.a) * c.model.len / 2;
      const gr = dctx.createRadialGradient(fx, fy, 0, fx, fy, 300);
      gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.globalAlpha = 1; dctx.fillStyle = gr; dctx.beginPath(); dctx.moveTo(fx, fy); dctx.arc(fx, fy, 300, c.a - 0.42, c.a + 0.42); dctx.closePath(); dctx.fill();
      cut(c.x, c.y, 60, 0.5);
    }
    dctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dark, 0, 0, W, H);

    // Coloured glows on top.
    ctx.setTransform(z, 0, 0, z, ox, oy); ctx.globalCompositeOperation = 'lighter';
    const glow = (s, x, y, r, a) => { ctx.globalAlpha = a; ctx.drawImage(s, x - r, y - r, r * 2, r * 2); };
    for (const l of w.map.lamps) if (l.on && vis(l.x, l.y, 120)) glow(SPR.warm, l.x, l.y, 110, 0.35);
    glow(SPR.green, (w.map.chop.x0 + w.map.chop.x1) / 2, (w.map.chop.y0 + w.map.chop.y1) / 2, 200, 0.25 + 0.05 * Math.sin(t * 3));
    glow(SPR.violet, (w.map.hideout.x0 + w.map.hideout.x1) / 2, (w.map.hideout.y0 + w.map.hideout.y1) / 2, 200, 0.22);
    for (const c of w.police) if (vis(c.x, c.y, 150)) { const on = Math.floor(t * 8) % 2; glow(on ? SPR.red : SPR.blue, c.x, c.y, 110, 0.55); }
    for (const c of w.cars) if (c.alarmT > 0 && Math.floor(t * 4) % 2 && vis(c.x, c.y, 120)) glow(SPR.amber, c.x, c.y, 90, 0.6);
    if (w.mg && w.mg.car) glow(SPR.amber, w.mg.car.x, w.mg.car.y, 40, 0.25);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // Tip-off marker.
    for (const c of w.cars) if (c.tip && !c.stolen && vis(c.x, c.y, 60)) { ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText('★', c.x, c.y - 30 - Math.sin(t * 4) * 3); }

    // Edge arrows to the chop shop or home.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const p = w.player;
    const showChop = p.car && p.car.stolen && w.sold < CS.CHOP_CAPACITY;
    const showHome = !p.car && (w.sold >= CS.CHOP_CAPACITY || w.time > 400);
    if (showChop) arrow(w.map.chop, '#3fdc7a', z, ox, oy);
    if (showHome) arrow(w.map.hideout, '#7f9cff', z, ox, oy);
  }
  function arrow(r, col, z, ox, oy) {
    const tx = ((r.x0 + r.x1) / 2) * z + ox, ty = ((r.y0 + r.y1) / 2) * z + oy;
    const m = 50 * DPR;
    if (tx > m && tx < W - m && ty > m && ty < H - m) return;
    const a = Math.atan2(ty - H / 2, tx - W / 2);
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
    const x = W / 2 + Math.cos(a) * k, y = H / 2 + Math.sin(a) * k, s = 14 * DPR;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s, -s * 0.8); ctx.lineTo(-s * 0.4, 0); ctx.lineTo(-s, s * 0.8); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  function renderMinimap(t) {
    const w = world, k = mini.width / (w.map.size * TILE);
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.drawImage(w.mc.mini, 0, 0, mini.width, mini.height);
    const dot = (x, y, r, col) => { mctx.fillStyle = col; mctx.beginPath(); mctx.arc(x * k, y * k, r, 0, Math.PI * 2); mctx.fill(); };
    const f = focus();
    for (const c of w.cars) {
      if (c.tip && !c.stolen) dot(c.x, c.y, 6, '#ffd23f');
      else if (c.stolen && c !== w.player.car) dot(c.x, c.y, 4, '#ff9a3d');
      if (c.alarmT > 0 && Math.floor(t * 4) % 2) dot(c.x, c.y, 7, 'rgba(255,170,30,0.8)');
    }
    for (const c of w.police) {
      if (w.heat > 0 || Math.hypot(c.x - f.x, c.y - f.y) < 700) dot(c.x, c.y, 5, Math.floor(t * 6) % 2 && w.heat > 0 ? '#ff3a3a' : '#4a7dff');
    }
    if (w.lastSeen && w.heat > 0) { mctx.strokeStyle = '#ff5a5a'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(w.lastSeen.x * k, w.lastSeen.y * k, 10, 0, Math.PI * 2); mctx.stroke(); }
    const a = w.player.car ? w.player.car.a : w.player.face;
    mctx.save(); mctx.translate(f.x * k, f.y * k); mctx.rotate(a); mctx.fillStyle = '#fff';
    mctx.beginPath(); mctx.moveTo(9, 0); mctx.lineTo(-6, -6); mctx.lineTo(-3, 0); mctx.lineTo(-6, 6); mctx.closePath(); mctx.fill(); mctx.restore();
  }

  // ---------- HUD ----------
  const el = { night: $('hud-night'), money: $('hud-money'), heat: $('hud-heat'), toast: $('toast'), label: $('label'), prompt: $('prompt'),
    mg: $('minigame'), mgTitle: $('mg-title'), mgBar: $('mg-bar'), mgZone: $('mg-zone'), mgNeedle: $('mg-needle'), mgPins: $('mg-pins'), mgHint: $('mg-hint') };
  let toastTimer = 0;
  function toast(msg, secs) {
    el.toast.textContent = msg; el.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), (secs || 2.4) * 1000);
  }
  let lastPrompt = '', lastLabel = '';
  function updateHud(dt) {
    const w = world;
    w.hudT -= dt;
    if (w.hudT <= 0) {
      w.hudT = 0.15;
      el.night.textContent = 'Night ' + save.night + '/' + save.nights + ' · ' + CS.clockText(w.time) + ' · Sold ' + w.sold + '/' + CS.CHOP_CAPACITY;
      el.money.innerHTML = '<span class="cash">' + fmt(save.cash) + '</span> · owe <span class="debt">' + fmt(save.debt) + '</span>';
      let s = ''; for (let k = 0; k < 5; k++) s += '<span class="' + (k < w.heat ? 'on' : 'off') + '">★</span>';
      el.heat.innerHTML = s;
    }
    // prompt
    const info = promptInfo();
    let ptxt = '';
    if (w.bustT > 0.05) ptxt = '<span style="color:#ff6a6a">Police are on you, get moving!</span>';
    else if (info) ptxt = info.act ? '<kbd>E</kbd>' + info.text : info.text;
    if (ptxt !== lastPrompt) { lastPrompt = ptxt; el.prompt.innerHTML = ptxt; el.prompt.style.display = ptxt ? 'block' : 'none'; }
    // car label
    let ltxt = '', lx = 0, ly = 0;
    const p = w.player;
    const c = !p.car && !w.mg ? nearCar() : null;
    const show = c && !c.police ? c : null;
    if (show) {
      const z = w.cam.z / DPR;
      lx = (show.x - w.cam.x) * z + innerWidth / 2; ly = (show.y - w.cam.y) * z + innerHeight / 2 - 26;
      const m = show.model;
      const lock = '●'.repeat(m.lock) + '○'.repeat(5 - m.lock);
      const alarm = m.alarm < 0.3 ? 'low' : m.alarm < 0.7 ? 'medium' : 'high';
      let imm = '';
      if (show.stolen) imm = '<br>Already yours';
      else if (m.immob) imm = '<br><span class="warn">⚡ Immobiliser' + (CS.canHotwire(m, save.tools.hotwire) ? '' : ': needs ' + CS.TOOLS.hotwire[m.immob].name) + '</span>';
      ltxt = (show.tip ? '★ ' : '') + '<b>' + m.name + '</b> <span class="val">~' + fmt(CS.sellPrice(show)) + '</span><br>Lock ' + lock + ' · Alarm ' + alarm + imm;
    } else if (p.car && !w.mg) {
      const z = w.cam.z / DPR;
      lx = innerWidth / 2 + (p.car.x - w.cam.x) * z; ly = innerHeight / 2 + (p.car.y - w.cam.y) * z - 34;
      ltxt = '<b>' + p.car.model.name + '</b> <span class="val">' + fmt(CS.sellPrice(p.car)) + '</span>' + (p.car.reported ? ' · <span class="warn">reported</span>' : '') + (p.car.damage > 0.05 ? ' · ' + Math.round(p.car.damage * 100) + '% damage' : '');
    }
    if (ltxt !== lastLabel) { lastLabel = ltxt; el.label.innerHTML = ltxt; el.label.style.display = ltxt ? 'block' : 'none'; }
    if (ltxt) { el.label.style.left = lx + 'px'; el.label.style.top = ly + 'px'; }
    // minigame
    const mg = w.mg;
    el.mg.classList.toggle('hidden', !mg);
    if (mg && mg.type === 'pick') {
      el.mgBar.classList.remove('wire');
      el.mgTitle.textContent = 'Picking: ' + mg.car.model.name;
      el.mgZone.style.left = mg.zone * 100 + '%'; el.mgZone.style.width = mg.width * 100 + '%'; el.mgZone.style.display = 'block';
      el.mgNeedle.style.display = 'block'; el.mgNeedle.style.left = mg.needle * 100 + '%';
      el.mgPins.textContent = '🔓'.repeat(mg.pin) + '🔒'.repeat(mg.pins - mg.pin);
      el.mgHint.textContent = (isTouch ? 'Tap E' : 'Press E or Space') + ' when the needle is in the green. Misses can set off the alarm.' + (isTouch ? ' Move the stick to give up.' : ' Esc to give up.');
    } else if (mg && mg.type === 'wire') {
      el.mgBar.classList.add('wire');
      el.mgTitle.textContent = 'Hotwiring: ' + mg.car.model.name;
      el.mgZone.style.left = '0'; el.mgZone.style.width = Math.min(100, mg.t / mg.need * 100) + '%';
      el.mgNeedle.style.display = 'none'; el.mgPins.textContent = '⚡';
      el.mgHint.textContent = 'Stay still while you work on the wiring…';
    }
  }

  // ---------- screens ----------
  const screen = $('screen');
  function setState(s) {
    if (s !== state) screen.scrollTop = 0;
    state = s;
    const night = s === 'night' || s === 'paused';
    $('hud').classList.toggle('hidden', !night);
    $('touch').classList.toggle('hidden', !(night && isTouch));
    screen.classList.toggle('hidden', s === 'night');
    screen.classList.toggle('clear', s === 'paused');
    if (s !== 'night') Sound.silence();
  }
  function togglePause() {
    if (state === 'night') { setState('paused'); showPause(); }
    else if (state === 'paused') { setState('night'); last = performance.now(); }
  }
  function soundLabel() { return 'Sound: ' + (Sound.on ? 'on' : 'off'); }

  function showTitle() {
    setState('title');
    const s = loadSave(); save = s;
    const canContinue = s && !s.over;
    screen.innerHTML = '<div class="panel">' +
      '<h1>Chop Shop Nights</h1>' +
      '<p>You owe <b>' + LENDER + '</b> ' + fmt(CS.START_DEBT) + ', and he wants it back in ' + CS.NIGHTS + ' nights. Every night the city sleeps, its cars are parked on the street, and a chop shop across town pays cash with no questions asked.</p>' +
      (canContinue ? '<button class="big" data-act="continue">Continue: night ' + s.night + ', owe ' + fmt(s.debt) + '</button>' : '') +
      '<button class="big ' + (canContinue ? 'alt' : '') + '" data-act="new">New game</button>' +
      '<h3>How to play</h3><ul class="help">' +
      '<li>Walk up to a parked car to see its value, lock and alarm. Pick the lock by hitting the green zone once per pin.</li>' +
      '<li>Alarms bring patrols. If police see you breaking in, or driving a car that\'s been reported, they give chase. Break their line of sight to lose them.</li>' +
      '<li>Drive the car into the <b style="color:#3fdc7a">CHOP SHOP</b> lot and sell it. Damage and a stolen-car report lower the price. The shop takes ' + CS.CHOP_CAPACITY + ' cars a night.</li>' +
      '<li>Go back to <b style="color:#7f9cff">HOME</b> to end the night early, or the night ends at 05:00. Get busted and you pay ' + fmt(CS.BAIL) + ' bail.</li>' +
      '<li>Between nights, pay down the debt (' + Math.round(CS.INTEREST * 100) + '% interest a night) and buy better tools.</li>' +
      '<li>' + (isTouch ? 'Stick to move or steer (point where you want to go), red button to act.' : 'WASD or arrows to move and drive, E or Space to act, Esc to pause.') + '</li></ul>' +
      '<button class="big alt" data-act="sound">' + soundLabel() + '</button>' +
      '<p class="note">A fictional game. Everything happens in the browser, and progress is saved on this device.</p></div>';
  }

  function shopRows() {
    let h = '';
    for (const kind of ['picks', 'jammer', 'hotwire', 'hoodie', 'shoes']) {
      const cur = CS.TOOLS[kind][save.tools[kind]], next = CS.nextTool(save, kind);
      h += '<div class="row"><div class="what">' + (next ? '<b>' + next.name + '</b><small>' + next.desc + (save.tools[kind] ? ' Replaces ' + cur.name + '.' : '') + '</small>' : '<b>' + cur.name + '</b><small>Best available.</small>') + '</div>' +
        (next ? '<button class="btn" data-act="buy" data-kind="' + kind + '"' + (save.cash < next.price ? ' disabled' : '') + '>' + fmt(next.price) + '</button>' : '<span class="note">Owned</span>') + '</div>';
    }
    h += '<div class="row"><div class="what"><b>Tip-off</b><small>A fence marks the most valuable car parked out tonight (★ on the map).</small></div>' +
      (save.tip ? '<span class="note">Bought</span>' : '<button class="btn" data-act="tip"' + (save.cash < CS.TIP_PRICE ? ' disabled' : '') + '>' + fmt(CS.TIP_PRICE) + '</button>') + '</div>';
    return h;
  }

  function showDay(flash) {
    if (save.over) return showEnd();
    setState('day');
    const L = save.last, final = CS.isFinalDay(save);
    let report = '';
    if (L) {
      const why = L.busted ? '<p style="color:#ff8a7a"><b>Busted.</b> Anything you were driving was impounded, and bail cost ' + fmt(L.bail) + (L.bailToDebt ? ' (' + fmt(L.bailToDebt) + ' of it added to your debt)' : '') + '.</p>'
        : L.reason === 'dawn' ? '<p>Dawn broke at 05:00 and you slipped home. Any car you hadn\'t sold was left behind.</p>' : '<p>You made it home.</p>';
      report = '<h2>Night ' + L.night + ' report</h2>' + why +
        '<div class="stats"><div class="stat"><b class="cash">' + fmt(L.earned) + '</b><span>earned from ' + L.sold + ' car' + (L.sold === 1 ? '' : 's') + '</span></div>' +
        '<div class="stat"><b class="debt">+' + fmt(L.interest) + '</b><span>interest added by ' + LENDER + '</span></div></div>';
    } else report = '<h2>Before the first night</h2><p>' + LENDER + '\'s men dropped you at your garage. ' + fmt(CS.START_DEBT) + ', ' + CS.NIGHTS + ' nights. Clock starts now.</p>';
    const left = save.nights - save.night + 1;
    screen.innerHTML = '<div class="panel">' + report +
      '<h3>Money</h3><div class="stats"><div class="stat"><b class="cash">' + fmt(save.cash) + '</b><span>cash</span></div>' +
      '<div class="stat"><b class="debt">' + fmt(save.debt) + '</b><span>owed to ' + LENDER + '</span></div></div>' +
      '<p>' + (final ? '<b>Time\'s up.</b> ' + LENDER + ' is waiting. Any cash you have goes to him.' : left + ' night' + (left === 1 ? '' : 's') + ' left. Interest is ' + Math.round(CS.INTEREST * 100) + '% a night on what you still owe.') + '</p>' +
      '<div class="paybtns">' + [1000, 5000].map((a) => '<button class="btn" data-act="pay" data-amt="' + a + '"' + (save.cash < 1 ? ' disabled' : '') + '>Pay ' + fmt(a) + '</button>').join('') +
      '<button class="btn go" data-act="pay" data-amt="all"' + (save.cash < 1 ? ' disabled' : '') + '>Pay all I can</button></div>' +
      '<div class="flash" id="flash">' + (flash || '') + '</div>' +
      (final ? '' : '<h3>Tools and favours</h3>' + shopRows()) +
      (final ? '<button class="big" data-act="settle">Meet ' + LENDER + '</button>' : '<button class="big" data-act="start">Start night ' + save.night + '</button>') +
      '<button class="big alt" data-act="title">Save and quit</button></div>';
  }

  function showPause() {
    screen.innerHTML = '<div class="panel"><h2>Paused</h2><p>Night ' + save.night + ', ' + CS.clockText(world.time) + '.</p>' +
      '<button class="big" data-act="resume">Resume</button>' +
      '<button class="big alt" data-act="sound">' + soundLabel() + '</button>' +
      '<button class="big alt" data-act="abandon">Go home now (ends the night)</button>' +
      '<p class="note">' + (isTouch ? 'Stick: walk, or point where you want to drive. E: act.' : 'WASD/arrows: walk or drive. E/Space: act. Esc/P: pause.') + '</p></div>';
  }

  function showEnd() {
    setState('end');
    const win = save.over === 'win', st = save.stats;
    screen.innerHTML = '<div class="panel">' +
      (win ? '<h1>Debt cleared</h1><p>' + LENDER + ' counts the last of it, nods, and tears up your marker' + (save.night <= save.nights ? ' with ' + (save.nights - save.night + 1) + ' night' + (save.nights - save.night + 1 === 1 ? '' : 's') + ' to spare' : '') + '. You\'re free.</p>'
        : '<h1>Out of time</h1><p>You still owed ' + fmt(save.debt) + '. ' + LENDER + ' takes the garage, the tools and your car keys, and makes it clear you\'ll be working for him now.</p>') +
      '<div class="stats">' +
      '<div class="stat"><b>' + st.sold + '</b><span>cars sold (' + st.stolen + ' stolen)</span></div>' +
      '<div class="stat"><b class="cash">' + fmt(st.earned) + '</b><span>total earned</span></div>' +
      '<div class="stat"><b>' + (st.bestName || 'None') + '</b><span>best sale' + (st.best ? ': ' + fmt(st.best) : '') + '</span></div>' +
      '<div class="stat"><b>' + st.busts + '</b><span>times busted</span></div></div>' +
      '<button class="big" data-act="new">New game</button><button class="big alt" data-act="title">Title screen</button></div>';
  }

  screen.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    Sound.init();
    const act = b.dataset.act;
    if (act === 'new') { save = CS.newSave((Math.random() * 2 ** 31) | 0); writeSave(); showDay(); }
    else if (act === 'continue') showDay();
    else if (act === 'start') { writeSave(); startNight(); }
    else if (act === 'title') { writeSave(); showTitle(); }
    else if (act === 'sound') { Sound.toggle(); b.textContent = soundLabel(); }
    else if (act === 'resume') togglePause();
    else if (act === 'abandon') { setState('night'); finishNight(false, world.heat > 0 ? 'dawn' : 'home'); }
    else if (act === 'buy') { const r = CS.buyTool(save, b.dataset.kind); writeSave(); if (r.ok) Sound.blip(880, 0.12, 'triangle', 0.12); showDay(r.msg); }
    else if (act === 'tip') { const r = CS.buyTip(save); writeSave(); showDay(r.msg); }
    else if (act === 'pay') {
      const r = CS.pay(save, b.dataset.amt === 'all' ? save.cash : +b.dataset.amt); writeSave();
      if (r.ok) Sound.cash();
      if (save.over) showEnd(); else showDay(r.msg);
    } else if (act === 'settle') { CS.settle(save); writeSave(); showEnd(); }
  });

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'night' && world) {
      update(dt);
      if (world) { render(now / 1000); renderMinimap(now / 1000); updateHud(dt); }
    } else if (state === 'paused' && world) {
      render(now / 1000);
    } else {
      drawBackdrop(now / 1000);
    }
    requestAnimationFrame(frame);
  }

  // A slow drive over the map behind the menus.
  function drawBackdrop(t) {
    const mc = getMap(save ? save.seed : 12345);
    const S = mc.img.width, z = Math.min(W, H) / 700;
    const cx = S / 2 + Math.cos(t * 0.05) * S * 0.3, cy = S / 2 + Math.sin(t * 0.04) * S * 0.3;
    ctx.setTransform(z, 0, 0, z, W / 2 - cx * z, H / 2 - cy * z);
    ctx.fillStyle = '#07080f'; ctx.fillRect(cx - W / z, cy - H / z, 2 * W / z, 2 * H / z);
    ctx.drawImage(mc.img, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of mc.map.lamps) if (l.on) { ctx.globalAlpha = 0.3; ctx.drawImage(SPR.warm, l.x - 110, l.y - 110, 220, 220); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(4,6,18,0.55)'; ctx.fillRect(0, 0, W, H);
  }

  showTitle();
  requestAnimationFrame(frame);

  // For automated checks in a browser.
  window.__chopshop = {
    get world() { return world; }, get save() { return save; }, get state() { return state; },
    // Used by the Android app: back button and leaving the app.
    pause() { if (state === 'night') togglePause(); },
    back() {
      if (state === 'night' && world && world.mg) { cancelMinigame('Stopped.'); return 'handled'; }
      if (state === 'night' || state === 'paused') { togglePause(); return 'handled'; }
      if (state === 'day' || state === 'end') { writeSave(); showTitle(); return 'handled'; }
      return 'exit';
    },
  };
})();
