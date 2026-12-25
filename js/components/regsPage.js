/**
 * Registrations.
 * - With admin access: list (newest first, by branch), masked mobiles with "Show" per row, WhatsApp after showing,
 *   CSV export with full numbers (asks the password again), and the notification emails (read-only, masked).
 *   Nothing here is written to browser storage; revealed numbers live in memory until sign-out.
 * - Email status (was the notification email sent?) and manual follow-up (status + short note) show as soon as the
 *   registration script returns them (`email`, `followUp`, `note`) and accepts `updateRegistration`.
 * - Without: the layout and the live branches only.
 */
import { $, h, empty, formatDate } from '../core/dom.js?v=9';
import { toast, busy, askPassword } from '../core/ui.js?v=9';
import { toCsv, download, today } from '../core/csv.js?v=9';
import { CONFIG } from '../config.js?v=9';
import { state, on } from '../state.js?v=9';
import { loadRegistrations, revealRegMobile, exportRegistrations, waLink, updateRegistration, regsHaveFollowUp, regsHaveEmail } from '../services/admin.js?v=9';
import { errorText } from '../services/api.js?v=9';
import { can, canReveal, canExport } from '../services/perms.js?v=9';
import { t, getUiLang, locale } from '../i18n.js?v=9';

const admin = () => can('registrations');
let position = '';
let search = '';
let follow = '';
export const FOLLOW = ['New', 'Contacted', 'Confirmed', 'No answer', 'Not interested'];
const areaName = (name) => {
  const a = (state.pub.areas || []).find((x) => x.name === name);
  return (getUiLang() === 'ar' && a?.name_ar) || name;
};
const BASE_COLS = ['time', 'name', 'mobile', 'age', 'position', 'branch'];
const cols = () => [...BASE_COLS, ...(regsHaveEmail() ? ['email'] : []), ...(regsHaveFollowUp() ? ['follow'] : [])];
let COLS = BASE_COLS;

function chips() {
  const areas = state.pub.areas || [];
  const current = admin() ? state.admin.regsArea : '';
  const chip = (id, label) => h('button', {
    type: 'button', class: 'chipbtn', 'aria-pressed': String(current === id), text: label, disabled: !admin(),
    onclick: () => { if (admin()) { state.admin.regs = null; render(); loadRegistrations({ area: id }); } },
  });
  $('reg-branches').replaceChildren(chip('', t('regs.all')), ...areas.map((a) => chip(a.name, areaName(a.name))));
}

function filters() {
  const sel = $('reg-position');
  sel.replaceChildren(h('option', { value: '', text: t('regs.all') }), ...CONFIG.POSITIONS.map((p) => h('option', { value: p, text: t(`pos.${p}`) })));
  sel.value = position;
  sel.disabled = !admin();
  $('reg-search').disabled = !admin();
  const fsel = $('reg-follow');
  fsel.replaceChildren(h('option', { value: '', text: t('regs.all') }), ...FOLLOW.map((f) => h('option', { value: f, text: t(`follow.${f}`) })));
  fsel.value = follow;
  $('reg-follow-wrap').hidden = !(admin() && regsHaveFollowUp());
  $('reg-export').disabled = !admin();
  $('reg-export').hidden = admin() && !canExport();
}

function mobileCell(r) {
  const full = state.admin.revealed.get(r.id);
  if (full) {
    const wa = waLink(full);
    return h('td', {}, [h('span', { class: 'ltr', dir: 'ltr', text: full }), wa ? h('a', { class: 'wa', href: wa, target: '_blank', rel: 'noopener noreferrer', text: 'WhatsApp' }) : null]);
  }
  return h('td', {}, [
    h('span', { class: 'ltr', dir: 'ltr', text: r.mobile || '—' }),
    r.mobile && canReveal() ? h('button', {
      type: 'button', class: 'linkbtn', text: t('mobile.show'),
      onclick: (e) => busy(e.currentTarget, () => revealRegMobile(r.id).catch((err) => toast(errorText(err)))),
    }) : null,
  ]);
}

function emailCell(r) {
  const v = String(r.email || '').trim();
  const kind = { Sent: 'pill--ok', Failed: 'pill--warn', 'No recipients': 'pill--warn', Paused: 'pill--info' }[v];
  return h('td', {}, v ? h('span', { class: `pill ${kind || ''}`, text: t(`email.${v}`) === `email.${v}` ? v : t(`email.${v}`) }) : h('span', { class: 'cell-muted', text: '—', title: t('email.unknown') }));
}

function followCell(r) {
  const sel = h('select', { 'aria-label': t('regs.follow') }, FOLLOW.map((f) => h('option', { value: f, text: t(`follow.${f}`) })));
  sel.value = FOLLOW.includes(r.followUp) ? r.followUp : 'New';
  const editable = can('registrations', 'edit');
  const note = h('input', { type: 'text', maxlength: 300, placeholder: t('follow.note'), 'aria-label': t('follow.note'), dir: 'auto' });
  note.value = r.note || '';
  sel.disabled = !editable; note.disabled = !editable;
  const save = async (changes) => {
    sel.disabled = true; note.disabled = true;
    try { await updateRegistration(r.id, changes); toast(t('follow.saved')); }
    catch (err) { toast(errorText(err)); renderTable(); }
    finally { sel.disabled = !editable; note.disabled = !editable; }
  };
  sel.addEventListener('change', () => save({ followUp: sel.value }));
  const commitNote = () => { if (note.value.trim() !== String(r.note || '')) save({ note: note.value.trim() }); };
  note.addEventListener('change', commitNote);
  note.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); note.blur(); } });
  return h('td', {}, h('div', { class: 'follow' }, [sel, note]));
}

