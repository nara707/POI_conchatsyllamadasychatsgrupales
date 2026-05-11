# 🏆 Mundial 2026 Chat — Setup Guide

## Stack
- **Backend:** Node.js + Express + Socket.IO
- **Base de datos:** Firebase (Firestore + Auth)
- **Frontend:** HTML + CSS + JS vanilla

---

## Paso 1 — Crear proyecto en Firebase

1. Ve a [https://console.firebase.google.com](https://console.firebase.google.com)
2. Click **"Agregar proyecto"** → ponle un nombre (ej. `mundial2026-chat`)
3. Desactiva Google Analytics (opcional) → **Crear proyecto**

### Activar Authentication
1. Sidebar → **Authentication** → **Comenzar**
2. Pestaña **Sign-in method** → habilita **Correo electrónico/contraseña** → Guardar

### Activar Firestore
1. Sidebar → **Firestore Database** → **Crear base de datos**
2. Elige **Modo de prueba** (para desarrollo) → Siguiente → Elegir región → Listo

### Activar Storage
1. Sidebar → **Storage** → **Comenzar** → Modo de prueba → Siguiente → Listo

---

## Paso 2 — Obtener credenciales

### Credenciales del frontend (Web App)
1. **Configuración del proyecto** (ícono ⚙️) → **General**
2. Scroll hasta **"Tus apps"** → click **</>** (Web)
3. Registra la app → copia el objeto `firebaseConfig`
4. Pega los valores en `public/js/firebase-client.js`

### Credenciales del backend (Admin SDK)
1. **Configuración del proyecto** → **Cuentas de servicio**
2. Click **"Generar nueva clave privada"** → descarga el JSON
3. Abre el JSON y copia los valores al archivo `.env`:
   - `project_id`      → `FIREBASE_PROJECT_ID`
   - `client_email`    → `FIREBASE_CLIENT_EMAIL`
   - `private_key`     → `FIREBASE_PRIVATE_KEY`

---

## Paso 3 — Instalar dependencias

```bash
cd mundial2026
npm install
```

---

## Paso 4 — Configurar `.env`

Abre el archivo `.env` y reemplaza TODOS los valores `tu-...` con los reales de Firebase.

---

## Paso 5 — Correr el servidor

```bash
# Desarrollo (recarga automática)
npm run dev

# Producción
npm start
```

El servidor corre en **http://localhost:3000**

---

## Estructura de carpetas

```
mundial2026/
├── server/
│   ├── index.js          ← servidor principal (Express + Socket.IO)
│   ├── socket.js         ← toda la lógica de mensajería en tiempo real
│   └── firebase.js       ← inicialización Firebase Admin SDK
├── public/
│   ├── html/
│   │   ├── login.html    ← login/registro con Firebase Auth
│   │   ├── chats.html    ← pantalla principal del chat
│   │   └── perfil.html
│   ├── css/
│   │   └── (tus archivos CSS)
│   └── js/
│       ├── socket-client.js    ← cliente Socket.IO
│       ├── firebase-client.js  ← Firebase Auth + Firestore cliente
│       ├── chats.js            ← UI de llamadas y paneles
│       └── profile.js
├── .env                  ← credenciales (NUNCA subir a Git)
├── .gitignore
└── package.json
```

---

## Flujo de datos

```
Usuario escribe mensaje
        ↓
socket-client.js → socket.emit('msg:private', {...})
        ↓
server/socket.js  → guarda en Firestore + emite al destinatario
        ↓
Destinatario recibe socket.on('msg:receive') → renderiza burbuja
```

---

## Reglas de Firestore recomendadas (modo desarrollo)

En Firebase Console → Firestore → Reglas:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

## Comandos útiles

```bash
npm run dev    # servidor con hot-reload (nodemon)
npm start      # servidor producción
```
