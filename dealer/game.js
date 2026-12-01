'use strict';
// Bandar Jalanan: game dagang jalanan fiktif. Semua barang dan kejadian rekaan.

const PRODUK = [
  { id: 'rumput', nama: 'Rumput Kering', ikon: '🌿', min: 20000, max: 90000 },
  { id: 'jamur', nama: 'Jamur Ajaib', ikon: '🍄', min: 150000, max: 600000 },
  { id: 'pil', nama: 'Pil Pelangi', ikon: '💊', min: 300000, max: 900000 },
  { id: 'sirup', nama: 'Sirup Ungu', ikon: '🧪', min: 800000, max: 2500000 },
  { id: 'kristal', nama: 'Kristal Biru', ikon: '💎', min: 1500000, max: 4500000 },
  { id: 'salju', nama: 'Serbuk Salju', ikon: '❄️', min: 5000000, max: 15000000 },
];

// bias: pengali harga per barang di kota itu (<1 murah, >1 mahal)
const KOTA = [
  { id: 'jakarta', nama: 'Jakarta', ket: 'Markas. Ada bank & rentenir.', polisi: 1.3, bias: { salju: 1.2, kristal: 1.1 } },
  { id: 'bandung', nama: 'Bandung', ket: 'Kota kampus, pil laris.', polisi: 0.9, bias: { pil: 1.25, rumput: 0.85 } },
  { id: 'surabaya', nama: 'Surabaya', ket: 'Pelabuhan, barang masuk.', polisi: 1.1, bias: { kristal: 0.8, sirup: 0.85 } },
  { id: 'medan', nama: 'Medan', ket: 'Ladang di pinggir kota.', polisi: 1.0, bias: { rumput: 0.6, salju: 0.9 } },
  { id: 'makassar', nama: 'Makassar', ket: 'Sepi polisi, harga liar.', polisi: 0.75, bias: { sirup: 1.2, jamur: 1.15 } },
  { id: 'denpasar', nama: 'Denpasar', ket: 'Turis kaya, jamur murah.', polisi: 1.2, bias: { jamur: 0.6, salju: 1.3, pil: 1.15 } },
];

const MAX_HARI = 30;
const BUNGA_UTANG = 0.10;
const BUNGA_BANK = 0.03;
const BATAS_UTANG = 50000000;
const BIAYA_NYAWA = 40000;
const SIMPAN = 'bandar_save';
const SKOR = 'bandar_skor';

let s = null;        // state permainan
let antrian = [];    // kejadian yang menunggu ditampilkan

// ---------- utilitas ----------
const acak = (a, b) => a + Math.random() * (b - a);
const acakInt = (a, b) => Math.floor(acak(a, b + 1));
const pilih = arr => arr[Math.floor(Math.random() * arr.length)];
const rp = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const bulat = n => Math.max(1000, Math.round(n / 1000) * 1000);
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const produk = id => PRODUK.find(p => p.id === id);
const kota = id => KOTA.find(k => k.id === id);
const isiTas = () => Object.values(s.stok).reduce((a, b) => a + b.qty, 0);
const sisaTas = () => s.kapasitas - isiTas();
const kekayaan = () => s.uang + s.bank - s.utang;

function log(teks, jenis = '') {
  s.log.unshift({ teks, jenis, hari: s.hari });
  s.log = s.log.slice(0, 30);
}

function simpan() {
  if (s && !s.selesai) localStorage.setItem(SIMPAN, JSON.stringify(s));
  else localStorage.removeItem(SIMPAN);
}

// ---------- permainan ----------
function gameBaru(nama) {
  s = {
    nama: nama || 'Bos', hari: 1, kota: 'jakarta',
    uang: 2000000, utang: 5500000, bank: 0,
    nyawa: 100, kapasitas: 100, senjata: 0, panas: 0,
    stok: {}, harga: {}, log: [], selesai: false,
  };
  s.harga = buatHarga(s.kota);
  log(`Kamu tiba di Jakarta dengan ${rp(s.uang)} dan utang ${rp(s.utang)} ke rentenir. Bunga ${BUNGA_UTANG * 100}% per hari. Waktumu ${MAX_HARI} hari.`, 'info');
  simpan();
  render();
}

