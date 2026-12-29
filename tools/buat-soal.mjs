import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const JUMLAH = 20; // soal baru sekali buat
const AMBANG = 5;  // buat lagi kalau ada pemain yang sisa soalnya di bawah ini
const MAKS = 300;  // soal tertua dibuang supaya kuota baca Firestore hemat
const MODEL = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const TEMA = ['Hewan', 'Makanan', 'Geografi', 'Sains', 'Sejarah', 'Teknologi', 'Olahraga', 'Budaya'];
const bersih = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, '');

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const lama = new Set((await db.collection('kunci').get()).docs.map((d) => d.data().jawaban));
const tema = TEMA[Math.floor(Math.random() * TEMA.length)];

await buatTts();

// sisa soal yang belum dimainkan, per pemain
const ada = (await db.collection('soal').select().get()).docs.map((d) => d.id);
const sisa = (await db.collection('sudah').get()).docs.map((d) => {
  const lihat = new Set(d.data().ids);
  return ada.filter((id) => !lihat.has(id)).length;
});
const terendah = Math.min(ada.length, ...sisa);
console.log(`Sisa soal paling sedikit: ${terendah}`);
if (terendah >= AMBANG) process.exit(0);

async function minta() {
  const teks = `Buat ${JUMLAH + 10} soal tebak kata bahasa Indonesia bertema ${tema}, faktual, jawaban 3-18 huruf. ` +
    'Balas array JSON: {"soal","jawaban","tingkat":"mudah|sedang|sulit"}.';
  for (const m of MODEL) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: teks }] }], generationConfig: { responseMimeType: 'application/json' } }),
    });
    if (r.ok) return JSON.parse((await r.json()).candidates[0].content.parts[0].text);
    console.log(`${m} gagal: ${r.status}`);
  }
  throw new Error('Semua model Gemini gagal');
}

let n = 0;
for (const s of await minta()) {
  if (n >= JUMLAH) break;
  const jawaban = bersih(s.jawaban);
  if (!s.soal || jawaban.length < 3 || lama.has(jawaban) || !['mudah', 'sedang', 'sulit'].includes(s.tingkat)) continue;
  lama.add(jawaban);
  const asli = String(s.jawaban).toUpperCase().trim();
  const huruf = [...asli].map((h, i) => ({ i, h })).filter((x) => /[A-Z0-9]/.test(x.h)).sort(() => Math.random() - 0.5);
  const id = db.collection('soal').doc().id;
  const b = db.batch();
  b.set(db.doc(`soal/${id}`), { tema, tingkat: s.tingkat, tanya: s.soal, pola: asli.replace(/[A-Z0-9]/g, '_'), buka: huruf.slice(0, Math.min(4, huruf.length - 1)), dibuat: Date.now() });
  b.set(db.doc(`kunci/${id}`), { jawaban });
  await b.commit();
  n++;
}
console.log(`${n} soal baru bertema ${tema}`);

const semua = (await db.collection('soal').get()).docs.sort((a, b) => (a.data().dibuat || 0) - (b.data().dibuat || 0));
for (const d of semua.slice(0, Math.max(0, semua.length - MAKS))) {
  const b = db.batch();
  b.delete(d.ref);
  b.delete(db.doc(`kunci/${d.id}`));
  await b.commit();
}

// jaga agar tiap pemain selalu punya STOK_TTS teka-teki yang belum tamat
async function buatTts() {
  const STOK_TTS = 5;
  const ada = (await db.collection('tts').get()).docs;
  let sisa = ada.length;
  for (const u of (await db.collection('users').select().get()).docs) {
    const j = (await db.collection(`ttsjawab/${u.id}/kata`).select().get()).docs;
    const belum = ada.filter((t) => j.filter((d) => d.id.startsWith(t.id + '_')).length < t.data().kata.length).length;
    sisa = Math.min(sisa, belum);
  }
  const terpakai = new Set((await db.collection('kunciTts').get()).docs.map((d) => d.data().jawaban));
  for (let i = sisa; i < STOK_TTS; i++) await satuTts(terpakai);
}

