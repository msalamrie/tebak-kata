import { auth, db, A, F, email, bersih, $ } from './fb.js';
import { bukaTts } from './tts.js';
let uid, aku, layar = 'menu', daftarSoal = [], soal, batas = 0, terakhir, nomor = 0, fokus = true, stop;
const atur = { suara: true, getar: true };
try { Object.assign(atur, JSON.parse(localStorage.getItem('atur'))); } catch {}
const info = (t) => { $('#info').textContent = t; };
const hariIni = () => Number(new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10).replaceAll('-', ''));

let gambar = '';
function ubin(teks) {
  if (teks === gambar && $('#pola').childElementCount) return;
  const lama = gambar; gambar = teks;
  const kata = teks.split(' '), panjang = Math.max(...kata.map((k) => k.length));
  $('#pola').style.setProperty('--l', `min(44px, ${Math.floor(82 / Math.max(panjang, 1))}vw)`);
  let n = 0;
  $('#pola').replaceChildren(...kata.map((k) => {
    const baris = Object.assign(document.createElement('div'), { className: 'kata' });
    for (const h of k) {
      const baru = h !== '_' && lama[n] === '_';
      baris.append(Object.assign(document.createElement('span'), { className: baru ? 'ubin isi' : 'ubin', textContent: h === '_' ? '' : h }));
      n++;
    }
    n++;
    return baris;
  }));
}
function konfeti() {
  for (let i = 0; i < 40; i++) {
    const k = Object.assign(document.createElement('i'), { className: 'konfeti' });
    k.style.cssText = `left:${Math.random() * 100}%;background:hsl(${Math.random() * 360} 90% 60%);animation-delay:${Math.random() * 0.4}s`;
    document.body.append(k); setTimeout(() => k.remove(), 2200);
  }
}
function tampil(l) {
  layar = l; info('');
  document.querySelectorAll('[data-l]').forEach((e) => { e.hidden = !aku || e.dataset.l !== l; });
  soal = null; // keluar dari soal = hangus
  if (l === 'main') baru();
  if (l === 'tts') bukaTts(uid, () => aku);
  if (l === 'papan') papan();
  if (l === 'keluar') window.close();
}
async function baru() {
  soal = null; $('#tanya').textContent = 'Memuat soal…'; $('#pola').replaceChildren(); gambar = ''; $('#waktu b').style.width = '100%';
  const no = ++nomor;
  try {
    const dilihat = new Set((await F.getDoc(F.doc(db, 'sudah', uid))).data()?.ids || []);
    // ambil ulang daftar kalau stok yang belum dimainkan menipis, supaya soal baru terbaca
    if (daftarSoal.filter((s) => !dilihat.has(s.id)).length < 5) daftarSoal = (await F.getDocs(F.collection(db, 'soal'))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const sebelum = terakhir ?? (await F.getDoc(F.doc(db, 'main', uid))).data()?.soal;
    let pilihan = daftarSoal.filter((s) => s.id !== sebelum && !dilihat.has(s.id));
    if (!pilihan.length) pilihan = daftarSoal.filter((s) => s.id !== sebelum); // soal baru belum jadi: pakai ulang
    if (!pilihan.length) { $('#tanya').textContent = 'Belum ada soal. Admin perlu menambahkan.'; return; }
    const s = pilihan[Math.floor(Math.random() * pilihan.length)];
    await F.setDoc(F.doc(db, 'main', uid), { soal: s.id, mulai: F.serverTimestamp(), dijawab: false });
    terakhir = s.id;
    await F.setDoc(F.doc(db, 'sudah', uid), { ids: F.arrayUnion(s.id) }, { merge: true });
    if (no !== nomor || layar !== 'main' || !fokus) return;
    soal = s; batas = Date.now() + 45000;
    $('#meta').textContent = `${s.tema} · ${s.tingkat}`;
    $('#tanya').textContent = s.tanya;
  } catch (e) { info('Gagal memuat: ' + e.code); }
}
setInterval(() => {
  if (!soal) return;
  const sisa = Math.ceil((batas - Date.now()) / 1000);
  if (sisa <= 0) { info('Waktu habis'); return baru(); }
  $('#waktu b').style.width = `${(sisa / 45) * 100}%`;
  $('#waktu b').classList.toggle('gawat', sisa <= 10);
  const buka = soal.buka.slice(0, Math.floor((45 - sisa) / 10));
  ubin([...soal.pola].map((c, i) => buka.find((b) => b.i === i)?.h ?? c).join(''));
}, 250);

function bunyi(f) {
  if (!atur.suara) return;
  const c = new AudioContext(), o = c.createOscillator();
  o.frequency.value = f; o.connect(c.destination); o.start(); o.stop(c.currentTime + 0.15);
  o.onended = () => c.close();
}
$('#tebak').onsubmit = async (e) => {
  e.preventDefault();
  const teks = bersih($('#teks').value), s = soal;
  if (!s || !teks) return;
  const p = { mudah: 10, sedang: 20, sulit: 30 }[s.tingkat], h = hariIni();
  const b = F.writeBatch(db);
  b.update(F.doc(db, 'main', uid), { dijawab: true, teks });
  b.update(F.doc(db, 'users', uid), { poin: aku.poin + p, benar: aku.benar + 1, hari: h, poinHari: aku.hari === h ? aku.poinHari + p : p });
  try {
    await b.commit();
    $('#teks').value = ''; bunyi(880); if (atur.getar) navigator.vibrate?.(120);
    if (soal !== s) return;
    soal = null;
    let i = 0;
    ubin(s.pola.replace(/_/g, () => teks[i++] ?? ''));
    konfeti();
    info(`Benar! +${p}`);
    setTimeout(() => { if (layar === 'main' && !soal) { info(''); baru(); } }, 2000);
  } catch { info(aku.blokir ? 'Akun diblokir' : 'Salah, coba lagi'); bunyi(220); }
};

async function papan() {
  const harian = $('#jenis').value === 'hari', k = harian ? 'poinHari' : 'poin';
  const q = harian ? F.query(F.collection(db, 'users'), F.where('hari', '==', hariIni()), F.limit(500))
    : F.query(F.collection(db, 'users'), F.orderBy('poin', 'desc'), F.limit(50));
  const isi = (await F.getDocs(q)).docs.map((d) => d.data()).filter((u) => !u.blokir && u[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 20);
  $('#daftar').replaceChildren(...isi.map((u) => Object.assign(document.createElement('li'), { textContent: `${u.nama}: ${u[k]} poin` })));
}
$('#jenis').onchange = papan;

$('#masuk').onsubmit = async (e) => {
  e.preventDefault();
  const nama = $('#nama').value.trim(), sandi = $('#sandi').value;
  info('Tunggu…');
  try {
    if (e.submitter?.value === 'daftar') {
      const { user } = await A.createUserWithEmailAndPassword(auth, email(nama), sandi);
      await F.setDoc(F.doc(db, 'users', user.uid), { nama, poin: 0, benar: 0, blokir: false, hari: 0, poinHari: 0 });
    } else await A.signInWithEmailAndPassword(auth, email(nama), sandi);
    $('#sandi').value = '';
  } catch (err) { info(err.code === 'auth/email-already-in-use' ? 'Nama sudah dipakai' : 'Gagal: nama/sandi salah atau tidak ada koneksi'); }
};
A.onAuthStateChanged(auth, (user) => {
  stop?.(); aku = null; uid = user?.uid; terakhir = undefined; daftarSoal = [];
  $('#masuk').hidden = !!user; info('');
  tampil('menu');
  if (user) stop = F.onSnapshot(F.doc(db, 'users', uid), (d) => {
    if (!d.exists()) return;
    const pertama = !aku;
    aku = d.data(); $('#halo').textContent = `Halo, ${aku.nama}! ${aku.poin} poin`;
    if (pertama) tampil('menu');
  });
});
document.querySelectorAll('[data-ke]').forEach((b) => { b.onclick = () => tampil(b.dataset.ke); });
const pergi = () => { fokus = false; soal = null; nomor++; };
const kembali = () => { if (fokus) return; fokus = true; if (layar === 'main') baru(); };
addEventListener('tinggal', pergi); addEventListener('kembali', kembali);
document.addEventListener('visibilitychange', () => (document.hidden ? pergi() : kembali()));
for (const k of ['suara', 'getar']) {
  $('#' + k).checked = atur[k];
  $('#' + k).onchange = (e) => { atur[k] = e.target.checked; localStorage.setItem('atur', JSON.stringify(atur)); };
}
$('#logout').onclick = () => A.signOut(auth);
$('#ganti').onclick = async () => {
  try { await A.updatePassword(auth.currentUser, $('#sandiBaru').value); $('#sandiBaru').value = ''; info('Kata sandi diganti'); }
  catch (e) { info(e.code === 'auth/requires-recent-login' ? 'Keluar akun, masuk lagi, lalu ulangi' : 'Minimal 6 karakter'); }
};