function buatHarga(kotaId) {
  const k = kota(kotaId);
  const harga = {};
  let ada = PRODUK.filter(() => Math.random() > 0.2);
  while (ada.length < 4) { const p = pilih(PRODUK); if (!ada.includes(p)) ada.push(p); }
  for (const p of ada) harga[p.id] = bulat(acak(p.min, p.max) * (k.bias[p.id] || 1));
  return harga;
}

function pergi(kotaId) {
  if (kotaId === s.kota || s.hari >= MAX_HARI) return;
  s.hari++;
  s.utang = Math.round(s.utang * (1 + BUNGA_UTANG));
  s.bank = Math.round(s.bank * (1 + BUNGA_BANK));
  s.panas = Math.max(0, s.panas - 8);
  s.kota = kotaId;
  s.harga = buatHarga(kotaId);
  log(`Hari ${s.hari}: tiba di ${kota(kotaId).nama}.`);
  kejadian();
  if (s.hari === MAX_HARI) log('Ini hari terakhir! Jual semua barangmu sebelum pensiun.', 'info');
  simpan();
  render();
  jalankanAntrian();
}

function kejadian() {
  const k = kota(s.kota);
  const tersedia = Object.keys(s.harga);

  // gejolak harga
  if (Math.random() < 0.3) {
    const id = pilih(tersedia), p = produk(id);
    if (Math.random() < 0.55) {
      s.harga[id] = bulat(s.harga[id] * acak(2.5, 4));
      log(pilih([
        `Gudang ${p.nama} digerebek! Harga di ${k.nama} melonjak gila-gilaan.`,
        `Pembeli kaya memborong ${p.nama}. Harganya meroket!`,
        `Stok ${p.nama} kosong di ${k.nama}, harga naik tajam!`,
      ]), 'baik');
    } else {
      s.harga[id] = bulat(s.harga[id] * acak(0.25, 0.4));
      log(pilih([
        `Ada kiriman besar ${p.nama} masuk. Harganya anjlok!`,
        `Pabrik baru ${p.nama} buka. Harga jatuh bebas!`,
      ]), 'info');
    }
  }

  // polisi
  const peluangPolisi = Math.min(0.6, (0.07 + s.panas / 250) * k.polisi);
  if (isiTas() > 0 && Math.random() < peluangPolisi) {
    antrian.push(() => razia());
    return;
  }

  // preman rentenir
  if (s.utang > 20000000 && Math.random() < 0.25) {
    const luka = acakInt(10, 25);
    s.nyawa -= luka;
    log(`Anak buah rentenir mencegatmu: "Bayar utangmu!" Kamu dipukuli (-${luka} nyawa).`, 'buruk');
    if (s.nyawa <= 0) antrian.push(() => tamat('Kamu tewas dihajar penagih utang.'));
    return;
  }

  const r = Math.random();
  if (r < 0.08 && s.uang > 100000) {
    const hilang = Math.round(s.uang * acak(0.1, 0.3));
    s.uang -= hilang;
    log(`Kamu dirampok di gang gelap! ${rp(hilang)} raib.`, 'buruk');
  } else if (r < 0.14 && sisaTas() > 0) {
    const p = pilih(PRODUK.slice(0, 4));
    const n = Math.min(sisaTas(), acakInt(3, 10));
    tambahStok(p.id, n, 0);
    log(`Kamu menemukan ${n} ${p.nama} di tas yang tertinggal di bangku taman!`, 'baik');
  } else if (r < 0.22) {
    const tambah = pilih([20, 30, 50]);
    const harga = bulat(tambah * acak(40000, 70000));
    antrian.push(() => tawaran(
      '🎒 Tas Lebih Besar',
      `Seorang pedagang menawarkan tas dengan ${tambah} slot tambahan seharga <b>${rp(harga)}</b>.`,
      harga, () => { s.kapasitas += tambah; log(`Kapasitas tas bertambah ${tambah}.`, 'baik'); }
    ));
  } else if (r < 0.28) {
    const harga = bulat(acak(2500000, 4500000));
    antrian.push(() => tawaran(
      '🔫 Senjata',
      `Pria bertopi menawarkan senjata seharga <b>${rp(harga)}</b>. Berguna kalau polisi mengejar.`,
      harga, () => { s.senjata++; log('Kamu membeli senjata.', 'baik'); }
    ));
  }
}

