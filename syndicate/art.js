// Nightshift Syndicate: drawn art. Every picture is an SVG string built from code, so there are no image files.
(function (root) {
  'use strict';

  let uidN = 0;
  const uid = (p) => `${p}${++uidN}`;

  // Small seeded RNG so a city or car always looks the same.
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let s = typeof seed === 'string' ? hash(seed) : seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
  }

  const PAINTS = ['#c8323c', '#2f6fd6', '#e8e4da', '#1d1f26', '#f2b134', '#3a9a5b', '#8a3fc4', '#7d8794', '#e2622d', '#1f8a9a', '#b8a27a', '#d94f8a'];
  const MODEL_PAINT = { vento: '#f2b134', marlowe: '#c8323c', phantom: '#1d1f26', regent: '#e8e4da', kite: '#2f6fd6', zip: '#3a9a5b' };

  // ---------- cars ----------
  // Side profiles, front facing right. viewBox 0 0 200 92, ground at y=82.
  const PROFILES = {
    hatch: { body: 'M22,68 L22,36 Q22,24 34,23 L112,23 Q121,23 128,30 L144,42 L166,45 Q178,47 178,57 L178,68 Z',
      win: ['M31,28 L31,41 L78,41 L78,28 Z', 'M84,28 L84,41 L137,41 L123,29 Q119,28 114,28 Z'], wheels: [52, 150], r: 13, head: [174, 50], tail: [24, 40], belt: 46, door: [81] },
    sedan: { body: 'M12,68 L12,54 Q14,47 28,45 L62,42 L80,28 Q85,25 93,25 L128,25 Q137,25 143,30 L157,42 L180,45 Q190,47 190,57 L190,68 Z',
      win: ['M85,30 L68,41 L106,41 L106,30 Z', 'M110,30 L110,41 L151,41 L139,30 Z'], wheels: [48, 158], r: 13, head: [186, 50], tail: [14, 50], belt: 46, door: [108] },
    luxury: { body: 'M10,68 L10,53 Q12,46 26,44 L60,42 L78,27 Q83,24 92,24 L132,24 Q141,24 147,30 L160,42 L182,44 Q192,46 192,57 L192,68 Z',
      win: ['M84,29 L66,41 L110,41 L110,29 Z', 'M114,29 L114,41 L154,41 L142,29 Z'], wheels: [46, 160], r: 14, head: [188, 50], tail: [12, 49], belt: 46, door: [112], chrome: true },
    limo: { body: 'M6,68 L6,53 Q8,46 20,44 L44,42 L58,28 Q62,25 69,25 L142,25 Q148,25 152,30 L165,42 L184,45 Q195,47 195,57 L195,68 Z',
      win: ['M64,30 L52,41 L92,41 L92,30 Z', 'M96,30 L96,41 L126,41 L126,30 Z', 'M130,30 L130,41 L159,41 L149,30 Z'], wheels: [34, 168], r: 13, head: [191, 50], tail: [8, 49], belt: 46, door: [94, 128], chrome: true },
    coupe: { body: 'M14,66 L14,53 Q16,46 30,44 L66,40 L88,27 Q94,24 104,24 L128,24 Q136,24 142,29 L160,40 L182,44 Q191,46 191,55 L191,66 Z',
      win: ['M93,30 L74,40 L120,40 L120,30 Z', 'M124,30 L124,40 L154,40 L139,30 Z'], wheels: [48, 158], r: 13, head: [187, 49], tail: [16, 49], belt: 45, door: [122] },
    sports: { body: 'M12,66 L12,53 Q14,47 28,45 L58,43 L84,31 Q90,29 100,29 L122,29 Q130,29 136,33 L150,42 L184,47 Q193,49 193,57 L193,66 Z',
      win: ['M89,34 L71,42 L133,42 L125,34 Z'], wheels: [46, 160], r: 14, head: [189, 51], tail: [14, 49], belt: 47, door: [112], spoiler: true },
    super: { body: 'M10,66 L12,49 L28,45 L70,37 L97,25 Q103,23 113,23 L127,23 L148,35 L186,46 Q195,50 195,58 L195,66 Z',
      win: ['M101,28 L81,37 L141,37 L127,28 Z'], wheels: [46, 160], r: 14, head: [190, 52], tail: [12, 50], belt: 44, door: [], intake: true },
    suv: { body: 'M14,68 L14,22 Q14,15 22,15 L136,15 Q144,15 150,21 L164,35 L180,38 Q191,41 191,53 L191,68 Z',
      win: ['M22,21 L22,34 L64,34 L64,21 Z', 'M70,21 L70,34 L108,34 L108,21 Z', 'M114,21 L114,34 L157,34 L143,21 Z'], wheels: [50, 158], r: 15, head: [187, 46], tail: [16, 30], belt: 40, door: [67, 111], rack: true },
    van: { body: 'M12,68 L12,22 Q12,13 22,13 L140,13 Q150,13 156,21 L172,40 Q187,42 187,55 L187,68 Z',
      win: ['M146,20 L146,39 L168,39 L155,21 Z', 'M100,20 L100,35 L138,35 L138,20 Z'], wheels: [44, 158], r: 13, head: [183, 48], tail: [14, 28], belt: 44, door: [96, 142] },
    pickup: { body: 'M12,68 L12,38 L92,38 L92,18 Q92,14 98,14 L136,14 Q144,14 150,20 L164,36 L180,38 Q191,41 191,53 L191,68 Z',
      win: ['M100,20 L100,35 L157,35 L143,20 Z'], wheels: [44, 158], r: 15, head: [187, 46], tail: [14, 44], belt: 42, door: [126], bed: true },
    truck: { body: 'M124,70 L124,24 Q124,18 132,18 L164,18 Q172,18 176,26 L187,44 L191,48 L191,70 Z',
      win: ['M146,24 L146,40 L182,40 L173,26 Z'], wheels: [34, 84, 166], r: 13, head: [188, 56], tail: [12, 60], belt: 46, door: [], box: true },
    scooter: { bike: true, wheels: [52, 150], r: 11 },
    sportbike: { bike: true, sport: true, wheels: [50, 152], r: 15 },
  };
  const MODEL_PROFILE = { zip: 'scooter', mule: 'van', pico: 'hatch', strada: 'sedan', ranger: 'pickup', hauler: 'truck', kite: 'sportbike',
    corsa: 'coupe', tundra: 'suv', regent: 'luxury', marlowe: 'sports', vento: 'super', phantom: 'limo' };

  function paintFor(modelId, seed) {
    const r = rng(String(seed || modelId));
    if (MODEL_PAINT[modelId] && r() < 0.45) return MODEL_PAINT[modelId];
    return PAINTS[Math.floor(r() * PAINTS.length)];
  }

  function wheel(x, y, r) {
    let spokes = '';
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5 + 0.3;
      spokes += `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(a) * r * 0.55).toFixed(1)}" y2="${(y + Math.sin(a) * r * 0.55).toFixed(1)}"/>`;
    }
    return `<circle cx="${x}" cy="${y}" r="${r + 3}" fill="#07080c"/>
      <circle cx="${x}" cy="${y}" r="${r}" fill="#1b1c22" stroke="#30323c" stroke-width="2"/>
      <circle cx="${x}" cy="${y}" r="${(r * 0.58).toFixed(1)}" fill="#8f98aa"/>
      <g stroke="#555c6c" stroke-width="1.6">${spokes}</g>
      <circle cx="${x}" cy="${y}" r="${(r * 0.18).toFixed(1)}" fill="#d6dbe5"/>`;
  }

  function drawBike(p, paint, id) {
    const dk = shade(paint, -0.45); const lt = shade(paint, 0.35);
    const [a, b] = p.wheels; const y = 82 - p.r;
    if (p.sport) {
      return `${wheel(a, y, p.r)}${wheel(b, y, p.r)}
        <path d="M${a},${y} L98,58" stroke="#3a3d48" stroke-width="5" stroke-linecap="round"/>
        <path d="M${b},${y} L146,36" stroke="#9aa2b2" stroke-width="4" stroke-linecap="round"/>
        <path d="M86,60 L104,46 L120,48 L112,64 Z" fill="#2a2c34"/>
        <path d="M60,57 L92,41 L132,35 Q152,33 164,45 L170,57 L142,61 L100,63 Z" fill="url(#${id}b)"/>
        <path d="M68,42 Q80,30 102,32 L126,35 L92,43 Z" fill="${dk}"/>
        <path d="M36,39 L76,41 L62,51 Z" fill="${paint}"/>
        <path d="M145,33 L156,21 L163,31 Z" fill="#9fd3ff" opacity=".75"/>
        <path d="M74,50 Q110,42 150,44" stroke="${lt}" stroke-width="2" fill="none" opacity=".6"/>
        <circle cx="166" cy="47" r="3" fill="#fff3c4"/>
        <circle cx="38" cy="41" r="2.4" fill="#ff3b4a"/>`;
    }
    return `${wheel(a, y, p.r)}${wheel(b, y, p.r)}
      <path d="M40,60 L120,60 Q128,60 134,50 L146,24 L156,24 L148,58 Q146,68 136,68 L60,68 Q47,68 40,60 Z" fill="url(#${id}b)"/>
      <path d="M46,48 L116,48 L122,60 L40,60 Z" fill="${paint}"/>
      <path d="M56,44 Q56,37 64,37 L104,37 Q111,37 111,44 L111,48 L56,48 Z" fill="#23242b"/>
      <path d="M151,24 L141,13" stroke="#3a3d48" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M137,12 L146,12" stroke="#23242b" stroke-width="4" stroke-linecap="round"/>
      <path d="M52,54 L118,54" stroke="${lt}" stroke-width="1.5" opacity=".6"/>
      <circle cx="157" cy="30" r="3.2" fill="#fff3c4"/>
      <circle cx="44" cy="52" r="2.4" fill="#ff3b4a"/>`;
  }

  function drawCarBody(p, paint, id) {
    const dk = shade(paint, -0.5); const lt = shade(paint, 0.4);
    const y = 82 - p.r;
    let s = '';
    if (p.box) {
      s += `<rect x="8" y="8" width="112" height="62" rx="3" fill="#c9ccd3"/><rect x="8" y="8" width="112" height="62" rx="3" fill="url(#${id}s)" opacity=".55"/>
        ${[24, 40, 56, 72, 88, 104].map((x) => `<line x1="${x}" y1="12" x2="${x}" y2="66" stroke="#9ea3ad" stroke-width="1.5"/>`).join('')}
        <rect x="18" y="26" width="90" height="16" rx="2" fill="${paint}"/><rect x="118" y="60" width="8" height="8" fill="#2a2c34"/>`;
    }
    s += `<path d="${p.body}" fill="url(#${id}b)"/>`;
    s += `<path d="${p.body}" fill="url(#${id}s)" opacity=".5"/>`;
    p.win.forEach((w) => { s += `<path d="${w}" fill="url(#${id}w)" stroke="${dk}" stroke-width="1.2"/>`; });
    s += `<path d="M${p.tail[0] + 4},${p.belt} L${p.head[0] - 6},${p.belt}" stroke="${lt}" stroke-width="1.4" opacity=".55"/>`;
    p.door.forEach((x) => { s += `<path d="M${x},${p.belt - 6} L${x},${y + 2}" stroke="${dk}" stroke-width="1" opacity=".7"/><rect x="${x + 5}" y="${p.belt + 2}" width="7" height="2" rx="1" fill="${dk}"/>`; });
    if (p.chrome) s += `<path d="M${p.tail[0] + 2},${y + 1} L${p.head[0] - 2},${y + 1}" stroke="#dfe4ec" stroke-width="1.6" opacity=".8"/>`;
    if (p.spoiler) s += `<path d="M12,44 L10,38 L30,38 L28,44 Z" fill="${dk}"/>`;
    if (p.intake) s += `<path d="M66,50 L100,46 L96,56 L70,58 Z" fill="${dk}" opacity=".85"/><path d="M150,48 L176,52" stroke="${dk}" stroke-width="2"/>`;
    if (p.rack) s += `<path d="M30,12 L128,12" stroke="#2a2c34" stroke-width="3" stroke-linecap="round"/>`;
    if (p.bed) s += `<path d="M14,38 L90,38" stroke="${lt}" stroke-width="2"/><path d="M18,42 L88,42" stroke="${dk}" stroke-width="1"/>`;
    s += `<ellipse cx="${p.head[0]}" cy="${p.head[1]}" rx="4" ry="3" fill="#fff3c4"/><rect x="${p.tail[0] - 1}" y="${p.tail[1] - 3}" width="4" height="7" rx="1.5" fill="#ff3b4a"/>`;
    s += p.wheels.map((x) => wheel(x, y, p.r)).join('');
    return s;
  }

  // car(modelId, seed, opts): opts.scene draws a night street behind it, opts.paint forces a colour.
  function car(modelId, seed, opts) {
    opts = opts || {};
    const p = PROFILES[MODEL_PROFILE[modelId]] || PROFILES.sedan;
    const paint = opts.paint || paintFor(modelId, seed);
    const id = uid('c');
    const lt = shade(paint, 0.35); const dk = shade(paint, -0.35);
    const scene = opts.scene ? `
      <rect width="200" height="92" fill="url(#${id}bg)"/>
      <circle cx="${opts.lampX || 30}" cy="6" r="46" fill="url(#${id}lamp)"/>
      <rect x="0" y="82" width="200" height="10" fill="#151824"/><path d="M0,82 L200,82" stroke="#2b3146" stroke-width="1"/>` : '';
    const front = p.bike ? 160 : p.head[0];
    const beam = opts.scene && !opts.noBeam ? `<path d="M${front},${p.bike ? 45 : p.head[1]} L200,${(p.bike ? 45 : p.head[1]) - 12} L200,${(p.bike ? 45 : p.head[1]) + 14} Z" fill="url(#${id}beam)"/>` : '';
    return `<svg viewBox="0 0 200 92" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${modelId}" class="art-car">
      <defs>
        <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lt}"/><stop offset=".55" stop-color="${paint}"/><stop offset="1" stop-color="${dk}"/></linearGradient>
        <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
        <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8e1ff"/><stop offset="1" stop-color="#26354f"/></linearGradient>
        <linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${opts.sky || '#141a2b'}"/><stop offset="1" stop-color="#0c0e16"/></linearGradient>
        <radialGradient id="${id}lamp"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".35"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff3c4" stop-opacity=".45"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient>
      </defs>
      ${scene}
      <ellipse cx="100" cy="83" rx="${p.bike ? 62 : 90}" ry="4.5" fill="#000" opacity=".55"/>
      ${beam}
      ${p.bike ? drawBike(p, paint, id) : drawCarBody(p, paint, id)}
    </svg>`;
  }

  // ---------- cities ----------
  const CITY_LOOK = {
    ardent: { sky: ['#0b1d2c', '#1d4b5c'], bld: '#0f2230', win: '#ffd27a', water: '#0a1a26', moon: [320, 30], feature: 'harbor' },
    halverton: { sky: ['#160f28', '#53304f'], bld: '#2a1a26', win: '#ffb36b', moon: [70, 28], feature: 'mills' },
    sable: { sky: ['#24113a', '#e0703f'], bld: '#2a1430', win: '#ffe08a', sun: [300, 118], feature: 'desert' },
    duskmoor: { sky: ['#11181c', '#3d4d4f'], bld: '#141b1f', win: '#d8e6a0', moon: [330, 26], feature: 'gothic', fog: true },
    cinder: { sky: ['#14081a', '#7a1f3c'], bld: '#1a0c1c', win: '#ff9ec4', water: '#12081a', feature: 'casino' },
  };

  function buildings(r, o) {
    let s = ''; let x = o.x0;
    while (x < o.x1) {
      const w = o.minW + Math.floor(r() * (o.maxW - o.minW));
      const h = o.minH + Math.floor(r() * (o.maxH - o.minH));
      const top = o.base - h;
      s += `<rect x="${x}" y="${top}" width="${w}" height="${h + 2}" fill="${o.color}"/>`;
      if (o.roof === 'gable' && r() < 0.6) s += `<path d="M${x - 1},${top} L${x + w / 2},${top - w * 0.45} L${x + w + 1},${top} Z" fill="${o.color}"/>`;
      if (o.roof === 'spire' && r() < 0.35) s += `<path d="M${x + w / 2 - 3},${top} L${x + w / 2},${top - 22 - r() * 18} L${x + w / 2 + 3},${top} Z" fill="${o.color}"/>`;
      if (o.roof === 'chimney' && r() < 0.5) {
        const cx = x + 3 + r() * (w - 8);
        s += `<rect x="${cx}" y="${top - 16}" width="5" height="16" fill="${o.color}"/><circle cx="${cx + 6}" cy="${top - 22}" r="5" fill="#b9a6b8" opacity=".18"/><circle cx="${cx + 13}" cy="${top - 28}" r="7" fill="#b9a6b8" opacity=".12"/>`;
      }
      if (o.antenna && r() < 0.3) s += `<path d="M${x + w / 2},${top} L${x + w / 2},${top - 12}" stroke="${o.color}" stroke-width="1.5"/><circle cx="${x + w / 2}" cy="${top - 12}" r="1.4" fill="#ff4a5a"/>`;
      for (let wy = top + 5; wy < o.base - 5; wy += 7) {
        for (let wx = x + 3; wx < x + w - 4; wx += 6) {
          if (r() < o.lit) s += `<rect x="${wx}" y="${wy}" width="3" height="3.5" fill="${o.win}" opacity="${(0.55 + r() * 0.45).toFixed(2)}"/>`;
        }
      }
      x += w + Math.floor(r() * o.gap);
    }
    return s;
  }

  function cityFeature(f, r, L) {
    const c = L.bld;
    switch (f) {
      case 'harbor':
        return `<g stroke="#2a5566" stroke-width="2.5" fill="none"><path d="M40,112 L40,40 L96,40"/><path d="M40,52 L70,40"/><path d="M84,40 L84,70"/><path d="M250,112 L250,48 L300,48"/><path d="M250,58 L278,48"/></g>
          <rect x="60" y="98" width="22" height="12" fill="#a8453a"/><rect x="84" y="98" width="22" height="12" fill="#2f6f8a"/><rect x="70" y="86" width="22" height="12" fill="#c9a24a"/>
          <rect x="360" y="58" width="10" height="54" fill="#d9d4c8"/><rect x="360" y="70" width="10" height="7" fill="#b2383a"/><rect x="360" y="88" width="10" height="7" fill="#b2383a"/>
          <path d="M357,58 L373,58 L365,48 Z" fill="${c}"/><circle cx="365" cy="54" r="3" fill="#fff3c4"/><path d="M365,54 L300,40 L300,64 Z" fill="#fff3c4" opacity=".12"/>`;
      case 'mills':
        return `<rect x="186" y="28" width="22" height="84" fill="${c}"/><path d="M184,28 L197,10 L210,28 Z" fill="${c}"/><circle cx="197" cy="44" r="7" fill="#f3dfae"/><path d="M197,44 L197,39 M197,44 L201,46" stroke="${c}" stroke-width="1.5"/>`;
      case 'desert':
        return `<path d="M0,100 L30,72 L80,72 L100,92 L150,92 L170,66 L230,66 L250,96 L400,96 L400,112 L0,112 Z" fill="#4a1f33"/>
          ${[[40, 112], [120, 112], [356, 112]].map(([x, y]) => `<path d="M${x},${y} Q${x + 2},${y - 20} ${x - 1},${y - 36}" stroke="#1b0c1e" stroke-width="3" fill="none"/>${[-1, 1, -0.4, 0.5].map((d) => `<path d="M${x - 1},${y - 36} q${d * 12},-6 ${d * 18},4" stroke="#1b0c1e" stroke-width="3" fill="none"/>`).join('')}`).join('')}
          <rect x="200" y="78" width="70" height="34" fill="${c}"/><rect x="206" y="68" width="58" height="12" rx="3" fill="none" stroke="#ff4f8b" stroke-width="2"/><text x="235" y="78" text-anchor="middle" font-size="8" font-family="sans-serif" font-weight="700" fill="#ff8fb5">LUCKY 7</text>`;
      case 'gothic':
        return `<path d="M150,112 L150,50 L160,30 L170,50 L170,112 Z" fill="${c}"/><path d="M158,30 L160,6 L162,30 Z" fill="${c}"/><circle cx="160" cy="62" r="6" fill="${L.win}" opacity=".7"/>
          <path d="M40,112 L40,96 Q34,80 44,70 M40,96 Q48,84 58,82 M44,70 Q40,60 48,56" stroke="${c}" stroke-width="3" fill="none"/>`;
      case 'casino': {
        let w = '';
        for (let y = 30; y < 108; y += 6) for (let x = 186; x < 214; x += 5) if (r() < 0.8) w += `<rect x="${x}" y="${y}" width="2.6" height="3" fill="#ffd36b" opacity=".9"/>`;
        return `<path d="M180,112 L180,30 L200,10 L220,30 L220,112 Z" fill="#2a0f2a"/>${w}<path d="M186,24 L200,10 L214,24" stroke="#ffd36b" stroke-width="2" fill="none"/>
          <circle cx="200" cy="6" r="4" fill="#ffd36b"/><circle cx="200" cy="6" r="18" fill="#ffd36b" opacity=".15"/>
          <text x="200" y="122" text-anchor="middle" font-size="7" font-family="sans-serif" font-weight="700" letter-spacing="2" fill="#ffd36b">MERIDIAN</text>`;
      }
      default: return '';
    }
  }

  function city(cityId, opts) {
    opts = opts || {};
    const L = CITY_LOOK[cityId] || CITY_LOOK.ardent;
    const r = rng('city-' + cityId);
    const id = uid('k');
    let s = `<svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${cityId} skyline" class="art-city">
      <defs><linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.sky[0]}"/><stop offset="1" stop-color="${L.sky[1]}"/></linearGradient>
      <radialGradient id="${id}glow"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="140" fill="url(#${id}sky)"/>`;
    for (let i = 0; i < 40; i++) s += `<circle cx="${(r() * 400).toFixed(1)}" cy="${(r() * 60).toFixed(1)}" r="${(r() * 0.9 + 0.3).toFixed(2)}" fill="#fff" opacity="${(r() * 0.6 + 0.2).toFixed(2)}"/>`;
    if (L.moon) s += `<circle cx="${L.moon[0]}" cy="${L.moon[1]}" r="34" fill="url(#${id}glow)"/><circle cx="${L.moon[0]}" cy="${L.moon[1]}" r="11" fill="#f4efd8"/><circle cx="${L.moon[0] + 5}" cy="${L.moon[1] - 3}" r="10" fill="${L.sky[0]}" opacity=".35"/>`;
    if (L.sun) s += `<circle cx="${L.sun[0]}" cy="${L.sun[1]}" r="60" fill="#ffb36b" opacity=".35"/><circle cx="${L.sun[0]}" cy="${L.sun[1]}" r="28" fill="#ffcf8a"/>`;
    // far layer, then near layer
    s += buildings(r, { x0: -10, x1: 410, base: 112, minW: 14, maxW: 30, minH: 20, maxH: cityId === 'cinder' ? 80 : 55, gap: 4, color: shade(L.bld, 0.18), win: L.win, lit: 0.18, roof: cityId === 'duskmoor' ? 'spire' : cityId === 'halverton' ? 'chimney' : 'flat', antenna: cityId === 'cinder' || cityId === 'ardent' });
    s += cityFeature(L.feature, r, L);
    s += buildings(r, { x0: -6, x1: 410, base: 112, minW: 18, maxW: 40, minH: 10, maxH: cityId === 'cinder' ? 50 : 34, gap: 30, color: L.bld, win: L.win, lit: 0.35, roof: cityId === 'halverton' || cityId === 'duskmoor' ? 'gable' : 'flat' });
    if (L.fog) s += `<rect x="0" y="80" width="400" height="40" fill="#c9d6d4" opacity=".12"/><rect x="0" y="96" width="400" height="24" fill="#c9d6d4" opacity=".1"/>`;
    if (L.water) {
      s += `<rect x="0" y="112" width="400" height="28" fill="${L.water}"/>`;
      for (let i = 0; i < 26; i++) s += `<rect x="${(r() * 400).toFixed(0)}" y="${(114 + r() * 24).toFixed(0)}" width="${(4 + r() * 16).toFixed(0)}" height="1.2" fill="${L.win}" opacity="${(0.15 + r() * 0.35).toFixed(2)}"/>`;
    } else s += `<rect x="0" y="112" width="400" height="28" fill="#0c0d14"/><path d="M0,124 L400,124" stroke="#f2b134" stroke-width="1.5" stroke-dasharray="14 12" opacity=".5"/>`;
    if (opts.label) s += `<text x="16" y="132" font-size="15" font-family="system-ui,sans-serif" font-weight="800" fill="#fff" opacity=".92">${opts.label}</text>`;
    return s + '</svg>';
  }

  // ---------- districts ----------
  function district(type, cityId, seed) {
    const L = CITY_LOOK[cityId] || CITY_LOOK.ardent;
    const r = rng(`${cityId}-${type}-${seed || ''}`);
    const id = uid('d');
    const c = L.bld; const lc = shade(L.bld, 0.25);
    let s = `<svg viewBox="0 0 400 64" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" class="art-district" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.sky[0]}"/><stop offset="1" stop-color="${shade(L.sky[1], -0.3)}"/></linearGradient></defs>
      <rect width="400" height="64" fill="url(#${id})"/>`;
    const lamp = (x) => `<path d="M${x},58 L${x},26 Q${x},22 ${x + 6},22" stroke="#2c3040" stroke-width="2" fill="none"/><circle cx="${x + 7}" cy="23" r="2.2" fill="#ffd27a"/><circle cx="${x + 7}" cy="30" r="16" fill="#ffd27a" opacity=".1"/>`;
    switch (type) {
      case 'docks': {
        const cols = ['#a8453a', '#2f6f8a', '#c9a24a', '#4c7a3a', '#7a4c8a'];
        s += `<rect x="0" y="50" width="400" height="14" fill="${L.water || '#0b1620'}"/>`;
        for (let x = 10; x < 390; x += 26) { const h = 1 + Math.floor(r() * 3); for (let k = 0; k < h; k++) s += `<rect x="${x}" y="${50 - (k + 1) * 9}" width="24" height="8.5" fill="${cols[Math.floor(r() * cols.length)]}" opacity=".85"/>`; if (r() < 0.25) x += 30; }
        s += `<g stroke="#3a6a78" stroke-width="2" fill="none"><path d="M300,50 L300,6 L360,6"/><path d="M300,16 L330,6"/><path d="M350,6 L350,26"/></g>`;
        break;
      }
      case 'oldtown':
        s += buildings(r, { x0: -4, x1: 404, base: 58, minW: 24, maxW: 40, minH: 22, maxH: 40, gap: 2, color: c, win: L.win, lit: 0.4, roof: 'gable' });
        s += lamp(60) + lamp(220) + lamp(350);
        break;
      case 'suburbs': {
        for (let x = 6; x < 400; x += 62) {
          s += `<rect x="${x}" y="38" width="40" height="20" fill="${lc}"/><path d="M${x - 4},38 L${x + 20},22 L${x + 44},38 Z" fill="${c}"/><rect x="${x + 6}" y="44" width="8" height="6" fill="${L.win}" opacity=".8"/><rect x="${x + 24}" y="46" width="8" height="12" fill="${c}"/>`;
          s += `<circle cx="${x + 52}" cy="44" r="8" fill="#16281e"/><rect x="${x + 51}" y="50" width="2" height="8" fill="#16281e"/>`;
        }
        break;
      }
      case 'downtown':
        s += buildings(r, { x0: -4, x1: 404, base: 58, minW: 18, maxW: 34, minH: 30, maxH: 60, gap: 3, color: c, win: L.win, lit: 0.45, roof: 'flat', antenna: true });
        break;
      case 'hills':
        s += `<path d="M0,58 Q80,22 170,38 T400,30 L400,64 L0,64 Z" fill="${shade(c, 0.1)}"/>`;
        [[70, 30], [190, 34], [320, 26]].forEach(([x, y]) => { s += `<rect x="${x}" y="${y}" width="44" height="16" fill="${lc}"/><rect x="${x - 4}" y="${y - 3}" width="52" height="4" fill="${c}"/><rect x="${x + 4}" y="${y + 4}" width="36" height="6" fill="${L.win}" opacity=".75"/><rect x="${x - 10}" y="${y + 14}" width="64" height="3" fill="#3fd6c3" opacity=".35"/>`; });
        break;
      default: break;
    }
    s += '<rect x="0" y="58" width="400" height="6" fill="#0c0d14"/>';
    return s + '</svg>';
  }

  // ---------- heist storefronts ----------
  function heist(type) {
    const id = uid('h');
    const wrap = (inner, sky) => `<svg viewBox="0 0 200 92" xmlns="http://www.w3.org/2000/svg" class="art-heist" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky || '#161a2b'}"/><stop offset="1" stop-color="#0c0e16"/></linearGradient></defs>
      <rect width="200" height="92" fill="url(#${id})"/>${inner}<rect x="0" y="84" width="200" height="8" fill="#151824"/></svg>`;
    const stripes = (x, y, w, a, b) => { let s = ''; for (let i = 0; i < w; i += 10) s += `<path d="M${x + i},${y} L${x + i + 10},${y} L${x + i + 8},${y + 10} L${x + i - 2},${y + 10} Z" fill="${(i / 10) % 2 ? a : b}"/>`; return s; };
    switch (type) {
      case 'store':
        return wrap(`<rect x="40" y="24" width="120" height="60" fill="#2b2f3d"/>${stripes(36, 30, 130, '#e8e4da', '#3a9a5b')}
          <rect x="50" y="46" width="62" height="32" fill="#ffe9a8" opacity=".85"/><rect x="120" y="46" width="26" height="38" fill="#1b1d26"/>
          <rect x="60" y="14" width="80" height="12" rx="2" fill="#1b1d26"/><text x="100" y="23" text-anchor="middle" font-size="8" font-family="sans-serif" font-weight="700" fill="#5fd97a">OPEN 24/7</text>
          <rect x="56" y="58" width="10" height="20" fill="#c8323c"/><rect x="70" y="62" width="10" height="16" fill="#2f6fd6"/><rect x="84" y="56" width="10" height="22" fill="#f2b134"/>`);
      case 'pawn':
        return wrap(`<rect x="34" y="22" width="132" height="62" fill="#3a2a22"/><rect x="44" y="44" width="70" height="34" fill="#ffd27a" opacity=".75"/>
          ${[52, 64, 76, 88, 100].map((x) => `<line x1="${x}" y1="44" x2="${x}" y2="78" stroke="#1a120e" stroke-width="2"/>`).join('')}
          <rect x="122" y="44" width="30" height="40" fill="#1a120e"/>
          ${[[86, 10], [100, 4], [114, 10]].map(([x, y]) => `<line x1="100" y1="2" x2="${x}" y2="${y + 6}" stroke="#c9a24a" stroke-width="1.2"/><circle cx="${x}" cy="${y + 10}" r="5" fill="#e3b84a"/>`).join('')}
          <text x="100" y="38" text-anchor="middle" font-size="9" font-family="serif" font-weight="700" fill="#e3b84a">PAWN · LOANS</text>`, '#1d1424');
      case 'van':
        return `<div class="art-wrap">${car('hauler', 'armored', { scene: true, paint: '#7d8794', noBeam: true })}</div>`;
      case 'jewel':
        return wrap(`<rect x="30" y="20" width="140" height="64" fill="#1c1630"/><rect x="30" y="20" width="140" height="6" fill="#c9a2ff"/>
          <rect x="42" y="38" width="116" height="40" rx="2" fill="#2d2350"/><rect x="42" y="38" width="116" height="40" rx="2" fill="#c9a2ff" opacity=".12"/>
          <path d="M88,48 L112,48 L118,56 L100,74 L82,56 Z" fill="#9fe8ff"/><path d="M88,48 L94,56 L100,48 L106,56 L112,48 M82,56 L118,56 M94,56 L100,74 L106,56" stroke="#e6fbff" stroke-width="1" fill="none"/>
          <circle cx="100" cy="60" r="30" fill="#9fe8ff" opacity=".12"/>`, '#140f24');
      case 'bank':
        return wrap(`<path d="M30,34 L100,10 L170,34 Z" fill="#d6d0c2"/><rect x="34" y="34" width="132" height="6" fill="#bdb6a6"/>
          ${[44, 70, 96, 122, 148].map((x) => `<rect x="${x}" y="42" width="10" height="36" fill="#e6e0d2"/><rect x="${x - 2}" y="40" width="14" height="3" fill="#bdb6a6"/>`).join('')}
          <rect x="28" y="78" width="144" height="6" fill="#bdb6a6"/><rect x="82" y="56" width="36" height="22" fill="#1b1d26"/><circle cx="100" cy="24" r="5" fill="#c9a24a"/>`, '#121a2a');
      case 'vault': {
        let bolts = '';
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; bolts += `<circle cx="${(100 + Math.cos(a) * 26).toFixed(1)}" cy="${(48 + Math.sin(a) * 26).toFixed(1)}" r="3" fill="#8f7a3a"/>`; }
        return wrap(`<rect x="40" y="6" width="120" height="78" rx="4" fill="#2a0f2a"/><circle cx="100" cy="48" r="34" fill="#c9a24a"/><circle cx="100" cy="48" r="30" fill="#e3c26a"/>${bolts}
          <circle cx="100" cy="48" r="12" fill="#8f7a3a"/><path d="M100,36 L100,60 M88,48 L112,48" stroke="#e3c26a" stroke-width="3"/><circle cx="100" cy="48" r="44" fill="#ffd36b" opacity=".1"/>`, '#20091e');
      }
      default: return wrap('');
    }
  }

  // Real photo of a model when one ships with the game (img/cars/<model>.jpg, listed in credits.js); otherwise null.
  function hasPhoto(modelId) { return !!(root.SyndicatePhotoCredits && root.SyndicatePhotoCredits[modelId]); }
  function photo(modelId, alt) {
    if (!hasPhoto(modelId)) return null;
    const safeAlt = String(alt || modelId).replace(/[&<>"']/g, '');
    return `<img class="photo" src="img/cars/${modelId}.jpg" alt="${safeAlt}" loading="lazy" decoding="async" width="720" height="330">`;
  }

  const api = { car, city, district, heist, paintFor, PAINTS, photo, hasPhoto };
  root.SyndicateArt = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
