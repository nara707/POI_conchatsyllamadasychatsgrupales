// ─────────────────────────────────────────────────────────────────
//  socket-client.js — Socket.IO + WebRTC
// ─────────────────────────────────────────────────────────────────
const socket = io(window.location.origin, {
  transports: ['websocket', 'polling'],
  upgrade: true
});

let currentUser    = null;
let currentChatUid = null;
let currentGroupId = null;
let encryptionOn   = false;

// ── WebRTC ────────────────────────────────────────────────────
const STUN_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]
};

let peerConnection  = null;
let localStream     = null;
let currentCallType = null;
let remoteUid       = null;
let callInterval    = null;
let callSeconds     = 0;
let isInitiator     = false; // true = quien inicia la llamada

// ── Inicializar socket ────────────────────────────────────────
function initSocket(user) {
  currentUser = user;
  socket.emit('user:identify', {
    uid:         user.uid,
    displayName: user.displayName,
    photoURL:    user.photoURL || '',
  });
  console.log('🔌 Socket conectado e identificado como', user.displayName);
}

// ── Mensajes ──────────────────────────────────────────────────
function sendPrivateMessage(text) {
  if (!currentChatUid || !text.trim()) return;
  socket.emit('msg:private', {
    toUid:     currentChatUid,
    text:      encryptionOn ? encryptText(text) : text,
    encrypted: encryptionOn,
  });
}

function sendGroupMessage(text) {
  if (!currentGroupId || !text.trim()) return;
  socket.emit('msg:group', {
    groupId:   currentGroupId,
    text:      encryptionOn ? encryptText(text) : text,
    encrypted: encryptionOn,
  });
}

function openPrivateChat(uid, name, photo) {
  currentChatUid = uid;
  currentGroupId = null;
  window.activeGroup = null;
  updateChatHeader(name, photo, false);
  clearMessages();
  socket.emit('history:private', { withUid: uid });
}

function openGroupChat(groupId, name) {
  currentGroupId = groupId;
  currentChatUid = null;
  updateChatHeader(name, null, true);
  clearMessages();
  socket.emit('group:join', { groupId });
  socket.emit('history:group', { groupId });
}

// ── Recibir mensajes ──────────────────────────────────────────
socket.on('msg:receive', (msg) => {
  if (msg.from === currentChatUid) {
    renderMessage(msg.text, 'left', msg.encrypted, msg.timestamp);
  } else {
    showNotification(msg.from, msg.text);
  }
});

socket.on('msg:sent', (msg) => {
  renderMessage(msg.text, 'right', msg.encrypted, msg.timestamp);
  const input = document.querySelector('.chat-box-tray input');
  if (input) input.value = '';
});

socket.on('msg:groupReceive', (msg) => {
  if (msg.groupId === currentGroupId) {
    const isOwn = msg.from === currentUser?.uid;
    renderMessage(
      `${isOwn ? '' : `<strong style="font-size:11px;color:#da3742;">${msg.fromName}</strong><br>`}${msg.text}`,
      isOwn ? 'right' : 'left',
      msg.encrypted,
      msg.timestamp
    );
  } else {
    showNotification(msg.fromName, msg.text);
  }
});

socket.on('history:privateLoaded', ({ messages }) => {
  messages.forEach(msg => {
    const side = msg.from === currentUser.uid ? 'right' : 'left';
    renderMessage(msg.text, side, msg.encrypted, msg.timestamp);
  });
  scrollToBottom();
});

socket.on('history:groupLoaded', ({ messages }) => {
  messages.forEach(msg => {
    const isOwn = msg.from === currentUser.uid;
    renderMessage(
      `${isOwn ? '' : `<strong style="font-size:11px;color:#da3742;">${msg.fromName}</strong><br>`}${msg.text}`,
      isOwn ? 'right' : 'left',
      msg.encrypted,
      msg.timestamp
    );
  });
  scrollToBottom();
});

socket.on('user:status', ({ uid, online }) => {
  const indicator = document.querySelector(`[data-uid="${uid}"] .status-dot`);
  if (indicator) {
    indicator.classList.toggle('online', online);
    indicator.classList.toggle('offline', !online);
  }
  if (uid === currentChatUid) {
    const dot = document.getElementById('chatStatusDot');
    if (dot) {
      dot.classList.toggle('online', online);
      dot.classList.toggle('offline', !online);
    }
  }
});

// ══════════════════════════════════════════════════════════════
//  WEBRTC — LLAMADAS Y VIDEOLLAMADAS
// ══════════════════════════════════════════════════════════════

