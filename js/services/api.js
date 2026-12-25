/**
 * Requests to the PLV Apps Scripts.
 *   call(op)       chatbot script — the chatbot admin API contract. Sends the password (kept in memory only) and the token.
 *   siteCall(op)   registration + content script — the website admin API contract. Sends the token.
 *   fbCall(op)     feedback script — same contract and token.
 *   getJson(url)   public reads (no password, no token).
 *
 * Every POST is text/plain: a "simple" request, so the browser sends no CORS preflight (Apps Script cannot answer one).
 * The reply is always JSON: { ok:true, ... } or { ok:false, code, ... }.
 * The password is NEVER stored; only the signed token is (and only when "Remember me" is ticked, for the open tab).
 */
import { CONFIG } from '../config.js?v=9';
import { session } from '../core/storage.js?v=9';
import { emit } from '../state.js?v=9';
import { t } from '../i18n.js?v=9';

export class ApiError extends Error {
  constructor(code, extra = {}) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.detail = extra.detail;
    this.row = extra.row;
    this.reason = extra.reason;
  }
  /** The message to show the admin, in the dashboard language. */
  get text() {
    const key = `err.${this.code}`;
    const text = t(key);
    let msg = text === key ? t('err.network') : text;
    if (this.row != null || this.reason) msg += ` ${t('err.rowReason', { row: this.row ?? '?', reason: t(`reason.${this.reason}`) })}`;
    else if (this.detail) msg += `: ${this.detail}`;
    return msg;
  }
}
export const errorText = (err) => (err instanceof ApiError ? err.text : t('err.network'));

/* ---------------- credentials ---------------- */
let password = '';
let token = '';
let expiresAt = 0;
let remembered = false;

export const apiConfig = {
  setPassword(value) { password = String(value || ''); },
  clearPassword() { password = ''; },
  get hasPassword() { return !!password; },
  setToken(value, expires, remember = remembered) {
    token = String(value || '');
    expiresAt = Number(expires) || 0;
    remembered = !!remember;
    if (remember && token) session.set(CONFIG.STORAGE.token, JSON.stringify({ token, expiresAt }));
    else session.remove(CONFIG.STORAGE.token);
  },
  /** A token remembered for this tab, if it has not expired. */
  restoreToken() {
    try {
      const saved = JSON.parse(session.get(CONFIG.STORAGE.token) || 'null');
      if (saved && saved.token && Number(saved.expiresAt) > Date.now() + 60000) {
        token = saved.token;
        expiresAt = Number(saved.expiresAt);
        remembered = true;
        return true;
      }
    } catch { /* ignore */ }
    session.remove(CONFIG.STORAGE.token);
    return false;
  },
  get hasToken() { return !!token && expiresAt > Date.now(); },
  get expiresAt() { return expiresAt; },
  clearAll() {
    password = '';
    token = '';
    expiresAt = 0;
    session.remove(CONFIG.STORAGE.token);
    session.remove(CONFIG.STORAGE.legacyPassword); // older versions kept the password: never again
  },
};

/** Reads a JSON reply; anything else (an HTML error page, a cut connection) is a network error. */
async function send(base, query, init) {
  if (!CONFIG.API_PATTERN.test(base)) throw new ApiError('not_set');
  const url = query ? `${base}?${query}` : base;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(url, { ...init, signal: controller.signal, redirect: 'follow', credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new ApiError('network');
  } finally {
    clearTimeout(timer);
  }
  try { return JSON.parse(await response.text()); } catch { throw new ApiError('network'); }
}

async function post(url, body, source) {
  const json = await send(url, '', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  if (json && json.ok === true) return json;
  const err = new ApiError(json?.code || 'network', { detail: json?.detail, row: json?.row, reason: json?.reason });
  if (err.code === 'unauthorized' && !['login', 'exportRegistrations', 'changePassword'].includes(body.op)) emit('auth:expired', { source, err });
  if (err.code === 'password_change_required') emit('auth:mustChange', err);
  throw err;
}

/** Chatbot script. */
export function call(op, extra = {}) {
  const body = { action: 'admin', op, ...extra };
  if (password) body.password = password; // the chatbot has its own password only (no dashboard token: user decision)
  return post(CONFIG.CHATBOT_API_URL, body, 'chatbot');
}

/** Registration + content script (login takes { password }; everything else uses the token). */
export function siteCall(op, extra = {}) {
  const body = { action: 'admin', op, ...extra };
  if (op !== 'login' && token) body.token = token;
  return post(CONFIG.SITE_API_URL, body, 'site');
}

/** Feedback script (same token; it has no login of its own). */
export function fbCall(op, extra = {}) {
  return post(CONFIG.FEEDBACK_API_URL, { action: 'admin', op, token, ...extra }, 'site');
}

/** Public GET (no password): getJson(url, { type: 'content', name: 'all' }). */
export async function getJson(url, params = {}) {
  const json = await send(url, new URLSearchParams(params).toString(), { method: 'GET' });
  if (json && json.ok === false) throw new ApiError(json.code || 'network');
  return json;
}
