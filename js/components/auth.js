/**
 * Sign in / out.
 * - The password goes to the registration script's `login`, which returns a signed token (8 hours) that also works on
 *   the feedback script. Only that token is kept (in sessionStorage, and only with "Remember me").
 * - The chatbot script still checks the password itself, so the password is also checked there and then kept in
 *   memory only (never stored). After a page refresh the chatbot asks for it again, until the chatbot accepts the token.
 * - Scripts that do not have admin actions yet answer `bad_request` to `login`: the dashboard then shows those
 *   sections read-only, from the public data.
 * - Users (website admin API, users and permissions): `login { username?, password }` answers with `user`
 *   (role, perms, reveal, export, mustChange). No username = the owner. Staff never see the chatbot section, so their
 *   password is not sent to the chatbot script. A user with `mustChange` sees only the "choose a new password" screen.
 *   Tokens last 30 minutes: they are renewed with `refresh` every 20 minutes (the session ends after 8 hours).
 */
import { $ } from '../core/dom.js?v=9';
import { banner } from '../core/ui.js?v=9';
import { state, on, emit, setDirty, resetAdmin } from '../state.js?v=9';
import { apiConfig, call, siteCall, errorText } from '../services/api.js?v=9';
import { loadAll } from '../services/data.js?v=9';
import { loadPublic } from '../services/public.js?v=9';
import { loadAdmin } from '../services/admin.js?v=9';
import { t } from '../i18n.js?v=9';
import { isOwner } from '../services/perms.js?v=9';

const REFRESH_MS = 20 * 60 * 1000;
let refreshTimer = null;
let loginUser = '';

function showApp(visible) {
  $('login').hidden = visible;
  $('app').hidden = !visible;
}

async function loadChatbot({ keepDraft = false } = {}) {
  if (state.auth.chatbot !== 'on') return;
  try {
    await loadAll({ keepDraft });
  } catch (err) {
    if (state.auth.chatbot === 'on') banner('error', errorText(err), { label: t('save.retry'), onClick: () => reload({ keepDraft }) });
  }
}

export async function reload({ keepDraft = false } = {}) {
  banner(null);
  $('reload').disabled = true;
  try {
    await Promise.all([
      loadPublic(),
      state.auth.site === 'on' ? loadAdmin() : null,
      loadChatbot({ keepDraft }),
    ]);
  } finally {
    $('reload').disabled = false;
  }
}

/**
 * Signs in on the website scripts. The chatbot section is NOT opened with the dashboard password or token
 * (user decision 2026-10-21: only someone who knows the chatbot's own password opens it): it shows its unlock box.
 * Only when the website scripts have no admin actions at all (old scripts: `bad_request`) is the password tried on
 * the chatbot, so the dashboard still works in that old read-only mode.
 */
async function checkPassword(password, remember, username) {
  const out = { site: 'off', chatbot: 'locked', error: null, user: null };
  try {
    const r = await siteCall('login', { password, ...(username ? { username } : {}) });
    apiConfig.setToken(r.token, r.expiresAt, remember);
    out.site = 'on';
    out.user = r.user || null;
    return out;
  } catch (err) {
    const code = err?.code;
    if (code === 'unauthorized' || code === 'locked' || code === 'not_configured') { out.site = 'denied'; out.error = err; return out; }
    if (code !== 'bad_request') { out.error = err; return out; } // unreachable: nothing to sign in to
  }
  // Old website scripts without admin actions: the chatbot password is the only way in (read-only website data).
  if (username && username !== 'owner') return { ...out, error: out.error };
  try {
    apiConfig.setPassword(password);
    await call('login');
    out.chatbot = 'on';
  } catch (err) {
    apiConfig.clearPassword();
    out.chatbot = 'denied';
    out.error = err;
  }
  return out;
}

function setAuth(site, chatbot, user = state.auth.user) {
  state.auth = { site, chatbot, user };
  emit('auth', state.auth);
}

/* ---------------- token renewal (30-minute tokens) ---------------- */
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  if (!state.auth.user || state.auth.site !== 'on') return; // old scripts: 8-hour token, no refresh
  refreshTimer = setTimeout(async () => {
    try {
      const r = await siteCall('refresh');
      apiConfig.setToken(r.token, r.expiresAt);
      if (r.user) setAuth(state.auth.site, state.auth.chatbot, r.user);
      scheduleRefresh();
    } catch { /* unauthorized → auth:expired signs out; a network error retries soon */ refreshTimer = setTimeout(scheduleRefresh, 60000); }
  }, Math.max(60000, Math.min(REFRESH_MS, apiConfig.expiresAt - Date.now() - 5 * 60000)));
}

/* ---------------- "choose a new password" ---------------- */
function showMustChange(show) {
  $('pwchange').hidden = !show;
  $('app').hidden = show;
  if (show) { $('pwc-old').value = ''; $('pwc-new').value = ''; $('pwc-new2').value = ''; $('pwc-err').textContent = ''; $('pwc-old').focus(); }
}