async function startCall(type) {
  if (!currentChatUid) return;
  currentCallType = type;
  remoteUid       = currentChatUid;
  isInitiator     = true;

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === 'video'
    });

    if (type === 'video') {
      showVideoModal();
      const localVideo = document.getElementById('localVideo');
      if (localVideo) localVideo.srcObject = localStream;
    } else {
      showCallModal('Llamando...');
    }

    socket.emit('call:initiate', {
      toUid:       currentChatUid,
      type,
      callerName:  currentUser.displayName,
      callerPhoto: currentUser.photoURL || '',
    });

  } catch (err) {
    alert('No se pudo acceder a la cámara/micrófono: ' + err.message);
    cleanupCall();
  }
}

// ── Llamada entrante ──────────────────────────────────────────
socket.on('call:incoming', ({ fromUid, callerName, callerPhoto, type }) => {
  remoteUid       = fromUid;
  currentCallType = type;
  isInitiator     = false;
  showIncomingCallUI(callerName, callerPhoto, type, fromUid);
});

// ── Respuesta del receptor — el INICIADOR recibe esto ─────────
socket.on('call:answered', async ({ fromUid, accepted }) => {
  if (!accepted) {
    cleanupCall();
    hideCallModals();
    return;
  }

  // Iniciador crea peer connection y manda offer
  await createPeerConnection(remoteUid);
  const offer = await peerConnection.createOffer();
  await peerConnection.setLocalDescription(offer);
  socket.emit('webrtc:offer', { toUid: remoteUid, offer });
});

// ── Llamada terminada por el otro ─────────────────────────────
socket.on('call:ended', () => {
  cleanupCall();
  hideCallModals();
});

socket.on('call:unavailable', () => {
  cleanupCall();
  hideCallModals();
  alert('El usuario no está disponible');
});

// ── WebRTC: recibir offer (RECEPTOR) ─────────────────────────
socket.on('webrtc:offer', async ({ fromUid, offer }) => {
  // El receptor crea su peer connection al recibir el offer
  await createPeerConnection(fromUid);
  await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  socket.emit('webrtc:answer', { toUid: fromUid, answer });
});

// ── WebRTC: recibir answer (INICIADOR) ───────────────────────
socket.on('webrtc:answer', async ({ answer }) => {
  if (peerConnection) {
    await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  }
});

// ── ICE candidates ────────────────────────────────────────────
socket.on('webrtc:ice', async ({ candidate }) => {
  if (peerConnection && candidate) {
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) { console.error('ICE error:', e); }
  }
});

// ── Crear peer connection ─────────────────────────────────────
async function createPeerConnection(targetUid) {
  peerConnection = new RTCPeerConnection(STUN_SERVERS);

  // Agregar tracks locales
  if (localStream) {
    localStream.getTracks().forEach(track => {
      peerConnection.addTrack(track, localStream);
    });
  }

  // Recibir stream remoto
  peerConnection.ontrack = (event) => {
    const remoteStream = event.streams[0];
    if (currentCallType === 'video') {
      const remoteVideo = document.getElementById('remoteVideo');
      if (remoteVideo) {
        remoteVideo.srcObject = remoteStream;
        remoteVideo.play().catch(e => console.error('Error play remoto:', e));
      }
    } else {
      let audio = document.getElementById('remoteAudio');
      if (!audio) {
        audio = document.createElement('audio');
        audio.id = 'remoteAudio';
        audio.autoplay = true;
        document.body.appendChild(audio);
      }
      audio.srcObject = remoteStream;
    }
  };

  // Enviar ICE candidates
  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('webrtc:ice', { toUid: targetUid, candidate: event.candidate });
    }
  };

  // Cuando la conexión se establece → arrancar timer en AMBOS lados
  peerConnection.onconnectionstatechange = () => {
    console.log('WebRTC:', peerConnection.connectionState);
    if (peerConnection.connectionState === 'connected') {
      if (currentCallType === 'video') {
        const statusEl = document.getElementById('videoStatus');
        if (statusEl) statusEl.textContent = '';
        startCallTimer('videoTimer');
      } else {
        const statusEl = document.getElementById('callStatus');
        if (statusEl) statusEl.textContent = 'En llamada';
        startCallTimer('callTimer');
      }
    }
  };
}