function tambahStok(id, qty, hargaSatuan) {
  const st = s.stok[id] || { qty: 0, modal: 0 };
  st.modal = (st.modal * st.qty + hargaSatuan * qty) / (st.qty + qty);
  st.qty += qty;
  s.stok[id] = st;
}

function beli(id, qty) {
  const h = s.harga[id];
  qty = Math.min(qty, Math.floor(s.uang / h), sisaTas());
  if (qty <= 0) return;
  s.uang -= h * qty;
  tambahStok(id, qty, h);
  log(`Beli ${qty} ${produk(id).nama} @ ${rp(h)}.`);
}

function jual(id, qty) {
  const st = s.stok[id], h = s.harga[id];
  if (!st || !h) return;
  qty = Math.min(qty, st.qty);
  if (qty <= 0) return;
  const total = h * qty, untung = (h - st.modal) * qty;
  s.uang += total;
  st.qty -= qty;
  if (st.qty === 0) delete s.stok[id];
  s.panas = Math.min(100, s.panas + Math.min(20, Math.round(total / 1500000) + 1));
  log(`Jual ${qty} ${produk(id).nama} @ ${rp(h)} (${untung >= 0 ? 'untung' : 'rugi'} ${rp(Math.abs(untung))}).`, untung >= 0 ? 'baik' : 'buruk');
}

// ---------- razia polisi ----------
function razia(jumlah) {
  if (jumlah === undefined) {
    jumlah = Math.max(1, Math.floor(s.panas / 25) + acakInt(1, 3));
    log(`🚨 Razia! ${jumlah} polisi mengejarmu.`, 'buruk');
  }
  const biayaSuap = bulat(jumlah * 1500000 + s.panas * 60000 + s.uang * 0.1);
  const peluangLari = Math.max(0.2, 0.65 - jumlah * 0.06);
  modal(`
    <div class="besar">🚓</div>
    <h2>Razia Polisi!</h2>
    <p><b>${jumlah}</b> polisi mengejarmu. Nyawa: <b>${s.nyawa}</b> · Senjata: <b>${s.senjata}</b></p>
    <p class="dim">Peluang lolos kalau lari ±${Math.round(peluangLari * 100)}%. Suap: ${rp(biayaSuap)}.</p>
  `, [
    { label: '🏃 Lari', fn: () => aksiRazia('lari', jumlah, peluangLari, biayaSuap) },
    { label: '🔫 Lawan', cls: 'merah', fn: () => aksiRazia('lawan', jumlah), off: s.senjata === 0 },
    { label: '💰 Suap', cls: 'hijau', fn: () => aksiRazia('suap', jumlah, 0, biayaSuap), off: s.uang < biayaSuap },
    { label: '🙌 Menyerah', fn: () => aksiRazia('menyerah', jumlah) },
  ]);
}

function ditembak(jumlah) {
  let luka = 0;
  for (let i = 0; i < jumlah; i++) if (Math.random() < 0.3) luka += acakInt(4, 11);
  s.nyawa -= luka;
  return luka;
}