export async function changePassword({ forced = false } = {}) {
  const oldPassword = $('pwc-old').value;
  const newPassword = $('pwc-new').value;
  const err = $('pwc-err');
  err.textContent = '';
  if (newPassword.length < 12) { err.textContent = t('pwc.short'); return; }
  if (newPassword !== $('pwc-new2').value) { err.textContent = t('pwc.mismatch'); return; }
  if (newPassword === oldPassword) { err.textContent = t('pwc.same'); return; }
  $('pwc-save').disabled = true;
  try {
    const r = await siteCall('changePassword', { oldPassword, newPassword });
    apiConfig.setToken(r.token, r.expiresAt);
    setAuth(state.auth.site, state.auth.chatbot, r.user || state.auth.user);
    showMustChange(false);
    toastDone();
    if (forced) await reload();
    scheduleRefresh();
  } catch (e) {
    err.textContent = errorText(e);
  } finally {
    $('pwc-save').disabled = false;
  }
}
function toastDone() { import('../core/ui.js?v=9').then(({ toast }) => toast(t('pwc.done'))); }

async function login(password, remember, username) {
  $('login-btn').disabled = true;
  $('login-err').textContent = '';
  try {
    const r = await checkPassword(password, remember, username);
    if (r.site !== 'on' && r.chatbot !== 'on') {
      if (!r.error) r.error = { code: 'network' };
      apiConfig.clearAll();
      $('login-err').textContent = errorText(r.error);
      $('pw').focus();
      return;
    }
    setAuth(r.site === 'on' ? 'on' : r.site === 'denied' ? 'denied' : 'off', r.chatbot === 'on' ? 'on' : 'locked', r.user);
    $('pw').value = '';
    if (r.user?.mustChange) { $('login').hidden = true; showMustChange(true); return; }
    showApp(true);
    scheduleRefresh();
    await reload();
    if (r.site === 'denied') banner('error', t('auth.siteDenied'));
  } finally {
    $('login-btn').disabled = false;
  }
}

/** Unlocks the chatbot section with the password (after a refresh, or if it was refused at sign-in). */
async function unlockChatbot() {
  const pw = $('bot-pw').value;
  if (!pw) return;
  $('bot-unlock').disabled = true;
  $('bot-lock-err').textContent = '';
  apiConfig.setPassword(pw);
  try {
    await call('login');
    $('bot-pw').value = '';
    setAuth(state.auth.site, 'on');
    await loadChatbot();
  } catch (err) {
    apiConfig.clearPassword();
    $('bot-lock-err').textContent = errorText(err);
  } finally {
    $('bot-unlock').disabled = false;
  }
}


export function logout(message = '') {
  clearTimeout(refreshTimer);
  $('pwchange').hidden = true;
  apiConfig.clearAll();
  setDirty(false);
  resetAdmin();
  state.chatbotLoaded = false;
  setAuth('off', 'locked', null);
  showApp(false);
  $('pw').value = '';
  $('login-err').textContent = message;
  $('pw').focus();
}

export function initAuth() {
  $('login-btn').addEventListener('click', () => {
    const password = $('pw').value;
    loginUser = $('user').value.trim().toLowerCase();
    if (password) login(password, $('remember').checked, loginUser);
  });
  $('user').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('pw').focus(); } });
  $('pwc-save').addEventListener('click', () => changePassword({ forced: $('app').hidden }));
  $('pwc-cancel').addEventListener('click', () => { if (state.auth.user?.mustChange) logout(); else showMustChange(false); });
  $('pwc-new2').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('pwc-save').click(); } });
  $('change-pw').addEventListener('click', () => showMustChange(true));
  on('auth:mustChange', () => { if (state.auth.user) { state.auth.user.mustChange = true; showMustChange(true); } });
  $('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('login-btn').click(); } });
  $('bot-unlock').addEventListener('click', unlockChatbot);
  $('bot-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); unlockChatbot(); } });
  $('logout').addEventListener('click', () => {
    if (state.dirty && !confirm(t('auth.confirmLogout'))) return;
    logout();
  });
  $('reload').addEventListener('click', () => {
    if (state.dirty && !confirm(t('auth.confirmReload'))) return;
    reload();
  });

  // A token or password stopped working.
  on('auth:expired', ({ source, err }) => {
    if ($('app').hidden) return;
    if (source === 'site' || state.auth.site !== 'on') { logout(errorText(err)); return; }
    // The token still works for the website: only the chatbot needs the password again.
    apiConfig.clearPassword();
    setAuth(state.auth.site, 'locked');
  });

  // Page refreshed: a remembered token opens the dashboard straight away (the chatbot asks for the password).
  if (apiConfig.restoreToken()) {
    setAuth('on', 'locked', null);
    showApp(true);
    // Who is signed in (scripts with users answer `me`; older ones answer bad_request = the owner).
    siteCall('me').then((r) => { setAuth(state.auth.site, state.auth.chatbot, r.user || null); if (r.user?.mustChange) showMustChange(true); else scheduleRefresh(); },
      () => {}).finally(() => { reload(); });
  } else {
    apiConfig.clearAll();
    $('pw').focus();
  }
}
