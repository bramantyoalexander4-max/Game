/* Hillfort Clans — interface */
(() => {
  'use strict';
  const H = window.HF;
  const SAVE_KEY = 'hillfort-save-v1';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.floor(n).toLocaleString('en');
  const pad = n => String(n).padStart(2, '0');
  const dur = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };
  const clock = t => `Day ${Math.floor(t / 86400) + 1}, ${pad(Math.floor(t % 86400 / 3600))}:${pad(Math.floor(t % 3600 / 60))}`;
  const ico = r => `<svg class="ico" aria-hidden="true"><use href="#i-${r}"/></svg>`;
  const color = (S, id) => id ? S.owners[id].color : '#9a9488';
  const SPEEDS = [[0, 'Pause'], [1, '1×'], [10, '10×'], [60, '60×'], [300, '300×']];
  const TABS = [['village', 'Village'], ['recruit', 'Recruit'], ['map', 'Map'], ['troops', 'Troops'], ['reports', 'Reports'], ['market', 'Market'], ['clans', 'Clans'], ['menu', 'Menu']];

  let S = load();
  let tab = S ? 'village' : 'menu';
  let sel = null, openReport = null, flashB = null, pointerDown = false, lastHTML = '', frame = 0, lastSave = 0;
  let seenReport = S && S.reports[0] ? S.reports[0].id : 0;
  let seenIncoming = new Set();
  const mapV = { cx: 18, cy: 18, z: 1.3 };

  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.version === 1 ? s : null; } catch (e) { return null; } }
  function save() { if (!S) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...S, events: [] })); } catch (e) { /* storage unavailable */ } }
  const cur = () => S && S.current != null ? S.villages[S.current] : null;
  const mine = () => S.villages.filter(v => v.owner === 'p');

  function toast(msg, kind) {
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    const box = $('#toasts');
    box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => t.remove(), 4200);
  }

  // ---------- top bar ----------
  function setHTML(el, h) { if (el._h !== h && !(pointerDown && el.querySelector('button'))) { el.innerHTML = h; el._h = h; } }
  function renderTop() {
    const v = cur();
    setHTML($('#tabs'), S ? TABS.map(([k, n]) => {
      const unread = k === 'reports' ? S.reports.filter(r => !r.read && r.kind !== 'news').length : 0;
      return `<button data-a="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${n}${unread ? `<span class="badge">${unread}</span>` : ''}</button>`;
    }).join('') : '');
    if (!S || !v) { $('#res').innerHTML = ''; $('#vname').textContent = 'No village'; $('#clock').textContent = ''; setHTML($('#speeds'), ''); return; }
    $('#vname').textContent = `${v.name} (${v.x}|${v.y})`;
    const cap = H.capOf(v), rate = H.rate(S, v);
    $('#res').innerHTML = H.RES.map((r, i) =>
      `<div class="r" title="${H.RES_NAME[r]}: ${fmt(rate[i])} per hour">${ico(r)}<span class="num ${v.res[r] >= cap ? 'full' : ''}">${fmt(v.res[r])}</span><small class="hide-sm">/${fmt(cap)}</small></div>`).join('') +
      `<div class="r" title="Population used / farm room">${ico('pop')}<span class="num">${fmt(H.popUsed(S, v))}/${fmt(H.popMax(v))}</span></div>`;
    $('#clock').textContent = clock(S.time);
    setHTML($('#speeds'), SPEEDS.map(([s, n]) => `<button data-a="speed" data-v="${s}" class="${S.speed === s ? 'on' : ''}" title="${s ? `1 real second = ${s} game seconds` : 'Pause'}">${n}</button>`).join(''));
    const inc = S.moves.filter(m => m.kind === 'attack' && m.owner !== 'p' && S.villages[m.to].owner === 'p').sort((a, b) => a.arrive - b.arrive);
    const bar = $('#incoming');
    if (inc.length) {
      bar.classList.remove('hidden');
      setHTML(bar, `<span>⚔ ${inc.length} incoming attack${inc.length > 1 ? 's' : ''}. First hits ${esc(S.villages[inc[0].to].name)} in <b class="num">${dur(inc[0].arrive - S.time)}</b>.</span><button data-a="tab" data-v="troops">See attacks</button>`);
      for (const m of inc) if (!seenIncoming.has(m.id)) { seenIncoming.add(m.id); toast(`${H.ownerName(S, m.owner)} is attacking ${S.villages[m.to].name}!`, 'bad'); }
    } else bar.classList.add('hidden');
  }

  // ---------- village scene ----------
  function hut(x, y, w, h, wall, roof) {
    const r = h * 0.85;
    return `<ellipse cx="${x}" cy="${y + 2}" rx="${w * 0.62}" ry="${Math.max(4, h * 0.14)}" fill="#0005"/>
      <rect x="${x - w / 2}" y="${y - h}" width="${w}" height="${h}" fill="${wall}"/>
      <rect x="${x + w * 0.2}" y="${y - h}" width="${w * 0.3}" height="${h}" fill="#0002"/>
      <polygon points="${x - w / 2 - 7},${y - h + 2} ${x},${y - h - r} ${x + w / 2 + 7},${y - h + 2}" fill="${roof}"/>
      <polygon points="${x},${y - h - r} ${x + w / 2 + 7},${y - h + 2} ${x},${y - h + 2}" fill="#0003"/>
      <path d="M${x - w / 2 - 7} ${y - h + 2} L${x} ${y - h - r}" stroke="#fff3" stroke-width="2"/>
      <rect x="${x - w * 0.08}" y="${y - h * 0.55}" width="${w * 0.16}" height="${h * 0.55}" fill="#2a1a0e"/>`;
  }
  function pine(x, y, s) {
    return `<rect x="${x - 2 * s}" y="${y - 10 * s}" width="${4 * s}" height="${10 * s}" fill="#4a2f1a"/>
      <polygon points="${x - 14 * s},${y - 8 * s} ${x},${y - 40 * s} ${x + 14 * s},${y - 8 * s}" fill="#2f5a2c"/>
      <polygon points="${x - 11 * s},${y - 22 * s} ${x},${y - 50 * s} ${x + 11 * s},${y - 22 * s}" fill="#3b6d33"/>
      <polygon points="${x},${y - 50 * s} ${x + 11 * s},${y - 22 * s} ${x},${y - 22 * s}" fill="#0002"/>`;
  }
  const SPOT = { council: [150, 178], store: [300, 202], hall: [455, 214], barracks: [615, 202], iron: [818, 218], wood: [70, 268],
    forge: [232, 268], stable: [705, 278], market: [372, 300], farm: [565, 322], clay: [150, 326], workshop: [810, 322], cache: [470, 340] };
  function drawB(k, x, y, s, lvl, flag) {
    switch (k) {
      case 'hall': return hut(x, y, 150 * s, 52 * s, '#8a5a32', '#c99a4e') +
        `<path d="M${x + 62 * s} ${y - 50 * s} V${y - 135 * s}" stroke="#3a2614" stroke-width="3"/><polygon points="${x + 62 * s},${y - 135 * s} ${x + 96 * s},${y - 124 * s} ${x + 62 * s},${y - 113 * s}" fill="${flag}"/>` +
        `<rect x="${x - 55 * s}" y="${y - 40 * s}" width="${14 * s}" height="${10 * s}" fill="#f2b24a"/><rect x="${x + 38 * s}" y="${y - 40 * s}" width="${14 * s}" height="${10 * s}" fill="#f2b24a"/>`;
      case 'store': return hut(x, y, 78 * s, 38 * s, '#7a5030', '#9c6b3c') +
        `<rect x="${x + 44 * s}" y="${y - 18 * s}" width="${18 * s}" height="${18 * s}" fill="#b08048" stroke="#5a3a1c"/><rect x="${x + 50 * s}" y="${y - 32 * s}" width="${14 * s}" height="${14 * s}" fill="#c39456" stroke="#5a3a1c"/>`;
      case 'barracks': return hut(x, y, 122 * s, 40 * s, '#6d4a2c', '#a2743f') +
        [-40, -22, 22, 40].map(d => `<circle cx="${x + d * s}" cy="${y - 22 * s}" r="${7 * s}" fill="${flag}" stroke="#e9dcc4" stroke-width="2"/>`).join('');
      case 'forge': return hut(x, y, 70 * s, 38 * s, '#5b4535', '#6a5a4c') +
        `<rect x="${x + 14 * s}" y="${y - 88 * s}" width="${12 * s}" height="${34 * s}" fill="#4a4038"/><circle cx="${x + 20 * s}" cy="${y - 96 * s}" r="${7 * s}" fill="#9993"/>` +
        `<circle cx="${x}" cy="${y - 10 * s}" r="${8 * s}" fill="#ff8a2a" opacity=".85"/>`;
      case 'stable': return hut(x, y, 108 * s, 34 * s, '#8a6a40', '#b0884a') +
        `<path d="M${x - 70 * s} ${y + 6} H${x + 70 * s} M${x - 70 * s} ${y - 4} H${x + 70 * s}" stroke="#d9c39a" stroke-width="2.5"/>` +
        [-70, -35, 0, 35, 70].map(d => `<path d="M${x + d * s} ${y + 10} V${y - 10}" stroke="#d9c39a" stroke-width="3"/>`).join('');
      case 'workshop': return `<ellipse cx="${x}" cy="${y + 2}" rx="${60 * s}" ry="6" fill="#0005"/>
        <path d="M${x - 40 * s} ${y} L${x - 15 * s} ${y - 60 * s} L${x + 10 * s} ${y}" stroke="#6a4526" stroke-width="6" fill="none"/>
        <rect x="${x - 50 * s}" y="${y - 24 * s}" width="${100 * s}" height="${12 * s}" rx="6" fill="#8a5a32"/><polygon points="${x + 50 * s},${y - 28 * s} ${x + 64 * s},${y - 18 * s} ${x + 50 * s},${y - 8 * s}" fill="#8c98a6"/>
        <circle cx="${x - 30 * s}" cy="${y - 6 * s}" r="${8 * s}" fill="#3a2614"/><circle cx="${x + 30 * s}" cy="${y - 6 * s}" r="${8 * s}" fill="#3a2614"/>`;
      case 'market': return `<ellipse cx="${x}" cy="${y + 2}" rx="${55 * s}" ry="6" fill="#0005"/>
        <rect x="${x - 44 * s}" y="${y - 22 * s}" width="${88 * s}" height="${22 * s}" fill="#8a5a32"/>
        <path d="M${x - 40 * s} ${y - 22 * s} V${y - 56 * s} M${x + 40 * s} ${y - 22 * s} V${y - 56 * s}" stroke="#4a2f1a" stroke-width="4"/>` +
        [0, 1, 2, 3, 4, 5].map(i => `<polygon points="${x - 52 * s + i * 17.3 * s},${y - 54 * s} ${x - 52 * s + (i + 1) * 17.3 * s},${y - 54 * s} ${x - 52 * s + (i + 1) * 17.3 * s},${y - 40 * s} ${x - 52 * s + i * 17.3 * s},${y - 40 * s}" fill="${i % 2 ? '#e8dcc0' : flag}"/>`).join('') +
        `<circle cx="${x - 20 * s}" cy="${y - 26 * s}" r="${6 * s}" fill="#d9822f"/><circle cx="${x}" cy="${y - 26 * s}" r="${6 * s}" fill="#7cc46a"/><circle cx="${x + 20 * s}" cy="${y - 26 * s}" r="${6 * s}" fill="#e2d04a"/>`;
      case 'farm': return `<polygon points="${x - 90 * s},${y + 8} ${x - 40 * s},${y - 26 * s} ${x + 70 * s},${y - 26 * s} ${x + 40 * s},${y + 8}" fill="#9a8c3a"/>` +
        [0, 1, 2, 3].map(i => `<path d="M${x - 80 * s + i * 30 * s} ${y + 6} L${x - 34 * s + i * 30 * s} ${y - 24 * s}" stroke="#c9b84e" stroke-width="5"/>`).join('') +
        hut(x + 70 * s, y + 6, 46 * s, 30 * s, '#9a3e28', '#6e2c1c');
      case 'clay': return `<ellipse cx="${x}" cy="${y}" rx="${56 * s}" ry="${17 * s}" fill="#b0623a"/><ellipse cx="${x}" cy="${y + 2}" rx="${40 * s}" ry="${10 * s}" fill="#6e321a"/>` +
        `<rect x="${x + 48 * s}" y="${y - 14 * s}" width="${22 * s}" height="${9 * s}" fill="#c8693c" stroke="#6e321a"/><rect x="${x + 52 * s}" y="${y - 23 * s}" width="${22 * s}" height="${9 * s}" fill="#d97a48" stroke="#6e321a"/>`;
      case 'iron': return `<polygon points="${x - 70 * s},${y + 6} ${x - 30 * s},${y - 70 * s} ${x + 10 * s},${y - 50 * s} ${x + 40 * s},${y - 84 * s} ${x + 80 * s},${y + 6}" fill="#6d6e70"/>
        <polygon points="${x + 40 * s},${y - 84 * s} ${x + 80 * s},${y + 6} ${x + 20 * s},${y + 6}" fill="#0002"/>
        <path d="M${x - 14 * s} ${y + 4} V${y - 22 * s} A${14 * s} ${14 * s} 0 0 1 ${x + 14 * s} ${y - 22 * s} V${y + 4}z" fill="#1d1a18" stroke="#8a5a32" stroke-width="3"/>
        <rect x="${x + 24 * s}" y="${y - 12 * s}" width="${22 * s}" height="${12 * s}" fill="#5a3d22"/><path d="M${x + 26 * s} ${y - 12 * s} h18" stroke="#c9d3dd" stroke-width="4"/>`;
      case 'wood': return pine(x - 30, y - 6, 1.1 * s) + pine(x + 18, y - 14, 0.9 * s) + pine(x - 4, y + 8, 1.2 * s) +
        `<g transform="translate(${x + 38 * s} ${y + 4})">${[0, 1, 2].map(i => `<rect x="${-20 * s}" y="${-8 * s - i * 8 * s}" width="${40 * s}" height="${8 * s}" rx="4" fill="#9a6a3a" stroke="#5a3a1c"/>`).join('')}</g>`;
      case 'council': return [0, 1, 2, 3, 4, 5].map(i => {
        const a = i / 6 * Math.PI * 2, sx = x + Math.cos(a) * 46 * s, sy = y + Math.sin(a) * 14 * s;
        return `<rect x="${sx - 7 * s}" y="${sy - 34 * s}" width="${14 * s}" height="${34 * s}" rx="${6 * s}" fill="#9a9a92" stroke="#5a5a54"/>`;
      }).sort().join('') + `<circle cx="${x}" cy="${y}" r="${6 * s}" fill="#ff8a2a"/>`;
      case 'cache': return `<rect x="${x - 16 * s}" y="${y - 8 * s}" width="${32 * s}" height="${16 * s}" fill="#5a3d22" stroke="#2a1a0e"/><path d="M${x - 16 * s} ${y} h${32 * s}" stroke="#2a1a0e"/>`;
    }
    return '';
  }
  function palisade(lvl, y0, x0, x1, flagFront) {
    if (!lvl) return '';
    const h = 14 + lvl * 1.6;
    let s = '';
    for (let x = x0; x <= x1; x += 12) {
      const yy = y0 + Math.sin(x / 90) * 4;
      s += `<path d="M${x} ${yy} V${yy - h} l5 -6 l5 6 V${yy}z" fill="${flagFront ? '#8a5a32' : '#6d4a2c'}" stroke="#3a2614"/>`;
    }
    return s;
  }
  function scene(v) {
    const hr = S.time % 86400 / 3600;
    const night = hr < 5 || hr >= 20, dusk = !night && (hr < 7 || hr >= 18);
    const sky = night ? ['#0f1a2b', '#26344a'] : dusk ? ['#3d3a5a', '#d9905a'] : ['#5f8fb8', '#b9d2d8'];
    const flag = S.owners.p.color;
    const order = Object.keys(SPOT).sort((a, b) => SPOT[a][1] - SPOT[b][1]);
    const parts = order.map(k => {
      const [x, y] = SPOT[k];
      const lvl = v.b[k];
      if (!lvl) {
        if (Object.keys(H.BUILD[k].req).every(r => v.b[r] >= H.BUILD[k].req[r]))
          return `<g class="bld" data-a="flash" data-v="${k}"><title>${H.BUILD[k].name}: not built</title><ellipse cx="${x}" cy="${y}" rx="34" ry="11" fill="#0002" stroke="#f1e6d466" stroke-dasharray="5 4"/><text x="${x}" y="${y + 5}" text-anchor="middle" fill="#f1e6d4aa" font-size="16">+</text></g>`;
        return '';
      }
      const s = 0.8 + Math.min(lvl, 20) * 0.012;
      return `<g class="bld" data-a="flash" data-v="${k}"><title>${H.BUILD[k].name} level ${lvl}</title>${drawB(k, x, y, s, lvl, flag)}
        <g class="tag"><rect x="${x - 13}" y="${y + 6}" width="26" height="18" rx="9"/><text x="${x}" y="${y + 19}" text-anchor="middle">${lvl}</text></g></g>`;
    }).join('');
    const stars = night ? Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 137) % 900}" cy="${(i * 53) % 110}" r="${i % 3 ? 1 : 1.6}" fill="#fff" opacity=".7"/>`).join('') : '';
    const smoke = v.bq.length ? `<g opacity=".5"><circle cx="420" cy="120" r="9" fill="#ddd"><animate attributeName="cy" values="130;80" dur="3s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0" dur="3s" repeatCount="indefinite"/></circle></g>` : '';
    return `<svg viewBox="0 0 900 370" role="img" aria-label="${esc(v.name)} village">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
      <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#38512e' : '#6f9447'}"/><stop offset="1" stop-color="${night ? '#24361f' : '#4c6e33'}"/></linearGradient></defs>
      <rect width="900" height="370" fill="url(#sky)"/>${stars}
      <path d="M0 150 L90 90 L170 130 L270 70 L380 125 L470 85 L590 135 L700 80 L800 120 L900 95 V200 H0z" fill="${night ? '#1f2c33' : '#5a6f6a'}"/>
      <path d="M0 170 Q150 120 300 160 T600 150 T900 160 V220 H0z" fill="${night ? '#22331f' : '#4e6b3c'}"/>
      <path d="M-20 370 L-20 190 Q450 120 920 190 L920 370z" fill="url(#gr)"/>
      <path d="M455 370 Q440 300 455 232 M455 300 Q300 290 160 330 M455 300 Q620 300 820 330" stroke="${night ? '#4a4030' : '#a68a5a'}" stroke-width="10" fill="none" opacity=".6"/>
      ${palisade(v.b.wall, 172, 30, 870, false)}${smoke}${parts}${palisade(v.b.wall, 366, -6, 906, true)}
    </svg>`;
  }

  // ---------- views ----------
  function costHTML(v, cost) {
    return `<div class="cost">${H.RES.map((r, i) => `<span class="${v.res[r] < cost[i] ? 'no' : ''}">${ico(r)} ${fmt(cost[i])}</span>`).join('')}</div>`;
  }
  function etaFor(v, cost) {
    const rate = H.rate(S, v);
    let t = 0;
    H.RES.forEach((r, i) => { if (v.res[r] < cost[i]) t = Math.max(t, (cost[i] - v.res[r]) / rate[i] * 3600); });
    return t;
  }

  function viewVillage(v) {
    const rate = H.rate(S, v);
    const rows = H.BUILD_KEYS.map(k => {
      const d = H.BUILD[k];
      const c = H.buildCheck(S, v, k);
      const nl = H.levelWithQueue(v, k) + 1;
      const locked = !c.ok && c.why.startsWith('Needs');
      const cost = nl <= d.max ? H.costOf(k, nl) : null;
      const btn = nl > d.max ? `<span class="why">Fully built</span>` :
        c.ok ? `<button class="btn sm" data-a="build" data-v="${k}">Level ${nl}</button>` :
        `<span class="why">${esc(c.why)}${c.short ? `<br>ready in ${dur(etaFor(v, c.cost))}` : ''}</span>`;
      return `<tr id="b-${k}" class="${flashB === k ? 'flash' : ''}" ${locked ? 'style="opacity:.6"' : ''}>
        <td><span class="bname">${d.name}</span>${v.b[k] ? `<span class="lvl">${v.b[k]}</span>` : ''}<div class="why hide-sm">${esc(d.desc)}</div></td>
        <td>${cost && !locked ? costHTML(v, cost) + `<div class="why">${dur(H.buildTime(v, k, nl))}${d.pop ? ` · ${ico('pop')} ${d.pop}` : ''}</div>` : ''}</td>
        <td class="r">${btn}</td></tr>`;
    }).join('');
    const q = v.bq.map((x, i) => `<li><span><b>${H.BUILD[x.b].name}</b> → ${x.lvl}</span>
      <span class="bar">${i === 0 ? `<i style="width:${100 - x.left / x.dur * 100}%"></i>` : ''}</span>
      <span class="num">${dur(i === 0 ? x.left : x.dur)}</span><button class="btn alt sm" data-a="cancelb" data-v="${i}" aria-label="Cancel">✕</button></li>`).join('');
    const home = H.UNIT_KEYS.filter(k => v.units[k]).map(k => `<span class="chip">${H.UNITS[k].name} <b class="num">${fmt(v.units[k])}</b></span>`).join('');
    const wb = H.wallBonus(v.b.wall);
    return `<div class="stack">
      <div class="scene">${scene(v)}</div>
      <div class="vstats">
        <span>Points <b class="num">${fmt(H.bPoints(v))}</b></span>
        <span>Loyalty <b class="num ${v.loyalty < 100 ? 'warn' : ''}">${Math.floor(v.loyalty)}</b></span>
        ${H.RES.map((r, i) => `<span>${ico(r)} <b class="num">+${fmt(rate[i])}</b>/h</span>`).join('')}
        <span>Palisade <b>+${Math.round((wb.mult - 1) * 100)}%</b></span>
        <span>Hidden <b class="num">${fmt(H.hiddenOf(v))}</b> each</span>
      </div>
      <div class="grid2">
        <div class="panel"><h3>Buildings</h3><table><tbody>${rows}</tbody></table></div>
        <div class="stack">
          <div class="panel"><h3>Construction ${v.bq.length}/4</h3>${q ? `<ul class="queue">${q}</ul>` : '<p class="muted">Nothing is being built. Pick an upgrade on the left.</p>'}</div>
          <div class="panel"><h3>Troops at home</h3>${home ? `<div class="troops">${home}</div>` : '<p class="muted">No troops here.</p>'}
            <p><button class="btn alt sm" data-a="tab" data-v="recruit">Recruit</button> <button class="btn alt sm" data-a="tab" data-v="map">Open map</button></p></div>
          ${tipsHTML(v)}
        </div>
      </div></div>`;
  }

  function tipsHTML(v) {
    const tips = [];
    if (v.b.wood + v.b.clay + v.b.iron < 12) tips.push('Raise your Woodcutters, Clay Pit and Iron Mine first: everything runs on them.');
    if (!v.b.barracks) tips.push('Great Hall 3 unlocks the Barracks. You will need troops before the grace period ends.');
    if (S.time < S.protectUntil) tips.push(`Your villages are safe from attack for another ${dur(S.protectUntil - S.time)}.`);
    if (v.b.barracks && !v.units.axe && !v.units.pike) tips.push('Raiders (Forge 2) can loot abandoned villages, the grey flags on the map.');
    if (v.b.hall >= 8 && !v.b.council) tips.push('Great Hall 10, Forge 10 and Market 3 unlock the Elder Council, which raises Chieftains to take villages.');
    if (!tips.length) return '';
    return `<div class="panel"><h3>Advice</h3><ul class="small" style="margin:0;padding-left:18px">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  }

  function viewRecruit(v) {
    const groups = H.RECRUIT_BUILDINGS.map(b => {
      const units = H.UNIT_KEYS.filter(k => H.UNITS[k].b === b);
      const rows = units.map(k => {
        const d = H.UNITS[k];
        const c = H.unitCheck(S, v, k);
        const max = H.maxRecruit(S, v, k);
        const total = v.units[k] + S.moves.filter(m => m.from === v.id && m.owner === 'p').reduce((s, m) => s + m.units[k], 0);
        return `<tr ${c.ok ? '' : 'style="opacity:.6"'}><td><span class="bname">${d.name}</span> <span class="muted small num">${fmt(v.units[k])}/${fmt(total)}</span>
            <div class="ustat"><span title="Attack">${ico('sword')} ${d.att}</span><span title="Defence vs foot / riders / archers">${ico('shield')} ${d.def.join('/')}</span><span title="Minutes per tile">⏱ ${d.speed}m</span><span title="Loot carried">⛁ ${d.carry}</span></div>
            <div class="why hide-sm">${esc(d.desc)}</div></td>
          <td>${costHTML(v, d.cost)}<div class="why">${dur(H.recruitTime(v, k))} each · ${ico('pop')} ${d.pop}</div></td>
          <td class="r">${c.ok ? `<div style="display:flex;gap:6px;justify-content:flex-end;align-items:center;flex-wrap:wrap">
            <input type="number" min="0" id="rq-${k}" inputmode="numeric" aria-label="How many ${d.name}">
            <button class="link small" data-a="rmax" data-v="${k}">max ${fmt(max)}</button>
            <button class="btn sm" data-a="recruit" data-v="${k}">Train</button></div>` : `<span class="why">${esc(c.why)}</span>`}</td></tr>`;
      }).join('');
      const q = v.rq[b].map((x, i) => `<li><span><b class="num">${fmt(x.n)}</b> ${H.UNITS[x.u].name}</span><span class="bar">${i === 0 ? `<i style="width:${100 - x.left / x.per * 100}%"></i>` : ''}</span>
        <span class="num">${dur((i === 0 ? x.left : x.per) + (x.n - 1) * x.per)}</span><button class="btn alt sm" data-a="cancelr" data-v="${b}:${i}" aria-label="Cancel">✕</button></li>`).join('');
      return `<div class="panel"><h3>${H.BUILD[b].name}${v.b[b] ? `<span class="lvl">${v.b[b]}</span>` : ''}</h3>
        <div class="scroll"><table><tbody>${rows}</tbody></table></div>${q ? `<ul class="queue" style="margin-top:8px">${q}</ul>` : ''}</div>`;
    });
    return `<div class="stack">${groups.join('')}</div>`;
  }

  // ---------- map ----------
  let terrainCanvas = null, terrainFor = null;
  function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
  function buildTerrain() {
    const T = 32, N = S.size;
    const c = document.createElement('canvas'); c.width = c.height = N * T;
    const g = c.getContext('2d');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = S.terrain[y][x], h = hash(x, y);
      const base = t === 'w' ? '#3e6f8c' : t === 'h' ? `hsl(60,18%,${40 + h * 6}%)` : `hsl(${88 + h * 14},36%,${32 + h * 6}%)`;
      g.fillStyle = base; g.fillRect(x * T, y * T, T, T);
      if (t === 'w') { g.strokeStyle = '#7fb0c855'; g.beginPath(); g.moveTo(x * T + 6, y * T + 12 + h * 8); g.quadraticCurveTo(x * T + 16, y * T + 6 + h * 8, x * T + 26, y * T + 12 + h * 8); g.stroke(); }
      if (t === 'f') for (let i = 0; i < 3; i++) {
        const px = x * T + 6 + hash(x + i, y * 3) * 20, py = y * T + 10 + hash(x * 3, y + i) * 18;
        g.fillStyle = '#24451f'; g.beginPath(); g.moveTo(px - 7, py + 9); g.lineTo(px, py - 9); g.lineTo(px + 7, py + 9); g.fill();
        g.fillStyle = '#2f5a2a'; g.beginPath(); g.moveTo(px - 5, py + 3); g.lineTo(px, py - 11); g.lineTo(px + 5, py + 3); g.fill();
      }
      if (t === 'h') { g.fillStyle = '#8d8a66'; g.beginPath(); g.moveTo(x * T + 3, y * T + 26); g.quadraticCurveTo(x * T + 14, y * T + 4 + h * 6, x * T + 29, y * T + 26); g.fill(); g.fillStyle = '#0002'; g.fillRect(x * T + 16, y * T + 14, 10, 12); }
      if (t === 'g' && h > 0.8) { g.fillStyle = '#e8d66a'; g.fillRect(x * T + h * 20, y * T + h * 26, 2, 2); }
    }
    g.strokeStyle = '#00000018';
    for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, N * T); g.moveTo(0, i * T); g.lineTo(N * T, i * T); g.stroke(); }
    terrainCanvas = c; terrainFor = S;
  }

  function viewMap() {
    return `<div class="mapwrap"><div><div class="mapbox" id="mapbox"><canvas id="map"></canvas>
      <div class="mapctl"><button data-a="zoom" data-v="1.25" aria-label="Zoom in">+</button><button data-a="zoom" data-v="0.8" aria-label="Zoom out">−</button><button data-a="center" aria-label="Centre on village">⌖</button></div><div class="selbar" id="selbar">${selBarHTML()}</div></div>
      <div class="legend">${Object.values(S.owners).map(o => `<span><i style="background:${o.color}"></i>${esc(o.name)}</span>`).join('')}<span><i style="background:#9a9488"></i>Abandoned</span></div></div>
      <div class="panel vinfo" id="vinfo">${vinfoHTML()}</div></div>`;
  }

  function lastIntel(vid) {
    return S.reports.find(r => r.side === 'att' && r.data && r.data.to === vid && r.data.intel);
  }
  function selBarHTML() {
    if (sel == null) return `<span class="sb-hint">Tap a village to attack it</span>`;
    const t = S.villages[sel], v = cur();
    if (t.id === v.id) return `<span class="sb-name">${esc(t.name)}</span><span class="sb-sub">your current village</span>`;
    const own = t.owner === 'p';
    return `<span class="sb-txt"><span class="sb-name"><span style="color:${color(S, t.owner)}">■</span> ${esc(t.name)}</span><span class="sb-sub">${esc(H.ownerName(S, t.owner))} · ${H.dist(t, v).toFixed(1)} tiles</span></span>
      ${own ? `<button class="btn" data-a="sendto" data-v="${t.id}:support">Send troops</button>` : `<button class="btn" data-a="sendto" data-v="${t.id}:attack">Attack</button>`}`;
  }
  function nearbyHTML() {
    const v = cur();
    const list = S.villages.filter(t => t.owner !== 'p').map(t => ({ t, d: H.dist(t, v) })).sort((a, b) => a.d - b.d).slice(0, 8);
    return `<h3 style="margin-top:14px">Nearest villages</h3><table><tbody>${list.map(({ t, d }) => `<tr>
      <td><button class="link" data-a="selv" data-v="${t.id}">${esc(t.name)}</button><div class="small muted"><span style="color:${color(S, t.owner)}">■</span> ${esc(H.ownerName(S, t.owner))}</div></td>
      <td class="r num small">${d.toFixed(1)} tiles</td><td class="r"><button class="btn sm" data-a="sendto" data-v="${t.id}:attack">Attack</button></td></tr>`).join('')}</tbody></table>`;
  }
  function vinfoHTML() {
    if (sel == null) return `<h3>World map</h3><p class="muted">Tap a village on the map, then tap <b>Attack</b> in the bar at the bottom of the map. Drag to move, use + and − to zoom.</p><p class="muted small">Grey flags are abandoned villages: easy loot early on. Coloured flags belong to rival clans.</p>${nearbyHTML()}`;
    const t = S.villages[sel], v = cur();
    const own = t.owner === 'p';
    const d = H.dist(t, v);
    const times = [['Foot', 18], ['Riders', 10], ['Siege', 30], ['Chieftain', 35]].map(([n, sp]) => `<span class="chip">${n} ${dur(d * sp * 60)}</span>`).join(' ');
    const intel = !own && lastIntel(t.id);
    let intelHTML = '';
    if (intel) {
      const it = intel.data.intel;
      intelHTML = `<h3 style="margin-top:12px">Last scouted <span class="muted small">${dur(S.time - intel.time)} ago</span></h3>
        <div class="cost">${H.RES.map((r, i) => `<span>${ico(r)} ${fmt(it.res[i])}</span>`).join('')}</div>
        <div class="troops" style="margin-top:6px">${H.UNIT_KEYS.filter(k => it.units[k]).map(k => `<span class="chip">${H.UNITS[k].name} ${fmt(it.units[k])}</span>`).join('') || '<span class="muted small">No troops seen</span>'}</div>
        <p class="small muted">Palisade ${it.b.wall}, Great Hall ${it.b.hall}</p>`;
    }
    return `<h3>${esc(t.name)} <span class="muted small">(${t.x}|${t.y})</span></h3>
      <dl><dt>Held by</dt><dd><span style="color:${color(S, t.owner)}">■</span> ${esc(H.ownerName(S, t.owner))}</dd>
      <dt>Points</dt><dd class="num">${fmt(H.bPoints(t))}</dd>
      ${own || t.loyalty < 100 ? `<dt>Loyalty</dt><dd class="num">${Math.floor(t.loyalty)}</dd>` : ''}
      <dt>Distance</dt><dd class="num">${d.toFixed(1)} tiles from ${esc(v.name)}</dd></dl>
      ${t.id !== v.id ? `<div class="small muted" style="margin-bottom:10px">Travel: ${times}</div>` : ''}
      <div class="actions">${t.id === v.id ? '<span class="muted">This is your current village.</span>' : own ?
        `<button class="btn" data-a="sendto" data-v="${t.id}:support">Send troops</button><button class="btn alt" data-a="switch" data-v="${t.id}">Go to village</button>${v.b.market ? `<button class="btn alt" data-a="tab" data-v="market">Send carts</button>` : ''}` :
        `<button class="btn" data-a="sendto" data-v="${t.id}:attack">Attack</button>${v.units.scout ? `<button class="btn alt" data-a="scout" data-v="${t.id}">Scout (${Math.min(v.units.scout, 5)})</button>` : ''}`}</div>
      ${intelHTML}`;
  }

  function drawVillage(g, v, px, py, T) {
    const pts = H.bPoints(v);
    const tier = pts < 300 ? 1 : pts < 1500 ? 2 : pts < 5000 ? 3 : 4;
    const s = T / 34;
    g.fillStyle = '#0005'; g.beginPath(); g.ellipse(px, py + 9 * s, 14 * s, 5 * s, 0, 0, 7); g.fill();
    if (v.b.wall) { g.strokeStyle = '#5a3a1c'; g.lineWidth = 2.5 * s; g.setLineDash([2.5 * s, 1.5 * s]); g.beginPath(); g.ellipse(px, py + 3 * s, 15 * s, 10 * s, 0, 0, 7); g.stroke(); g.setLineDash([]); }
    const spots = [[0, 0], [-7, 4], [7, 4], [0, 7]].slice(0, tier);
    for (const [dx, dy] of spots) {
      const x = px + dx * s, y = py + dy * s, w = 9 * s, h = 6 * s;
      g.fillStyle = '#9a6a3a'; g.fillRect(x - w / 2, y - h, w, h);
      g.fillStyle = v.owner ? '#d8ae62' : '#8a8274';
      g.beginPath(); g.moveTo(x - w / 2 - 2 * s, y - h); g.lineTo(x, y - h - 6 * s); g.lineTo(x + w / 2 + 2 * s, y - h); g.fill();
    }
    g.strokeStyle = '#2a1a0e'; g.lineWidth = 1.5 * s; g.beginPath(); g.moveTo(px + 9 * s, py - 2 * s); g.lineTo(px + 9 * s, py - 20 * s); g.stroke();
    g.fillStyle = color(S, v.owner); g.beginPath(); g.moveTo(px + 9 * s, py - 20 * s); g.lineTo(px + 19 * s, py - 16.5 * s); g.lineTo(px + 9 * s, py - 13 * s); g.fill();
  }

  function drawMap() {
    const cv = $('#map'); if (!cv) return;
    const box = cv.parentElement, W = box.clientWidth, Hh = box.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
    if (terrainFor !== S) buildTerrain();
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const T = 34 * mapV.z;
    const ox = W / 2 - mapV.cx * T, oy = Hh / 2 - mapV.cy * T;
    g.fillStyle = '#2c3d24'; g.fillRect(0, 0, W, Hh);
    g.imageSmoothingEnabled = true;
    g.drawImage(terrainCanvas, ox, oy, S.size * T, S.size * T);
    const P = v => [ox + (v.x + 0.5) * T, oy + (v.y + 0.5) * T];
    // movements
    const now = S.time;
    for (const m of S.moves) {
      const a = S.villages[m.from], b = S.villages[m.to];
      const incoming = m.owner !== 'p' && b.owner === 'p' && m.kind === 'attack';
      if (m.owner !== 'p' && !incoming) continue;
      const [x1, y1] = P(a), [x2, y2] = P(b);
      const f = Math.min(1, Math.max(0, (now - m.depart) / (m.arrive - m.depart || 1)));
      const col = incoming ? '#ff4a3a' : m.kind === 'attack' ? '#ffb040' : m.kind === 'return' ? '#8de07a' : m.kind === 'trade' ? '#f0d060' : '#7ab8ff';
      g.strokeStyle = col + '99'; g.lineWidth = 2; g.setLineDash([6, 5]);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, 5, 0, 7); g.fill(); g.stroke();
    }
    for (const v of S.villages) {
      const [px, py] = P(v);
      if (px < -30 || py < -30 || px > W + 30 || py > Hh + 30) continue;
      if (v.id === sel || v.id === S.current) {
        g.strokeStyle = v.id === sel ? '#fff' : '#3d8bff'; g.lineWidth = 2.5;
        g.beginPath(); g.arc(px, py, T * 0.55, 0, 7); g.stroke();
      }
      drawVillage(g, v, px, py, T);
      if (T >= 40 || v.owner === 'p') {
        g.font = `600 ${Math.max(11, Math.min(14, T * 0.3))}px 'Alegreya Sans', sans-serif`;
        g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000a'; g.fillStyle = v.owner === 'p' ? '#cfe2ff' : '#f1e6d4';
        g.strokeText(v.name, px, py + T * 0.55 + 6); g.fillText(v.name, px, py + T * 0.55 + 6);
      }
    }
  }

  function bindMap() {
    const cv = $('#map'); if (!cv) return;
    let drag = null;
    cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, cx: mapV.cx, cy: mapV.cy, moved: false }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => {
      if (!drag) return;
      const T = 34 * mapV.z, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > (e.pointerType === 'mouse' ? 5 : 12)) { drag.moved = true; cv.classList.add('drag'); }
      if (drag.moved) { mapV.cx = clampC(drag.cx - dx / T); mapV.cy = clampC(drag.cy - dy / T); drawMap(); }
    };
    cv.onpointerup = e => {
      cv.classList.remove('drag');
      if (drag && !drag.moved) {
        const r = cv.getBoundingClientRect(), T = 34 * mapV.z;
        const tx = (e.clientX - r.left - r.width / 2) / T + mapV.cx - 0.5, ty = (e.clientY - r.top - r.height / 2) / T + mapV.cy - 0.5;
        let best = null, bd = 0.75;
        for (const v of S.villages) { const d = Math.hypot(v.x - tx, v.y - ty); if (d < bd) { bd = d; best = v; } }
        sel = best ? best.id : null;
        $('#vinfo').innerHTML = vinfoHTML();
        $('#selbar').innerHTML = selBarHTML();
        drawMap();
      }
      drag = null;
    };
    cv.onwheel = e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 0.87); };
  }
  const clampC = c => Math.max(0, Math.min(S.size, c));
  function zoom(f) { mapV.z = Math.max(0.5, Math.min(2.6, mapV.z * f)); drawMap(); }
  function centerMap() { const v = cur(); if (v) { mapV.cx = v.x + 0.5; mapV.cy = v.y + 0.5; } }

  // ---------- send troops ----------
  function openSend(toId, kind) {
    const v = cur(), t = S.villages[toId];
    const avail = H.UNIT_KEYS.filter(k => v.units[k] > 0);
    if (!avail.length) { noTroops(v); return; }
    const att = kind === 'attack';
    const targets = H.BUILD_KEYS.filter(k => k !== 'council');
    modal(`<h2>${att ? 'Attack' : 'Send troops to'} ${esc(t.name)}</h2>
      <p class="muted small">From ${esc(v.name)} · ${H.dist(v, t).toFixed(1)} tiles · held by ${esc(H.ownerName(S, t.owner))}</p>
      <div>${avail.map(k => `<div class="row"><span class="nm">${H.UNITS[k].name}</span><button class="link small" data-m="all" data-v="${k}">all ${fmt(v.units[k])}</button>
        <input type="number" min="0" max="${v.units[k]}" id="su-${k}" inputmode="numeric" aria-label="${H.UNITS[k].name}"></div>`).join('')}</div>
      ${att && v.units.treb ? `<label style="margin-top:10px"><span class="small muted">Trebuchets aim at</span> <select id="su-target"><option value="">Random building</option>${targets.map(k => `<option value="${k}">${H.BUILD[k].name}</option>`).join('')}</select></label>` : ''}
      <p id="su-eta" class="small" style="min-height:1.4em"></p>
      <div class="actions"><button class="btn alt" data-m="every">Select all</button><span style="flex:1"></span><button class="btn alt" data-m="close">Cancel</button>
        <button class="btn" data-m="go" data-v="${toId}:${kind}">${att ? 'Attack' : 'Send'}</button></div>`);
    const upd = () => {
      const u = readUnits();
      const n = H.sumUnits(u);
      if (!n) { $('#su-eta').textContent = ''; return; }
      const tt = H.travelTime(v, t, u);
      let carry = 0, attack = 0;
      for (const k of H.UNIT_KEYS) { carry += (u[k] || 0) * H.UNITS[k].carry; if (H.UNITS[k].cls !== 'scout') attack += (u[k] || 0) * H.UNITS[k].att; }
      $('#su-eta').innerHTML = `Arrives in <b class="num">${dur(tt)}</b> (${clock(S.time + tt)}) · attack ${fmt(attack)} · carries ${fmt(carry)}`;
    };
    $('#modal-box').oninput = upd;
    $('#modal-box').onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const m = b.dataset.m;
      if (m === 'close') closeModal();
      if (m === 'all') { $('#su-' + b.dataset.v).value = v.units[b.dataset.v]; upd(); }
      if (m === 'every') { for (const k of avail) if (k !== 'chief' || att) $('#su-' + k).value = v.units[k]; upd(); }
      if (m === 'go') {
        const u = readUnits();
        const tgt = $('#su-target') ? $('#su-target').value : null;
        const r = H.send(S, v.id, toId, u, kind === 'attack' && u.scout && H.sumUnits(u) === u.scout ? 'attack' : kind, tgt);
        if (!r.ok) { toast(r.why, 'bad'); return; }
        toast(`${kind === 'attack' ? 'Attack' : 'Troops'} on the way. Arrival in ${dur(r.move.arrive - S.time)}.`, 'good');
        closeModal(); render(true);
      }
    };
    function readUnits() { const u = {}; for (const k of avail) { const el = $('#su-' + k); u[k] = Math.max(0, Math.min(v.units[k], Math.floor(+el.value || 0))); } return u; }
  }

  function noTroops(v) {
    const steps = [];
    if (v.b.hall < 3) steps.push(`Upgrade the <b>Great Hall</b> to level 3 (now ${v.b.hall}).`);
    if (!v.b.barracks) steps.push('Build the <b>Barracks</b>.');
    steps.push('Open <b>Recruit</b> and train troops. <b>Pikemen</b> are available straight away; <b>Raiders</b>, the best early attackers, need Forge 2 (Great Hall 5).');
    steps.push('Wait for training to finish, then come back to the map and tap <b>Attack</b> again.');
    const busy = H.RECRUIT_BUILDINGS.some(b => v.rq[b].length);
    const out = S.moves.some(m => m.owner === 'p' && m.from === v.id);
    modal(`<h2>No troops in ${esc(v.name)}</h2>
      <p>${busy ? 'Your troops are still in training. ' : ''}${out ? 'Some of your troops are away on a mission (see the Troops tab). ' : ''}You need soldiers at home to attack.</p>
      <ol>${steps.map(x => `<li>${x}</li>`).join('')}</ol>
      <div class="actions"><button class="btn" data-m="recruit">Go to Recruit</button><button class="btn alt" data-m="village">Go to Village</button><button class="btn alt" data-m="close">Close</button></div>`);
    $('#modal-box').onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      closeModal();
      if (b.dataset.m !== 'close') setTab(b.dataset.m);
    };
  }

  // ---------- troops & commands ----------
  function unitsLine(u) { return H.UNIT_KEYS.filter(k => u[k]).map(k => `${H.UNITS[k].name} ${fmt(u[k])}`).join(', ') || '—'; }
  function viewTroops() {
    const vs = mine();
    const used = H.UNIT_KEYS.filter(k => vs.some(v => v.units[k]));
    const table = used.length ? `<div class="scroll"><table><thead><tr><th>Village</th>${used.map(k => `<th class="r">${H.UNITS[k].name}</th>`).join('')}</tr></thead><tbody>
      ${vs.map(v => `<tr><td><button class="link" data-a="switch" data-v="${v.id}">${esc(v.name)}</button></td>${used.map(k => `<td class="r num">${v.units[k] ? fmt(v.units[k]) : '·'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">No troops at home.</p>';
    const out = S.moves.filter(m => m.owner === 'p').sort((a, b) => a.arrive - b.arrive);
    const kindName = { attack: 'Attack', support: 'Reinforcement', return: 'Returning', trade: 'Carts' };
    const outHTML = out.length ? `<table class="stackt"><tbody>${out.map(m => `<tr><td><b>${kindName[m.kind]}</b><div class="small muted">${esc(S.villages[m.from].name)} → ${esc(S.villages[m.to].name)}</div></td>
      <td class="small">${m.kind === 'trade' ? H.RES.map((r, i) => `${ico(r)} ${fmt(m.loot[i])}`).join(' ') : esc(unitsLine(m.units))}${m.kind === 'return' && m.loot.some(x => x) ? `<div class="muted">Loot ${m.loot.map(fmt).join(' / ')}</div>` : ''}</td>
      <td class="r num">${dur(m.arrive - S.time)}${m.kind === 'attack' || m.kind === 'support' ? `<br><button class="link small" data-a="recall" data-v="${m.id}">recall</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No troops on the move.</p>';
    const inc = S.moves.filter(m => m.kind === 'attack' && m.owner !== 'p' && S.villages[m.to].owner === 'p').sort((a, b) => a.arrive - b.arrive);
    const incHTML = inc.length ? `<table><tbody>${inc.map(m => `<tr><td><span style="color:${color(S, m.owner)}">■</span> <b>${esc(H.ownerName(S, m.owner))}</b><div class="small muted">from ${esc(S.villages[m.from].name)}</div></td>
      <td>→ ${esc(S.villages[m.to].name)}</td><td class="r num bad">${dur(m.arrive - S.time)}</td></tr>`).join('')}</tbody></table>
      <p class="small muted">You cannot see what is coming. Train defenders, raise the Palisade, or send troops from your other villages.</p>` : '<p class="muted">No attacks on the way. For now.</p>';
    return `<div class="stack"><div class="panel"><h3>Incoming attacks</h3>${incHTML}</div>
      <div class="panel"><h3>Your commands</h3>${outHTML}</div>
      <div class="panel"><h3>Troops at home</h3>${table}</div></div>`;
  }

  // ---------- reports ----------
  const KIND_TXT = { win: 'Victory', loss: 'Defeat', scout: 'Scouting', conquest: 'Conquest', lost: 'Village lost', news: 'World news' };
  function viewReports() {
    if (openReport != null) {
      const r = S.reports.find(x => x.id === openReport);
      if (r) { r.read = true; return reportHTML(r); }
      openReport = null;
    }
    const list = S.reports.filter(r => r.kind !== 'news');
    return `<div class="panel"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Reports</h3><span style="flex:1"></span>
      <button class="btn alt sm" data-a="readall">Mark all read</button><button class="btn alt sm" data-a="clearrep">Delete all</button></div>
      <div class="rlist">${list.length ? list.slice(0, 120).map(r => `<button data-a="report" data-v="${r.id}" class="${r.read ? '' : 'unread'}"><span class="dot ${r.kind}"></span>
        <span>${esc(r.title)}</span><span class="t">${clock(r.time)}</span></button>`).join('') : '<p class="muted">No reports yet. Send an attack from the map.</p>'}</div></div>`;
  }
  function unitTable(u, loss) {
    if (!u) return '<p class="muted small">Unknown: none of your troops survived to see.</p>';
    const ks = H.UNIT_KEYS.filter(k => u[k]);
    if (!ks.length) return '<p class="muted small">No troops.</p>';
    return `<div class="scroll"><table><thead><tr><th></th>${ks.map(k => `<th>${H.UNITS[k].name}</th>`).join('')}</tr></thead><tbody>
      <tr><td>Troops</td>${ks.map(k => `<td class="num">${fmt(u[k])}</td>`).join('')}</tr>
      <tr><td>Lost</td>${ks.map(k => `<td class="num ${loss[k] ? 'bad' : ''}">${fmt(loss[k] || 0)}</td>`).join('')}</tr></tbody></table></div>`;
  }
  function reportHTML(r) {
    const d = r.data;
    const head = `<button class="btn alt sm" data-a="report" data-v="">‹ All reports</button>`;
    if (!d) return `<div class="panel">${head}<h2 style="margin-top:12px">${esc(r.title)}</h2></div>`;
    const A = S.villages[d.from], D = S.villages[d.to];
    const lines = [];
    if (d.luck != null && d.aTot != null) lines.push(`Luck ${d.luck > 0 ? '+' : ''}${d.luck}%`);
    if (d.wall) lines.push(`Palisade ${d.wall}${d.wallLost ? ` → <b>${d.wall - d.wallLost}</b>` : ''}`);
    if (d.cat) lines.push(`Trebuchets hit the ${H.BUILD[d.cat.b].name}${d.cat.lost ? `: −${d.cat.lost} level${d.cat.lost > 1 ? 's' : ''}` : ', no damage'}`);
    if (d.loot && d.loot.some(x => x)) lines.push(`Loot ${H.RES.map((x, i) => `${ico(x)} ${fmt(d.loot[i])}`).join(' ')}`);
    if (d.loyalty) lines.push(`Loyalty ${d.loyalty.before} → <b>${d.loyalty.after}</b>`);
    const it = d.intel;
    return `<div class="panel rep">${head}
      <h2 style="margin-top:12px">${esc(r.title)}</h2><p class="muted small">${clock(r.time)} · ${KIND_TXT[r.kind] || ''}</p>
      <h3>${d.attackerWon ? '🏆 ' : ''}Attacker: <span style="color:${color(S, d.attacker)}">${esc(H.ownerName(S, d.attacker))}</span> <span class="muted small">from ${esc(A.name)}</span></h3>
      ${unitTable(d.att, d.attLoss)}
      <h3 style="margin-top:14px">${d.attackerWon ? '' : '🏆 '}Defender: <span style="color:${color(S, d.defender)}">${esc(H.ownerName(S, d.defender))}</span> <span class="muted small">${esc(D.name)}</span></h3>
      ${r.side === 'att' && !d.attackerWon && !it ? unitTable(null) : unitTable(d.def, d.defLoss)}
      ${lines.length ? `<ul class="small" style="padding-left:18px">${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}
      ${it ? `<h3 style="margin-top:14px">Scouts saw</h3><div class="cost">${H.RES.map((x, i) => `<span>${ico(x)} ${fmt(it.res[i])}</span>`).join('')}</div>
        <p class="small">${H.BUILD_KEYS.filter(k => it.b[k]).map(k => `${H.BUILD[k].name} ${it.b[k]}`).join(' · ')}</p>
        <div class="troops">${H.UNIT_KEYS.filter(k => it.units[k]).map(k => `<span class="chip">${H.UNITS[k].name} ${fmt(it.units[k])}</span>`).join('') || '<span class="muted small">No troops left inside.</span>'}</div>` : ''}
      <p style="margin-top:14px"><button class="btn alt sm" data-a="mapto" data-v="${D.id}">Show on map</button></p></div>`;
  }

  // ---------- market ----------
  function viewMarket(v) {
    if (!v.b.market) return `<div class="panel"><h3>Market</h3><p class="muted">Build a Market (Great Hall 3, Storehouse 2) to trade resources and send carts between your villages.</p></div>`;
    const rate = H.exchangeRate(v);
    const others = mine().filter(x => x.id !== v.id);
    const opt = H.RES.map(r => `<option value="${r}">${H.RES_NAME[r]}</option>`).join('');
    return `<div class="grid2"><div class="panel"><h3>Trade with merchants</h3>
      <p class="muted small">Every 100 you give gets you ${Math.round(rate * 100)} back. A higher Market level improves the rate.</p>
      <div class="actions" style="align-items:end">
        <label><span class="small muted">Give</span><br><select id="ex-from">${opt}</select></label>
        <label><span class="small muted">Amount</span><br><input type="number" id="ex-amt" min="0" inputmode="numeric"></label>
        <label><span class="small muted">Get</span><br><select id="ex-to">${H.RES.map((r, i) => `<option value="${r}" ${i === 1 ? 'selected' : ''}>${H.RES_NAME[r]}</option>`).join('')}</select></label>
        <button class="btn" data-a="exchange">Trade</button></div></div>
      <div class="panel"><h3>Send carts</h3>
      ${others.length ? `<p class="muted small">Carts free: ${fmt(H.cartCap(v) - H.cartsBusy(S, v))} of ${fmt(H.cartCap(v))}. They travel ${H.TRADE_SPEED} minutes a tile.</p>
        <label><span class="small muted">To</span><br><select id="tr-to">${others.map(o => `<option value="${o.id}">${esc(o.name)} (${H.dist(v, o).toFixed(1)} tiles)</option>`).join('')}</select></label>
        <div class="actions" style="margin-top:8px">${H.RES.map(r => `<label>${ico(r)} <input type="number" id="tr-${r}" min="0" inputmode="numeric" aria-label="${H.RES_NAME[r]}"></label>`).join('')}</div>
        <p><button class="btn" data-a="trade">Send carts</button></p>` : '<p class="muted">Win a second village to send carts between them.</p>'}</div></div>`;
  }

  // ---------- clans ----------
  function viewClans() {
    const rank = H.ranking(S);
    const total = S.villages.length, need = Math.ceil(total / 2), have = mine().length;
    const news = S.reports.filter(r => r.kind === 'news').slice(0, 12);
    return `<div class="grid2"><div class="panel"><h3>Clans</h3><table><thead><tr><th>#</th><th>Clan</th><th class="r">Villages</th><th class="r">Points</th></tr></thead><tbody>
      ${rank.map((r, i) => `<tr ${r.id === 'p' ? 'style="background:#3d8bff1a"' : ''}><td>${i + 1}</td><td><span style="color:${r.color}">■</span> ${esc(r.name)}${r.villages ? '' : ' <span class="muted small">(wiped out)</span>'}</td><td class="r num">${r.villages}</td><td class="r num">${fmt(r.points)}</td></tr>`).join('')}</tbody></table></div>
      <div class="stack"><div class="panel"><h3>Your goal</h3><p class="small">Hold half of all villages, or wipe out every rival clan.</p>
        <div class="goal"><i style="width:${Math.min(100, have / need * 100)}%"></i></div><p class="small muted num">${have} of ${need} villages</p></div>
        <div class="panel"><h3>World news</h3>${news.length ? `<ul class="small" style="padding-left:18px;margin:0">${news.map(n => `<li>${esc(n.title)} <span class="muted">${clock(n.time)}</span></li>`).join('')}</ul>` : '<p class="muted small">No village has changed hands yet.</p>'}</div></div></div>`;
  }

  // ---------- menu ----------
  function newGameForm() {
    return `<div class="form">
      <label><span>Your clan's name</span><input type="text" id="ng-name" maxlength="24" value="${esc(S ? S.owners.p.name : 'Clan of the Woad')}"></label>
      <label><span>Your first village</span><input type="text" id="ng-village" maxlength="20" value="Hillfort"></label>
      <label><span>Difficulty</span><select id="ng-diff"><option value="easy">Easy: slow rivals, 5 days of peace</option><option value="normal" selected>Normal: 3 days of peace</option><option value="hard">Hard: strong rivals, 1½ days of peace</option></select></label>
      <label><span>Rival clans</span><select id="ng-tribes">${[3, 4, 5, 6, 7, 8].map(n => `<option ${n === 6 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="btn" data-a="newgame">${S ? 'Start a new game' : 'Found your village'}</button></div>`;
  }
  function viewMenu() {
    const help = `<div class="panel help"><h2>How to play</h2>
      <p>You lead a small clan on a hilltop. Grow it into a realm by building, raiding and winning over other villages.</p>
      <h3>Economy</h3><p>Woodcutters, Clay Pit and Iron Mine produce resources every hour. The Storehouse caps what you can hold; the Farm caps how many buildings and troops you can feed. The Great Hall speeds up building and unlocks new buildings. Up to four upgrades can wait in the queue.</p>
      <h3>Troops</h3><p>Pikemen, Shieldbearers and Bowmen defend. Raiders, Horsemen, Horse Archers and Lancers attack. Each defender is stronger against some kinds of attacker, so mix them. Outriders scout. Rams knock down the Palisade and Trebuchets damage a building you pick.</p>
      <h3>Raiding</h3><p>Grey flags on the map are abandoned villages. Attack them to carry off their resources. A Hiding Pit keeps some of yours safe from raiders. Scout first to see what is inside.</p>
      <h3>Conquest</h3><p>Build the Elder Council (Great Hall 10, Forge 10, Market 3) and raise a Chieftain. Every winning attack that he survives lowers the village's loyalty by 20 to 35. At 0 the village joins you. Loyalty grows back by 1 an hour, so send several attacks close together.</p>
      <h3>Time</h3><p>Game time runs at the speed you pick in the top bar: at 60× one real second is one game minute. The game saves itself in this browser.</p>
      <h3>Winning</h3><p>Hold half of all villages, or wipe out every rival clan. Lose your last village and the game is over.</p></div>`;
    if (!S) return `<div class="hero"><h1>Hillfort Clans</h1><p class="muted" style="max-width:560px;margin:0 auto 22px">Raise a hillfort, train a warband, raid the abandoned villages and win over your rivals' strongholds, one chieftain at a time.</p>
      <div class="panel" style="max-width:480px;margin:0 auto">${newGameForm()}</div></div>${help}`;
    return `<div class="grid2">${help}<div class="stack"><div class="panel"><h3>New game</h3><p class="small warn">This replaces your current game.</p>${newGameForm()}</div>
      <div class="panel"><h3>Rename village</h3><div class="actions"><input type="text" id="rn" maxlength="20" value="${esc(cur() ? cur().name : '')}"><button class="btn alt" data-a="rename">Rename</button></div></div></div></div>`;
  }

  // ---------- modal ----------
  function modal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); const i = $('#modal-box input'); if (i) i.focus(); }
  function closeModal() { $('#modal').classList.add('hidden'); $('#modal-box').innerHTML = ''; $('#modal-box').onclick = null; $('#modal-box').oninput = null; }
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });

  function pickVillage() {
    modal(`<h2>Your villages</h2>${mine().map(v => `<div class="row"><span class="nm"><b>${esc(v.name)}</b> <span class="muted small">(${v.x}|${v.y}) · ${fmt(H.bPoints(v))} points</span></span><button class="btn sm" data-m="go" data-v="${v.id}">Open</button></div>`).join('')}
      <p><button class="btn alt" data-m="close">Close</button></p>`);
    $('#modal-box').onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      if (b.dataset.m === 'go') { S.current = +b.dataset.v; render(true); }
      closeModal();
    };
  }

  // ---------- render ----------
  function render(force) {
    renderTop();
    if (!S) { const h = viewMenu(); if (h !== lastHTML) { $('#view').innerHTML = h; lastHTML = h; } return; }
    const v = cur();
    if (!v) return;
    let html;
    switch (tab) {
      case 'village': html = viewVillage(v); break;
      case 'recruit': html = viewRecruit(v); break;
      case 'map':
        if (force || !$('#map')) { $('#view').innerHTML = viewMap(); lastHTML = ''; bindMap(); drawMap(); }
        else { const vi = $('#vinfo'); if (vi && !pointerDown && !vi.contains(document.activeElement)) { const h = vinfoHTML(); if (vi.dataset.h !== h) { vi.innerHTML = h; vi.dataset.h = h; } const sb = $('#selbar'); if (sb && !pointerDown) { const h2 = selBarHTML(); if (sb.dataset.h !== h2) { sb.innerHTML = h2; sb.dataset.h = h2; } } } }
        return;
      case 'troops': html = viewTroops(); break;
      case 'reports': html = viewReports(); break;
      case 'market': html = viewMarket(v); break;
      case 'clans': html = viewClans(); break;
      default: html = viewMenu();
    }
    if (!force && (html === lastHTML || pointerDown)) return;
    // keep what the player is typing
    const keep = {};
    document.querySelectorAll('#view input, #view select').forEach(i => { if (i.id) keep[i.id] = i.value; });
    const focus = document.activeElement && document.activeElement.id;
    $('#view').innerHTML = html;
    lastHTML = html;
    for (const id in keep) { const el = document.getElementById(id); if (el) el.value = keep[id]; }
    if (focus) { const el = document.getElementById(focus); if (el) el.focus(); }
    flashB = null;
  }

  function setTab(t) {
    tab = t; lastHTML = '';
    if (t === 'map' && sel == null) centerMap();
    window.scrollTo(0, 0);
    render(true);
  }

  // ---------- actions ----------
  document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  document.addEventListener('pointerup', () => { setTimeout(() => { pointerDown = false; }, 0); }, true);
  document.addEventListener('pointercancel', () => { pointerDown = false; }, true);

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || b.closest('#modal-box')) return;
    const a = b.dataset.a, val = b.dataset.v;
    const v = cur();
    switch (a) {
      case 'tab': openReport = null; setTab(val); return;
      case 'speed': S.speed = +val; renderTop(); return;
      case 'build': { const r = H.build(S, v.id, val); if (!r.ok) toast(r.why, 'bad'); break; }
      case 'cancelb': H.cancelBuild(S, v.id, +val); break;
      case 'flash': flashB = val; if (tab === 'village') { render(true); const row = document.getElementById('b-' + val); if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return;
      case 'rmax': { const el = $('#rq-' + val); if (el) el.value = H.maxRecruit(S, v, val); return; }
      case 'recruit': {
        const el = $('#rq-' + val); const n = Math.floor(+(el && el.value) || 0);
        const r = H.recruit(S, v.id, val, n);
        if (!r.ok) toast(r.why, 'bad'); else { toast(`Training ${n} ${H.UNITS[val].name}`, 'good'); el.value = ''; }
        break;
      }
      case 'cancelr': { const [bb, i] = val.split(':'); H.cancelRecruit(S, v.id, bb, +i); break; }
      case 'zoom': zoom(+val); return;
      case 'center': centerMap(); sel = null; render(true); return;
      case 'selv': { const t = S.villages[+val]; sel = t.id; mapV.cx = t.x + 0.5; mapV.cy = t.y + 0.5; render(true); $('#mapbox').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      case 'sendto': { const [id, kind] = val.split(':'); openSend(+id, kind); return; }
      case 'scout': { const r = H.send(S, v.id, +val, { scout: Math.min(v.units.scout, 5) }, 'attack'); toast(r.ok ? `Outriders sent. Back with news in ${dur((r.move.arrive - S.time) * 2)}.` : r.why, r.ok ? 'good' : 'bad'); break; }
      case 'switch': S.current = +val; sel = null; if (tab === 'map') centerMap(); break;
      case 'recall': H.recall(S, +val); break;
      case 'report': openReport = val ? +val : null; break;
      case 'readall': S.reports.forEach(r => { r.read = true; }); break;
      case 'clearrep': S.reports = S.reports.filter(r => r.kind === 'news'); break;
      case 'mapto': { const t = S.villages[+val]; sel = t.id; mapV.cx = t.x + 0.5; mapV.cy = t.y + 0.5; openReport = null; setTab('map'); return; }
      case 'exchange': {
        const r = H.exchange(S, v.id, $('#ex-from').value, $('#ex-to').value, +$('#ex-amt').value);
        toast(r.ok ? `Traded for ${fmt(r.get)}` : r.why, r.ok ? 'good' : 'bad'); if (r.ok) $('#ex-amt').value = ''; break;
      }
      case 'trade': {
        const r = H.sendTrade(S, v.id, +$('#tr-to').value, H.RES.map(x => +$('#tr-' + x).value));
        toast(r.ok ? 'Carts are on the road' : r.why, r.ok ? 'good' : 'bad'); if (r.ok) H.RES.forEach(x => { $('#tr-' + x).value = ''; }); break;
      }
      case 'rename': { const n = $('#rn').value.trim().slice(0, 20); if (n) { v.name = n; toast('Renamed', 'good'); } break; }
      case 'newgame': {
        const name = $('#ng-name').value.trim().slice(0, 24) || 'Your Clan';
        S = H.newGame({ name, villageName: $('#ng-village').value.trim().slice(0, 20) || 'Hillfort', diff: $('#ng-diff').value, tribes: +$('#ng-tribes').value });
        S.events = []; seenReport = 0; seenIncoming = new Set(); sel = null; openReport = null;
        save(); centerMap(); setTab('village'); toast('Your clan has a home. Start with the Woodcutters.', 'good');
        return;
      }
    }
    render(true);
  });
  $('#vprev').onclick = () => cycle(-1);
  $('#vnext').onclick = () => cycle(1);
  $('#vname').onclick = () => { if (S && mine().length) pickVillage(); };
  function cycle(d) {
    if (!S) return;
    const m = mine(); if (m.length < 2) return;
    const i = m.findIndex(v => v.id === S.current);
    S.current = m[(i + d + m.length) % m.length].id;
    if (tab === 'map') centerMap();
    render(true);
  }

  // ---------- loop ----------
  function handleEvents() {
    for (const e of S.events || []) if (e.type === 'built') toast(`${H.BUILD[e.b].name} reached level ${e.lvl} in ${S.villages[e.v].name}`);
    S.events = [];
    const fresh = S.reports.filter(r => r.id > seenReport && r.kind !== 'news');
    if (S.reports[0]) seenReport = Math.max(seenReport, S.reports[0].id);
    for (const r of fresh.slice(0, 3)) toast(r.title, r.kind === 'win' || r.kind === 'conquest' ? 'good' : r.kind === 'scout' ? '' : 'bad');
  }
  function gameOver() {
    const won = S.over === 'won';
    modal(`<h2>${won ? 'Your clan rules the hills' : 'Your last village has fallen'}</h2>
      <p>${won ? `After ${Math.floor(S.time / 86400) + 1} days, ${esc(S.owners.p.name)} holds ${mine().length} villages.` : 'The rival clans have taken everything. Your people scatter into the forest.'}</p>
      <p><button class="btn" data-m="new">New game</button> <button class="btn alt" data-m="close">Look around</button></p>`);
    $('#modal-box').onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      closeModal();
      if (b.dataset.m === 'new') setTab('menu');
    };
  }

  let last = performance.now(), overShown = false;
  setInterval(() => {
    const now = performance.now();
    const dt = Math.min(2, (now - last) / 1000); last = now;
    if (!S) return;
    if (!S.over && S.speed > 0) H.tick(S, dt * S.speed);
    handleEvents();
    if (S.over && !overShown) { overShown = true; save(); gameOver(); }
    frame++;
    if (tab === 'map') { drawMap(); if (frame % 4 === 0) render(); renderTop(); }
    else if (frame % 4 === 0) render(); else renderTop();
    if (now - lastSave > 10000) { lastSave = now; save(); }
  }, 250);
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('resize', () => { if (tab === 'map') drawMap(); });

  if (S) { S.events = []; overShown = !!S.over; centerMap(); }
  render(true);
})();