function renderTable() {
  const body = $('reg-body');
  COLS = admin() ? cols() : BASE_COLS;
  $('reg-head').replaceChildren(...COLS.map((c) => h('th', { text: t(`regs.h.${c}`) })));
  $('regs-pending').hidden = admin();
  if (!admin()) {
    $('reg-summary').textContent = '';
    body.replaceChildren(h('tr', {}, h('td', { colspan: COLS.length, class: 'empty', text: t(state.auth.site === 'denied' ? 'regs.denied' : 'regs.noAccess') })));
    $('reg-more').hidden = true;
    return;
  }
  if (state.admin.regs == null) { body.replaceChildren(h('tr', {}, h('td', { colspan: COLS.length, class: 'empty', text: t('kpi.loading') }))); return; }
  if (state.admin.regsError) { body.replaceChildren(h('tr', {}, h('td', { colspan: COLS.length, class: 'empty', text: t('load.error', { msg: state.admin.regsError }) }))); return; }
  const q = search.trim().toLowerCase();
  const rows = state.admin.regs.filter((r) => (!position || r.position === position) && (!follow || (r.followUp || 'New') === follow) && (!q || String(r.name || '').toLowerCase().includes(q)));
  $('reg-summary').textContent = t('regs.summary', { shown: rows.length, loaded: state.admin.regs.length, total: state.admin.regsTotal });
  body.replaceChildren(...(rows.length ? rows.map((r) => h('tr', {}, [
    h('td', { class: 'cell-muted', text: formatDate(r.at, locale()) }),
    h('td', { class: 'cell-strong', dir: 'auto', text: r.name || '' }),
    mobileCell(r),
    h('td', { text: String(r.age ?? '') }),
    h('td', { text: r.position ? t(`pos.${r.position}`) : '' }),
    h('td', { text: areaName(r.area) }),
    COLS.includes('email') ? emailCell(r) : null,
    COLS.includes('follow') ? followCell(r) : null,
  ])) : [h('tr', {}, h('td', { colspan: COLS.length, class: 'empty', text: t('regs.none') }))]));
  const more = state.admin.regs.length < state.admin.regsTotal && state.admin.regs.length < CONFIG.REG_MAX;
  $('reg-more').hidden = !more;
}

function renderEmails() {
  const host = $('reg-emails');
  if (!admin() || state.admin.emails == null) { host.textContent = t('regs.mailText'); return; }
  host.replaceChildren(
    t('regs.mailNow'), ' ',
    ...(state.admin.emails.length ? state.admin.emails.map((e) => h('span', { class: 'pill ltr', dir: 'ltr', text: e })) : [h('b', { text: t('regs.mailNone') })]),
    h('br'), h('small', { text: t('regs.mailHow') }),
  );
}

async function exportCsv(button) {
  const password = await askPassword(t('regs.exportAsk'));
  if (!password) return;
  await busy(button, async () => {
    try {
      const rows = await exportRegistrations(password, state.admin.regsArea);
      const extra = rows.some((r) => 'followUp' in r || 'email' in r);
      const head = ['Timestamp', 'Full Name', 'Mobile', 'Age', 'Position', 'Branch', ...(extra ? ['Email', 'Follow-up', 'Follow-up Note'] : [])];
      download(`plv-registrations-${state.admin.regsArea || 'all'}-${today()}.csv`.replace(/\s+/g, '-'),
        toCsv([head, ...rows.map((r) => [r.at, r.name, r.mobile, r.age, r.position, r.area, ...(extra ? [r.email || '', r.followUp || '', r.note || ''] : [])])]), 'text/csv;charset=utf-8');
      toast(t('regs.exported', { n: rows.length }));
    } catch (err) { toast(errorText(err)); }
  }, t('regs.exporting'));
}

function render() { chips(); filters(); renderTable(); renderEmails(); }

export function initRegsPage() {
  $('reg-position').addEventListener('change', (e) => { position = e.target.value; renderTable(); });
  $('reg-search').addEventListener('input', (e) => { search = e.target.value; renderTable(); });
  $('reg-follow').addEventListener('change', (e) => { follow = e.target.value; renderTable(); });
  $('reg-export').addEventListener('click', (e) => exportCsv(e.currentTarget));
  $('reg-more').addEventListener('click', (e) => busy(e.currentTarget, () => loadRegistrations({ limit: CONFIG.REG_MAX })));
  $('regs-pending').textContent = t('regs.pending');
  render();
  on('public', () => { chips(); renderTable(); });
  on('admin', (what) => { if (what === 'regs') { chips(); filters(); renderTable(); } if (what === 'emails') renderEmails(); });
  on('auth', render);
  on('ui-lang', () => { $('regs-pending').textContent = t('regs.pending'); render(); });
}