// ── Timer ─────────────────────────────────────────────────────
function startCallTimer(displayId) {
  clearInterval(callInterval);
  callSeconds = 0;
  const el = document.getElementById(displayId);
  if (el) el.style.display = 'block';
  callInterval = setInterval(() => {
    callSeconds++;
    const m = String(Math.floor(callSeconds/60)).padStart(2,'0');
    const s = String(callSeconds%60).padStart(2,'0');
    const el = document.getElementById(displayId);
    if (el) el.textContent = m + ':' + s;
  }, 1000);
}

// ── Limpiar llamada ───────────────────────────────────────────
function cleanupCall() {
  clearInterval(callInterval);
  callInterval = null;
  callSeconds  = 0;

  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }

  const lv = document.getElementById('localVideo');
  if (lv) lv.srcObject = null;
  const rv = document.getElementById('remoteVideo');
  if (rv) rv.srcObject = null;
  const ra = document.getElementById('remoteAudio');
  if (ra) { ra.srcObject = null; ra.remove(); }

  currentCallType = null;
  remoteUid = null;
  isInitiator = false;
}

function hideCallModals() {
  document.getElementById('callModal').style.display  = 'none';
  document.getElementById('videoModal').style.display = 'none';
  const im = document.getElementById('incomingCallModal');
  if (im) im.style.display = 'none';
}

// ── Mostrar modal de voz ──────────────────────────────────────
function showCallModal(status) {
  const modal = document.getElementById('callModal');
  modal.style.display = 'flex';
  const st = document.getElementById('callStatus');
  if (st) st.textContent = status;
  const timer = document.getElementById('callTimer');
  if (timer) timer.style.display = 'none';
}

// ── Mostrar modal de video ────────────────────────────────────
function showVideoModal() {
  const modal = document.getElementById('videoModal');
  modal.style.display = 'flex';
  modal.style.flexDirection = 'column';
  const st = document.getElementById('videoStatus');
  if (st) st.textContent = 'Conectando...';
  const timer = document.getElementById('videoTimer');
  if (timer) timer.style.display = 'none';
  const lv = document.getElementById('localVideo');
  if (lv && localStream) lv.srcObject = localStream;
}

// ── Modal de llamada entrante ─────────────────────────────────
function showIncomingCallUI(callerName, callerPhoto, type, fromUid) {
  const modal = document.getElementById('incomingCallModal');
  if (!modal) return;

  document.getElementById('incomingCallerName').textContent = callerName;
  document.getElementById('incomingCallType').textContent   = type === 'video' ? '📹 Videollamada entrante' : '📞 Llamada entrante';

  const avatarEl = document.getElementById('incomingCallerAvatar');
  avatarEl.innerHTML = callerPhoto
    ? `<img src="${callerPhoto}" style="width:80px;height:80px;border-radius:50%;object-fit:cover;">`
    : `<div style="width:80px;height:80px;border-radius:50%;background:#da3742;color:#fff;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:700;">${callerName[0]?.toUpperCase()}</div>`;

  modal.style.display = 'flex';

  // Aceptar
  document.getElementById('acceptCallBtn').onclick = async () => {
    modal.style.display = 'none';
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video'
      });

      if (type === 'video') {
        showVideoModal();
      } else {
        showCallModal('Conectando...');
      }

      // Avisar al iniciador que aceptamos
      socket.emit('call:answer', { toUid: fromUid, accepted: true });

    } catch (err) {
      alert('No se pudo acceder a la cámara/micrófono: ' + err.message);
      socket.emit('call:answer', { toUid: fromUid, accepted: false });
      cleanupCall();
    }
  };

  // Rechazar
  document.getElementById('rejectCallBtn').onclick = () => {
    modal.style.display = 'none';
    socket.emit('call:answer', { toUid: fromUid, accepted: false });
    cleanupCall();
  };
}

// ── Botones globales ──────────────────────────────────────────
window.closeCall = () => {
  socket.emit('call:end', { toUid: remoteUid });
  cleanupCall();
  document.getElementById('callModal').style.display = 'none';
};

window.closeVideo = () => {
  socket.emit('call:end', { toUid: remoteUid });
  cleanupCall();
  document.getElementById('videoModal').style.display = 'none';
};

window.toggleMute = (wrapper) => {
  if (!localStream) return;
  const track = localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  const icon = document.getElementById('muteIcon');
  if (icon) icon.textContent = track.enabled ? 'mic' : 'mic_off';
  const btn = wrapper.querySelector('div');
  if (btn) btn.style.background = track.enabled ? 'rgba(255,255,255,0.15)' : 'rgba(231,76,60,0.5)';
};

