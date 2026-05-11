// ─────────────────────────────────────────────────────────────────
//  public/js/firebase-client.js
//  Firebase Auth + Firestore desde el navegador
// ─────────────────────────────────────────────────────────────────

// Importar desde CDN (se carga en los HTML via <script type="module">)
import { initializeApp }          from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword,
         signInWithEmailAndPassword, onAuthStateChanged,
         signOut, updateProfile }  from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { getFirestore, collection,
         doc, setDoc, getDoc,
         query, where, getDocs }   from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

import { getStorage } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';


// ─── REEMPLAZA ESTOS VALORES CON LOS DE TU PROYECTO FIREBASE ───
// Firebase Console → Project Settings → General → Your apps → Web app
const firebaseConfig = {
  apiKey:            "AIzaSyD2EaChcPb-8bM_GK-dfP4LNvmQgKRc93M",
  authDomain:        "mundial2026chat.firebaseapp.com",
  projectId:         "mundial2026chat",
  storageBucket:     "mundial2026chat.firebasestorage.app",
  messagingSenderId: "42532923356",
  appId:             "1:42532923356:web:a6c2fce8c184d871445119"
};
// ───────────────────────────────────────────────────────────────

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);
const storage = getStorage(app);

// ══════════════════════════════════════════════════════════════
//  REGISTRO DE USUARIO
// ══════════════════════════════════════════════════════════════
async function registerUser({ email, password, username, fullname, country, birthdate }) {
  // 1. Crear cuenta en Firebase Auth
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const user = cred.user;

  // 2. Actualizar displayName
  await updateProfile(user, { displayName: username });

  // 3. Guardar perfil extendido en Firestore
  await setDoc(doc(db, 'users', user.uid), {
    uid:       user.uid,
    username,
    fullname,
    email,
    country,
    birthdate,
    photoURL:  '',
    online:    false,
    points:    0,
    createdAt: new Date(),
  });

  return user;
}

// ══════════════════════════════════════════════════════════════
//  LOGIN
// ══════════════════════════════════════════════════════════════
async function loginUser(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

// ══════════════════════════════════════════════════════════════
//  LOGOUT
// ══════════════════════════════════════════════════════════════
async function logoutUser() {
  await signOut(auth);
  window.location.href = '/html/login.html';
}

// ══════════════════════════════════════════════════════════════
//  ESTADO DE AUTENTICACIÓN (listener)
//  Llama a initSocket() cuando el usuario está autenticado
// ══════════════════════════════════════════════════════════════
onAuthStateChanged(auth, (user) => {
  if (user) {
    // Usuario autenticado: inicializar Socket.IO
    if (typeof initSocket === 'function') {
      initSocket({
        uid:         user.uid,
        displayName: user.displayName || user.email,
        photoURL:    user.photoURL || '',
        email:       user.email,
      });
    }
    // Guardar en sessionStorage para otros scripts
    sessionStorage.setItem('uid',         user.uid);
    sessionStorage.setItem('displayName', user.displayName || user.email);

  } else {
    // No autenticado: redirigir al login (excepto si ya estamos ahí)
    const isLoginPage = window.location.pathname.includes('login');
    if (!isLoginPage) {
      window.location.href = '/html/login.html';
    }
  }
});

// ══════════════════════════════════════════════════════════════
//  BUSCAR USUARIOS (para agregar a chats / grupos)
// ══════════════════════════════════════════════════════════════
async function searchUsers(searchTerm) {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs
    .map(d => d.data())
    .filter(u =>
      u.uid !== auth.currentUser?.uid &&
      (u.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
       u.email?.toLowerCase().includes(searchTerm.toLowerCase()))
    );
}

// ══════════════════════════════════════════════════════════════
//  OBTENER PERFIL DE USUARIO
// ══════════════════════════════════════════════════════════════
async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

// Exportar para uso en otros módulos
export {
  auth, db, storage,
  registerUser, loginUser, logoutUser,
  searchUsers, getUserProfile,
};
