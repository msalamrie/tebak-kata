# Tebak Kata tanpa server
1. Firebase Console: Authentication > Sign-in method > aktifkan **Email/Password**. Buat **Firestore Database** (production).
2. Firestore > Rules: ganti isinya dengan `firestore.rules`, tekan **Publish**.
3. GitHub: unggah isi `repo.zip` (folder `docs` dan file lain). Settings > Pages > Deploy from a branch > `main`, folder `/docs`.
4. Firebase > Authentication > Settings > Authorized domains: tambahkan `msalamrie.github.io`.
5. Buka https://msalamrie.github.io/tebak-kata/ lalu daftarkan akun admin.
6. Buka .../admin.html, masuk; UID akan tampil. Di Firestore buat koleksi `admin`, ID dokumen = UID itu (isi bebas, misalnya `aktif: true`).
7. Muat ulang admin.html, impor `cadangan.json` atau buat soal dengan Gemini.
8. Pasang APK.

Lupa sandi: hapus akunnya di Firebase Authentication, lalu daftar ulang.
Jangan unggah `cadangan.json` (berisi jawaban), `.env`, atau `firebase-key.json`.