window.toggleVideoMute = (wrapper) => {
  if (!localStream) return;
  const track = localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  const icon = document.getElementById('videoMicIcon');
  if (icon) icon.textContent = track.enabled ? 'mic' : 'mic_off';
  const btn = wrapper.querySelector('div');
  if (btn) btn.style.background = track.enabled ? 'rgba(255,255,255,0.15)' : 'rgba(231,76,60,0.5)';
};

window.toggleCamera = (wrapper) => {
  if (!localStream) return;
  const track = localStream.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  const icon = document.getElementById('cameraIcon');
  if (icon) icon.textContent = track.enabled ? 'videocam' : 'videocam_off';
  const btn = wrapper.querySelector('div');
  if (btn) btn.style.background = track.enabled ? 'rgba(255,255,255,0.15)' : 'rgba(231,76,60,0.5)';
};

window.toggleSpeaker = (wrapper) => {
  const audio = document.getElementById('remoteAudio');
  if (!audio) return;
  audio.muted = !audio.muted;
  const icon = document.getElementById('speakerIcon');
  if (icon) icon.textContent = audio.muted ? 'volume_off' : 'volume_up';
  const btn = wrapper.querySelector('div');
  if (btn) btn.style.background = audio.muted ? 'rgba(231,76,60,0.5)' : 'rgba(255,255,255,0.15)';
};

// ── DOMContentLoaded ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Botones de llamada
  document.getElementById('callBtn')?.addEventListener('click', () => startCall('audio'));
  document.getElementById('videoBtn')?.addEventListener('click', () => startCall('video'));

  // Enviar mensajes
  const input   = document.querySelector('.chat-box-tray input');
  const sendBtn = document.getElementById('sendBtn');
  if (input && sendBtn) {
    sendBtn.addEventListener('click', () => {
      const text = input.value.trim();
      if (!text) return;
      if (currentGroupId) sendGroupMessage(text);
      else sendPrivateMessage(text);
    });
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') sendBtn.click();
    });
  }

  // Toggle encriptación
  document.getElementById('encryptBadge')?.addEventListener('click', () => {
    encryptionOn = !encryptionOn;
    const badge = document.getElementById('encryptBadge');
    if (badge) {
      badge.textContent = encryptionOn ? '🔒 ON' : '🔒 OFF';
      badge.className   = encryptionOn ? 'on' : 'off';
    }
  });

  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
});

// ── UI helpers ────────────────────────────────────────────────
function renderMessage(text, side, encrypted, timestamp) {
  const container = document.querySelector('.messages-scroll');
  if (!container) return;
  const time = timestamp
    ? new Date(timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
    : '';
  const displayText = encrypted ? `🔒 ${decryptText(text)}` : text;
  const wrapper = document.createElement('div');
  wrapper.className = `bubble-${side}`;
  wrapper.innerHTML = `
    <div class="chat-bubble chat-bubble--${side}">
      ${displayText}
      <span style="font-size:10px;opacity:0.6;display:block;margin-top:3px;text-align:right;">${time}</span>
    </div>`;
  container.appendChild(wrapper);
  scrollToBottom();
}

function clearMessages() {
  const c = document.querySelector('.messages-scroll');
  if (c) c.innerHTML = '';
}

function scrollToBottom() {
  const c = document.querySelector('.messages-scroll');
  if (c) c.scrollTop = c.scrollHeight;
}

function updateChatHeader(name, photo, isGroup) {
  const nameEl = document.getElementById('chatName');
  if (nameEl) nameEl.textContent = name;
}

function showNotification(fromName, text) {
  document.title = `💬 ${fromName}: ${text.substring(0, 30)}...`;
  setTimeout(() => { document.title = 'Mundial 2026 Chat'; }, 4000);
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(`💬 ${fromName}`, { body: text });
  }
}

// ── Encriptación XOR ──────────────────────────────────────────
const ENCRYPT_KEY = 'MUNDIAL2026';

function encryptText(text) {
  let r = '';
  for (let i = 0; i < text.length; i++)
    r += String.fromCharCode(text.charCodeAt(i) ^ ENCRYPT_KEY.charCodeAt(i % ENCRYPT_KEY.length));
  return btoa(unescape(encodeURIComponent(r)));
}

function decryptText(encoded) {
  try {
    const text = decodeURIComponent(escape(atob(encoded)));
    let r = '';
    for (let i = 0; i < text.length; i++)
      r += String.fromCharCode(text.charCodeAt(i) ^ ENCRYPT_KEY.charCodeAt(i % ENCRYPT_KEY.length));
    return r;
  } catch { return encoded; }
}