async function satuTts(terpakai) {
  const kunci = new Map((await db.collection('kunci').get()).docs.map((d) => [d.id, d.data().jawaban]));
  const bank = (await db.collection('soal').get()).docs
    .map((d) => ({ kata: kunci.get(d.id), tanya: d.data().tanya }))
    .filter((s) => s.kata && s.kata.length >= 3 && s.kata.length <= 10);
  // utamakan kata yang belum pernah masuk TTS
  const segar = bank.filter((s) => !terpakai.has(s.kata));
  const pakai = segar.length >= 25 ? segar : bank;
  let hasil = [];
  for (let i = 0; i < 200 && hasil.length < 8; i++) {
    const coba = susun([...pakai].sort(() => Math.random() - 0.5));
    if (coba.length > hasil.length) hasil = coba;
  }
  if (hasil.length < 4) return console.log('Kata belum cukup untuk TTS');
  const x0 = Math.min(...hasil.map((k) => k.x)), y0 = Math.min(...hasil.map((k) => k.y));
  hasil.forEach((k) => { k.x -= x0; k.y -= y0; });
  hasil.sort((a, b) => a.y - b.y || a.x - b.x);
  const nomor = new Map();
  const ref = db.collection('tts').doc(), b = db.batch();
  const kata = hasil.map((k, n) => {
    const s = `${k.x},${k.y}`;
    if (!nomor.has(s)) nomor.set(s, nomor.size + 1);
    b.set(db.doc(`kunciTts/${ref.id}_${n}`), { jawaban: k.kata });
    return { x: k.x, y: k.y, d: k.d, len: k.kata.length, tanya: k.tanya, no: nomor.get(s) };
  });
  b.set(ref, { kata, dibuat: Date.now(), w: Math.max(...hasil.map((k) => k.x + (k.d ? 1 : k.kata.length))), h: Math.max(...hasil.map((k) => k.y + (k.d ? k.kata.length : 1))) });
  await b.commit();
  hasil.forEach((k) => terpakai.add(k.kata));
  console.log(`TTS baru: ${kata.length} kata`);
}

function susun(daftar) {
  const petak = new Map(), hasil = [];
  const di = (x, y) => petak.get(`${x},${y}`);
  const muat = (w, x, y, d) => {
    const dx = d ? 0 : 1, dy = d ? 1 : 0;
    if (di(x - dx, y - dy) || di(x + dx * w.length, y + dy * w.length)) return false;
    let silang = 0;
    for (let i = 0; i < w.length; i++) {
      const cx = x + dx * i, cy = y + dy * i, ada = di(cx, cy);
      if (ada) { if (ada.h !== w[i] || ada.d === d) return false; silang++; }
      else if (di(cx + dy, cy + dx) || di(cx - dy, cy - dx)) return false;
    }
    const semua = [...petak.keys()].map((s) => s.split(',').map(Number)).concat([[x, y], [x + dx * (w.length - 1), y + dy * (w.length - 1)]]);
    const lebar = (i) => Math.max(...semua.map((c) => c[i])) - Math.min(...semua.map((c) => c[i])) + 1;
    return (!hasil.length || silang > 0) && lebar(0) <= 10 && lebar(1) <= 12;
  };
  const taruh = (s, x, y, d) => {
    [...s.kata].forEach((h, i) => petak.set(`${x + (d ? 0 : i)},${y + (d ? i : 0)}`, { h, d }));
    hasil.push({ ...s, x, y, d });
  };
  for (const s of daftar) {
    if (hasil.length >= 8) break;
    if (hasil.some((k) => k.kata === s.kata)) continue;
    if (!hasil.length) { taruh(s, 0, 0, 0); continue; }
    cari: for (const [kunci, sel] of petak) {
      const [x, y] = kunci.split(',').map(Number), d = sel.d ? 0 : 1;
      for (let i = 0; i < s.kata.length; i++) {
        const sx = x - (d ? 0 : i), sy = y - (d ? i : 0);
        if (s.kata[i] === sel.h && muat(s.kata, sx, sy, d)) { taruh(s, sx, sy, d); break cari; }
      }
    }
  }
  return hasil;
}
