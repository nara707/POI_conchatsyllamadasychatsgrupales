// profile.js — Perfil con datos reales de Firebase
import { auth, db, storage } from './firebase-client.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { ref, uploadBytes, getDownloadURL }
  from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';
import { doc, getDoc, updateDoc, collection,
         query, where, getDocs, setDoc, deleteDoc }
  from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

// ── Helper: avatar con iniciales ─────────────────────────────
function makeAvatarElement(user, size=140) {
  const container = document.getElementById('profileRing');
  if (!container) return;

  if (user?.photoURL) {
    const img = document.getElementById('profileImg');
    if (img) img.src = user.photoURL;
    return;
  }

  // Sin foto: mostrar iniciales dentro del aro
  const name = user?.fullname || user?.displayName || user?.username || '?';
  const initials = name.split(' ').map(w=>w[0]).join('').substring(0,2).toUpperCase();
  const existing = document.getElementById('profileImg');
  if (existing) {
    existing.style.display = 'none';
  }

  // Crear div de iniciales si no existe
  if (!document.getElementById('profileInitials')) {
    const div = document.createElement('div');
    div.id = 'profileInitials';
    div.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;background:#da3742;color:#fff;display:flex;align-items:center;justify-content:center;font-size:52px;font-weight:700;`;
    div.textContent = initials;
    container.appendChild(div);
  }
}

// ── Auth ──────────────────────────────────────────────────────
onAuthStateChanged(auth, async (user) => {
  if (!user) { window.location.href = '/html/login.html'; return; }

  const snap = await getDoc(doc(db, 'users', user.uid));
  if (!snap.exists()) return;
  const data = snap.data();

  document.getElementById('profileName').textContent      = data.fullname     || data.displayName || 'Usuario';
  document.getElementById('profileUsername').textContent  = '@' + (data.username || 'usuario');
  document.getElementById('profileEmail').textContent     = data.email        || user.email;
  document.getElementById('profileCountry').textContent   = data.country      || '—';
  document.getElementById('profileBirthdate').textContent = data.birthdate    || '—';
  document.getElementById('profileFavorite').textContent  = data.favoriteTeam || '—';
  document.getElementById('pointsCount').textContent      = data.points       || 0;

  makeAvatarElement(data);

  if (data.selectedRing) {
    document.getElementById('profileRing').className = 'profile-ring ' + data.selectedRing;
  }

  window.currentUid    = user.uid;
  window.currentPoints = data.points || 0;

  document.getElementById('editFullname').value = data.fullname     || '';
  document.getElementById('editCountry').value  = data.country      || '';
  document.getElementById('editFavorite').value = data.favoriteTeam || '';

  loadFollowers(user.uid);
  loadFollowing(user.uid);
  loadMessageCount(user.uid);
  loadTasks();
});

// ── Seguidores ────────────────────────────────────────────────
async function loadFollowers(uid) {
  const snap = await getDocs(query(collection(db, 'follows'), where('toUid', '==', uid)));
  document.getElementById('followersCount').textContent = snap.size;
  const list = document.getElementById('followersList');
  list.innerHTML = '';
  for (const d of snap.docs) {
    const uSnap = await getDoc(doc(db, 'users', d.data().fromUid));
    if (!uSnap.exists()) continue;
    const u = uSnap.data();
    const badge = document.createElement('a');
    badge.href = `/html/usuario.html?uid=${u.uid}`;
    badge.className = 'badge bg-secondary p-2 text-decoration-none';
    badge.textContent = u.username || u.displayName || 'Usuario';
    list.appendChild(badge);
  }
  updateProgressBar('progressFollowers', snap.size, 500);
}

async function loadFollowing(uid) {
  const snap = await getDocs(query(collection(db, 'follows'), where('fromUid', '==', uid)));
  document.getElementById('followingCount').textContent = snap.size;
  updateProgressBar('progressFollowing', snap.size, 200);
}

async function loadMessageCount(uid) {
  const snap = await getDocs(query(collection(db, 'messages'), where('from', '==', uid)));
  const count = snap.size;
  updateProgressBar('progressMessages', count, 100);
  const card = document.getElementById('progressMessages')?.closest('.progress-card');
  if (card) {
    card.querySelector('.progress-bg-text').textContent = count + '/100';
    card.querySelector('.progress-count').textContent   = count + '/100';
  }
}

function updateProgressBar(id, value, max) {
  const percent = Math.min(Math.round((value / max) * 100), 100);
  const bar  = document.getElementById(id);
  const ball = bar?.parentElement?.querySelector('.ball-icon');
  if (bar)  bar.style.width = percent + '%';
  if (ball) setTimeout(() => { ball.style.left = `calc(${percent}% - 14px)`; }, 300);
}

// ── Guardar cambios ───────────────────────────────────────────
document.getElementById('saveProfileBtn')?.addEventListener('click', async () => {
  const uid = window.currentUid;
  if (!uid) return;
  const fullname     = document.getElementById('editFullname').value.trim();
  const country      = document.getElementById('editCountry').value.trim();
  const favoriteTeam = document.getElementById('editFavorite').value.trim();
  await updateDoc(doc(db, 'users', uid), { fullname, country, favoriteTeam });
  document.getElementById('profileName').textContent     = fullname;
  document.getElementById('profileCountry').textContent  = country;
  document.getElementById('profileFavorite').textContent = favoriteTeam;
  bootstrap.Modal.getInstance(document.getElementById('editProfileModal'))?.hide();
  alert('✅ Perfil actualizado');
});