function aksiRazia(aksi, jumlah, peluangLari, biayaSuap) {
  tutupModal();
  if (aksi === 'lari') {
    if (Math.random() < peluangLari) {
      log('Kamu berhasil kabur lewat gang sempit!', 'baik');
      s.panas = Math.min(100, s.panas + 5);
      return lanjut();
    }
    const luka = ditembak(jumlah);
    if (Math.random() < 0.35) {
      const ids = Object.keys(s.stok);
      if (ids.length) {
        const id = pilih(ids), n = Math.ceil(s.stok[id].qty * acak(0.2, 0.5));
        s.stok[id].qty -= n;
        if (s.stok[id].qty <= 0) delete s.stok[id];
        log(`Saat kabur, ${n} ${produk(id).nama} jatuh dari tasmu.`, 'buruk');
      }
    }
    log(luka ? `Gagal kabur! Kamu tertembak (-${luka} nyawa).` : 'Gagal kabur, tapi tembakan mereka meleset.', 'buruk');
    if (s.nyawa <= 0) return tamat('Kamu tewas saat kabur dari polisi.');
    return lanjut(() => razia(jumlah));
  }
  if (aksi === 'lawan') {
    let jatuh = 0;
    for (let i = 0; i < s.senjata; i++) if (Math.random() < 0.5) jatuh++;
    jatuh = Math.min(jatuh, jumlah);
    jumlah -= jatuh;
    s.panas = Math.min(100, s.panas + 10 + jatuh * 5);
    if (jumlah === 0) {
      const rampasan = bulat(acak(500000, 2500000) * (jatuh || 1));
      s.uang += rampasan;
      log(`Polisi dilumpuhkan! Kamu menemukan ${rp(rampasan)} di mobil patroli. Kamu makin diburu.`, 'baik');
      return lanjut();
    }
    const luka = ditembak(jumlah);
    log(`Baku tembak! ${jatuh} polisi tumbang, ${jumlah} tersisa. Kamu ${luka ? `terluka (-${luka} nyawa)` : 'tidak terluka'}.`, luka ? 'buruk' : 'info');
    if (s.nyawa <= 0) return tamat('Kamu tewas dalam baku tembak dengan polisi.');
    return lanjut(() => razia(jumlah));
  }
  if (aksi === 'suap') {
    s.uang -= biayaSuap;
    s.panas = Math.max(0, s.panas - 25);
    log(`Kamu menyuap polisi ${rp(biayaSuap)}. Mereka pura-pura tidak melihatmu.`, 'info');
    return lanjut();
  }
  // menyerah
  const denda = Math.round(s.uang * 0.4);
  s.uang -= denda;
  s.stok = {};
  s.panas = 0;
  log(`Kamu menyerah. Semua barang disita dan kamu kena "denda" ${rp(denda)}.`, 'buruk');
  lanjut();
}

function lanjut(berikut) {
  if (berikut) antrian.unshift(berikut);
  simpan();
  render();
  jalankanAntrian();
}

function jalankanAntrian() {
  if (!$('modal').classList.contains('hidden')) return;
  const f = antrian.shift();
  if (f) f();
}

function tawaran(judul, isi, harga, terima) {
  modal(`<h2>${judul}</h2><p>${isi}</p><p class="dim">Uangmu: ${rp(s.uang)}</p>`, [
    { label: 'Beli', cls: 'utama', off: s.uang < harga, fn: () => { s.uang -= harga; terima(); tutupModal(); lanjut(); } },
    { label: 'Tolak', fn: () => { tutupModal(); lanjut(); } },
  ]);
}

