import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB6Zp0EXmdQOjoV0HEsXwuGWWW1rL3tva0",
  authDomain: "kabenabi-36cfd.firebaseapp.com",
  projectId: "kabenabi-36cfd",
  storageBucket: "kabenabi-36cfd.firebasestorage.app",
  messagingSenderId: "779271801929",
  appId: "1:779271801929:web:309d41d412609327cc4398",
  measurementId: "G-ZMJ2GSZ2MH"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null, unsub = null;

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  updateAuthUI(user);
  if (unsub) { unsub(); unsub = null; }
  if (user) {
    let first = true;
    unsub = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists() && snap.data().appData) {
        appData = snap.data().appData;
        if (!Array.isArray(appData.patterns)) appData.patterns = [];
        saveData(true);
      } else if (first) {
        window.syncToFirestore(appData);
      }
      first = false;
    }, () => {
      document.getElementById('syncStatus').textContent = "同期エラー";
    });
  }
});

window.syncToFirestore = async function(d) {
  if (!currentUser || !db) return;
  const b = document.getElementById('syncStatus');
  b.textContent = "同期中...";
  try {
    await setDoc(doc(db, "users", currentUser.uid), { appData: d, updatedAt: new Date().toISOString() });
    b.textContent = "同期済";
    b.classList.add('online');
  } catch (e) {
    b.textContent = "保存失敗";
    b.classList.remove('online');
  }
};

window.loginWithGoogle = async function() {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { alert("ログインエラー: " + e.message); }
};

window.logoutGoogle = async function() {
  if (confirm("ログアウトしますか？")) await signOut(auth);
};

function updateAuthUI(u) {
  const area = document.getElementById('authArea'), b = document.getElementById('syncStatus');
  if (u) {
    b.textContent = "同期済";
    b.classList.add('online');
    area.innerHTML = `<div class="user-profile"><div class="user-info"><img class="user-avatar" src="${u.photoURL || ''}" alt=""/><div style="overflow:hidden;"><div class="user-name">${u.displayName || 'Googleユーザー'}</div><div class="user-email">${u.email || ''}</div></div></div><button class="btn-logout" onclick="logoutGoogle()">ログアウト</button></div>`;
  } else {
    b.textContent = "端末保存";
    b.classList.remove('online');
    area.innerHTML = `<button class="btn-google" onclick="loginWithGoogle()"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Googleでログインして自動同期</span></button>`;
  }
}
