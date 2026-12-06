// Hexlands UI: map rendering, input and panels.
(function () {
  const C = globalThis.Civ, D = globalThis.CivData;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const SAVE_KEY = 'hexlands-save-v1';
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  const cv = $('#map'), ctx = cv.getContext('2d');
  const mini = $('#mini'), mctx = mini.getContext('2d');
  let VW = 0, VH = 0, DPR = 1;
  const cam = { x: 0, y: 0, z: 1 };
  const BASE = 34;
  let selId = null;          // selected unit id
  let mode = null;           // { type: 'cityfire', cityId }
  let reach = null;          // Map of reachable tiles for selected unit
  let tileSel = -1;          // tile shown in tile info
  let dirty = true;
  let floats = [];           // floating combat numbers
  let showcase = false;      // start screen: whole map revealed
  let tileColors = [];
  let playing = false;
  let busy = false;

  // ---------- storage ----------
  const store = {
    get() { try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(SAVE_KEY, v); return true; } catch (e) { return false; } },
    del() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } },
  };

  // ---------- geometry ----------
  const S = () => C.state;
  const sz = () => BASE * cam.z;
  const hexW = () => Math.sqrt(3) * sz();
  function center(i) {
    const c = i % S().W, r = Math.floor(i / S().W), s = sz(), w = hexW();
    return { x: w * (c + 0.5 * (r & 1)) + w / 2, y: 1.5 * s * r + s };
  }
  function worldSize() { const s = sz(); return { w: hexW() * (S().W + 0.5), h: 1.5 * s * (S().H - 1) + 2 * s }; }
  function pickTile(sx, sy) {
    const s = sz(), w = hexW();
    const px = sx + cam.x - w / 2, py = sy + cam.y - s;
    const q = (Math.sqrt(3) / 3 * px - py / 3) / s, r = (2 / 3 * py) / s;
    let x = q, z = r, y = -x - z;
    let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
    const row = rz, col = rx + (rz - (rz & 1)) / 2;
    if (row < 0 || col < 0 || row >= S().H || col >= S().W) return -1;
    return row * S().W + col;
  }
  function clampCam() {
    const ws = worldSize();
    const m = 120;
    cam.x = Math.max(-m, Math.min(ws.w - VW + m, cam.x));
    cam.y = Math.max(-m - 60, Math.min(ws.h - VH + m + 60, cam.y));
    if (ws.w + 2 * m < VW) cam.x = (ws.w - VW) / 2;
    if (ws.h + 2 * m < VH) cam.y = (ws.h - VH) / 2;
  }
  function centerOn(i) {
    const p = center(i);
    cam.x = p.x - VW / 2; cam.y = p.y - VH / 2 + 20;
    clampCam(); dirty = true;
  }
  function zoomAt(sx, sy, nz) {
    nz = Math.max(0.45, Math.min(2.2, nz));
    const k = nz / cam.z;
    cam.x = (sx + cam.x) * k - sx;
    cam.y = (sy + cam.y) * k - sy;
    cam.z = nz;
    clampCam(); dirty = true;
  }
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    VW = window.innerWidth; VH = window.innerHeight;
    cv.width = VW * DPR; cv.height = VH * DPR;
    if (S()) clampCam();
    dirty = true;
  }

  // ---------- colours ----------
  function hash(i) { let h = (i * 2654435761) >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; return (h & 1023) / 1023; }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  function buildColors() { tileColors = S().tiles.map((t, i) => shade(D.TERRAIN[t.t].color, (hash(i) - 0.5) * 0.12)); }

  // ---------- drawing ----------
  function hexPath(x, y, s) {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 180 * (60 * k - 30);
      const px = x + s * Math.cos(a), py = y + s * Math.sin(a);
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  function corner(x, y, s, deg) { const a = Math.PI / 180 * deg; return [x + s * Math.cos(a), y + s * Math.sin(a)]; }

  function drawFeature(t, x, y, s, i) {
    const h = hash(i + 7);
    switch (t.t) {
      case 'ocean':
      case 'coast': {
        ctx.strokeStyle = t.t === 'coast' ? '#ffffff33' : '#ffffff1f';
        ctx.lineWidth = Math.max(1, s * 0.05);
        for (let k = 0; k < 2; k++) {
          const ox = x + (h - 0.5) * s * 0.8 + (k ? -s * 0.3 : s * 0.2), oy = y + (k ? s * 0.3 : -s * 0.25);
          ctx.beginPath(); ctx.moveTo(ox - s * 0.22, oy); ctx.quadraticCurveTo(ox - s * 0.11, oy - s * 0.1, ox, oy); ctx.quadraticCurveTo(ox + s * 0.11, oy + s * 0.1, ox + s * 0.22, oy); ctx.stroke();
        }
        break;
      }
      case 'hills': {
        for (let k = 0; k < 2; k++) {
          const ox = x + (k ? s * 0.28 : -s * 0.22), oy = y + (k ? s * 0.18 : -s * 0.05), r = s * (k ? 0.3 : 0.38);
          ctx.fillStyle = '#7a6a42'; ctx.beginPath(); ctx.ellipse(ox, oy, r, r * 0.62, 0, Math.PI, 0); ctx.fill();
          ctx.fillStyle = '#b8a571'; ctx.beginPath(); ctx.ellipse(ox - r * 0.2, oy - r * 0.12, r * 0.55, r * 0.32, 0, Math.PI, 0); ctx.fill();
        }
        break;
      }
      case 'mountain': {
        const peaks = [[-0.28, 0.32, 0.42], [0.18, 0.36, 0.62]];
        peaks.forEach(([dx, base, hgt]) => {
          const bx = x + dx * s, by = y + base * s, tx = bx + s * 0.02, ty = by - hgt * s * 1.25;
          ctx.fillStyle = '#5b5550'; ctx.beginPath(); ctx.moveTo(bx - s * 0.34, by); ctx.lineTo(tx, ty); ctx.lineTo(bx + s * 0.34, by); ctx.fill();
          ctx.fillStyle = '#8c857c'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(bx + s * 0.34, by); ctx.lineTo(bx + s * 0.05, by); ctx.fill();
          ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - s * 0.11, ty + s * 0.17); ctx.lineTo(tx + s * 0.11, ty + s * 0.17); ctx.fill();
        });
        break;
      }
      case 'forest': {
        const pts = [[-0.3, 0.1], [0.05, -0.18], [0.3, 0.15], [-0.02, 0.32]];
        pts.forEach(([dx, dy], k) => {
          const tx = x + dx * s + (hash(i + k) - 0.5) * s * 0.1, ty = y + dy * s;
          ctx.fillStyle = '#4a3420'; ctx.fillRect(tx - s * 0.025, ty + s * 0.04, s * 0.05, s * 0.1);
          ctx.fillStyle = k % 2 ? '#1f4f22' : '#28612a';
          ctx.beginPath(); ctx.moveTo(tx, ty - s * 0.26); ctx.lineTo(tx - s * 0.15, ty + s * 0.06); ctx.lineTo(tx + s * 0.15, ty + s * 0.06); ctx.fill();
        });
        break;
      }
      case 'desert': {
        ctx.strokeStyle = '#c4ac6a'; ctx.lineWidth = Math.max(1, s * 0.05);
        ctx.beginPath(); ctx.moveTo(x - s * 0.4, y + s * 0.1); ctx.quadraticCurveTo(x - s * 0.1, y - s * 0.15, x + s * 0.25, y + s * 0.08); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - s * 0.1, y + s * 0.38); ctx.quadraticCurveTo(x + s * 0.15, y + s * 0.18, x + s * 0.42, y + s * 0.35); ctx.stroke();
        break;
      }
      case 'tundra': {
        ctx.fillStyle = '#6f7d6b';
        for (let k = 0; k < 4; k++) ctx.fillRect(x + (hash(i * 3 + k) - 0.5) * s, y + (hash(i * 5 + k) - 0.5) * s * 0.9, s * 0.07, s * 0.07);
        break;
      }
      case 'grass': case 'plains': {
        ctx.strokeStyle = t.t === 'grass' ? '#4f8a3a' : '#958f45'; ctx.lineWidth = Math.max(1, s * 0.04);
        for (let k = 0; k < 3; k++) {
          const gx = x + (hash(i * 7 + k) - 0.5) * s * 1.1, gy = y + (hash(i * 11 + k) - 0.5) * s * 0.9;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - s * 0.05, gy - s * 0.12); ctx.moveTo(gx, gy); ctx.lineTo(gx + s * 0.05, gy - s * 0.12); ctx.stroke();
        }
        break;
      }
      default: break;
    }
  }

  function drawImprovement(t, x, y, s) {
    if (t.imp === 'farm') {
      ctx.save(); hexPath(x, y, s * 0.72); ctx.clip();
      ctx.strokeStyle = '#e6d070'; ctx.lineWidth = Math.max(1, s * 0.06);
      for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(x - s, y + k * s * 0.22 + s * 0.2); ctx.lineTo(x + s, y + k * s * 0.22 - s * 0.2); ctx.stroke(); }
      ctx.restore();
    } else if (t.imp) {
      ctx.font = `${Math.round(s * 0.42)}px ${EMOJI}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(D.IMPROVEMENTS[t.imp].icon, x - s * 0.45, y + s * 0.42);
    }
  }

  function draw() {
    dirty = false;
    const st = S();
    if (!st) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0d0b08'; ctx.fillRect(0, 0, VW, VH);
    const s = sz(), w = hexW();
    const p = C.player();
    const exp = p.explored, vis = p.visible || [];
    const known = (i) => showcase || exp[i];
    const seen = (i) => showcase || vis[i];
    const r0 = Math.max(0, Math.floor((cam.y - s) / (1.5 * s)) - 1), r1 = Math.min(st.H - 1, Math.ceil((cam.y + VH) / (1.5 * s)) + 1);
    const c0 = Math.max(0, Math.floor(cam.x / w) - 1), c1 = Math.min(st.W - 1, Math.ceil((cam.x + VW) / w) + 1);
    const list = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * st.W + c; if (known(i)) list.push(i); }
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    // terrain
    list.forEach((i) => {
      const { x, y } = center(i);
      hexPath(x, y, s + 0.6);
      ctx.fillStyle = tileColors[i]; ctx.fill();
      const t = st.tiles[i];
      drawFeature(t, x, y, s, i);
      if (cam.z > 0.55) drawImprovement(t, x, y, s);
    });
    // grid lines
    if (cam.z > 0.6) {
      ctx.strokeStyle = '#00000022'; ctx.lineWidth = 1;
      list.forEach((i) => { const { x, y } = center(i); hexPath(x, y, s); ctx.stroke(); });
    }
    // resources
    if (cam.z > 0.6) {
      ctx.font = `${Math.round(s * 0.42)}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      list.forEach((i) => {
        const t = st.tiles[i];
        if (!t.res || t.cityHere != null) return;
        const { x, y } = center(i);
        ctx.fillStyle = '#00000055'; ctx.beginPath(); ctx.arc(x + s * 0.42, y + s * 0.4, s * 0.27, 0, 7); ctx.fill();
        ctx.fillStyle = '#000'; ctx.fillText(D.RESOURCES[t.res].icon, x + s * 0.42, y + s * 0.42);
      });
    }
    // camps
    ctx.font = `${Math.round(s * 0.7)}px ${EMOJI}`;
    list.forEach((i) => { if (st.tiles[i].camp) { const { x, y } = center(i); ctx.fillText('⛺', x, y - s * 0.05); } });
    // borders
    list.forEach((i) => {
      const t = st.tiles[i];
      if (t.owner < 0) return;
      const { x, y } = center(i);
      const col = C.civ(t.owner).color;
      ctx.fillStyle = col + '22'; hexPath(x, y, s); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, s * 0.1); ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const n = C.neighbor(i, k);
        if (n >= 0 && st.tiles[n].owner === t.owner) continue;
        const a = corner(x, y, s * 0.92, 30 - 60 * k), b = corner(x, y, s * 0.92, -30 - 60 * k);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    });
    // fog
    ctx.fillStyle = 'rgba(12,10,8,0.5)';
    list.forEach((i) => { if (!seen(i)) { const { x, y } = center(i); hexPath(x, y, s + 0.6); ctx.fill(); } });
    // selection overlays
    const u = selUnit();
    if (u && !showcase) {
      if (reach) {
        ctx.fillStyle = '#ffffff2a';
        reach.forEach((left, j) => { const { x, y } = center(j); hexPath(x, y, s * 0.94); ctx.fill(); });
      }
      ctx.strokeStyle = '#ff5a48'; ctx.lineWidth = 3;
      C.within(u.idx, (D.UNITS[u.type].range || 1)).forEach((j) => {
        if (j !== u.idx && vis[j] && C.canAttack(u, j)) { const { x, y } = center(j); hexPath(x, y, s * 0.86); ctx.stroke(); }
      });
      if (u.path && u.path.length) {
        ctx.strokeStyle = '#fff'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2.5;
        ctx.beginPath(); let a = center(u.idx); ctx.moveTo(a.x, a.y);
        u.path.forEach((j) => { a = center(j); ctx.lineTo(a.x, a.y); });
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (mode && mode.type === 'cityfire') {
      const city = C.cityById(mode.cityId);
      if (city) {
        ctx.strokeStyle = '#ff5a48'; ctx.lineWidth = 3;
        C.within(city.idx, 2).forEach((j) => { if (vis[j] && C.unitsAt(j).some((e) => C.atWar(city.owner, e.owner) && C.isMilitary(e))) { const { x, y } = center(j); hexPath(x, y, s * 0.86); ctx.stroke(); } });
      }
    }
    if (tileSel >= 0 && !u) { const { x, y } = center(tileSel); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; hexPath(x, y, s * 0.9); ctx.stroke(); }
    // cities
    list.forEach((i) => { const ct = C.cityAt(i); if (ct) drawCity(ct, s, false); });
    // units
    list.forEach((i) => {
      if (!seen(i)) return;
      const us = C.unitsAt(i);
      if (!us.length) return;
      const ships = us.filter((x) => C.isNaval(x));
      const mil = us.filter((x) => C.isMilitary(x) && !C.isNaval(x)), civs = us.filter((x) => !C.isMilitary(x));
      const { x, y } = center(i);
      const ofs = C.cityAt(i) ? s * 0.18 : 0;
      const crowd = mil.length + civs.length;
      ships.forEach((x2) => drawUnit(x2, x + (crowd ? s * 0.36 : 0), y + ofs + (crowd ? s * 0.2 : 0), s * (crowd ? 0.34 : 0.44)));
      civs.forEach((x2, k) => drawUnit(x2, x - (mil.length ? s * 0.38 : 0) - k * 3, y - s * 0.1 + ofs + (mil.length ? -s * 0.18 : 0), s * (mil.length ? 0.32 : 0.42)));
      mil.forEach((x2, k) => drawUnit(x2, x + (civs.length ? s * 0.12 : 0) + k * 4, y + ofs, s * 0.44));
    });
    list.forEach((i) => { const ct = C.cityAt(i); if (ct) drawCity(ct, s, true); });
    // floating numbers
    const now = performance.now();
    floats = floats.filter((f) => now - f.t < 1200);
    floats.forEach((f) => {
      const k = (now - f.t) / 1200;
      ctx.globalAlpha = 1 - k;
      ctx.font = `800 ${Math.round(s * 0.55)}px Cinzel, serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(f.text, f.x, f.y - k * s);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - k * s);
      ctx.globalAlpha = 1;
    });
    ctx.restore();
    if (floats.length) dirty = true;
    drawMini();
  }

  function drawUnit(u, x, y, r) {
    const c = C.civ(u.owner);
    const sel = u.id === selId;
    ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.9, r * 0.3, 0, 0, 7); ctx.fill();
    if (C.isNaval(u)) {
      ctx.fillStyle = '#1b2f45'; ctx.beginPath(); ctx.moveTo(x - r * 1.25, y + r * 0.35); ctx.lineTo(x + r * 1.25, y + r * 0.35); ctx.lineTo(x + r * 0.8, y + r * 1.05); ctx.lineTo(x - r * 0.8, y + r * 1.05); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.color; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff30'; ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.25, r * 0.7, Math.PI, Math.PI * 1.9); ctx.fill();
    ctx.lineWidth = sel ? 3.5 : 2; ctx.strokeStyle = sel ? '#fff' : '#1a120a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    if (u.owner === S().player && !sel && u.moves > 0 && !u.fort && !u.sleep && !u.build && !u.path && !u.auto && u.skipTurn !== S().turn) {
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.stroke();
    }
    ctx.font = `${Math.round(r * 1.05)}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(D.UNITS[u.type].icon, x, y + r * 0.06);
    if (u.hp < 100) {
      ctx.fillStyle = '#000a'; ctx.fillRect(x - r, y + r + 2, r * 2, 4);
      ctx.fillStyle = u.hp > 60 ? '#6fcf5a' : u.hp > 30 ? '#e8c14a' : '#e0553f'; ctx.fillRect(x - r, y + r + 2, r * 2 * u.hp / 100, 4);
    }
    if (u.fort && C.isMilitary(u)) { ctx.fillStyle = '#e8dcc0'; ctx.font = `700 ${Math.round(r * 0.6)}px sans-serif`; ctx.fillText('▣', x + r * 0.85, y - r * 0.75); }
    if (u.vet) { ctx.fillStyle = '#ffd34d'; ctx.font = `700 ${Math.round(r * 0.55)}px sans-serif`; ctx.fillText('★'.repeat(u.vet), x, y - r - 5); }
  }

  function drawCity(ct, s, banner) {
    const { x, y } = center(ct.idx);
    const c = C.civ(ct.owner);
    if (banner) return drawBanner(ct, s, x, y, c);
    // houses
    const houses = [[-0.32, 0.12], [0.05, -0.08], [0.3, 0.16], [-0.06, 0.3], [0.38, -0.12]].slice(0, Math.min(5, 2 + Math.floor(ct.pop / 3)));
    houses.forEach(([dx, dy], k) => {
      const hx = x + dx * s, hy = y + dy * s, hw = s * 0.26, hh = s * 0.2;
      ctx.fillStyle = k === 1 ? '#e9dcc2' : '#d8c7a6'; ctx.fillRect(hx - hw / 2, hy - hh / 2, hw, hh);
      ctx.fillStyle = shade(c.color, -0.15);
      ctx.beginPath(); ctx.moveTo(hx - hw * 0.62, hy - hh / 2); ctx.lineTo(hx, hy - hh * 1.25); ctx.lineTo(hx + hw * 0.62, hy - hh / 2); ctx.fill();
      ctx.fillStyle = '#4a3420'; ctx.fillRect(hx - hw * 0.1, hy, hw * 0.2, hh * 0.5);
    });
    if (ct.buildings.walls) { ctx.strokeStyle = '#8b8170'; ctx.lineWidth = Math.max(2, s * 0.08); hexPath(x, y, s * 0.7); ctx.stroke(); }
  }
  function drawBanner(ct, s, x, y, c) {
    const fs = Math.max(11, Math.round(s * 0.36));
    ctx.font = `700 ${fs}px "Alegreya Sans", sans-serif`;
    const label = `${ct.capital ? '★ ' : ''}${ct.name}`;
    const tw = ctx.measureText(label).width;
    const bw = tw + fs * (ct.owner === S().player && ct.build ? 3.2 : 2.2), bh = fs * 1.55, bx = x - bw / 2, by = y - s * 1.12;
    ctx.fillStyle = '#000a'; roundRect(bx + 2, by + 2, bw, bh, bh / 2); ctx.fill();
    ctx.fillStyle = c.color; roundRect(bx, by, bw, bh, bh / 2); ctx.fill();
    ctx.strokeStyle = '#1a120a'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#1a120a'; ctx.beginPath(); ctx.arc(bx + bh / 2, by + bh / 2, bh * 0.38, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(ct.pop), bx + bh / 2, by + bh / 2 + 1);
    ctx.fillStyle = isLight(c.color) ? '#1a120a' : '#fff';
    ctx.textAlign = 'left'; ctx.fillText(label, bx + bh + 2, by + bh / 2 + 1);
    const max = C.cityMaxHp(ct);
    if (ct.hp < max) {
      ctx.fillStyle = '#000a'; ctx.fillRect(bx + 4, by + bh + 2, bw - 8, 4);
      ctx.fillStyle = '#e0553f'; ctx.fillRect(bx + 4, by + bh + 2, (bw - 8) * ct.hp / max, 4);
    }
    if (ct.owner === S().player && ct.build && cam.z > 0.6) {
      const def = C.itemDef(ct.build);
      ctx.font = `${Math.round(fs * 0.9)}px ${EMOJI}`; ctx.textAlign = 'center';
      ctx.fillText(def.icon || '', bx + bw - fs * 0.6, by + bh / 2 + 1);
    }
  }
  function isLight(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 150; }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function drawMini() {
    if (mini.classList.contains('hidden') || getComputedStyle(mini).display === 'none') return;
    const st = S(), p = C.player();
    const k = Math.max(2, Math.floor(Math.min(200 / st.W, 130 / st.H)));
    const mw = st.W * k + k, mh = st.H * k;
    if (mini.width !== mw) { mini.width = mw; mini.height = mh; mini.style.width = mw + 'px'; mini.style.height = mh + 'px'; }
    mctx.fillStyle = '#000'; mctx.fillRect(0, 0, mw, mh);
    st.tiles.forEach((t, i) => {
      if (!showcase && !p.explored[i]) return;
      const c = i % st.W, r = Math.floor(i / st.W);
      mctx.fillStyle = t.owner >= 0 ? C.civ(t.owner).color : D.TERRAIN[t.t].color;
      mctx.fillRect(c * k + (r & 1) * k / 2, r * k, k, k);
    });
    st.cities.forEach((ct) => {
      if (!showcase && !p.explored[ct.idx]) return;
      const c = ct.idx % st.W, r = Math.floor(ct.idx / st.W);
      mctx.fillStyle = '#fff'; mctx.fillRect(c * k - 1, r * k - 1, k + 2, k + 2);
    });
    const s = sz(), w = hexW();
    mctx.strokeStyle = '#fff'; mctx.lineWidth = 1;
    mctx.strokeRect(cam.x / w * k, cam.y / (1.5 * s) * k, VW / w * k, VH / (1.5 * s) * k);
    mini.dataset.k = k;
  }

  function loop() {
    if (dirty) draw();
    requestAnimationFrame(loop);
  }

  // ---------- selection ----------
  function selUnit() { const st = S(); if (!st || selId == null) return null; const u = C.unitById(selId); return u && u.owner === st.player ? u : null; }
  function select(u, center) {
    selId = u ? u.id : null;
    tileSel = -1;
    mode = null;
    reach = u && u.moves > 0 ? C.reachable(u) : null;
    if (u && center) centerOnIfOff(u.idx);
    renderUnitBar();
    dirty = true;
  }
  function centerOnIfOff(i) {
    const p = center(i);
    const sx = p.x - cam.x, sy = p.y - cam.y;
    if (sx < 80 || sy < 110 || sx > VW - 80 || sy > VH - 180) centerOn(i);
  }
  function refreshSel() {
    const u = selUnit();
    if (!u) { selId = null; reach = null; } else reach = u.moves > 0 ? C.reachable(u) : null;
    renderUnitBar(); renderTop(); dirty = true;
  }
  function nextUnit() {
    const list = C.unitsNeedingOrders();
    if (!list.length) { select(null); return false; }
    const cur = selUnit();
    let k = cur ? list.indexOf(cur) : -1;
    const u = list[(k + 1) % list.length];
    select(u, true);
    return true;
  }

  // ---------- unit bar ----------
  function renderUnitBar() {
    const bar = $('#unitbar');
    const u = selUnit();
    if (!u || !playing) { bar.classList.add('hidden'); renderTileInfo(); return; }
    $('#tileinfo').classList.add('hidden');
    bar.classList.remove('hidden');
    const ut = D.UNITS[u.type];
    const acts = [];
    const btn = (id, label, opts) => acts.push(`<button data-act="${id}" class="${(opts && opts.go) ? 'go' : ''}" ${(opts && opts.off) ? 'disabled' : ''}>${esc(label)}</button>`);
    if (u.type === 'settler') btn('found', 'Found city', { go: true, off: !C.canFound(u.idx, u.owner) || u.moves <= 0 });
    if (u.type === 'worker') {
      C.improvementsFor(u.idx, u.owner).forEach((k) => btn('imp:' + k, `${D.IMPROVEMENTS[k].name} (${D.IMPROVEMENTS[k].turns}t)`, { go: true, off: u.moves <= 0 || (S().tiles[u.idx].owner !== u.owner) }));
      btn('auto', u.auto === 'work' ? 'Automated' : 'Automate', { off: u.auto === 'work' });
    }
    if (u.type === 'scout' || C.isNaval(u)) btn('explore', u.auto === 'explore' ? 'Exploring' : 'Explore', { off: u.auto === 'explore' });
    if (C.isMilitary(u)) btn('fort', u.fort ? 'Fortified' : 'Fortify', { off: u.fort });
    else btn('sleep', u.sleep ? 'Sleeping' : 'Sleep', { off: u.sleep });
    if (u.fort || u.sleep || u.auto || u.path) btn('wake', u.path ? 'Cancel move' : 'Wake');
    btn('skip', 'Skip');
    btn('disband', 'Disband');
    const meta = [];
    if (ut.str) meta.push(`Strength ${ut.str}${ut.rstr ? ` · Ranged ${ut.rstr} (range ${ut.range})` : ''}`);
    meta.push(`Moves ${fmt(u.moves)}/${ut.moves}`);
    meta.push(`<span class="hpbar"><span style="width:${u.hp}%"></span></span> ${u.hp} HP`);
    if (u.vet) meta.push(`Rank ${'★'.repeat(u.vet)}`);
    if (u.build) meta.push(`Building ${esc(D.IMPROVEMENTS[u.build.imp].name)}: ${u.build.left} turns left`);
    if (C.isWater(u.idx) && !C.isNaval(u)) meta.push('Embarked (weak at sea)');
    if (ut.coastOnly) meta.push('Coast only');
    bar.innerHTML = `<h2>${esc(ut.name)}</h2><div class="meta">${meta.map((m) => `<span>${m}</span>`).join('')}</div><div class="acts">${acts.join('')}</div>`;
  }
  function fmt(n) { return Math.round(n * 10) / 10; }
  $('#unitbar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    const u = selUnit();
    if (!b || !u) return;
    const a = b.dataset.act;
    if (a === 'found') {
      const city = C.foundCity(u);
      select(null);
      if (city) { centerOnIfOff(city.idx); openCity(city); }
    } else if (a.startsWith('imp:')) { C.startBuild(u, a.slice(4)); afterOrder(); }
    else if (a === 'auto') { C.setAuto(u, 'work'); afterOrder(); }
    else if (a === 'explore') { C.setAuto(u, 'explore'); afterOrder(); }
    else if (a === 'fort' || a === 'sleep') { C.fortify(u); afterOrder(); }
    else if (a === 'wake') { C.wake(u); u.auto = null; u.path = null; refreshSel(); }
    else if (a === 'skip') { C.skip(u); afterOrder(); }
    else if (a === 'disband') confirmBox(`Disband this ${D.UNITS[u.type].name}?`, 'Disband', () => { C.disband(u); select(null); renderTop(); });
  });
  function afterOrder() {
    refreshSel();
    const u = selUnit();
    if (!u || u.moves <= 0 || u.fort || u.sleep || u.build || u.auto || u.skipTurn === S().turn) {
      if (!nextUnit()) select(null);
    }
    renderTop();
  }

  // ---------- tile info ----------
  function renderTileInfo() {
    const box = $('#tileinfo');
    if (tileSel < 0 || selUnit() || !playing) { box.classList.add('hidden'); return; }
    const st = S(), t = st.tiles[tileSel];
    if (!C.player().explored[tileSel]) { box.classList.add('hidden'); return; }
    const y = C.baseYield(tileSel);
    const parts = [`<b>${esc(D.TERRAIN[t.t].name)}</b>`];
    if (t.res) parts.push(esc(D.RESOURCES[t.res].name));
    if (t.imp) parts.push(esc(D.IMPROVEMENTS[t.imp].name));
    if (t.camp) parts.push('Barbarian camp');
    let html = parts.join(' · ');
    html += `<div class="yields" style="margin:4px 0 0"><span><i class="ico food"></i>${y.food}</span><span><i class="ico prod"></i>${y.prod}</span><span><i class="ico gold"></i>${y.gold}</span>`;
    if (D.TERRAIN[t.t].def) html += `<span>+${D.TERRAIN[t.t].def * 100}% defense</span>`;
    if (D.TERRAIN[t.t].move > 1 && !D.TERRAIN[t.t].impassable) html += `<span>${D.TERRAIN[t.t].move} moves</span>`;
    if (D.TERRAIN[t.t].impassable) html += '<span>Impassable</span>';
    html += '</div>';
    if (t.owner >= 0) html += `<div><span class="sw" style="background:${C.civ(t.owner).color}"></span>${esc(C.civ(t.owner).name)}</div>`;
    const us = C.player().visible[tileSel] ? C.unitsAt(tileSel) : [];
    us.forEach((u) => { html += `<div>${esc(C.civ(u.owner).name)} ${esc(D.UNITS[u.type].name)} · ${u.hp} HP</div>`; });
    box.innerHTML = html;
    box.classList.remove('hidden');
  }

  // ---------- top bar & end turn ----------
  function renderTop() {
    const st = S();
    if (!st || !playing) return;
    const p = C.player();
    const e = C.empire(p.id);
    $('#st-gold b').textContent = Math.floor(p.gold);
    $('#st-gold small').textContent = `${e.gold >= 0 ? '+' : ''}${Math.round(e.gold)}`;
    const rn = $('#st-sci .rname'), bar = $('#st-sci .bar span');
    if (p.research) {
      const cost = C.techCost(p, p.research);
      const turns = Math.max(1, Math.ceil((cost - p.sci) / Math.max(0.1, e.sci)));
      rn.textContent = `${C.TECH[p.research].name} · ${turns} turn${turns > 1 ? 's' : ''} (+${Math.round(e.sci)})`;
      bar.style.width = Math.min(100, p.sci / cost * 100) + '%';
    } else {
      const any = D.TECHS.some((t) => C.techAvailable(p, t.id));
      rn.textContent = any ? `Choose research (+${Math.round(e.sci)})` : 'All technology known';
      bar.style.width = '0%';
    }
    $('#st-turn').textContent = `Turn ${st.turn} · ${yearOf(st.turn)}`;
    const eb = $('#b-end'), fb = $('#b-force');
    const needs = endTurnNeed();
    eb.textContent = needs.label;
    eb.classList.toggle('pulse', needs.kind === 'end');
    fb.classList.toggle('hidden', needs.kind === 'end' || needs.kind === 'over');
  }
  function endTurnNeed() {
    const st = S(), p = C.player();
    if (st.gameOver) return { kind: 'over', label: 'Game over' };
    if (!p.research && D.TECHS.some((t) => C.techAvailable(p, t.id))) return { kind: 'tech', label: 'Choose research' };
    const cities = C.citiesNeedingProduction();
    if (cities.length) return { kind: 'city', label: 'Choose production', city: cities[0] };
    const us = C.unitsNeedingOrders();
    if (us.length) return { kind: 'unit', label: `Unit needs orders (${us.length})` };
    return { kind: 'end', label: 'End turn' };
  }
  function yearOf(t) {
    let y = -4000;
    const steps = [[75, 40], [60, 25], [60, 15], [50, 8], [40, 4], [1e9, 2]];
    let left = t - 1;
    for (const [n, k] of steps) { const m = Math.min(left, n); y += m * k; left -= m; if (left <= 0) break; }
    return y < 0 ? `${-y} BC` : `${y} AD`;
  }
  $('#b-end').addEventListener('click', () => {
    const n = endTurnNeed();
    if (n.kind === 'over') return showGameOver();
    if (n.kind === 'tech') return openTech();
    if (n.kind === 'city') { centerOn(n.city.idx); return openCity(n.city); }
    if (n.kind === 'unit') return nextUnit();
    doEndTurn();
  });
  $('#b-force').addEventListener('click', () => doEndTurn());

  let pendingToasts = [];
  function doEndTurn() {
    if (busy || S().gameOver) return;
    busy = true;
    $('#b-end').textContent = 'Rivals are moving…';
    pendingToasts = [];
    setTimeout(() => {
      collecting = true;
      try { C.endTurn(); } catch (err) { console.error(err); }
      collecting = false;
      busy = false;
      store.set(C.serialize());
      flushToasts();
      select(null);
      renderTop();
      dirty = true;
      if (S().gameOver) { setTimeout(showGameOver, 300); return; }
      if (S().offers.length) showOffer();
      else nextUnit();
    }, 30);
  }

  // ---------- toasts ----------
  let collecting = false;
  C.on((ev, data) => {
    if (ev !== 'log' || !playing) return;
    if (collecting) pendingToasts.push(data); else toast(data.text, data.kind);
  });
  function flushToasts() {
    const imp = pendingToasts.filter((t) => t.kind !== 'info' || /complete|met|declared|founded|captured/i.test(t.text));
    const list = (imp.length ? imp : pendingToasts).slice(-4);
    list.forEach((t, k) => setTimeout(() => toast(t.text, t.kind), k * 160));
    pendingToasts = [];
  }
  function toast(text, kind) {
    const box = $('#toasts');
    const d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => d.remove(), 4200);
  }

  // ---------- map input ----------
  const ptrs = new Map();
  let drag = null, pinch = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      if (drag) drag.moved = true;
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(pinch.mx, pinch.my, pinch.z * d / pinch.d);
      return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 8) { drag.moved = true; cv.classList.add('dragging'); }
      if (drag.moved) { cam.x = drag.cx - dx; cam.y = drag.cy - dy; clampCam(); dirty = true; }
    }
  });
  function endPtr(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 0) {
      cv.classList.remove('dragging');
      if (drag && !drag.moved && e.type === 'pointerup') tap(e.clientX, e.clientY);
      drag = null;
    } else if (ptrs.size === 1) {
      const [a] = [...ptrs.values()];
      drag = { x: a.x, y: a.y, cx: cam.x, cy: cam.y, moved: true };
    }
  }
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, cam.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }, { passive: false });
  mini.addEventListener('click', (e) => {
    const k = +mini.dataset.k || 3;
    const r = mini.getBoundingClientRect();
    const c = Math.floor((e.clientX - r.left) / k), rr = Math.floor((e.clientY - r.top) / k);
    const st = S();
    if (c >= 0 && rr >= 0 && c < st.W && rr < st.H) centerOn(rr * st.W + c);
  });

  function tap(sx, sy) {
    if (!playing || busy) return;
    const i = pickTile(sx, sy);
    if (i < 0) return;
    const st = S(), p = C.player();
    const vis = p.visible;
    // city bombard targeting
    if (mode && mode.type === 'cityfire') {
      const city = C.cityById(mode.cityId);
      mode = null;
      if (city) {
        const r = C.cityRangedAttack(city, i);
        if (r.ok) showCombat(r); else toast('No target there.', 'bad');
      }
      refreshSel();
      return;
    }
    const u = selUnit();
    if (u) {
      if (i === u.idx) {
        const city = C.cityAt(i);
        const others = C.unitsAt(i).filter((x) => x.owner === p.id && x !== u);
        if (others.length) { select(others[0]); return; }
        if (city && city.owner === p.id) { openCity(city); return; }
        select(null); return;
      }
      // attack?
      const enemyHere = vis[i] && (C.unitsAt(i).some((x) => x.owner !== p.id) || (C.cityAt(i) && C.cityAt(i).owner !== p.id));
      if (enemyHere && C.isMilitary(u)) {
        const owner = C.targetOwner(i, u);
        if (owner != null && !C.atWar(p.id, owner)) {
          const oc = C.civ(owner);
          confirmBox(`Declare war on the ${oc.name}? ${oc.leader} will not forget it.`, 'Declare war', () => { C.declareWar(p.id, owner); renderTop(); tap(sx, sy); }, true);
          return;
        }
        if (C.canAttack(u, i)) { showPreview(u, i); return; }
        const ut = D.UNITS[u.type];
        if (u.moves > 0) {
          // walk toward it, then offer the attack if now in reach
          const path = C.findPath(u, i, { attack: true });
          if (path && path.length) {
            const range = ut.rstr ? ut.range : 1;
            const stop = path.findIndex((j) => C.dist(j, i) <= range);
            u.path = path.slice(0, stop >= 0 ? stop + 1 : path.length - 1);
            if (u.path.length && u.path[u.path.length - 1] === i) u.path.pop();
            u.fort = false; u.sleep = false; u.auto = null;
            C.followPath(u);
            C.computeVisibility(p.id);
            refreshSel();
            if (C.canAttack(u, i)) showPreview(u, i);
            return;
          }
        }
        toast('Out of reach this turn.', 'bad');
        return;
      }
      // own unit there: switch selection
      const mine = C.unitsAt(i).filter((x) => x.owner === p.id);
      if (mine.length && !reach?.has(i)) { select(mine[0]); return; }
      if (!vis[i] && !p.explored[i]) { toast('Unknown land.', 'bad'); return; }
      const path = C.findPath(u, i);
      if (!path) {
        if (mine.length) { select(mine[0]); return; }
        toast(C.isNaval(u) ? (D.UNITS[u.type].coastOnly && C.state.tiles[i].t === 'ocean' ? 'Galleys cannot enter deep ocean.' : 'Ships stay on water or in your cities.') : C.terr(i).impassable ? 'Mountains are impassable.' : C.isWater(i) && !C.hasTech(p, 'sailing') ? 'Learn Sailing to embark on water.' : 'No route there.', 'bad');
        return;
      }
      u.path = path; u.fort = false; u.sleep = false; u.auto = null; u.build = null;
      C.followPath(u);
      C.computeVisibility(p.id);
      refreshSel();
      if (u.moves <= 0 && !u.path) afterOrder();
      return;
    }
    // nothing selected
    const mine = vis[i] ? C.unitsAt(i).filter((x) => x.owner === p.id) : [];
    const city = C.cityAt(i);
    if (mine.length) {
      const ready = mine.find((x) => x.moves > 0 && C.isMilitary(x)) || mine.find((x) => x.moves > 0) || mine[0];
      if (city && city.owner === p.id && tileSel === i) { openCity(city); return; }
      select(ready);
      return;
    }
    if (city && city.owner === p.id) { openCity(city); return; }
    if (city && p.explored[i]) { openForeignCity(city); return; }
    tileSel = tileSel === i ? -1 : i;
    renderTileInfo();
    dirty = true;
  }

  document.addEventListener('keydown', (e) => {
    if (!playing) return;
    if (!$('#modal').classList.contains('hidden')) { if (e.key === 'Escape') closeModal(); return; }
    const u = selUnit();
    const k = e.key.toLowerCase();
    if (k === 'enter') { $('#b-end').click(); e.preventDefault(); }
    else if (k === 'escape') { select(null); mode = null; }
    else if (k === 'n' || k === 'tab') { nextUnit(); e.preventDefault(); }
    else if (k === 't') openTech();
    else if (u && k === 'f') $('#unitbar [data-act=fort], #unitbar [data-act=sleep]')?.click();
    else if (u && k === ' ') { $('#unitbar [data-act=skip]').click(); e.preventDefault(); }
    else if (u && k === 'b') $('#unitbar [data-act=found]')?.click();
    else if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) {
      cam.x += k === 'arrowleft' ? -80 : k === 'arrowright' ? 80 : 0;
      cam.y += k === 'arrowup' ? -80 : k === 'arrowdown' ? 80 : 0;
      clampCam(); dirty = true;
    } else if (k === '+' || k === '=') zoomAt(VW / 2, VH / 2, cam.z * 1.15);
    else if (k === '-') zoomAt(VW / 2, VH / 2, cam.z / 1.15);
  });

  // ---------- modal ----------
  function openModal(html, wide) {
    const sh = $('#sheet');
    sh.className = 'sheet' + (wide ? ' wide' : '');
    sh.innerHTML = `<button class="x" data-close aria-label="Close">×</button>` + html;
    $('#modal').classList.remove('hidden');
    sh.scrollTop = 0;
  }
  function closeModal() { $('#modal').classList.add('hidden'); $('#sheet').innerHTML = ''; renderTop(); refreshSel(); }
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal();
  });
  function confirmBox(text, okLabel, onOk, danger) {
    openModal(`<h2>Are you sure?</h2><p>${esc(text)}</p><div class="row"><button class="btn ${danger ? 'red' : 'gold'}" id="cb-ok">${esc(okLabel)}</button><button class="btn" data-close>Cancel</button></div>`);
    $('#cb-ok').onclick = () => { closeModal(); onOk(); };
  }

  // ---------- combat ----------
  function showPreview(u, i) {
    const pv = C.attackPreview(u, i);
    if (!pv) return;
    const ut = D.UNITS[u.type];
    let defName, defHp, defMax;
    if (pv.kind === 'city') { defName = pv.city.name; defHp = pv.city.hp; defMax = pv.defMax; }
    else if (pv.kind === 'capture') { defName = D.UNITS[pv.def.type].name; defHp = 100; defMax = 100; }
    else { defName = `${C.civ(pv.def.owner).name} ${D.UNITS[pv.def.type].name}`; defHp = pv.def.hp; defMax = 100; }
    if (pv.kind === 'capture') {
      openModal(`<h2>Capture ${esc(defName)}</h2><p>The unit is undefended. Your ${esc(ut.name)} can take it.</p><div class="row"><button class="btn gold" id="att-go">Capture</button><button class="btn" data-close>Cancel</button></div>`);
    } else {
      const dDef = Math.round(pv.toDef), dAtt = Math.round(pv.toAtt);
      const defAfter = Math.max(0, defHp - dDef), attAfter = Math.max(0, u.hp - dAtt);
      let verdict = 'Even fight';
      if (defAfter <= 0 && pv.kind === 'unit') verdict = 'Likely victory';
      else if (pv.capture) verdict = 'City will fall';
      else if (attAfter <= 0) verdict = 'Likely death';
      else if (dDef > dAtt * 1.5) verdict = 'Favourable';
      else if (dAtt > dDef * 1.5) verdict = 'Costly';
      if (pv.ranged) verdict = defAfter <= 0 && pv.kind === 'unit' ? 'Target destroyed' : 'Ranged strike, no damage back';
      openModal(`<h2>${pv.ranged ? 'Ranged attack' : 'Attack'}</h2>
        <div class="odds">
          <div class="side"><div class="sub">Your ${esc(ut.name)}</div><div class="big">${pv.A.toFixed(1)}</div><div>strength</div><div class="sub">HP ${u.hp} → ${attAfter}</div></div>
          <div class="vs">vs</div>
          <div class="side"><div class="sub">${esc(defName)}</div><div class="big">${pv.D.toFixed(1)}</div><div>strength</div><div class="sub">HP ${defHp} → ${defAfter} of ${defMax}</div></div>
        </div>
        <div class="verdict">${esc(verdict)}</div>
        <p class="sub">Damage varies by up to 20% either way. Hills, forest, fortifying and cities help defenders; siege weapons hit cities twice as hard.</p>
        <div class="row"><button class="btn red" id="att-go">Attack</button><button class="btn" data-close>Cancel</button></div>`);
    }
    $('#att-go').onclick = () => {
      closeModal();
      const r = C.attack(u, i);
      if (r.needWar != null) return;
      if (r.ok) showCombat(r);
      C.computeVisibility(S().player);
      refreshSel();
      if (r.capturedCity) { const ct = C.cityAt(i); if (ct) setTimeout(() => openCity(ct), 500); }
      if (C.state.gameOver) setTimeout(showGameOver, 600);
      else if (!selUnit() || selUnit().moves <= 0) setTimeout(() => { if ($('#modal').classList.contains('hidden')) nextUnit(); }, 700);
    };
  }
  function showCombat(r) {
    const now = performance.now();
    if (r.toDef != null) { const p = center(r.to); floats.push({ x: p.x, y: p.y - sz() * 0.3, text: `-${r.toDef}`, color: '#ff6a55', t: now }); }
    if (r.toAtt) { const p = center(r.from); floats.push({ x: p.x, y: p.y - sz() * 0.3, text: `-${r.toAtt}`, color: '#ffb347', t: now }); }
    if (r.defenderDied) { const p = center(r.to); floats.push({ x: p.x, y: p.y + sz() * 0.3, text: '✖', color: '#fff', t: now }); }
    dirty = true;
  }

  // ---------- city panel ----------
  function turnsFor(city, item, y) {
    const left = C.itemCost(item) - (city.build && city.build.kind === item.kind && city.build.id === item.id ? city.prod : 0);
    return Math.max(1, Math.ceil(left / Math.max(0.1, y.prod)));
  }
  function openCity(city) {
    if (!city || city.owner !== S().player) return;
    select(null);
    const y = C.cityYields(city);
    const p = C.player();
    const need = C.growthNeeded(city.pop);
    const grow = y.surplus > 0 ? Math.ceil((need - city.food) / y.surplus) : null;
    const opts = C.buildOptions(city);
    const cur = city.build;
    const optRow = (o) => {
      const d = C.itemDef(o);
      const on = cur && cur.kind === o.kind && cur.id === o.id;
      let ds = d.desc || '';
      if (o.kind === 'unit' && d.str) ds = `Strength ${d.str}${d.rstr ? `, ranged ${d.rstr}` : ''}, ${d.moves} moves${d.desc ? '. ' + d.desc : ''}`;
      if (o.kind === 'bld' && d.upkeep) ds += ` · upkeep ${d.upkeep} gold`;
      return `<button class="opt ${on ? 'cur' : ''}" data-build="${o.kind}:${o.id}"><span class="em">${d.icon || ''}</span><span class="nm">${esc(d.name)}</span><span class="tn">${turnsFor(city, o, y)} turns</span><span class="ds">${esc(ds)} · ${C.itemCost(o)} production</span></button>`;
    };
    const group = (kind, title) => { const l = opts.filter((o) => o.kind === kind); return l.length ? `<h3>${title}</h3>${l.map(optRow).join('')}` : ''; };
    const curDef = cur ? C.itemDef(cur) : null;
    const cost = cur ? C.itemCost(cur) : 0;
    const buyC = C.buyCost(city);
    const blds = Object.keys(city.buildings).map((k) => D.BUILDINGS[k] || D.WONDERS[k]).filter(Boolean);
    const threats = C.within(city.idx, 2).some((j) => p.visible[j] && C.unitsAt(j).some((e) => C.atWar(p.id, e.owner) && C.isMilitary(e)));
    const cultNeed = C.cultureNeeded(city);
    openModal(`
      <h2>${city.capital ? '★ ' : ''}${esc(city.name)}</h2>
      <div class="sub">Population ${city.pop} · Strength ${C.cityStrength(city).toFixed(1)} · HP ${city.hp}/${C.cityMaxHp(city)}${city.unrest ? ` · In unrest for ${city.unrest} more turns (half output)` : ''}</div>
      <div class="yields">
        <span><i class="ico food"></i>${fmt(y.food)} food (${y.surplus >= 0 ? '+' : ''}${fmt(y.surplus)})</span>
        <span><i class="ico prod"></i>${fmt(y.prod)} production</span>
        <span><i class="ico gold"></i>${fmt(y.gold)} gold</span>
        <span><i class="ico sci"></i>${fmt(y.sci)} science</span>
        <span><i class="ico cult"></i>${fmt(y.culture)} culture</span>
      </div>
      <div class="cols">
        <div><div class="sub">Growth: ${Math.floor(city.food)}/${need} food${grow ? ` · grows in ${grow} turns` : y.surplus < 0 ? ' · starving!' : ' · not growing'}</div><div class="meter"><span style="width:${Math.min(100, city.food / need * 100)}%;background:var(--food)"></span></div></div>
        <div><div class="sub">Borders: ${Math.floor(city.culture)}/${cultNeed} culture</div><div class="meter"><span style="width:${Math.min(100, city.culture / cultNeed * 100)}%;background:var(--cult)"></span></div></div>
      </div>
      <div class="row"><span class="sub">Citizens focus on</span><span class="seg" id="focus">${['balanced', 'food', 'prod', 'gold'].map((f) => `<button data-focus="${f}" class="${(city.focus || 'balanced') === f ? 'on' : ''}">${{ balanced: 'Balance', food: 'Food', prod: 'Production', gold: 'Gold' }[f]}</button>`).join('')}</span></div>
      <h3>Producing</h3>
      ${cur ? `<div><b>${curDef.icon || ''} ${esc(curDef.name)}</b> · ${Math.floor(city.prod)}/${cost} · ${turnsFor(city, cur, y)} turns</div><div class="meter"><span style="width:${Math.min(100, city.prod / cost * 100)}%;background:var(--prod)"></span></div>` : '<div class="sub">Nothing. Pick something below.</div>'}
      <div class="row">
        ${cur && buyC ? `<button class="btn gold" id="buy" ${p.gold < buyC ? 'disabled' : ''}>Buy for ${buyC} gold</button>` : ''}
        ${cur && cur.kind === 'unit' ? `<button class="btn" id="repeat">${city.repeat ? 'Repeat: on' : 'Repeat: off'}</button>` : ''}
        ${threats && !city.fired ? '<button class="btn red" id="bombard">Bombard enemy</button>' : ''}
      </div>
      <div class="cols"><div>${group('unit', 'Units')}</div><div>${group('bld', 'Buildings')}${group('wonder', 'Wonders')}${group('proj', 'Projects')}</div></div>
      <h3>Buildings</h3>
      <div class="chips">${blds.length ? blds.map((b) => `<span class="chip">${b.icon || ''} ${esc(b.name)}</span>`).join('') : '<span class="sub">None yet</span>'}</div>
    `, true);
    const sh = $('#sheet');
    sh.querySelectorAll('[data-build]').forEach((b) => b.onclick = () => {
      const [kind, id] = b.dataset.build.split(':');
      C.setProduction(city, { kind, id });
      const sc = sh.scrollTop;
      openCity(city);
      $('#sheet').scrollTop = sc;
      renderTop();
    });
    sh.querySelectorAll('[data-focus]').forEach((b) => b.onclick = () => { city.focus = b.dataset.focus; C.assignWorkers(city); openCity(city); });
    if ($('#buy')) $('#buy').onclick = () => { if (C.buy(city)) { toast(`Bought ${curDef.name}. It arrives next turn.`, 'good'); openCity(city); renderTop(); } };
    if ($('#repeat')) $('#repeat').onclick = () => { city.repeat = !city.repeat; openCity(city); };
    if ($('#bombard')) $('#bombard').onclick = () => { closeModal(); mode = { type: 'cityfire', cityId: city.id }; toast('Tap an enemy unit within 2 tiles of the city.', 'info'); dirty = true; };
  }
  function openForeignCity(city) {
    const c = C.civ(city.owner);
    openModal(`<h2>${esc(city.name)}</h2><p><span class="sw" style="background:${c.color}"></span>${esc(c.name)}${city.capital ? ' · capital' : ''}</p>
      <p>Population ${city.pop} · Strength ${C.cityStrength(city).toFixed(1)} · HP ${city.hp}/${C.cityMaxHp(city)}</p>
      <p class="sub">${C.atWar(S().player, city.owner) ? 'You are at war. Wear the walls down with ranged and siege units, then take it with a melee unit.' : 'You are at peace with them.'}</p>`);
  }

  // ---------- tech tree ----------
  function openTech() {
    const p = C.player();
    const e = C.empire(p.id);
    const cols = {};
    D.TECHS.forEach((t) => { (cols[t.col] = cols[t.col] || []).push(t); });
    const unl = (id) => C.unlocksOf(id).map((o) => o.kind === 'note' ? o.text : (o.kind === 'imp' ? D.IMPROVEMENTS[o.id] : C.itemDef(o)).name).join(', ');
    const html = Object.keys(cols).map((k) => `<div class="tcol"><h4>${esc(D.ERAS[k])}</h4>${cols[k].map((t) => {
      const known = !!p.techs[t.id];
      const avail = C.techAvailable(p, t.id);
      const cls = known ? 'known' : p.research === t.id ? 'cur' : avail ? 'avail' : 'locked';
      const cost = C.techCost(p, t.id);
      const turns = Math.max(1, Math.ceil((cost - p.sci) / Math.max(0.1, e.sci)));
      return `<button class="tech ${cls} ${p.goal === t.id ? 'goal' : ''}" data-tech="${t.id}" ${known ? 'disabled' : ''}><div class="tnm"><span>${esc(t.name)}</span><span>${known ? '✓' : turns + 't'}</span></div><div class="tun">${esc(unl(t.id) || '—')}</div></button>`;
    }).join('')}</div>`).join('');
    const cur = p.research ? `Researching <b>${esc(C.TECH[p.research].name)}</b> (${Math.floor(p.sci)}/${C.techCost(p, p.research)})${p.goal ? ` toward <b>${esc(C.TECH[p.goal].name)}</b>` : ''}` : `Pick a technology. You have ${Math.floor(p.sci)} science banked.`;
    openModal(`<h2>Technology</h2><p class="sub">${cur} · +${Math.round(e.sci)} science a turn. Pick a locked technology to research everything it needs.</p><div class="tree">${html}</div>`, true);
    $('#sheet').querySelectorAll('[data-tech]').forEach((b) => b.onclick = () => { C.setResearch(p, b.dataset.tech); closeModal(); });
    const curEl = $('#sheet .tech.cur') || $('#sheet .tech.avail');
    if (curEl) curEl.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  $('#st-sci').addEventListener('click', openTech);
  $('#b-tech').addEventListener('click', openTech);

  // ---------- rivals ----------
  function openDiplo() {
    const st = S(), p = C.player();
    const myP = C.power(p.id);
    const rows = st.civs.filter((c) => !c.isBarb && c.id !== p.id).map((c) => {
      if (!p.met[c.id]) return `<tr><td><span class="sw" style="background:#777"></span>Unknown civilization</td><td colspan="4" class="sub">Not yet met</td></tr>`;
      if (!c.alive) return `<tr><td><span class="sw" style="background:${c.color}"></span>${esc(c.name)}</td><td colspan="4" class="sub">Destroyed</td></tr>`;
      const war = C.atWar(p.id, c.id);
      const r = C.power(c.id) / Math.max(1, myP);
      const rel = r > 1.4 ? 'Much stronger' : r > 1.1 ? 'Stronger' : r < 0.7 ? 'Much weaker' : r < 0.9 ? 'Weaker' : 'Similar';
      const cooldown = !war && st.turn - (p.peaceTurn[c.id] || -99) < 10;
      return `<tr><td><span class="sw" style="background:${c.color}"></span><b>${esc(c.name)}</b><div class="sub">${esc(c.leader)} · ${C.citiesOf(c.id).length} cities · ${esc(C.era(c))} era</div></td>
        <td class="${war ? 'war' : 'peace'}">${war ? 'War' : 'Peace'}</td><td>${rel} army</td><td class="n">${C.score(c.id)}</td>
        <td>${war ? `<button class="btn gold" data-peace="${c.id}">Propose peace</button>` : `<button class="btn red" data-war="${c.id}" ${cooldown ? 'disabled title="Treaty too recent"' : ''}>Declare war</button>`}</td></tr>`;
    }).join('');
    const caps = st.cities.filter((c) => c.origCapital);
    const held = caps.filter((c) => c.owner === p.id).length;
    openModal(`<h2>Rivals</h2>
      <p class="sub">Your score ${C.score(p.id)} · ${esc(C.era(p))} era · ${C.citiesOf(p.id).length} cities</p>
      <table class="t"><thead><tr><th>Civilization</th><th>Status</th><th>Army</th><th class="n">Score</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Roads to victory</h3>
      <p><b>Domination:</b> you hold ${held} of ${st.civs.length - 1} original capitals.</p>
      <p><b>Science:</b> research Space Flight and build the Starship (${D.PROJECTS.starship.cost} production).${st.starship ? ' A starship has launched!' : ''}</p>
      <p><b>Score:</b> highest score when turn ${st.maxTurns} ends. ${Math.max(0, st.maxTurns - st.turn + 1)} turns left.</p>`, true);
    const sh = $('#sheet');
    sh.querySelectorAll('[data-war]').forEach((b) => b.onclick = () => {
      const id = +b.dataset.war;
      confirmBox(`Declare war on the ${C.civ(id).name}?`, 'Declare war', () => { C.declareWar(p.id, id); openDiplo(); }, true);
    });
    sh.querySelectorAll('[data-peace]').forEach((b) => b.onclick = () => {
      const id = +b.dataset.peace;
      const r = C.proposePeace(id);
      if (r.ok) { toast(`The ${C.civ(id).name} accept peace.`, 'good'); openDiplo(); }
      else toast(`${C.civ(id).leader}: "${r.why}"`, 'bad');
      dirty = true;
    });
  }
  $('#b-diplo').addEventListener('click', openDiplo);

  function showOffer() {
    const o = S().offers[0];
    if (!o) return;
    const c = C.civ(o.from);
    openModal(`<h2>Envoy from the ${esc(c.name)}</h2><p>${esc(c.leader)} proposes an end to the war between our peoples.</p>
      <div class="row"><button class="btn gold" id="of-yes">Accept peace</button><button class="btn red" id="of-no">Fight on</button></div>`);
    $('#of-yes').onclick = () => { C.answerOffer(0, true); closeModal(); if (S().offers.length) showOffer(); dirty = true; };
    $('#of-no').onclick = () => { C.answerOffer(0, false); closeModal(); if (S().offers.length) showOffer(); };
  }

  // ---------- log / menu / help ----------
  $('#b-log').addEventListener('click', () => {
    const log = S().log.slice(-80);
    openModal(`<h2>Chronicle</h2><div class="loglist">${log.map((l) => `<div class="${l.kind}"><span class="sub">T${l.turn}</span> ${esc(l.text)}</div>`).join('')}</div>`);
  });
  $('#b-menu').addEventListener('click', () => {
    openModal(`<h2>Menu</h2>
      <div class="row"><button class="btn gold" id="m-save">Save game</button><button class="btn" id="m-help">How to play</button><button class="btn red" id="m-new">New game</button></div>
      <p class="sub">The game also saves itself at the end of every turn, in this browser only.</p>`);
    $('#m-save').onclick = () => { toast(store.set(C.serialize()) ? 'Game saved.' : 'Could not save in this browser.', 'info'); closeModal(); };
    $('#m-help').onclick = openHelp;
    $('#m-new').onclick = () => confirmBox('Abandon this game and start a new one? The current save will be replaced when the new game starts.', 'New game', () => { playing = false; showStart(); }, true);
  });
  function openHelp() {
    openModal(`<h2>How to play</h2><ul class="help">
      <li><b>Found a city</b> with your Settler: select it and press <i>Found city</i>. Cities need 3 tiles between them.</li>
      <li><b>Move</b> by selecting a unit, then tapping where to go. Drag to pan, pinch or scroll to zoom.</li>
      <li><b>Cities</b> grow with food, build with production, and push borders out with culture. Tap a city to choose what it builds or buy it with gold.</li>
      <li><b>Workers</b> build farms (+1 food), mines on hills (+2 production), lumber mills in forests and quarries on stone, iron, gold and gems. Press <i>Automate</i> to let them decide.</li>
      <li><b>Research</b> unlocks units, buildings and wonders. Tap the research bar. Picking a far technology queues everything it needs.</li>
      <li><b>Combat:</b> select a military unit and tap an enemy to see the odds. Archers, catapults and later guns attack from range without taking damage. Hills, forests, fortifying and cities help defenders. Spearmen beat mounted units; siege weapons wreck walls.</li>
      <li><b>Conquest:</b> knock a city's HP to 0, then move a melee unit in. Your cities can bombard nearby enemies once a turn.</li>
      <li><b>Sailing</b> lets land units embark on water, but they are very weak at sea, and unlocks the <b>Galley</b>, a coastal warship. <b>Frigates</b> (Navigation) fire broadsides from 2 tiles; <b>Ironclads</b>, <b>Destroyers</b> and <b>Battleships</b> follow. Ships are built in coastal cities, move only on water and into your own cities, can shell cities, and sink embarked troops easily. A Harbor makes new ships veterans.</li>
      <li><b>Barbarian camps</b> spawn raiders. Clearing one pays 30 gold.</li>
      <li><b>Gold:</b> buildings cost upkeep and big armies cost gold. Run out and units are disbanded.</li>
      <li><b>Victory:</b> hold every original capital, launch the Starship first, or lead in score at turn 330.</li>
      <li><b>Keys:</b> Enter ends the turn or jumps to what needs attention · N next unit · F fortify · Space skip · B found city · T technology · arrows pan · +/- zoom.</li>
    </ul>`);
  }

  function showGameOver() {
    const g = S().gameOver;
    if (!g) return;
    const st = S();
    const rows = st.civs.filter((c) => !c.isBarb).map((c) => ({ c, s: C.score(c.id) })).sort((a, b) => b.s - a.s)
      .map(({ c, s }) => `<tr><td><span class="sw" style="background:${c.color}"></span>${esc(c.name)}${c.id === st.player ? ' (you)' : ''}</td><td class="n">${C.citiesOf(c.id).length}</td><td class="n">${Object.keys(c.techs).length}</td><td class="n">${s}</td></tr>`).join('');
    openModal(`<h2>${g.win ? 'Victory' : 'Defeat'}</h2><p style="font-size:18px">${esc(g.text)}</p><p class="sub">Turn ${st.turn} · ${yearOf(st.turn)}</p>
      <table class="t"><thead><tr><th>Civilization</th><th class="n">Cities</th><th class="n">Techs</th><th class="n">Score</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row"><button class="btn gold" id="go-new">New game</button><button class="btn" id="go-map" data-close>Look at the world</button></div>`);
    $('#go-new').onclick = () => { store.del(); closeModal(); playing = false; showStart(); };
    $('#go-map').onclick = () => { showcase = true; dirty = true; };
  }

  // ---------- start screen ----------
  let pickedCiv = 0;
  function showStart() {
    playing = false;
    ['#top', '#unitbar', '#tileinfo', '#mini', '#turnbox'].forEach((s) => $(s).classList.add('hidden'));
    $('#modal').classList.add('hidden');
    $('#start').classList.remove('hidden');
    // a world to look at behind the card
    C.newGame({ seed: Math.floor(Math.random() * 1e9), size: 'small', ais: 3 });
    showcase = true;
    buildColors();
    cam.z = Math.min(VW / (Math.sqrt(3) * BASE * (S().W + 1)), VH / (1.5 * BASE * S().H)) * 1.25;
    cam.z = Math.max(0.45, Math.min(1.2, cam.z));
    centerOn(Math.floor(S().H / 2) * S().W + Math.floor(S().W / 2));
    $('#civpick').innerHTML = D.CIVS.map((c, k) => `<button data-civ="${k}" class="${k === pickedCiv ? 'on' : ''}" style="--c:${c.color}"><b>${esc(c.name)}</b><small>${esc(c.leader)}</small></button>`).join('');
    const saved = store.get();
    let info = null;
    if (saved) { try { const j = JSON.parse(saved); if (!j.gameOver) info = { turn: j.turn, name: j.civs[j.player].name }; } catch (e) { info = null; } }
    $('#continue-wrap').innerHTML = info ? `<div class="cont"><div><b>Saved game</b><div class="sub">${esc(info.name)}, turn ${info.turn}</div></div><button class="primary" id="b-cont" style="margin-left:auto">Continue</button></div>` : '';
    if ($('#b-cont')) $('#b-cont').onclick = () => { try { C.load(saved); begin(); } catch (e) { toast('That save could not be loaded.', 'bad'); } };
  }
  $('#civpick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-civ]');
    if (!b) return;
    pickedCiv = +b.dataset.civ;
    $('#civpick').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#b-start').addEventListener('click', () => {
    C.newGame({ civ: pickedCiv, size: $('#o-size').value, ais: +$('#o-ais').value, difficulty: $('#o-diff').value });
    store.set(C.serialize());
    begin();
  });
  function begin() {
    showcase = false;
    playing = true;
    buildColors();
    $('#start').classList.add('hidden');
    ['#top', '#mini', '#turnbox'].forEach((s) => $(s).classList.remove('hidden'));
    cam.z = VW < 700 ? 0.95 : 1.1;
    const p = C.player();
    const first = C.unitsOf(p.id).find((u) => u.type === 'settler') || C.unitsOf(p.id)[0];
    const city = C.citiesOf(p.id)[0];
    centerOn(city ? city.idx : first ? first.idx : 0);
    renderTop();
    if (first && first.type === 'settler' && !city) { select(first, true); toast('Select your Settler and press Found city, or move it to a better spot first.', 'info'); }
    else nextUnit();
    if (S().gameOver) setTimeout(showGameOver, 300);
    else if (S().offers.length) showOffer();
  }

  // ---------- phone hooks ----------
  // Android back button: close a sheet, then drop the selection, otherwise let the app close.
  window.hexlandsBack = () => {
    if (!$('#modal').classList.contains('hidden')) { closeModal(); return true; }
    if (playing && (selUnit() || mode || tileSel >= 0)) { mode = null; tileSel = -1; select(null); renderTileInfo(); return true; }
    return false;
  };
  function buzz(pattern) {
    try {
      if (window.HexlandsNative) window.HexlandsNative.vibrate(JSON.stringify(pattern));
      else if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) { /* no vibration here */ }
  }
  C.on((ev, d) => {
    if (!playing) return;
    if (ev === 'war' && d.b === S().player) buzz([200, 80, 200]);
    if (ev === 'cityCaptured' && (d.owner === S().player || d.origOwner === S().player)) buzz([120, 60, 260]);
  });

  // ---------- boot ----------
  window.addEventListener('resize', resize);
  resize();
  showStart();
  requestAnimationFrame(loop);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = true; });
  // gentle drift on the start screen
  setInterval(() => { if (!playing && showcase && !$('#start').classList.contains('hidden')) { cam.x += 0.4; if (cam.x > worldSize().w - VW + 100) cam.x = -100; dirty = true; } }, 33);
})();
