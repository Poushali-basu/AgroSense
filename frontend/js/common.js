/* common.js – shared helpers: API, sidebar, toasts, auth guard */

/* ── Quick selector ─────────────────────────── */
function $(id) { return document.getElementById(id); }

/* ── Escape HTML to prevent XSS ────────────── */
function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

/* ── Capitalise first letter ────────────────── */
function cap(str) {
  return String(str ?? '').replace(/\b\w/g, (c) => c.toUpperCase());
}

/* ── API fetch wrapper ──────────────────────── */
async function api(path, options = {}) {
  // A photo arrives as FormData: send it untouched and let the browser set the header.
  const isForm = options.body instanceof FormData;
  const headers = { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...options.headers };

  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    ...options,
    headers,
    body: options.body ? (isForm ? options.body : JSON.stringify(options.body)) : undefined,
  }).catch(() => { throw new Error('Cannot reach the server. Is app.py running?'); });

  let data = {};
  try { data = await res.json(); } catch (_) {}
  if (!res.ok) throw new Error(data.error || `Server error (${res.status}).`);
  return data;
}

/* ── Navigation definition ──────────────────── */
const NAV_ITEMS = [
  { path: '/pages/dashboard.html',   label: 'Dashboard',   icon: '🏠', key: 'dashboard'   },
  { path: '/pages/upload.html',      label: 'Upload Photo', icon: '📷', key: 'upload'      },
  { path: '/pages/performance.html', label: 'Performance',  icon: '📈', key: 'performance' },
  { path: '/pages/charts.html',      label: 'Charts',       icon: '📊', key: 'charts'      },
];

/* ── Build sidebar ──────────────────────────── */
function buildSidebar(activeKey, user) {
  /* Navigation links */
  const nav = $('nav') || document.querySelector('.nav');
  if (nav) {
    nav.innerHTML = NAV_ITEMS.map(item => `
      <a href="${item.path}" class="${item.key === activeKey ? 'active' : ''}"
         aria-current="${item.key === activeKey ? 'page' : 'false'}">
        <span class="nav-icon" aria-hidden="true">${item.icon}</span>
        <span>${item.label}</span>
      </a>`).join('');
  }

  /* User pill */
  const nameEl   = $('sidebarUsername');
  const avatarEl = $('userAvatar');
  if (nameEl && user)   nameEl.textContent   = cap(user.username);
  if (avatarEl && user) avatarEl.textContent = cap(user.username)[0] ?? '?';

  /* Logout */
  $('logoutBtn')?.addEventListener('click', async () => {
    try { await api('/logout', { method: 'POST' }); } catch (_) {}
    window.location.href = '/pages/login.html';
  });
}





/* ── Page startup (auth guard + sidebar) ────── */
async function startPage(activeKey) {
  let user;
  try {
    user = await api('/me');
  } catch (_) {
    window.location.href = '/pages/login.html';
    return null;
  }

  buildSidebar(activeKey, user);
  return user;
}
