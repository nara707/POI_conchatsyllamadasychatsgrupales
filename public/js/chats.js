// chats.js — UI logic, calls, iOS-safe mobile navigation

const chatListPanel    = document.getElementById('chatListPanel');
const newChatPanel     = document.getElementById('newChatPanel');
const requestsPanel    = document.getElementById('requestsPanel');
const newChatBtn       = document.getElementById('newChatBtn');
const backBtn          = document.getElementById('backBtn');
const backFromRequests = document.getElementById('backFromRequests');
const requestsBtn      = document.getElementById('requestsBtn');
const chatArea         = document.querySelector('.chat-area');
const sidebar          = document.querySelector('.sidebar');

function isMobile() { return window.innerWidth <= 768; }

// ── iOS-safe mobile chat open ─────────────────────────────────
// Instead of transforms (broken on iOS Safari), we use
// absolute positioning + display toggle
function openChatMobile() {
  if (!isMobile()) return;
    sidebar.classList.add('mobile-hidden');
  chatArea.classList.add('mobile-active');
  sidebar.style.display = 'none';
  chatArea.style.cssText = 'width:100vw;height:100vh;display:flex;flex-direction:column;position:relative;z-index:10;';

  if (!document.getElementById('mobileBackBtn')) {
    const btn = document.createElement('i');
    btn.id = 'mobileBackBtn';
    btn.className = 'material-icons';
    btn.textContent = 'arrow_back';
    btn.style.cssText = 'cursor:pointer;color:white;font-size:26px;margin-right:8px;flex-shrink:0;';
    const tray = document.querySelector('.settings-tray .friend-drawer');
    if (tray) {
      tray.insertBefore(btn, tray.firstChild);
      btn.addEventListener('click', closeChatMobile);
    }
  }
}

function closeChatMobile() {
  if (!isMobile()) return;
  sidebar.classList.remove('mobile-hidden');
  chatArea.classList.remove('mobile-active');
  const btn = document.getElementById('mobileBackBtn');
  if (btn) btn.remove();
}

// Reset on window resize
window.addEventListener('resize', () => {
  if (!isMobile()) {
    sidebar.style.display = '';
    chatArea.style.cssText = '';
    const btn = document.getElementById('mobileBackBtn');
    if (btn) btn.remove();
  }
});

window.openChatMobile  = openChatMobile;
window.closeChatMobile = closeChatMobile;

// ── Attach mobile handler to contacts ────────────────────────
function attachMobileHandler(container) {
  if (!container) return;
  new MutationObserver(() => {
    container.querySelectorAll('.friend-drawer--onhover').forEach(el => {
      if (el.dataset.mobileHandler) return;
      el.dataset.mobileHandler = 'true';
      el.addEventListener('click', () => {
        if (isMobile()) openChatMobile();
      });
    });
  }).observe(container, { childList: true, subtree: true });
}

attachMobileHandler(document.getElementById('contactsList'));
attachMobileHandler(document.getElementById('groupsList'));

// ── Panel navigation ──────────────────────────────────────────
newChatBtn?.addEventListener('click', () => {
  chatListPanel?.classList.add('hidden');
  newChatPanel?.classList.add('visible');
  newChatBtn?.classList.add('icon-active');
});

backBtn?.addEventListener('click', () => {
  newChatPanel?.classList.remove('visible');
  chatListPanel?.classList.remove('hidden');
  newChatBtn?.classList.remove('icon-active');
});

requestsBtn?.addEventListener('click', () => {
  chatListPanel?.classList.add('hidden');
  requestsPanel?.classList.add('visible');
});

backFromRequests?.addEventListener('click', () => {
  requestsPanel?.classList.remove('visible');
  chatListPanel?.classList.remove('hidden');
});

// ── Call timer ────────────────────────────────────────────────
let callInterval = null;
let callSeconds  = 0;

function startTimer(displayId) {
  callSeconds = 0;
  callInterval = setInterval(() => {
    callSeconds++;
    const m = String(Math.floor(callSeconds/60)).padStart(2,'0');
    const s = String(callSeconds%60).padStart(2,'0');
    const el = document.getElementById(displayId);
    if (el) el.textContent = m + ':' + s;
  }, 1000);
}

function stopTimer() {
  clearInterval(callInterval);
  callInterval = null;
  callSeconds  = 0;
}

// ── Voice Call ────────────────────────────────────────────────
document.getElementById('callBtn')?.addEventListener('click', () => {
  const modal = document.getElementById('callModal');
  if (!modal) return;
  modal.style.display = 'flex';
  document.getElementById('callStatus').textContent = 'Calling...';
  document.getElementById('callTimer').style.display = 'none';
  setTimeout(() => {
    document.getElementById('callStatus').textContent = 'On call';
    document.getElementById('callTimer').style.display = 'block';
    startTimer('callTimer');
  }, 2000);
});

function closeCall() {
  const modal = document.getElementById('callModal');
  if (modal) modal.style.display = 'none';
  stopTimer();
}

function toggleMute(wrapper) {
  const icon = document.getElementById('muteIcon');
  const btn  = wrapper.querySelector('div');
  if (!icon) return;
  if (icon.textContent === 'mic') {
    icon.textContent = 'mic_off';
    if (btn) btn.style.background = 'rgba(231,76,60,0.5)';
  } else {
    icon.textContent = 'mic';
    if (btn) btn.style.background = 'rgba(255,255,255,0.15)';
  }
}

function toggleSpeaker(wrapper) {
  const icon = document.getElementById('speakerIcon');
  const btn  = wrapper.querySelector('div');
  if (!icon) return;
  if (icon.textContent === 'volume_up') {
    icon.textContent = 'volume_off';
    if (btn) btn.style.background = 'rgba(231,76,60,0.5)';
  } else {
    icon.textContent = 'volume_up';
    if (btn) btn.style.background = 'rgba(255,255,255,0.15)';
  }
}

// ── Video Call ────────────────────────────────────────────────
document.getElementById('videoBtn')?.addEventListener('click', () => {
  const modal = document.getElementById('videoModal');
  if (!modal) return;
  modal.style.display = 'flex';
  modal.style.flexDirection = 'column';
  document.getElementById('videoStatus').textContent = 'Connecting...';
  document.getElementById('videoTimer').style.display = 'none';
  setTimeout(() => {
    document.getElementById('videoStatus').textContent = '';
    document.getElementById('videoTimer').style.display = 'block';
    startTimer('videoTimer');
  }, 2000);
});

function closeVideo() {
  const modal = document.getElementById('videoModal');
  if (modal) modal.style.display = 'none';
  stopTimer();
}

function toggleVideoMute(wrapper) {
  const icon = document.getElementById('videoMicIcon');
  const btn  = wrapper.querySelector('div');
  if (!icon) return;
  if (icon.textContent === 'mic') {
    icon.textContent = 'mic_off';
    if (btn) btn.style.background = 'rgba(231,76,60,0.5)';
  } else {
    icon.textContent = 'mic';
    if (btn) btn.style.background = 'rgba(255,255,255,0.15)';
  }
}

function toggleCamera(wrapper) {
  const icon = document.getElementById('cameraIcon');
  const btn  = wrapper.querySelector('div');
  if (!icon) return;
  if (icon.textContent === 'videocam') {
    icon.textContent = 'videocam_off';
    if (btn) btn.style.background = 'rgba(231,76,60,0.5)';
  } else {
    icon.textContent = 'videocam';
    if (btn) btn.style.background = 'rgba(255,255,255,0.15)';
  }
}