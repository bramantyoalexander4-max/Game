// Nightshift Syndicate: browser UI.
(function () {
  'use strict';
  const E = window.Syndicate;
  const A = window.SyndicateArt;
  const SND = window.SyndicateSound || { play() {}, siren() {}, unlock() {}, setSfx() {}, setMusic() {}, buzz() {}, prefs: { sfx: false, music: false } };
  const OPT_SOUND = { pick: 'pick', back: 'pick', crack: 'pick', pickcase: 'pick', smash: 'smash', rip: 'thud', saw: 'saw', cut: 'saw',
    hotwire: 'zap', punch: 'thud', clone: 'zap', reflash: 'zap', bypass: 'zap', loop: 'zap', map: 'zap', sweep: 'zap', jam: 'zap',
    talk: 'talk', walk: 'talk', crawl: 'footsteps', wait: 'footsteps', scare: 'thud', command: 'thud', force: 'thud', block: 'rev', rush: 'footsteps' };
  // Pick the sound for a choice by comparing the job before and after it.
  function opSound(before, k, r) {
    const op = E.state.op;
    if (!op || !r || !r.ok) return;
    if ((r.lines || []).some((l) => / improves /.test(l))) setTimeout(() => SND.play('levelup'), 450);
    if (op.status === 'done') {
      const how = op.result.how;
      if (how === 'busted') { SND.play('arrest'); SND.buzz([300, 120, 300]); }
      else if (how === 'fail') SND.play('fail');
      else if (how === 'chased' || how === 'onfoot') SND.play('escape');
      else if (how === 'clean') SND.play(op.kind === 'car' ? 'engine' : 'cash');
      if (op.result.won) { setTimeout(() => SND.play('win'), 900); SND.buzz([80, 60, 80, 60, 400]); }
      return;
    }
    if (op.escape && !before.escape) { SND.play('alarm'); SND.buzz([120, 80, 120, 80, 120]); return; }
    if (op.grabs > before.grabs) { SND.play('cash'); return; }
    if (op.i > before.i) {
      SND.play(OPT_SOUND[k] || 'click');
      if (before.step === 'ignition' || before.step === 'immobilizer') setTimeout(() => SND.play('engine'), 250);
      else setTimeout(() => SND.play('success'), 280);
      return;
    }
    SND.play(before.step === 'alarm' ? 'alarm' : 'fail');
  }
  const vehicle = (model, paint) => A.photo(model, E.modelDef(model).name) || A.car(model, paint, { scene: true });
  const carPic = (model, paint, extra) => `<div class="art ${extra || ''}">${vehicle(model, paint)}</div>`;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const M = E.money;
  let tab = 'streets';
  let pickState = null; // party picker
  let raceState = null;
  let startBg = 'wheelman';

  const LAYER_ICONS = { door: '🚪', chain: '⛓️', alarm: '🚨', wheellock: '🔒', ignition: '🔑', immobilizer: '🧠', tracker: '📡' };

  // ---------- generic ----------
  function toast(msg) {
    if (!msg) return;
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 2600);
  }
  function openModal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); }
  function closeModal() { SND.siren(false); $('#modal').classList.add('hidden'); $('#modal-box').innerHTML = ''; pickState = null; raceState = null; }
  function act(r, snd) { if (r && r.msg) toast(r.msg); SND.play(r && r.ok ? (snd || 'coin') : 'fail'); E.save(); render(); return r; }
  const first = (n) => esc(n.split(' ')[0]);
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

  // ---------- start ----------
  function renderStart() {
    const hasSave = E.load();
    if (hasSave) { render(); return; }
    $('#app').innerHTML = `
      <div class="start">
        <div class="hero">${A.hasPhoto('vento') ? `${A.photo('vento', 'A supercar at night')}<div class="hero-shade"></div>` : `${A.city('cinder')}<div class="hero-car">${A.car('vento', 'hero', { paint: '#f2b134' })}</div>`}</div>
        <div class="brand">a game of cars, crews and bad decisions</div>
        <h1>Nightshift<br>Syndicate</h1>
        <p class="dim">Build a crew, steal cars, pull heists and stay one step ahead of the police across five cities. Your goal: empty the Meridian Casino vault in Cinder Bay. Get arrested three times and it's over.</p>
        <h2>Your name</h2>
        <input id="bossname" maxlength="24" placeholder="e.g. Frankie Vale" style="width:100%">
        <h2>Your background</h2>
        <div class="bgpick">
          ${Object.entries(E.BACKGROUNDS).map(([k, b]) => `
            <div class="pickrow ${k === startBg ? 'on' : ''}" data-act="bg" data-k="${k}">
              <div><b>${b.name}</b> <span class="tag">${E.SKILL_NAMES[b.skill]}</span><div class="dim">${b.blurb}</div></div>
            </div>`).join('')}
        </div>
        <button class="primary" data-act="newgame" style="width:100%;padding:12px">Start the first night</button>
      </div>`;
  }

  // ---------- header ----------
  function header() {
    const s = E.state; const c = E.city();
    const debt = s.debt.amount > 0 ? `<span class="${s.debt.due - s.night <= 2 ? 'red' : 'dim'}">Debt ${M(s.debt.amount)} · due night ${s.debt.due}</span>` : '<span class="green">No debt</span>';
    return `<div class="top">
      <div class="spread"><div class="brand">Nightshift Syndicate</div><div class="row" style="gap:8px"><span class="dim" style="font-size:13px">${esc(E.cityDef(s.city).name)} · Night ${s.night}</span><button class="small icon" data-act="sound" aria-label="Sound settings">${SND.prefs.sfx || SND.prefs.music ? '🔊' : '🔇'}</button></div></div>
      <div class="stats">
        <div class="stat"><span>Cash</span><b class="amber">${M(s.cash)}</b></div>
        <div class="stat"><span>Rep</span><b>${Math.floor(s.rep)}</b></div>
        <div class="stat"><span>Heat</span><b class="${c.heat > 60 ? 'red' : c.heat > 35 ? 'amber' : ''}">${Math.round(c.heat)}</b><div class="bar"><i style="width:${c.heat}%"></i></div></div>
        <div class="stat"><span>Strikes</span><b class="${s.strikes ? 'red' : ''}">${'●'.repeat(s.strikes)}${'○'.repeat(3 - s.strikes)}</b></div>
      </div>
      <div style="font-size:12px;margin-top:4px">${debt}</div>
    </div>`;
  }
  function tabs() {
    const T = [['streets', '🌃', 'Streets'], ['crew', '🧑‍🤝‍🧑', 'Crew'], ['garage', '🚗', 'Garage'], ['town', '🏪', 'Town'], ['map', '🗺️', 'Map'], ['log', '📓', 'Log']];
    return `<nav class="tabs">${T.map(([k, ic, n]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-k="${k}"><span class="ic">${ic}</span>${n}</button>`).join('')}</nav>
      <button class="primary endnight" data-act="endnight">End night ☾</button>`;
  }

  // ---------- streets ----------
  function streets() {
    const s = E.state; const c = E.city();
    const free = s.crew.filter(E.available).length;
    let h = `<div class="banner">${A.city(s.city)}<h2>${esc(E.cityDef(s.city).name)}</h2></div><p class="dim" style="margin:0">${esc(E.cityDef(s.city).blurb)} ${free ? `<span class="teal">${free} crew free tonight.</span>` : '<span class="amber">Everyone has done their job tonight. End the night when ready.</span>'}</p>`;
    c.districts.forEach((d) => {
      const dt = E.DISTRICT_TYPES[d.type];
      h += `<div class="district"><div class="strip">${A.district(d.type, s.city, d.name)}</div><div class="district-head"><h3>${esc(d.name)}</h3><span class="dim" style="font-size:12px">Patrols ${dt.patrol >= 1.3 ? 'heavy' : dt.patrol >= 1 ? 'regular' : 'light'}</span></div><div class="grid targets">`;
      d.cars.forEach((t) => {
        const m = E.modelDef(t.model);
        h += `<div class="card target ${t.done ? 'done' : ''}">${carPic(m.id, t.id)}
          <div class="spread"><h3>${esc(m.name)}</h3><span class="stars">${stars(m.tier)}</span></div>
          <div class="dim" style="font-size:13px">${m.cls} ${esc(t.spot)} · ~${M(m.value * t.cond / 100 * E.cityDef(s.city).price)}</div>
          <div class="locks">${t.layers.map((l) => `<span class="tag" title="${E.STEPS[l.id].name}">${LAYER_ICONS[l.id] || ''} ${E.STEPS[l.id].name} ${l.d}</span>`).join('')}</div>
          <button class="small" data-act="case" data-k="${t.id}" ${t.done || !free ? 'disabled' : ''}>${t.done ? 'Gone' : 'Steal it'}</button>
        </div>`;
      });
      const hd = E.HEISTS[d.heist.type];
      const locked = s.rep < hd.rep;
      h += `<div class="card target ${d.heist.done ? 'done' : ''}" style="border-color:${hd.final ? 'var(--pink)' : 'var(--line)'}"><div class="art">${A.heist(d.heist.type)}</div>
        <div class="spread"><h3>💰 ${esc(hd.name)}</h3><span class="tag">${hd.crew}+ crew</span></div>
        <div class="dim" style="font-size:13px">Takes ${M(hd.loot[0] * E.cityDef(s.city).price)}–${M(hd.loot[1] * E.cityDef(s.city).price)} · difficulty ${hd.level}${hd.steps.includes('h_ambush') ? ' · needs a getaway car' : ''}</div>
        <div style="margin-top:8px">${locked ? `<span class="tag warn">Needs ${hd.rep} rep</span>` : `<button class="small" data-act="case" data-k="${d.heist.id}" ${d.heist.done || !free ? 'disabled' : ''}>${d.heist.done ? 'Done' : 'Plan the job'}</button>`}</div>
      </div></div></div>`;
    });
    return h;
  }

  // ---------- crew ----------
  function crewCard(c, extra) {
    const top = Math.max(...E.SKILLS.map((k) => c.skills[k]));
    const st = c.status === 'ok' ? (c.acted ? '<span class="tag">Done tonight</span>' : '<span class="tag good">Ready</span>')
      : c.status === 'hurt' ? `<span class="tag warn">Hurt · ${c.nights} nights</span>` : `<span class="tag warn">In jail · ${c.nights} nights</span>`;
    return `<div class="card">
      <div class="spread"><h3>${esc(c.name)}${c.boss ? ' <span class="amber">(you)</span>' : ''}</h3>${extra ? '' : st}</div>
      <div class="dim" style="font-size:13px">${E.BACKGROUNDS[c.bg].name}${c.boss ? '' : ` · wage ${M(c.wage)}/night`}</div>
      <div class="skills">${E.SKILLS.map((k) => `<span>${E.SKILL_NAMES[k]}</span><div class="sk"><i class="${c.skills[k] === top ? 'top' : ''}" style="width:${c.skills[k] * 10}%"></i></div><b>${c.skills[k]}</b>`).join('')}</div>
      ${extra || (c.boss ? '' : `<button class="small danger" data-act="fire" data-k="${c.id}">Let go</button>`)}
    </div>`;
  }
  function crew() {
    const s = E.state;
    return `<h2>Your crew <span class="dim">(${s.crew.length}/6)</span></h2>
      <p class="dim" style="margin-top:0">Each person can do one job a night. Skills grow every time someone succeeds at something.</p>
      <div class="grid">${s.crew.map((c) => crewCard(c)).join('')}</div>`;
  }

  // ---------- garage ----------
  function garage() {
    const s = E.state; const c = E.city();
    let h = `<h2>Garage in ${esc(E.cityDef(s.city).name)} <span class="dim">(${c.garage.length}/${c.slots})</span></h2>
      <p class="dim" style="margin-top:0">Hot cars fetch less at the fence. Wait for them to cool down, or respray them. Tracked cars get found by the police unless you chop or respray them fast.</p>`;
    if (!c.garage.length) h += '<div class="card dim">Empty. Go and steal something.</div>';
    h += '<div class="grid">';
    c.garage.forEach((car) => {
      const m = E.modelDef(car.model); const q = E.quote(car.id);
      const fits = s.contracts.filter((k) => E.contractFits(k, car));
      h += `<div class="card">${carPic(m.id, car.paint || car.id)}
        <div class="spread"><h3>${esc(m.name)}</h3><span class="stars">${stars(m.tier)}</span></div>
        <div class="row" style="margin:4px 0">
          <span class="tag">${m.cls}</span><span class="tag">Speed ${m.speed}${car.tune ? '+' + car.tune : ''}</span><span class="tag">Cond ${car.cond}%</span>
          ${car.hot > 0 ? `<span class="tag hot">Hot · ${car.hot} nights</span>` : '<span class="tag good">Cool</span>'}
          ${car.tracked ? '<span class="tag warn">📡 Tracker!</span>' : ''}
        </div>
        <div class="row" style="margin-top:8px">
          ${fits.map((k) => `<button class="small primary" data-act="deliver" data-k="${k.id}" data-car="${car.id}">Deliver to ${esc(k.from)}</button>`).join('')}
          <button class="small" data-act="sell" data-k="${car.id}" ${q.fence == null ? 'disabled' : ''}>Fence ${q.fence == null ? '✗' : M(q.fence)}</button>
          <button class="small" data-act="chop" data-k="${car.id}">Chop ${M(q.chop)}</button>
          <button class="small" data-act="svc" data-w="respray" data-k="${car.id}">Respray ${M(q.respray)}</button>
          ${q.repair ? `<button class="small" data-act="svc" data-w="repair" data-k="${car.id}">Repair ${M(q.repair)}</button>` : ''}
          ${q.tune != null ? `<button class="small" data-act="svc" data-w="tune" data-k="${car.id}">Tune ${M(q.tune)}</button>` : ''}
        </div>
      </div>`;
    });
    h += '</div>';
    h += `<div class="card" style="margin-top:10px"><div class="spread"><span>More space in this garage</span><button class="small" data-act="slot" ${c.slots >= 8 ? 'disabled' : ''}>${c.slots >= 8 ? 'Maxed' : 'Buy slot ' + M(E.slotCost())}</button></div></div>`;
    const others = E.CITIES.filter((cd) => cd.id !== s.city && s.cities[cd.id].garage.length);
    if (others.length) h += `<p class="dim">Also parked: ${others.map((cd) => `${s.cities[cd.id].garage.length} in ${cd.name}`).join(', ')}.</p>`;
    return h;
  }

  // ---------- town ----------
  function town() {
    const s = E.state; const c = E.city();
    let h = '<h2>Orders</h2><div class="grid">';
    s.contracts.forEach((k) => {
      const want = k.model ? E.modelDef(k.model).name : `any ${k.cls}`;
      h += `<div class="card"><h3>${esc(k.from)}</h3><div>Wants <b class="amber">${esc(want)}</b></div><div class="dim" style="font-size:13px">Pays ${Math.round(k.mult * 100)}% of value · until night ${k.due} · no trackers</div></div>`;
    });
    h += '</div>';

    h += '<h2>The Lantern bar: people looking for work</h2><div class="grid">';
    s.recruits.forEach((r) => { h += crewCard(r, `<button class="small primary" data-act="hire" data-k="${r.id}">Hire ${M(r.fee)} · ${M(r.wage)}/night</button>`); });
    if (!s.recruits.length) h += '<div class="card dim">Nobody new tonight. Check back in a few nights.</div>';
    h += '</div>';

    h += '<h2>Hardware store</h2><div class="grid">';
    Object.entries(E.TOOLS).forEach(([k, t]) => {
      h += `<div class="card"><div class="spread"><h3>${t.name}</h3>${s.tools[k] ? '<span class="tag good">Owned</span>' : `<button class="small" data-act="tool" data-k="${k}">${M(t.price)}</button>`}</div><div class="dim" style="font-size:13px">${t.desc}</div></div>`;
    });
    h += '</div>';

    const hurt = s.crew.filter((x) => x.status === 'hurt'); const jailed = s.crew.filter((x) => x.status === 'jail');
    h += '<h2>Clinic and lawyer</h2><div class="grid">';
    hurt.forEach((x) => { h += `<div class="card spread"><span>${esc(x.name)} · hurt ${x.nights} nights</span><button class="small" data-act="heal" data-k="${x.id}">Treat ${M(E.healCost(x))}</button></div>`; });
    jailed.forEach((x) => { h += `<div class="card spread"><span>${esc(x.name)} · jail ${x.nights} nights</span><button class="small" data-act="bail" data-k="${x.id}">Bail ${M(E.bailCost(x))}</button></div>`; });
    if (!hurt.length && !jailed.length) h += '<div class="card dim">Everyone is healthy and free.</div>';
    h += '</div>';

    const nxt = E.SAFEHOUSE[c.safe + 1];
    h += `<h2>Safehouse</h2><div class="card"><div class="spread"><div><b>${E.SAFEHOUSE[c.safe].name}</b><div class="dim" style="font-size:13px">A better safehouse cools heat faster and makes police raids rarer and less costly.</div></div>
      ${nxt ? `<button class="small" data-act="safe">${esc(nxt.name)} ${M(nxt.cost)}</button>` : '<span class="tag good">Best</span>'}</div></div>`;

    h += `<h2>Mother Kestrel, moneylender</h2><div class="card">
      <div>${s.debt.amount ? `You owe <b class="amber">${M(s.debt.amount)}</b>, due night ${s.debt.due}. Miss it and her collectors come round.` : 'You owe her nothing. She likes that.'}</div>
      <div class="row" style="margin-top:8px">
        ${s.debt.amount ? `<button class="small primary" data-act="repay">Pay ${M(Math.min(s.debt.amount, s.cash))}</button>` : ''}
        ${[1000, 5000, 20000].filter((a) => a <= E.lendLimit()).map((a) => `<button class="small" data-act="borrow" data-k="${a}">Borrow ${M(a)} (owe ${M(a * 1.25)})</button>`).join('')}
      </div></div>`;

    h += `<h2>The Underpass: street racing</h2><div class="card"><div class="dim" style="font-size:13px">Race a car from this garage. Winning earns cash and rep. A hot car draws heat.${s.pink ? ` Tonight someone will bet their <b class="amber">${E.modelDef(s.pink.model).name}</b> (${s.pink.cond}%) in a pink-slip race.` : ''}</div>
      <button class="small" style="margin-top:8px" data-act="raceopen" ${c.garage.length ? '' : 'disabled'}>Go racing</button></div>`;
    return h;
  }

  // ---------- map ----------
  function map() {
    const s = E.state;
    let h = `<h2>Cities</h2><p class="dim" style="margin-top:0">Train tickets for the crew: ${M(E.travelCost())}. Travelling takes the night. Each garage stays in its city.</p><div class="grid">`;
    E.CITIES.forEach((cd) => {
      const here = cd.id === s.city; const open = s.rep >= cd.rep; const st = s.cities[cd.id];
      h += `<div class="card" style="${here ? 'border-color:var(--amber)' : ''}"><div class="art">${A.city(cd.id)}</div>
        <div class="spread"><h3>${cd.name}</h3>${here ? '<span class="tag good">You are here</span>' : ''}</div>
        <div class="dim" style="font-size:13px">${cd.blurb}</div>
        <div class="row" style="margin:6px 0"><span class="tag">Prices ×${cd.price}</span><span class="tag">Police ×${cd.police}</span><span class="tag">Heat ${Math.round(st.heat)}</span>${st.garage.length ? `<span class="tag">${st.garage.length} cars parked</span>` : ''}</div>
        ${here ? '' : open ? `<button class="small" data-act="travel" data-k="${cd.id}">Travel</button>` : `<span class="tag warn">Needs ${cd.rep} rep</span>`}
      </div>`;
    });
    return h + '</div>';
  }

  function photoCredits() {
    const C = window.SyndicatePhotoCredits;
    if (!C) return '';
    const safeUrl = (u) => (/^https:\/\//.test(u || '') ? esc(u) : '');
    return `<h2>Photo credits</h2><div class="card credits"><p style="margin-top:0">Car photos come from Wikimedia Commons, cropped for the game. Brands shown belong to their owners; the game uses fictional names.</p>
      ${Object.entries(C).map(([k, c]) => `<div><b>${esc(E.modelDef(k) ? E.modelDef(k).name : k)}</b>: ${safeUrl(c.source) ? `<a href="${safeUrl(c.source)}" target="_blank" rel="noopener">${esc(c.title)}</a>` : esc(c.title)} by ${esc(c.author)}, ${safeUrl(c.license_url) ? `<a href="${safeUrl(c.license_url)}" target="_blank" rel="noopener">${esc(c.license)}</a>` : esc(c.license)}</div>`).join('')}
    </div>`;
  }
  function logTab() {
    const s = E.state;
    return `<h2>What happened</h2>
      <div class="card"><div class="row"><span class="tag">Cars stolen ${s.stats.cars}</span><span class="tag">Heists ${s.stats.heists}</span><span class="tag">Earned ${M(s.stats.earned)}</span><span class="tag">Arrests ${s.stats.arrests}</span><span class="tag">Races won ${s.stats.raceWins}/${s.stats.races}</span></div></div>
      <div class="log card" style="margin-top:10px">${s.log.map((l) => `<div><b>N${l.n}</b>${esc(l.t)}</div>`).join('')}</div>
      <button class="danger small" style="margin-top:14px" data-act="wipe">Abandon this game and start over</button>
      ${photoCredits()}`;
  }

  // ---------- party picker ----------
  function openPicker(targetId) {
    const s = E.state;
    const f = findTargetUI(targetId);
    pickState = { target: targetId, kind: f.kind, party: [], getaway: null, f };
    const firstFree = s.crew.find(E.available);
    if (firstFree) pickState.party.push(firstFree.id);
    renderPicker();
  }
  function findTargetUI(id) {
    for (const d of E.city().districts) {
      const c = d.cars.find((x) => x.id === id); if (c) return { kind: 'car', t: c, d };
      if (d.heist.id === id) return { kind: 'heist', t: d.heist, d };
    }
    return null;
  }
  function renderPicker() {
    const s = E.state; const p = pickState; const f = p.f;
    let title; let note; let max;
    if (p.kind === 'car') {
      const m = E.modelDef(f.t.model);
      title = `${m.name} ${f.t.spot}`; max = 2;
      note = `Security: ${f.t.layers.map((l) => `${E.STEPS[l.id].name} (${l.d})`).join(', ')}. Pick up to 2 people. The best person for each step does it.`;
    } else {
      const hd = E.HEISTS[f.t.type];
      title = hd.name; max = 4;
      note = `Steps: ${hd.steps.map((x) => E.STEPS[x].name).join(' → ')}. Needs ${hd.crew} to 4 people. A getaway car lets you drive away from the police.`;
    }
    const best = {};
    E.SKILLS.forEach((k) => { best[k] = Math.max(0, ...p.party.map((id) => E.crewById(id).skills[k])); });
    const pic = p.kind === 'car' ? carPic(f.t.model, f.t.id) : `<div class="art">${A.heist(f.t.type)}</div>`;
    let h = `${pic}<h2 style="margin-top:8px">${esc(title)}</h2><p class="dim">${note}</p>`;
    s.crew.forEach((c) => {
      const ok = E.available(c); const on = p.party.includes(c.id);
      h += `<div class="pickrow ${on ? 'on' : ''} ${ok ? '' : 'off'}" data-act="${ok ? 'pick' : ''}" data-k="${c.id}">
        <div style="flex:1"><b>${esc(c.name)}</b><div class="dim" style="font-size:12px">${E.SKILLS.map((k) => `${E.SKILL_NAMES[k]} ${c.skills[k]}`).join(' · ')}</div></div>
        <span>${on ? '✔' : ok ? '' : c.status === 'ok' ? 'busy' : c.status}</span></div>`;
    });
    h += `<div class="row" style="margin:8px 0">${E.SKILLS.map((k) => `<span class="tag">${E.SKILL_NAMES[k]} ${best[k]}</span>`).join('')}</div>`;
    if (p.kind === 'heist') {
      const g = E.city().garage;
      h += `<div class="row" style="margin:8px 0"><span>Getaway car:</span><select id="getaway"><option value="">None</option>${g.map((car) => `<option value="${car.id}" ${p.getaway === car.id ? 'selected' : ''}>${esc(E.modelDef(car.model).name)} (speed ${E.modelDef(car.model).speed + car.tune})</option>`).join('')}</select></div>`;
    }
    h += `<div class="row" style="justify-content:flex-end;margin-top:12px"><button data-act="close">Cancel</button><button class="primary" data-act="go" ${p.party.length && p.party.length <= max ? '' : 'disabled'}>Go</button></div>`;
    openModal(h);
  }

  // ---------- operation ----------
  function renderOp() {
    const op = E.state.op;
    if (!op) { closeModal(); return; }
    const done = op.status === 'done';
    SND.siren(op.escape && !done);
    const cur = done ? null : E.curStep(op);
    const tg = findTargetUI(op.target);
    const opPic = tg ? (tg.kind === 'car' ? carPic(tg.t.model, tg.t.id, `op-art ${op.escape && !done ? 'siren-bg' : ''}`) : `<div class="art op-art ${op.escape && !done ? 'siren-bg' : ''}">${A.heist(tg.t.type)}</div>`) : '';
    let h = `${opPic}<div class="spread"><h2 style="margin:0">${esc(op.title)}</h2><span class="tag">${op.party.map((id) => first(E.crewById(id).name)).join(', ')}</span></div>`;
    h += `<div class="spread dim" style="font-size:12px;margin-top:10px"><span>Alert</span><span>${Math.min(100, Math.round(op.alert))}%</span></div>
      <div class="alert ${op.escape && !done ? 'siren' : ''}"><i style="width:${Math.min(100, op.alert)}%"></i></div>`;
    h += `<div class="steps">${op.steps.map((st, i) => `<span class="${i < op.i ? 'ok' : (!done && !op.escape && i === op.i) ? 'cur' : ''}">${i < op.i ? '✓ ' : ''}${E.STEPS[st.id].name}</span>`).join('')}${op.escape ? '<span class="cur">🚓 Escape</span>' : ''}</div>`;
    if (!done) {
      const def = E.STEPS[cur.id];
      h += `<h3>${def.name} <span class="dim">· difficulty ${cur.d}</span></h3><p class="dim" style="margin:4px 0 8px">${def.text}${op.loot ? ` Bagged so far: <b class="amber">${M(op.loot)}</b>.` : ''}</p>`;
      E.options().forEach((o) => {
        const col = o.chance >= 70 ? 'green' : o.chance >= 45 ? 'amber' : 'red';
        h += `<button class="opt" data-act="opt" data-k="${o.k}" ${o.disabled ? 'disabled' : ''}>
          <div class="spread"><span>${o.label}</span><b class="${col}">${o.skill ? o.chance + '%' : ''}</b></div>
          <div class="dim" style="font-size:12px">${o.disabled ? esc(o.disabled) : `${o.skill ? `${first(o.who || '?')} · ${E.SKILL_NAMES[o.skill]} ${o.skillVal}` : 'No check'}${o.toolUsed ? ` · ${o.toolUsed}` : ''} · alert +${o.alertGain}${o.tracked ? ' · car may stay tracked' : ''}`}</div>
        </button>`;
      });
      if (!op.escape) h += `<button class="small danger" data-act="abort" style="margin-top:6px">${op.loot ? 'Leave with what you have' : 'Call it off'}</button>`;
    } else {
      const r = op.result;
      const head = { clean: ['Clean job', 'green'], chased: ['Got away after a chase', 'amber'], onfoot: ['Escaped on foot', 'amber'], busted: ['Busted', 'red'], fail: ['It went wrong', 'red'], abort: ['Called off', 'dim'] }[r.how];
      h += `<h3 class="${head[1]}" style="font-size:20px">${head[0]}</h3>
        <div class="row" style="margin:8px 0">${r.cash ? `<span class="tag good">+${M(r.cash)}</span>` : ''}${r.car ? `<span class="tag good">+ ${esc(E.modelDef(r.car.model).name)}</span>` : ''}${r.rep ? `<span class="tag good">+${r.rep} rep</span>` : ''}${r.heat ? `<span class="tag hot">+${r.heat} heat</span>` : ''}</div>`;
      h += `<button class="primary" data-act="opclose" style="width:100%">${r.won ? 'Continue' : 'Back to the streets'}</button>`;
    }
    h += `<div class="oplog">${op.log.slice().reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;
    openModal(h);
  }

  // ---------- racing ----------
  function renderRace() {
    const s = E.state; const g = E.city().garage; const rs = raceState;
    const drivers = s.crew.filter(E.available);
    if (!rs.car && g[0]) rs.car = g[0].id;
    if (!rs.driver && drivers[0]) rs.driver = drivers.slice().sort((a, b) => b.skills.wheels - a.skills.wheels)[0].id;
    const mine = g.find((c) => c.id === rs.car);
    let h = `<h2 style="margin-top:0">The Underpass</h2>
      <div class="race-art">${mine ? `<div>${carPic(mine.model, mine.paint || mine.id)}<div class="dim" style="font-size:12px">Yours</div></div>` : ''}${s.pink ? `<div>${carPic(s.pink.model, s.pink.paint)}<div class="dim" style="font-size:12px">Pink-slip car</div></div>` : ''}</div>
      <div class="row"><span>Car</span><select id="racecar">${g.map((c) => `<option value="${c.id}" ${rs.car === c.id ? 'selected' : ''}>${esc(E.modelDef(c.model).name)} · speed ${E.modelDef(c.model).speed}${c.tune ? '+' + c.tune : ''} · ${c.cond}%</option>`).join('')}</select></div>
      <div class="row" style="margin-top:8px"><span>Driver</span><select id="racedriver">${drivers.map((c) => `<option value="${c.id}" ${rs.driver === c.id ? 'selected' : ''}>${esc(c.name)} · Wheels ${c.skills.wheels}</option>`).join('')}</select></div>`;
    if (!drivers.length) h += '<p class="red">Nobody is free to drive tonight.</p>';
    Object.entries(E.RACES).forEach(([k, r]) => {
      if (k === 'pink' && !s.pink) return;
      const locked = r.minRep && s.rep < r.minRep;
      const odds = rs.car && rs.driver ? E.raceOdds(k, rs.car, rs.driver) : 0;
      const desc = k === 'pink' ? `Bet your car against a ${E.modelDef(s.pink.model).name}` : `Entry ${M(r.fee)} · win ${M(r.prize)}`;
      h += `<button class="opt" data-act="race" data-k="${k}" ${locked || !drivers.length ? 'disabled' : ''}>
        <div class="spread"><span>${r.name}</span><b class="${odds >= 60 ? 'green' : odds >= 40 ? 'amber' : 'red'}">${locked || !drivers.length ? '' : odds + '%'}</b></div>
        <div class="dim" style="font-size:12px">${locked ? `Needs ${r.minRep} rep` : desc}</div></button>`;
    });
    h += '<button data-act="close" style="margin-top:8px">Done</button>';
    openModal(h);
  }

  function renderSound() {
    const p = SND.prefs;
    openModal(`<h2 style="margin-top:0">Sound</h2>
      <button class="opt" data-act="sfx"><div class="spread"><span>Sound effects</span><b class="${p.sfx ? 'green' : 'dim'}">${p.sfx ? 'On' : 'Off'}</b></div><div class="dim" style="font-size:12px">Lock picks, glass, engines, sirens and the cash register.</div></button>
      <button class="opt" data-act="music"><div class="spread"><span>Music</span><b class="${p.music ? 'green' : 'dim'}">${p.music ? 'On' : 'Off'}</b></div><div class="dim" style="font-size:12px">A slow night-drive synth loop.</div></button>
      <button data-act="close" style="width:100%;margin-top:8px">Done</button>`);
  }
  function showEvents(title, ev) {
    openModal(`<h2 style="margin-top:0">${esc(title)}</h2>${ev.map((e) => `<p>${esc(e)}</p>`).join('')}<button class="primary" data-act="close" style="width:100%">Next night</button>`);
  }
  function showEnd() {
    const s = E.state;
    if (s.over) { if (!showEnd.lost) { showEnd.lost = true; SND.play('lose'); } } else showEnd.lost = false;
    if (s.over) openModal(`<h2 style="margin-top:0" class="red">Game over</h2><p>${esc(E.boss().name)} goes down for a long, long time.</p><p class="dim">Night ${s.night} · ${s.stats.cars} cars · ${s.stats.heists} heists · ${M(s.stats.earned)} earned.</p><button class="primary" data-act="wipe2" style="width:100%">Start a new game</button>`);
    else if (s.won && !s.wonShown) {
      s.wonShown = true; E.save();
      openModal(`<h2 style="margin-top:0" class="amber">You did it</h2><p>The Meridian vault is empty and ${esc(E.boss().name)} is a legend of the coast.</p><p class="dim">Night ${s.night} · ${s.stats.cars} cars · ${s.stats.heists} heists · ${M(s.stats.earned)} earned · ${s.stats.arrests} arrests.</p><p>You can keep playing, or start over.</p><div class="row"><button data-act="close">Keep playing</button><button class="primary" data-act="wipe2">New game</button></div>`);
    }
  }

  // ---------- main render ----------
  function render() {
    if (!E.state) { renderStart(); return; }
    const body = { streets, crew, garage, town, map, log: logTab }[tab]();
    $('#app').innerHTML = header() + body + tabs();
    if (E.state.op) renderOp();
    else if (E.state.over || (E.state.won && !E.state.wonShown)) showEnd();
  }

  document.addEventListener('change', (e) => {
    if (e.target.id === 'getaway' && pickState) pickState.getaway = e.target.value || null;
    if (e.target.id === 'racecar' && raceState) { raceState.car = e.target.value; renderRace(); }
    if (e.target.id === 'racedriver' && raceState) { raceState.driver = e.target.value; renderRace(); }
  });

  document.addEventListener('click', (e) => {
    if (e.target.id === 'modal' && !(E.state && E.state.op)) { closeModal(); return; }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const a = el.dataset.act; const k = el.dataset.k;
    SND.unlock();
    if (['bg', 'tab', 'case', 'pick', 'close', 'raceopen', 'fire', 'wipe', 'sound', 'opclose'].includes(a)) SND.play('click');
    switch (a) {
      case 'sound': renderSound(); break;
      case 'sfx': SND.setSfx(!SND.prefs.sfx); SND.play('click'); renderSound(); render(); break;
      case 'music': SND.setMusic(!SND.prefs.music); renderSound(); render(); break;
      case 'bg': startBg = k; document.querySelectorAll('[data-act=bg]').forEach((x) => x.classList.toggle('on', x.dataset.k === k)); break;
      case 'newgame': {
        const name = ($('#bossname').value || '').trim() || 'Frankie Vale';
        E.newGame(name, startBg); E.save(); tab = 'streets'; render(); SND.play('engine');
        showEvents('Night 1', [E.state.log[0].t, 'Pick a car on the Streets tab and steal it. Sell it in the Garage. Pay Mother Kestrel before the deadline.']);
        break;
      }
      case 'tab': tab = k; render(); window.scrollTo(0, 0); break;
      case 'case': openPicker(k); break;
      case 'pick': {
        const i = pickState.party.indexOf(k);
        if (i >= 0) pickState.party.splice(i, 1); else pickState.party.push(k);
        renderPicker(); break;
      }
      case 'go': {
        const r = E.startOp(pickState.target, pickState.party, pickState.getaway);
        if (!r.ok) { toast(r.msg); break; }
        SND.play('footsteps');
        pickState = null; E.save(); render(); break;
      }
      case 'opt': {
        const op = E.state.op; const before = { i: op.i, escape: op.escape, grabs: op.grabs, step: E.curStep(op).id };
        const r = E.choose(k); if (r && r.msg) toast(r.msg);
        opSound(before, k, r);
        E.save(); renderOp(); break;
      }
      case 'abort': E.abort(); E.save(); renderOp(); break;
      case 'opclose': E.closeOp(); closeModal(); E.save(); render(); break;
      case 'close': closeModal(); render(); break;
      case 'endnight': {
        const n = E.state.night; const ev = E.endNight(); E.save(); render();
        SND.play(ev.some((x) => /RAID/.test(x)) ? 'raid' : ev.some((x) => /arrested/.test(x)) ? 'arrest' : 'night');
        if (!E.state.over) showEvents(`Night ${n} is over`, ev); break;
      }
      case 'fire': {
        const c = E.crewById(k);
        openModal(`<h2 style="margin-top:0">Let ${esc(c.name)} go?</h2><p class="dim">They leave the crew for good. You get no fee back.</p><div class="row" style="justify-content:flex-end"><button data-act="close">Keep them</button><button class="danger" data-act="fire2" data-k="${k}">Let go</button></div>`);
        break;
      }
      case 'fire2': closeModal(); act(E.fire(k)); break;
      case 'sell': act(E.sellCar(k, 'fence'), 'cash'); break;
      case 'chop': act(E.sellCar(k, 'chop'), 'saw'); break;
      case 'svc': act(E.service(k, el.dataset.w), { tune: 'rev', respray: 'saw', repair: 'thud' }[el.dataset.w]); break;
      case 'deliver': act(E.deliver(k, el.dataset.car), 'cash'); break;
      case 'slot': act(E.buySlot()); break;
      case 'hire': act(E.hire(k)); break;
      case 'tool': act(E.buyTool(k)); break;
      case 'heal': act(E.heal(k)); break;
      case 'bail': act(E.bail(k)); break;
      case 'safe': act(E.upgradeSafehouse()); break;
      case 'repay': act(E.repay(E.state.debt.amount)); break;
      case 'borrow': act(E.borrow(+k)); break;
      case 'raceopen': raceState = {}; renderRace(); break;
      case 'race': {
        const r = E.race(k, raceState.car, raceState.driver);
        E.save(); render();
        if (r.ok) { SND.play('rev'); setTimeout(() => SND.play(r.win ? 'win' : 'lose'), 1400); showEvents(r.win ? 'Victory' : 'Defeat', [r.msg]); } else { SND.play('fail'); toast(r.msg); }
        break;
      }
      case 'travel': {
        const r = E.travel(k);
        if (!r.ok) { toast(r.msg); break; }
        SND.play('travel');
        E.save(); tab = 'streets'; render(); showEvents('On the night train', r.events); break;
      }
      case 'wipe':
        openModal('<h2 style="margin-top:0">Abandon this game?</h2><p class="dim">Your save is deleted and you start again from night 1.</p><div class="row" style="justify-content:flex-end"><button data-act="close">Keep playing</button><button class="danger" data-act="wipe2">Abandon</button></div>');
        break;
      case 'wipe2': E.wipe(); closeModal(); render(); break;
      default: break;
    }
  });

  render();
})();