// ---------- akhir permainan ----------
function tamat(alasan) {
  tutupModal();
  antrian = [];
  const mati = !!alasan;
  const nilai = mati ? 0 : kekayaan();
  s.selesai = true;
  simpan();
  const skor = JSON.parse(localStorage.getItem(SKOR) || '[]');
  if (!mati) {
    skor.push({ nama: s.nama, nilai, tgl: new Date().toLocaleDateString('id-ID') });
    skor.sort((a, b) => b.nilai - a.nilai);
    localStorage.setItem(SKOR, JSON.stringify(skor.slice(0, 10)));
  }
  let gelar = 'Pengedar Gagal';
  if (nilai >= 1e9) gelar = 'Raja Kartel 👑';
  else if (nilai >= 3e8) gelar = 'Bandar Besar';
  else if (nilai >= 1e8) gelar = 'Bos Daerah';
  else if (nilai >= 2e7) gelar = 'Pemain Lumayan';
  else if (nilai > 0) gelar = 'Kelas Teri';
  modal(`
    <div class="besar">${mati ? '💀' : '🏁'}</div>
    <h2>${mati ? 'Permainan Berakhir' : 'Pensiun!'}</h2>
    <p>${mati ? esc(alasan) : `Setelah ${s.hari} hari, ${esc(s.nama)} gantung sepatu.`}</p>
    ${mati ? '' : `<p>Uang ${rp(s.uang)} + Bank ${rp(s.bank)} − Utang ${rp(s.utang)}</p>
    <p>Kekayaan bersih: <b class="${nilai >= 0 ? 'hijau-t' : 'merah-t'}">${rp(nilai)}</b></p>
    <p>Gelar: <b>${gelar}</b></p>`}
  `, [{ label: 'Kembali ke Menu', cls: 'utama', fn: () => { tutupModal(); s = null; render(); } }]);
}

function pensiun() {
  const sisa = isiTas();
  modal(`<h2>Pensiun sekarang?</h2><p>Permainan berakhir dan kekayaanmu dihitung.${sisa ? ` <b class="merah-t">Kamu masih bawa ${sisa} barang yang tidak dihitung!</b>` : ''}</p>`, [
    { label: 'Pensiun', cls: 'utama', fn: () => tamat() },
    { label: 'Batal', fn: tutupModal },
  ]);
}

// ---------- modal ----------
let tombolModal = [];
function modal(html, tombol = []) {
  tombolModal = tombol;
  $('modal-box').innerHTML = html + (tombol.length ? `<div class="tombol">${tombol.map((t, i) =>
    `<button data-m="${i}" class="${t.cls || ''}" ${t.off ? 'disabled' : ''}>${t.label}</button>`).join('')}</div>` : '');
  $('modal').classList.remove('hidden');
}
function tutupModal() { $('modal').classList.add('hidden'); }

function modalJumlah(judul, info, max, labelAksi, aksi) {
  modal(`
    <h2>${judul}</h2><p class="dim">${info}</p>
    <div class="qty">
      <input type="range" id="q-range" min="0" max="${max}" value="${max}">
      <div class="baris"><input type="number" id="q-num" min="0" max="${max}" value="${max}" inputmode="numeric">
      <button id="q-max" class="kecil">Maks</button></div>
      <div id="q-ket" class="dim"></div>
    </div>`, [
    { label: labelAksi, cls: 'utama', off: max <= 0, fn: () => { aksi(nilaiJumlah()); tutupModal(); lanjut(); } },
    { label: 'Batal', fn: tutupModal },
  ]);
  const r = $('q-range'), n = $('q-num');
  const sinkron = v => { v = Math.max(0, Math.min(max, Math.floor(+v || 0))); r.value = n.value = v; if (modalJumlah.ket) $('q-ket').innerHTML = modalJumlah.ket(v); };
  r.oninput = () => sinkron(r.value);
  n.oninput = () => sinkron(n.value);
  $('q-max').onclick = () => sinkron(max);
  sinkron(max);
}
const nilaiJumlah = () => Math.max(0, Math.floor(+$('q-num').value || 0));

function modalBeli(id) {
  const h = s.harga[id], p = produk(id);
  const max = Math.max(0, Math.min(Math.floor(s.uang / h), sisaTas()));
  modalJumlah.ket = v => `Total: <b>${rp(v * h)}</b>`;
  modalJumlah(`Beli ${p.ikon} ${p.nama}`, `Harga ${rp(h)} · Uang ${rp(s.uang)} · Sisa tas ${sisaTas()}`, max, 'Beli', q => beli(id, q));
}

function modalJual(id) {
  const h = s.harga[id], p = produk(id), st = s.stok[id];
  modalJumlah.ket = v => `Dapat: <b>${rp(v * h)}</b> · ${(h - st.modal) >= 0 ? 'untung' : 'rugi'} ${rp(Math.abs(h - st.modal) * v)}`;
  modalJumlah(`Jual ${p.ikon} ${p.nama}`, `Harga ${rp(h)} · Modalmu ${rp(st.modal)} · Punya ${st.qty}`, st.qty, 'Jual', q => jual(id, q));
}