// ── Subir foto ────────────────────────────────────────────────
document.getElementById('photoInput')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !window.currentUid) return;
  const uid = window.currentUid;
  try {
    const storageRef = ref(storage, `profilePhotos/${uid}`);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    await updateDoc(doc(db, 'users', uid), { photoURL: url });

    // Mostrar foto y ocultar iniciales
    const img = document.getElementById('profileImg');
    if (img) { img.src = url; img.style.display = ''; }
    const initials = document.getElementById('profileInitials');
    if (initials) initials.remove();

    alert('✅ Foto actualizada');
  } catch (err) {
    alert('Error: ' + err.message);
  }
});

// ── Aros ─────────────────────────────────────────────────────
const profileRing = document.getElementById('profileRing');
document.querySelectorAll('.ring-option').forEach(option => {
  option.addEventListener('click', async () => {
    if (option.classList.contains('locked')) return;
    const selectedRing = option.getAttribute('data-ring');
    profileRing.className = 'profile-ring ' + selectedRing;
    if (window.currentUid) await updateDoc(doc(db, 'users', window.currentUid), { selectedRing });
  });
});

// ── Tareas ────────────────────────────────────────────────────
const taskList      = document.getElementById('taskList');
const newTaskInput  = document.getElementById('newTaskInput');
const addTaskBtn    = document.getElementById('addTaskBtn');
const pointsDisplay = document.getElementById('pointsCount');

async function loadTasks() {
  const uid = window.currentUid;
  if (!uid || !taskList) return;
  const snap = await getDocs(collection(db, 'users', uid, 'tasks'));
  taskList.innerHTML = '';
  snap.docs.forEach(d => {
    const task = d.data();
    const li = document.createElement('li');
    li.className = 'list-group-item d-flex justify-content-between align-items-center';
    li.innerHTML = `
      <div>
        <input type="checkbox" class="form-check-input me-2"
               ${task.completed ? 'checked' : ''}
               onchange="toggleTask('${d.id}', ${task.completed})">
        <span style="${task.completed ? 'text-decoration:line-through;opacity:0.6;' : ''}">${task.text}</span>
      </div>
      <button class="btn btn-sm btn-outline-danger" onclick="deleteTask('${d.id}', ${task.completed})">
        <i class="fas fa-trash"></i>
      </button>`;
    taskList.appendChild(li);
  });
}

addTaskBtn?.addEventListener('click', async () => {
  const text = newTaskInput.value.trim();
  if (!text || !window.currentUid) return;
  await setDoc(doc(collection(db, 'users', window.currentUid, 'tasks')), {
    text, completed: false, createdAt: new Date()
  });
  newTaskInput.value = '';
  loadTasks();
});

newTaskInput?.addEventListener('keypress', e => { if (e.key === 'Enter') addTaskBtn.click(); });

window.toggleTask = async (taskId, wasCompleted) => {
  const uid = window.currentUid;
  if (!uid) return;
  await updateDoc(doc(db, 'users', uid, 'tasks', taskId), { completed: !wasCompleted });
  const delta = !wasCompleted ? 10 : -10;
  const newPoints = (window.currentPoints || 0) + delta;
  window.currentPoints = newPoints;
  await updateDoc(doc(db, 'users', uid), { points: newPoints });
  if (pointsDisplay) pointsDisplay.textContent = newPoints;
  loadTasks();
};

window.deleteTask = async (taskId, wasCompleted) => {
  const uid = window.currentUid;
  if (!uid) return;
  if (wasCompleted) {
    const newPoints = (window.currentPoints || 0) - 10;
    window.currentPoints = newPoints;
    await updateDoc(doc(db, 'users', uid), { points: newPoints });
    if (pointsDisplay) pointsDisplay.textContent = newPoints;
  }
  await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  loadTasks();
};

// ── Tienda ────────────────────────────────────────────────────
window.openShop = () => {
  document.getElementById('shopOverlay').style.display = 'flex';
  document.getElementById('shopPoints').textContent = window.currentPoints || 0;
};
window.closeShop = () => { document.getElementById('shopOverlay').style.display = 'none'; };

document.querySelectorAll('.buy-btn').forEach(btn => {
  btn.addEventListener('click', async function() {
    const price = parseInt(this.closest('.shop-item').dataset.price);
    const uid   = window.currentUid;
    if (!uid) return;
    if ((window.currentPoints || 0) >= price) {
      const newPoints = window.currentPoints - price;
      window.currentPoints = newPoints;
      await updateDoc(doc(db, 'users', uid), { points: newPoints });
      document.getElementById('pointsCount').textContent = newPoints;
      document.getElementById('shopPoints').textContent  = newPoints;
      alert('Compra exitosa 🎉');
    } else {
      alert('No tienes suficientes puntos 😢');
    }
  });
});