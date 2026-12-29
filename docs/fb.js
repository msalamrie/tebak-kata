import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import * as F from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const app = initializeApp({
  apiKey: 'AIzaSyDpXxTYRTnsLJSc8rt5rGIpkFBb1blJwY0',
  authDomain: 'tebak-kata0414.firebaseapp.com',
  projectId: 'tebak-kata0414',
  appId: '1:990235534958:web:5cc42bdc8be6c787f2287f',
});
export const auth = A.getAuth(app), db = F.getFirestore(app);
export { A, F };
export const email = (nama) => `${nama.trim().toLowerCase()}@tebakkata.app`;
export const bersih = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const $ = (s) => document.querySelector(s);
