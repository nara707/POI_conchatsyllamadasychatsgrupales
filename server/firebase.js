// ─────────────────────────────────────────────────────────────────
//  server/firebase.js  —  Inicialización Firebase Admin SDK
// ─────────────────────────────────────────────────────────────────
const admin = require('firebase-admin');

let db; // Firestore instance (exportada para usarla en socket.js)

function initFirebase() {
  if (admin.apps.length > 0) return; // Evitar inicializar dos veces

  admin.initializeApp({
    credential: admin.credential.cert({
      projectId:   process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // El \n en el .env viene como literal, lo convertimos
      privateKey:  process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });

  db = admin.firestore();
  console.log('🔥 Firebase Admin inicializado correctamente');
}

function getDb() {
  if (!db) throw new Error('Firebase no inicializado. Llama a initFirebase() primero.');
  return db;
}

module.exports = { initFirebase, getDb };