function modalUang(judul, info, max, labelAksi, aksi) {
  modalJumlah.ket = v => rp(v);
  modalJumlah(judul, info, Math.max(0, Math.floor(max)), labelAksi, aksi);
}

function modalBank() {
  modal(`<h2>🏦 Bank</h2><p>Saldo: <b>${rp(s.bank)}</b> · Bunga ${BUNGA_BANK * 100}%/hari.<br>Uang di bank aman dari perampok dan razia.</p>`, [
    { label: 'Setor', cls: 'hijau', off: s.uang <= 0, fn: () => modalUang('Setor ke Bank', `Uang tunai ${rp(s.uang)}`, s.uang, 'Setor', v => { v = Math.min(v, s.uang); s.uang -= v; s.bank += v; log(`Setor ${rp(v)} ke bank.`); }) },
    { label: 'Tarik', off: s.bank <= 0, fn: () => modalUang('Tarik dari Bank', `Saldo ${rp(s.bank)}`, s.bank, 'Tarik', v => { v = Math.min(v, s.bank); s.bank -= v; s.uang += v; log(`Tarik ${rp(v)} dari bank.`); }) },
    { label: 'Tutup', fn: tutupModal },
  ]);
}

function modalRentenir() {
  const bisaPinjam = Math.max(0, BATAS_UTANG - s.utang);
  modal(`<h2>🦈 Rentenir</h2><p>Utangmu: <b class="merah-t">${rp(s.utang)}</b><br>Bunga ${BUNGA_UTANG * 100}% per hari. Kalau utangmu lewat ${rp(20000000)}, anak buahnya mulai mencarimu.</p>`, [
    { label: 'Bayar', cls: 'hijau', off: s.utang <= 0 || s.uang <= 0, fn: () => modalUang('Bayar Utang', `Uang ${rp(s.uang)} · Utang ${rp(s.utang)}`, Math.min(s.uang, s.utang), 'Bayar', v => { v = Math.min(v, s.uang, s.utang); s.uang -= v; s.utang -= v; log(`Bayar utang ${rp(v)}.${s.utang === 0 ? ' Lunas!' : ''}`, 'baik'); }) },
    { label: 'Pinjam', cls: 'merah', off: bisaPinjam <= 0, fn: () => modalUang('Pinjam Uang', `Batas pinjaman lagi ${rp(bisaPinjam)}`, bisaPinjam, 'Pinjam', v => { v = Math.min(v, Math.max(0, BATAS_UTANG - s.utang)); s.uang += v; s.utang += v; log(`Pinjam ${rp(v)} dari rentenir.`, 'buruk'); }) },
    { label: 'Tutup', fn: tutupModal },
  ]);
}

function modalKlinik() {
  const kurang = 100 - s.nyawa;
  const max = Math.min(kurang, Math.floor(s.uang / BIAYA_NYAWA));
  modalJumlah.ket = v => `Biaya: <b>${rp(v * BIAYA_NYAWA)}</b> → nyawa ${s.nyawa + v}`;
  modalJumlah('🏥 Klinik Gelap', `Dokter tanpa izin, tanpa pertanyaan. ${rp(BIAYA_NYAWA)} per poin nyawa.`, max, 'Obati', v => {
    v = Math.min(v, 100 - s.nyawa, Math.floor(s.uang / BIAYA_NYAWA));
    s.uang -= v * BIAYA_NYAWA; s.nyawa += v; log(`Dirawat di klinik (+${v} nyawa).`, 'baik');
  });
}

