/**
 * Users (owner only): staff accounts with per-section permissions, and the admin log (who did what).
 * Website admin API, users and permissions. The owner never sees or chooses a staff password: a new user and a
 * password reset return a TEMPORARY password, shown ONCE here (never stored), that the user must change at first sign-in.
 */
import { $, h, empty, table, formatDate } from '../core/dom.js?v=9';
import { toast, busy } from '../core/ui.js?v=9';
import { state, on } from '../state.js?v=9';
import { listUsers, saveUser, disableUser, resetUserPassword, listAdminLog } from '../services/admin.js?v=9';
import { SECTIONS, isOwner, hasUsers } from '../services/perms.js?v=9';
import { errorText } from '../services/api.js?v=9';
import { t, locale } from '../i18n.js?v=9';

const NAME_RE = /^[a-z0-9._-]{3,30}$/;
let users = null;
let loadError = '';
let editing = null; // username being edited, '' = new user
let logRows = null;

const allowedHere = () => state.auth.site === 'on' && isOwner() && hasUsers();

async function refresh() {
  if (!allowedHere()) return;
  try { users = await listUsers(); loadError = ''; } catch (err) { loadError = errorText(err); users = users || []; }
  render();
}

function showTemp(name, temp) {
  const box = $('user-temp');
  const code = h('code', { class: 'temp', dir: 'ltr', text: temp });
  const copy = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('users.copy') });
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(temp); toast(t('users.copied')); } catch { /* select manually */ } });
  const hide = h('button', { type: 'button', class: 'btn btn--sm', text: t('users.hideTemp') });
  hide.addEventListener('click', () => { box.replaceChildren(); box.hidden = true; });
  box.replaceChildren(h('p', {}, [h('b', { text: t('users.tempFor', { name }) })]), h('div', { class: 'bar' }, [code, copy, hide]), h('p', { class: 'hint', text: t('users.tempHint') }));
  box.hidden = false;
  box.scrollIntoView({ block: 'nearest' });
}

function permSummary(u) {
  const parts = SECTIONS.map((s) => `${t(`users.sec.${s}`)}: ${t(`users.level.${u.perms?.[s] || 'none'}`)}`);
  if (u.reveal) parts.push(t('users.reveal'));
  if (u.export) parts.push(t('users.export'));
  return parts.join(' · ');
}

function editor(u) {
  const isNew = !u;
  const nameInput = h('input', { type: 'text', dir: 'ltr', maxlength: 30, autocapitalize: 'none', spellcheck: 'false', readonly: !isNew, placeholder: 'e.g. sara.k' });
  nameInput.value = u?.name || '';
  const selects = {};
  const rows = SECTIONS.map((s) => {
    const sel = h('select', {}, ['none', 'view', 'edit'].map((l) => h('option', { value: l, text: t(`users.level.${l}`) })));
    sel.value = u?.perms?.[s] || 'none';
    selects[s] = sel;
    return h('label', { class: 'field' }, [t(`users.sec.${s}`), sel]);
  });
  const reveal = h('input', { type: 'checkbox' }); reveal.checked = !!u?.reveal;
  const exp = h('input', { type: 'checkbox' }); exp.checked = !!u?.export;
  const err = h('p', { class: 'form-err', role: 'alert' });
  const save = h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: t(isNew ? 'users.create' : 'users.saveChanges') });
  save.addEventListener('click', () => {
    const username = nameInput.value.trim().toLowerCase();
    if (!NAME_RE.test(username) || username === 'owner') { err.textContent = t('users.badName'); nameInput.focus(); return; }
    const perms = Object.fromEntries(SECTIONS.map((s) => [s, selects[s].value]));
    busy(save, async () => {
      try {
        const r = await saveUser({ username, perms, reveal: reveal.checked, export: exp.checked });
        editing = null;
        toast(t(isNew ? 'users.created' : 'users.saved'));
        await refresh();
        if (r.tempPassword) showTemp(username, r.tempPassword);
      } catch (e) { err.textContent = errorText(e); }
    }, t('save.saving'));
  });
  const cancel = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('pwc.cancel'), onclick: () => { editing = null; render(); } });
  return h('div', { class: 'card user-edit' }, [
    h('h3', { class: 'h3', text: isNew ? t('users.new') : t('users.editing', { name: u.name }) }),
    h('label', { class: 'field' }, [t('users.username'), nameInput]),
    h('p', { class: 'hint', text: t('users.levelsHint') }),
    h('div', { class: 'grid' }, rows),
    h('label', { class: 'switch' }, [reveal, t('users.revealLong')]),
    h('label', { class: 'switch' }, [exp, t('users.exportLong')]),
    h('div', { class: 'bar' }, [save, cancel]),
    err,
  ]);
}

