// ─────────────────────────────────────────────────────────────────
//  server/index.js  —  Servidor principal  Mundial 2026 Chat
// ─────────────────────────────────────────────────────────────────
require('dotenv').config();

const express   = require('express');
const http      = require('http');
const { Server } = require('socket.io');
const cors      = require('cors');
const path      = require('path');

const { initFirebase } = require('./firebase');
const { registerSocketHandlers } = require('./socket');

// ── Inicializar Firebase Admin ──
initFirebase();

// ── Express app ──
const app    = express();
const server = http.createServer(app);

// ── Socket.IO ──
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
  allowEIO3: true
});
// ── Middlewares ──
app.use(cors());
app.use(express.json());

// Servir archivos estáticos del frontend
app.use(express.static(path.join(__dirname, '../public')));

// ── Rutas API REST ──
// (Puedes expandir con más rutas según necesites)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Servidor Mundial 2026 funcionando 🏆' });
});

// ── Socket.IO handlers ──
io.on('connection', (socket) => {
  console.log(`✅ Usuario conectado: ${socket.id}`);
  registerSocketHandlers(io, socket);
});

// ── Iniciar servidor ──
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {

  console.log(`\n🏆 Servidor Mundial 2026 corriendo en http://localhost:${PORT}\n`);
});
