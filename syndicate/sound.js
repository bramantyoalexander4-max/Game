// Nightshift Syndicate: sound. Every effect and the music are synthesized with the Web Audio API, so there are no audio files.
(function (root) {
  'use strict';

  const PREF_KEY = 'nightshift-syndicate-sound';
  let ctx = null; let master = null; let sfxBus = null; let musicBus = null; let noiseBuf = null;
  let prefs = { sfx: true, music: true };
  try { Object.assign(prefs, JSON.parse(root.localStorage.getItem(PREF_KEY) || '{}')); } catch (e) { /* no storage */ }
  let sirenNodes = null; let musicTimer = null; let musicStep = 0; let nextNoteTime = 0;

  function savePrefs() { try { root.localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } }

  // Browsers only allow audio after a user gesture, so the context is created on the first tap.
  function unlock() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.7 : 0; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? 0.22 : 0; musicBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (prefs.music) startMusic();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  // ---------- building blocks ----------
  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function tone(freq, dur, o) {
    o = o || {};
    const t = ctx.currentTime + (o.at || 0);
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    env(g, t, o.attack || 0.005, o.vol || 0.3, dur);
    let out = g;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; }
    osc.connect(g); out.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + dur + 0.05);
    return osc;
  }
  function noise(dur, o) {
    o = o || {};
    const t = ctx.currentTime + (o.at || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.freq || 1000, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    f.Q.value = o.q || 1;
    const g = ctx.createGain(); env(g, t, o.attack || 0.003, o.vol || 0.3, dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  // ---------- effects ----------
  const FX = {
    click() { tone(1400, 0.03, { type: 'square', vol: 0.05 }); },
    pick() { for (let i = 0; i < 4; i++) { tone(2600 + Math.random() * 900, 0.03, { type: 'triangle', vol: 0.12, at: i * 0.07 }); noise(0.03, { freq: 5000, q: 6, vol: 0.08, at: i * 0.07 }); } },
    success() { tone(660, 0.12, { type: 'triangle', vol: 0.2 }); tone(990, 0.22, { type: 'triangle', vol: 0.2, at: 0.09 }); },
    fail() { tone(140, 0.28, { type: 'sawtooth', to: 80, vol: 0.18, lp: 900 }); noise(0.12, { freq: 400, vol: 0.25 }); },
    smash() {
      noise(0.35, { filter: 'highpass', freq: 2500, vol: 0.5 });
      noise(0.08, { freq: 300, vol: 0.4 });
      for (let i = 0; i < 9; i++) tone(3000 + Math.random() * 4000, 0.08, { vol: 0.06, at: 0.05 + Math.random() * 0.35 });
    },
    thud() { tone(90, 0.2, { to: 45, vol: 0.5 }); noise(0.1, { freq: 250, vol: 0.35 }); },
    zap() { tone(1800, 0.15, { type: 'square', to: 300, vol: 0.08 }); noise(0.1, { freq: 6000, q: 3, vol: 0.08 }); },
    saw() { for (let i = 0; i < 5; i++) noise(0.09, { freq: 1800, q: 4, vol: 0.25, at: i * 0.1, to: 2600 }); },
    alarm() { for (let i = 0; i < 6; i++) tone(i % 2 ? 620 : 920, 0.14, { type: 'square', vol: 0.09, at: i * 0.15, lp: 2500 }); },
    engine() {
      for (let i = 0; i < 3; i++) noise(0.09, { freq: 500, q: 2, vol: 0.3, at: i * 0.13 });
      const t = 0.42;
      tone(48, 1.2, { type: 'sawtooth', to: 70, vol: 0.28, lp: 400, at: t });
      tone(96, 0.5, { type: 'sawtooth', to: 180, vol: 0.12, lp: 700, at: t + 0.15 });
    },
    rev() { tone(70, 1.4, { type: 'sawtooth', to: 340, vol: 0.25, lp: 1200 }); tone(140, 1.4, { type: 'square', to: 680, vol: 0.05, lp: 1500 }); },
    talk() { [330, 280, 360, 300].forEach((f, i) => tone(f, 0.07, { type: 'triangle', vol: 0.07, at: i * 0.08, lp: 1200 })); },
    footsteps() { for (let i = 0; i < 6; i++) noise(0.05, { freq: 180, q: 1, vol: 0.4, at: i * 0.16 }); },
    cash() {
      noise(0.05, { freq: 3000, vol: 0.2 });
      tone(1320, 0.5, { vol: 0.16, at: 0.05 }); tone(1760, 0.6, { vol: 0.14, at: 0.12 });
    },
    coin() { tone(988, 0.08, { type: 'square', vol: 0.07 }); tone(1319, 0.25, { type: 'square', vol: 0.07, at: 0.07 }); },
    levelup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.15, at: i * 0.08 })); },
    arrest() {
      [392, 330, 262].forEach((f, i) => tone(f, 0.3, { type: 'square', vol: 0.08, at: i * 0.22, lp: 1500 }));
      noise(0.25, { filter: 'lowpass', freq: 600, vol: 0.6, at: 0.75 });
      tone(70, 0.3, { to: 40, vol: 0.4, at: 0.75 });
    },
    escape() { tone(300, 0.6, { type: 'sawtooth', to: 900, vol: 0.12, lp: 1800 }); FX.success(); },
    night() { [196, 247, 294, 370].forEach((f, i) => tone(f, 2.2, { type: 'sine', vol: 0.07, attack: 0.4, at: i * 0.05 })); },
    raid() { FX.alarm(); [0, 0.5].forEach((d) => noise(0.15, { filter: 'lowpass', freq: 500, vol: 0.5, at: d + 0.9 })); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i === 6 ? 0.9 : 0.2, { type: 'triangle', vol: 0.16, at: i * 0.12 })); },
    lose() { [440, 392, 349, 262].forEach((f, i) => tone(f, 0.45, { type: 'triangle', vol: 0.14, at: i * 0.3 })); },
    travel() { for (let i = 0; i < 8; i++) noise(0.06, { freq: 300, vol: 0.3, at: i * 0.18 + (i % 2) * 0.06 }); tone(523, 0.6, { vol: 0.08, at: 1.2 }); tone(415, 0.8, { vol: 0.08, at: 1.5 }); },
  };

  function play(name) {
    if (!prefs.sfx || !FX[name]) return;
    if (!unlock()) return;
    try { FX[name](); } catch (e) { /* audio is best-effort */ }
  }

  // ---------- police siren (loops until stopped) ----------
  function siren(on) {
    if (!on) {
      if (sirenNodes) { const t = ctx.currentTime; sirenNodes.g.gain.setTargetAtTime(0.0001, t, 0.15); const n = sirenNodes; setTimeout(() => { try { n.osc.stop(); n.lfo.stop(); } catch (e) { /* stopped */ } }, 600); sirenNodes = null; }
      return;
    }
    if (sirenNodes || !prefs.sfx || !unlock()) return;
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = 780;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.9;
    const depth = ctx.createGain(); depth.gain.value = 230;
    const g = ctx.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.07, ctx.currentTime, 0.2);
    lfo.connect(depth); depth.connect(osc.frequency); osc.connect(g); g.connect(sfxBus);
    osc.start(); lfo.start();
    sirenNodes = { osc, lfo, g };
  }

  // ---------- music: a slow night-drive loop ----------
  const BPM = 84; const STEP = 60 / BPM / 2; // eighth notes
  const CHORDS = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]]; // Am F G Em (MIDI)
  const MELODY = [69, null, 72, null, 71, 69, null, 67, null, 69, null, 64, null, null, 67, null,
    65, null, 69, null, 67, 65, null, 64, null, 62, null, 64, null, null, null, null];
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function scheduleMusic() {
    while (nextNoteTime < ctx.currentTime + 0.3) {
      const s = musicStep % 64; const bar = Math.floor(s / 16) % 4; const ch = CHORDS[bar];
      const at = nextNoteTime - ctx.currentTime;
      if (s % 16 === 0) ch.forEach((n) => tone(midi(n), STEP * 15, { type: 'sawtooth', vol: 0.05, attack: 0.6, lp: 900, bus: musicBus, at }));
      if (s % 2 === 0) tone(midi(ch[0] - 12), STEP * 1.6, { type: 'square', vol: s % 4 === 0 ? 0.16 : 0.09, lp: 500, bus: musicBus, at });
      if (s % 8 === 4) noise(0.12, { filter: 'highpass', freq: 3000, vol: 0.06, bus: musicBus, at });
      if (s % 8 === 0) tone(60, 0.25, { to: 35, vol: 0.4, bus: musicBus, at });
      const m = MELODY[s % 32];
      if (m && musicStep % 128 >= 64) tone(midi(m), STEP * 1.8, { type: 'triangle', vol: 0.1, lp: 2400, bus: musicBus, at });
      nextNoteTime += STEP; musicStep++;
    }
  }
  function startMusic() {
    if (!ctx || musicTimer) return;
    nextNoteTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(scheduleMusic, 100);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

  function setSfx(on) { prefs.sfx = !!on; savePrefs(); if (ctx) sfxBus.gain.value = on ? 0.7 : 0; if (!on) siren(false); }
  function setMusic(on) {
    prefs.music = !!on; savePrefs();
    if (!ctx) { if (on) unlock(); return; }
    musicBus.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.2);
    if (on) startMusic(); else setTimeout(() => { if (!prefs.music) stopMusic(); }, 800);
  }
  // Pause everything when the app goes to the background.
  if (root.document) root.document.addEventListener('visibilitychange', () => { if (!ctx) return; if (root.document.hidden) ctx.suspend(); else ctx.resume(); });

  function pause(on) { if (!ctx) return; if (on) ctx.suspend(); else ctx.resume(); }
  // Buzz the phone where the Android app (or the browser) allows it.
  function buzz(pattern) {
    try {
      if (root.SyndicateNative && root.SyndicateNative.vibrate) root.SyndicateNative.vibrate(JSON.stringify(pattern));
      else if (root.navigator && root.navigator.vibrate) root.navigator.vibrate(pattern);
    } catch (e) { /* no vibration */ }
  }
  root.SyndicateSound = { play, siren, unlock, setSfx, setMusic, pause, buzz, get prefs() { return Object.assign({}, prefs); } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
