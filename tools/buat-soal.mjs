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