function modalCaraMain() {
  modal(`<h2>📖 Cara Main</h2>
    <p>Kamu punya <b>${MAX_HARI} hari</b> untuk jadi sekaya mungkin. Beli barang murah di satu kota, jual mahal di kota lain. Tiap perjalanan makan 1 hari.</p>
    <p>💸 <b>Utang</b> ke rentenir berbunga ${BUNGA_UTANG * 100}% per hari, cepat lunasi di Jakarta. 🏦 <b>Bank</b> memberi ${BUNGA_BANK * 100}% per hari dan aman dari perampok.</p>
    <p>🔥 <b>Panas</b> naik tiap kali kamu menjual. Makin panas, makin sering razia polisi. Panas turun sendiri seiring waktu.</p>
    <p>🚓 Saat razia kamu bisa lari, melawan (butuh senjata), menyuap, atau menyerah. ❤️ Kalau nyawamu habis, permainan selesai.</p>
    <p>Skor akhir = uang + bank − utang. Barang yang masih di tas tidak dihitung.</p>
    <p class="dim">Semua barang, tempat, dan kejadian dalam game ini fiktif.</p>`,
    [{ label: 'Mengerti', cls: 'utama', fn: tutupModal }]);
}

function modalSkor() {
  const skor = JSON.parse(localStorage.getItem(SKOR) || '[]');
  modal(`<h2>🏆 Papan Skor</h2>${skor.length ? `<table class="skor">${skor.map((x, i) =>
    `<tr><td>${i + 1}. ${esc(x.nama)} <span class="dim">${esc(x.tgl)}</span></td><td>${rp(x.nilai)}</td></tr>`).join('')}</table>` : '<p class="dim">Belum ada skor.</p>'}`,
    [{ label: 'Tutup', fn: tutupModal }]);
}