function row(u) {
  const status = u.disabled ? ['users.disabled', 'pill--warn'] : u.mustChange ? ['users.mustChange', 'pill--info'] : ['users.active', 'pill--ok'];
  const edit = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('users.edit'), onclick: () => { editing = u.name; render(); } });
  const toggle = h('button', { type: 'button', class: `btn btn--sm ${u.disabled ? 'btn--ghost' : 'btn--danger'}`, text: t(u.disabled ? 'users.enable' : 'users.disable') });
  toggle.addEventListener('click', () => {
    if (!u.disabled && !confirm(t('users.confirmDisable', { name: u.name }))) return;
    busy(toggle, async () => { try { await disableUser(u.name, !u.disabled); await refresh(); } catch (e) { toast(errorText(e)); } });
  });
  const reset = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('users.reset') });
  reset.addEventListener('click', () => {
    if (!confirm(t('users.confirmReset', { name: u.name }))) return;
    busy(reset, async () => { try { const temp = await resetUserPassword(u.name); await refresh(); showTemp(u.name, temp); } catch (e) { toast(errorText(e)); } });
  });
  const owner = u.role === 'owner';
  return h('tr', {}, [
    h('td', { class: 'cell-strong', dir: 'ltr', text: u.name }),
    h('td', { class: 'cell-sub', text: owner ? t('users.ownerAll') : permSummary(u) }),
    h('td', {}, h('span', { class: `pill ${status[1]}`, text: t(status[0]) })),
    h('td', { class: 'cell-muted', text: u.lastLogin ? formatDate(typeof u.lastLogin === 'number' ? new Date(u.lastLogin).toISOString() : u.lastLogin, locale()) : '—' }),
    // The owner cannot be edited, disabled or reset from here (contract); they change their own password themselves.
    h('td', { class: 'cell-nowrap' }, owner ? [] : [edit, ' ', reset, ' ', toggle]),
  ]);
}

function render() {
  const host = $('user-list');
  if (!allowedHere()) { host.replaceChildren(empty(t('users.ownerOnly'))); $('user-edit').replaceChildren(); return; }
  $('user-add').disabled = editing !== null;
  if (users == null) { host.replaceChildren(empty(t('kpi.loading'))); return; }
  const parts = [];
  if (loadError) parts.push(empty(t('load.error', { msg: loadError })));
  parts.push(users.filter((u) => u.role !== 'owner').length || users.length
    ? table(['name', 'perms', 'status', 'last', ''].map((c) => (c ? t(`users.h.${c}`) : '')), users.map(row))
    : empty(t('users.none')));
  host.replaceChildren(...parts);
  $('user-edit').replaceChildren(...(editing === null ? [] : [editor(editing === '' ? null : users.find((u) => u.name === editing))]));
}

async function renderLog() {
  const host = $('log-admin');
  if (!allowedHere()) { host.replaceChildren(); return; }
  host.replaceChildren(empty(t('kpi.loading')));
  try { logRows = await listAdminLog(200); } catch (err) { host.replaceChildren(empty(t('load.error', { msg: errorText(err) }))); return; }
  host.replaceChildren(logRows.length ? table(['when', 'user', 'op', 'ok', 'area'].map((c) => t(`alog.${c}`)), logRows.map((r) => h('tr', {}, [
    h('td', { class: 'cell-muted', text: formatDate(r.at, locale()) }),
    h('td', { dir: 'ltr', text: r.user || '—' }),
    h('td', { dir: 'ltr', text: r.op || '' }),
    h('td', {}, h('span', { class: `pill ${r.ok === true || String(r.ok).toUpperCase() === 'TRUE' ? 'pill--ok' : 'pill--warn'}`, text: r.ok === true || String(r.ok).toUpperCase() === 'TRUE' ? '✓' : (r.code || '✗') })),
    h('td', { dir: 'auto', text: r.area || '' }),
  ]))) : empty(t('alog.none')));
}

export function initUsers() {
  $('user-add').addEventListener('click', () => { editing = ''; render(); });
  $('log-refresh').addEventListener('click', (e) => busy(e.currentTarget, renderLog));
  on('section', (name) => { if (name === 'users') { refresh(); renderLog(); } });
  on('auth', () => { users = null; logRows = null; editing = null; render(); });
  on('ui-lang', render);
  render();
}
