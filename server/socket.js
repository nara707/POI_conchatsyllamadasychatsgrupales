// server/socket.js
const { getDb } = require('./firebase');
const onlineUsers = new Map();

function registerSocketHandlers(io, socket) {
  const db = getDb();

  // ── Identificar usuario ───────────────────────────────────────
  socket.on('user:identify', async ({ uid, displayName }) => {
    onlineUsers.set(uid, socket.id);
    socket.uid = uid;
    socket.displayName = displayName;
    await db.collection('users').doc(uid).set(
      { uid, displayName, online: true, lastSeen: new Date() },
      { merge: true }
    );
    io.emit('user:status', { uid, online: true, displayName });
    console.log(`👤 ${displayName} (${uid}) identificado`);
  });

  // ── Mensajes privados ─────────────────────────────────────────
  socket.on('msg:private', async ({ toUid, text, encrypted }) => {
    if (!socket.uid) return;
    const fromUid = socket.uid;
    const timestamp = new Date();
    const chatId = [fromUid, toUid].sort().join('_');
    const message = { from: fromUid, to: toUid, text, encrypted: !!encrypted, timestamp, chatId };
    await db.collection('messages').add(message);
    await db.collection('chats').doc(chatId).set(
      { participants: [fromUid, toUid], lastMessage: text, lastAt: timestamp, type: 'private' },
      { merge: true }
    );
    const toSocketId = onlineUsers.get(toUid);
    if (toSocketId) io.to(toSocketId).emit('msg:receive', { ...message, timestamp: timestamp.toISOString() });
    socket.emit('msg:sent', { ...message, timestamp: timestamp.toISOString() });
  });

  // ── Mensajes grupales ─────────────────────────────────────────
  socket.on('msg:group', async ({ groupId, text, encrypted }) => {
    if (!socket.uid) return;
    const timestamp = new Date();
    const message = { from: socket.uid, fromName: socket.displayName, groupId, text, encrypted: !!encrypted, timestamp };
    await db.collection('groupMessages').add(message);
    await db.collection('groups').doc(groupId).update({ lastMessage: text, lastAt: timestamp });
    io.to(`group_${groupId}`).emit('msg:groupReceive', { ...message, timestamp: timestamp.toISOString() });
  });

  socket.on('group:join', ({ groupId }) => socket.join(`group_${groupId}`));

  // ── Historial privado ─────────────────────────────────────────
  socket.on('history:private', async ({ withUid }) => {
    if (!socket.uid) return;
    const chatId = [socket.uid, withUid].sort().join('_');
    const snap = await db.collection('messages').where('chatId', '==', chatId).orderBy('timestamp', 'asc').limit(100).get();
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data(), timestamp: d.data().timestamp.toDate().toISOString() }));
    socket.emit('history:privateLoaded', { chatId, messages: msgs });
  });

  // ── Historial grupal ──────────────────────────────────────────
  socket.on('history:group', async ({ groupId }) => {
    const snap = await db.collection('groupMessages').where('groupId', '==', groupId).orderBy('timestamp', 'asc').limit(100).get();
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data(), timestamp: d.data().timestamp.toDate().toISOString() }));
    socket.emit('history:groupLoaded', { groupId, messages: msgs });
  });

  // ══════════════════════════════════════════════════════════════
  //  WEBRTC — SEÑALIZACIÓN PARA LLAMADAS Y VIDEOLLAMADAS
  // ══════════════════════════════════════════════════════════════

  // ── Iniciar llamada ───────────────────────────────────────────
  socket.on('call:initiate', ({ toUid, type, callerName, callerPhoto }) => {
    // type: 'audio' o 'video'
    const toSocketId = onlineUsers.get(toUid);
    if (!toSocketId) {
      socket.emit('call:unavailable', { toUid });
      return;
    }
    io.to(toSocketId).emit('call:incoming', {
      fromUid:     socket.uid,
      callerName,
      callerPhoto,
      type,
    });
    console.log(`📞 ${socket.displayName} llama a ${toUid} (${type})`);
  });

  // ── Responder llamada ─────────────────────────────────────────
  socket.on('call:answer', ({ toUid, accepted }) => {
    const toSocketId = onlineUsers.get(toUid);
    if (!toSocketId) return;
    io.to(toSocketId).emit('call:answered', { fromUid: socket.uid, accepted });
    if (!accepted) console.log(`📵 ${socket.displayName} rechazó la llamada`);
  });

  // ── Terminar llamada ──────────────────────────────────────────
  socket.on('call:end', ({ toUid }) => {
    const toSocketId = onlineUsers.get(toUid);
    if (toSocketId) io.to(toSocketId).emit('call:ended', { fromUid: socket.uid });
    console.log(`📴 ${socket.displayName} terminó la llamada`);
  });

  // ── WebRTC Offer ──────────────────────────────────────────────
  socket.on('webrtc:offer', ({ toUid, offer }) => {
    const toSocketId = onlineUsers.get(toUid);
    if (toSocketId) io.to(toSocketId).emit('webrtc:offer', { fromUid: socket.uid, offer });
  });

  // ── WebRTC Answer ─────────────────────────────────────────────
  socket.on('webrtc:answer', ({ toUid, answer }) => {
    const toSocketId = onlineUsers.get(toUid);
    if (toSocketId) io.to(toSocketId).emit('webrtc:answer', { fromUid: socket.uid, answer });
  });

  // ── ICE Candidates ────────────────────────────────────────────
  socket.on('webrtc:ice', ({ toUid, candidate }) => {
    const toSocketId = onlineUsers.get(toUid);
    if (toSocketId) io.to(toSocketId).emit('webrtc:ice', { fromUid: socket.uid, candidate });
  });

  // ── Desconexión ───────────────────────────────────────────────
  socket.on('disconnect', async () => {
    if (!socket.uid) return;
    onlineUsers.delete(socket.uid);
    await db.collection('users').doc(socket.uid).update({ online: false, lastSeen: new Date() });
    io.emit('user:status', { uid: socket.uid, online: false });
    console.log(`❌ ${socket.displayName || socket.uid} desconectado`);
  });
}

module.exports = { registerSocketHandlers };