// ---------- tampilan ----------
function render() {
  const app = $('app');
  if (!s) {
    const ada = localStorage.getItem(SIMPAN);
    app.innerHTML = `
      <div class="judul"><div class="logo">🕶️</div><h1>Bandar Jalanan</h1>
      <p>Beli murah, jual mahal, hindari polisi. ${MAX_HARI} hari untuk jadi raja.</p></div>
      <div class="menu">
        <input id="nama" placeholder="Nama samaranmu" maxlength="20">
        <button class="utama" data-a="baru">Main Baru</button>
        ${ada ? '<button data-a="lanjut">Lanjutkan</button>' : ''}
        <button data-a="cara">Cara Main</button>
        <button data-a="skor">Papan Skor</button>
      </div>`;
    return;
  }
  const k = kota(s.kota);
  const warnaNyawa = s.nyawa > 60 ? 'var(--hijau)' : s.nyawa > 30 ? 'var(--kuning)' : 'var(--merah)';
  const terakhir = s.hari >= MAX_HARI;
  app.innerHTML = `
    <div class="header">
      <div><div class="kota">📍 ${k.nama}</div><div class="dim">${esc(s.nama)} · ${k.ket}</div></div>
      <div class="hari">Hari ${s.hari}/${MAX_HARI}</div>
    </div>
    <div class="panel stat">
      <div><small>Uang</small><b>${rp(s.uang)}</b></div>
      <div><small>Bank</small><b>${rp(s.bank)}</b></div>
      <div><small>Utang</small><b class="${s.utang ? 'merah-t' : ''}">${rp(s.utang)}</b></div>
      <div><small>Kekayaan</small><b class="${kekayaan() >= 0 ? 'hijau-t' : 'merah-t'}">${rp(kekayaan())}</b></div>
      <div><small>Nyawa ${s.nyawa}</small><div class="bar"><i style="width:${s.nyawa}%;background:${warnaNyawa}"></i></div></div>
      <div><small>Panas ${s.panas}</small><div class="bar"><i style="width:${s.panas}%;background:var(--merah)"></i></div></div>
      <div><small>Tas</small><b>${isiTas()}/${s.kapasitas}</b></div>
      <div><small>Senjata</small><b>${s.senjata ? '🔫'.repeat(Math.min(s.senjata, 5)) : '—'}</b></div>
    </div>

    <div class="panel"><h3>Pasar ${k.nama}</h3>
      ${PRODUK.map(p => {
        const h = s.harga[p.id], st = s.stok[p.id];
        let selisih = '';
        if (h && st) { const d = (h - st.modal) / Math.max(1, st.modal); selisih = st.modal ? ` <span class="${d >= 0 ? 'hijau-t' : 'merah-t'}">${d >= 0 ? '▲' : '▼'}${Math.abs(Math.round(d * 100))}%</span>` : ''; }
        return `<div class="barang ${h ? '' : 'kosong'}">
          <div class="ikon">${p.ikon}</div>
          <div><div class="nama">${p.nama}</div>
            <div class="info">${h ? `<span class="harga">${rp(h)}</span>` : 'Tidak ada yang jual'}${st ? ` · punya ${st.qty} @ ${rp(st.modal)}${selisih}` : ''}</div></div>
          <div class="aksi">
            <button class="kecil hijau" data-beli="${p.id}" ${!h || sisaTas() <= 0 || s.uang < h ? 'disabled' : ''}>Beli</button>
            <button class="kecil merah" data-jual="${p.id}" ${!h || !st ? 'disabled' : ''}>Jual</button>
          </div></div>`;
      }).join('')}
    </div>

    <div class="panel"><h3>Layanan</h3><div class="layanan">
      <button data-a="klinik" ${s.nyawa >= 100 ? 'disabled' : ''}>🏥 Klinik</button>
      ${s.kota === 'jakarta' ? '<button data-a="bank">🏦 Bank</button><button data-a="rentenir">🦈 Rentenir</button>' : '<span class="dim" style="align-self:center">Bank & rentenir hanya di Jakarta.</span>'}
      <button data-a="cara">📖 Cara Main</button>
    </div></div>

    <div class="panel"><h3>${terakhir ? 'Hari terakhir' : 'Pergi ke (1 hari)'}</h3>
      ${terakhir ? '<button class="utama" data-a="pensiun" style="width:100%">🏁 Pensiun & Hitung Kekayaan</button>' :
      `<div class="grid-kota">${KOTA.filter(x => x.id !== s.kota).map(x =>
        `<button data-pergi="${x.id}">${x.nama}<small>${x.ket}</small></button>`).join('')}</div>
      <div style="margin-top:8px;text-align:right"><button class="kecil" data-a="pensiun">Pensiun lebih awal</button></div>`}
    </div>

    <div class="panel"><h3>Catatan</h3><div class="log">
      ${s.log.slice(0, 10).map(l => `<div class="${l.jenis}"><span class="dim">H${l.hari}</span> ${esc(l.teks)}</div>`).join('')}
    </div></div>`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.m !== undefined) { const t = tombolModal[+b.dataset.m]; if (t) t.fn(); if ($('modal').classList.contains('hidden')) { render(); jalankanAntrian(); } return; }
  if (b.dataset.beli) return modalBeli(b.dataset.beli);
  if (b.dataset.jual) return modalJual(b.dataset.jual);
  if (b.dataset.pergi) return pergi(b.dataset.pergi);
  switch (b.dataset.a) {
    case 'baru': return gameBaru(($('nama').value || '').trim());
    case 'lanjut': s = JSON.parse(localStorage.getItem(SIMPAN)); return render();
    case 'cara': return modalCaraMain();
    case 'skor': return modalSkor();
    case 'bank': return modalBank();
    case 'rentenir': return modalRentenir();
    case 'klinik': return modalKlinik();
    case 'pensiun': return pensiun();
  }
});
$('modal').addEventListener('click', e => {
  // klik di luar kotak hanya menutup modal yang bukan kejadian wajib
  if (e.target.id === 'modal' && tombolModal.some(t => t.label === 'Batal' || t.label === 'Tutup')) { tutupModal(); render(); }
});

render();

// Dipanggil tombol Kembali di aplikasi Android: tutup dialog yang boleh ditutup.
window.tutupModalBack = () => {
  if ($('modal').classList.contains('hidden')) return 'none';
  if (!tombolModal.some(t => t.label === 'Batal' || t.label === 'Tutup')) return 'closed'; // kejadian wajib: tahan
  tutupModal(); render();
  return 'closed';
};
