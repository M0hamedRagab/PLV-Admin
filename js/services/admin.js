/**
 * Website admin actions (the website admin API contract): registrations, website content, feedback.
 * They update `state.admin` and emit 'admin'; they never touch the DOM. Nothing here is written to browser storage.
 */
import { CONFIG } from '../config.js?v=9';
import { state, emit } from '../state.js?v=9';
import { siteCall, fbCall, errorText } from './api.js?v=9';
import { can, isOwner } from './perms.js?v=9';

/* ---------------- registrations ---------------- */
export async function loadRegistrations({ area = state.admin.regsArea, limit = CONFIG.REG_PAGE } = {}) {
  state.admin.regsArea = area;
  try {
    const res = await siteCall('listRegistrations', { ...(area ? { area } : {}), limit });
    state.admin.regs = res.rows || [];
    state.admin.regsTotal = res.total || 0;
    state.admin.regsError = '';
  } catch (err) {
    state.admin.regsError = errorText(err);
    state.admin.regs = state.admin.regs || [];
  }
  emit('admin', 'regs');
}

export async function revealRegMobile(id) {
  const res = await siteCall('revealMobile', { id });
  state.admin.revealed.set(id, res.mobile);
  emit('admin', 'regs');
  return res.mobile;
}

/** Full numbers: needs the password again (the dashboard never keeps it). */
export async function exportRegistrations(password, area) {
  const res = await siteCall('exportRegistrations', { password, ...(area ? { area } : {}) });
  return res.rows || [];
}

/** Manual follow-up of one registration (status and/or note). Needs the script's updateRegistration. */
export async function updateRegistration(id, changes) {
  await siteCall('updateRegistration', { id, ...changes });
  const row = (state.admin.regs || []).find((r) => r.id === id);
  if (row) Object.assign(row, changes);
  emit('admin', 'regs');
}

/** True when the registration rows carry the email / follow-up fields (the script was updated). */
export const regsHaveFollowUp = () => (state.admin.regs || []).some((r) => 'followUp' in r);
export const regsHaveEmail = () => (state.admin.regs || []).some((r) => 'email' in r);

export async function loadNotifyEmails() {
  try { state.admin.emails = (await siteCall('getNotifyEmails')).emails || []; } catch { state.admin.emails = null; }
  emit('admin', 'emails');
}

/* ---------------- website content ---------------- */
export async function loadContent() {
  try {
    const res = await siteCall('loadContent');
    state.admin.content = {};
    // Tabs the website script knows about (menu / contact only once the script supports them).
    state.admin.supports = new Set(Object.keys(res).filter((k) => res[k] && typeof res[k] === 'object' && 'rows' in res[k]));
    for (const tab of ['areas', 'coaches', 'gallery', 'texts', 'menu', 'contact', 'logo']) {
      const part = res[tab] || { columns: [], rows: [], version: 'empty' };
      state.admin.content[tab] = { columns: part.columns || [], rows: part.rows || [], version: part.version || 'empty' };
    }
    state.admin.contentError = '';
  } catch (err) {
    state.admin.contentError = errorText(err);
  }
  emit('admin', 'content');
}

/** Saves one whole tab (rows not sent are removed from the sheet). */
export async function saveContent(tab, rows) {
  const part = state.admin.content[tab];
  const res = await siteCall('saveContent', { tab, rows, baseVersion: part.version || 'empty' });
  part.version = res.version;
  part.rows = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v ?? '')])));
  emit('admin', 'content');
  return res.count;
}

/* ---------------- feedback ---------------- */
export async function loadFeedback({ limit = CONFIG.REG_PAGE } = {}) {
  try {
    const res = await fbCall('listFeedback', { limit });
    state.admin.feedback = res.rows || [];
    state.admin.feedbackTotal = res.total || 0;
    state.admin.feedbackError = '';
  } catch (err) {
    state.admin.feedbackError = errorText(err);
    state.admin.feedback = state.admin.feedback || [];
  }
  emit('admin', 'feedback');
}

export async function updateFeedback(id, changes) {
  await fbCall('updateFeedback', { id, ...changes });
  const row = (state.admin.feedback || []).find((r) => r.id === id);
  if (row) Object.assign(row, changes);
  emit('admin', 'feedback');
}

export async function revealFbMobile(id) {
  const res = await fbCall('revealMobile', { id });
  state.admin.fbRevealed.set(id, res.mobile);
  emit('admin', 'feedback');
  return res.mobile;
}

/** Everything the admin sections need, in parallel; each part keeps its own error. */
export function loadAdmin() {
  // Only what this user may see (the script would answer `forbidden` anyway).
  return Promise.all([
    can('registrations') ? loadRegistrations() : null,
    can('content') || can('coaches') ? loadContent() : null,
    can('feedback') ? loadFeedback() : null,
    isOwner() ? loadNotifyEmails() : null,
  ]);
}

/* ---------------- users (owner only) ---------------- */
export async function listUsers() { return (await siteCall('listUsers')).users || []; }
export async function saveUser(user) { return siteCall('saveUser', user); }
export async function disableUser(username, disabled) { return siteCall('disableUser', { username, disabled }); }
export async function resetUserPassword(username) { return (await siteCall('resetUserPassword', { username })).tempPassword; }
export async function listAdminLog(limit = 200) { return (await siteCall('listAdminLog', { limit })).rows || []; }

/* ---------------- helpers ---------------- */
export const isTrue = (v) => v === true || ['true', 'yes'].includes(String(v ?? '').trim().toLowerCase());

/** WhatsApp link for an Egyptian or international mobile, or '' if it does not look like one. */
export function waLink(mobile) {
  let d = String(mobile || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^01\d{9}$/.test(d)) d = `2${d}`;
  return /^\d{8,15}$/.test(d) ? `https://wa.me/${d}` : '';
}
