import { db, F, bersih, $ } from './fb.js';
let uid, aku, pid, p, isi, pilih = -1;
const info = (t) => { $('#info').textContent = t; };
const sel = (k) => Array.from({ length: k.len }, (_, i) => `${k.x + (k.d ? 0 : i)},${k.y + (k.d ? i : 0)}`);

export async function bukaTts(id, ambilAku) {
  uid = id; aku = ambilAku; pilih = -1; info('');
  $('#lanjutTts').hidden = true; $('#tebakTts').hidden = true;
  $('#petak').replaceChildren(); $('#soalTts').textContent = 'Memuat…';
  try {
    const semua = (await F.getDocs(F.query(F.collection(db, 'tts'), F.orderBy('dibuat', 'desc'), F.limit(30)))).docs.reverse();
    if (!semua.length) { $('#soalTts').textContent = 'TTS belum tersedia. Coba lagi nanti.'; return; }
    const jawab = (await F.getDocs(F.collection(db, 'ttsjawab', uid, 'kata'))).docs;
    const milik = (t) => jawab.filter((x) => x.id.startsWith(t + '_'));
    // TTS tertua yang belum tamat; kalau semua tamat, tampilkan yang terakhir
    const d = semua.find((t) => milik(t.id).length < t.data().kata.length) || semua.at(-1);
    pid = d.id; p = d.data(); isi = {};
    milik(pid).forEach((x) => { isi[x.id.split('_')[1]] = x.data().teks; });
    gambar();
  } catch (e) { info('Gagal memuat: ' + e.code); }
}
function gambar() {
  const huruf = {}, nomor = {};
  p.kata.forEach((k, n) => {
    nomor[`${k.x},${k.y}`] = k.no;
    sel(k).forEach((s, i) => { huruf[s] = isi[n]?.[i] || huruf[s] || ''; });
  });
  const aktif = pilih < 0 ? [] : sel(p.kata[pilih]);
  const petak = $('#petak');
  petak.style.gridTemplateColumns = `repeat(${p.w},1fr)`;
  petak.style.maxWidth = `${p.w * 44}px`;
  const kotak = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const s = `${x},${y}`, ada = s in huruf;
    const b = document.createElement(ada ? 'button' : 'span');
    if (ada) {
      b.type = 'button'; b.className = aktif.includes(s) ? 'aktif' : '';
      b.textContent = huruf[s];
      if (nomor[s]) b.dataset.no = nomor[s];
      b.onclick = () => {
        const cocok = p.kata.map((k, n) => n).filter((n) => sel(p.kata[n]).includes(s));
        pilih = cocok[(cocok.indexOf(pilih) + 1) % cocok.length];
        info(''); gambar(); $('#teksTts').value = ''; $('#teksTts').focus();
      };
    }
    kotak.push(b);
  }
  petak.replaceChildren(...kotak);
  const k = p.kata[pilih];
  const selesai = Object.keys(isi).length === p.kata.length;
  $('#soalTts').textContent = selesai ? 'TTS selesai!'
    : k ? `${k.no} ${k.d ? 'menurun' : 'mendatar'} (${k.len} huruf): ${k.tanya}` : 'Ketuk kotak untuk melihat soal';
  $('#tebakTts').hidden = !k || pilih in isi;
  $('#lanjutTts').hidden = !selesai;
}
$('#lanjutTts').onclick = async () => {
  const lama = pid;
  await bukaTts(uid, aku);
  if (pid === lama) info('TTS berikutnya sedang dibuat. Coba lagi nanti.');
};
$('#tebakTts').onsubmit = async (e) => {
  e.preventDefault();
  const n = pilih, teks = bersih($('#teksTts').value), a = aku();
  if (teks.length !== p.kata[n].len) return info(`Jawaban harus ${p.kata[n].len} huruf`);
  const h = Number(new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10).replaceAll('-', ''));
  const id = `${pid}_${n}`, b = F.writeBatch(db);
  b.set(F.doc(db, 'ttsjawab', uid, 'kata', id), { teks });
  b.update(F.doc(db, 'users', uid), { tts: id, poin: a.poin + 10, benar: a.benar + 1, hari: h, poinHari: a.hari === h ? a.poinHari + 10 : 10 });
  try { await b.commit(); isi[n] = teks; info('Benar! +10'); navigator.vibrate?.(120); gambar(); }
  catch { info('Salah, coba lagi'); }
};
