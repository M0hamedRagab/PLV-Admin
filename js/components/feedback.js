/**
 * Feedback.
 * - With admin access: every review (Hidden too), publish / hide, show on Home, display order, follow-up status,
 *   admin notes, and the mobile (masked; "Show" reveals one row, logged on the server). Each change saves at once.
 * - Without: the reviews that are live on the website (public read).
 */
import { $, h, empty, formatDate } from '../core/dom.js?v=9';
import { toast, busy } from '../core/ui.js?v=9';
import { state, on } from '../state.js?v=9';
import { updateFeedback, revealFbMobile, isTrue, waLink } from '../services/admin.js?v=9';
import { can, canReveal } from '../services/perms.js?v=9';
import { errorText } from '../services/api.js?v=9';
import { t, locale } from '../i18n.js?v=9';

const admin = () => can('feedback');
let filter = 'waiting';
const typeLabel = (type) => { const k = `fb.type.${type}`; const v = t(k); return v === k ? (type || '') : v; };
const stars = (r) => { const n = Number(r); return Number.isFinite(n) && n > 0 ? `★ ${n}` : ''; };

/* ---------------- public (read-only) ---------------- */
function publicCard(r) {
  return h('article', { class: 'card review' }, [
    h('div', { class: 'review__head' }, [
      h('span', {}, [
        h('b', { dir: 'auto', text: r.name || '—' }),
        h('small', { text: [typeLabel(r.type), r.date ? formatDate(r.date, locale(), { dateStyle: 'medium' }) : ''].filter(Boolean).join(' · ') }),
      ]),
      stars(r.rating) ? h('span', { class: 'review__stars', text: stars(r.rating) }) : null,
    ]),
    h('p', { dir: 'auto', text: r.message || '' }),
    isTrue(r.home) ? h('span', { class: 'pill pill--info review__home', text: t('fb.home') }) : null,
  ]);
}

function renderPublic() {
  $('fb-pending').hidden = false;
  $('fb-filters').replaceChildren();
  const list = $('fb-list');
  const items = state.pub.reviews;
  $('fb-summary').textContent = items ? t('fb.summary', { n: items.length }) : '';
  if (state.pub.errors.reviews) { list.replaceChildren(empty(t('load.error', { msg: state.pub.errors.reviews }))); return; }
  if (items == null) { list.replaceChildren(empty(t('kpi.loading'))); return; }
  list.replaceChildren(...(items.length ? items.map(publicCard) : [empty(t('fb.empty'))]));
}

/* ---------------- admin ---------------- */
const isVisible = (r) => String(r.visibility || '').toLowerCase() === 'visible';
const needsFollow = (r) => isTrue(r.followUpRequired) && String(r.followUpStatus || '') !== 'Resolved';
const FILTERS = {
  waiting: (r) => !isVisible(r),
  visible: isVisible,
  follow: needsFollow,
  all: () => true,
};

async function change(r, changes, button) {
  const run = async () => {
    try { await updateFeedback(r.id, changes); toast(t('fb.saved')); } catch (err) { toast(errorText(err)); render(); }
  };
  if (button) await busy(button, run); else await run();
}

function adminCard(r) {
  const visible = isVisible(r);
  const full = state.admin.fbRevealed.get(r.id);
  const mobile = full
    ? h('span', { class: 'ltr', dir: 'ltr' }, [full, ' ', waLink(full) ? h('a', { href: waLink(full), target: '_blank', rel: 'noopener noreferrer', text: 'WhatsApp' }) : null])
    : h('span', {}, [h('span', { class: 'ltr', dir: 'ltr', text: r.mobile || '—' }), ' ', r.mobile && canReveal() ? h('button', {
      type: 'button', class: 'linkbtn', text: t('mobile.show'),
      onclick: (e) => busy(e.currentTarget, () => revealFbMobile(r.id).catch((err) => toast(errorText(err)))),
    }) : null]);

  const home = h('input', { type: 'checkbox' });
  home.checked = isTrue(r.showOnHome);
  home.addEventListener('change', () => change(r, { showOnHome: home.checked }));
  const order = h('input', { type: 'number', class: 'mini', min: 0, 'aria-label': t('fb.order') });
  order.value = r.displayOrder ?? '';
  order.addEventListener('change', () => change(r, { displayOrder: order.value === '' ? null : Number(order.value) }));
  const status = h('select', { 'aria-label': t('fb.followStatus') }, ['Pending', 'Contacted', 'Resolved'].map((s) => h('option', { value: s, text: t(`fb.status.${s}`) })));
  status.value = r.followUpStatus || 'Pending';
  status.addEventListener('change', () => change(r, { followUpStatus: status.value }));
  const notes = h('textarea', { rows: 2, maxlength: 1000, dir: 'auto', placeholder: t('fb.notesPh') });
  notes.value = r.adminNotes || '';
  const saveNotes = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('fb.saveNotes') });
  saveNotes.addEventListener('click', () => change(r, { adminNotes: notes.value }, saveNotes));
  const toggle = h('button', { type: 'button', class: visible ? 'btn btn--ghost btn--sm' : 'btn btn--primary btn--sm', text: t(visible ? 'fb.hide' : 'fb.publish') });
  toggle.addEventListener('click', () => change(r, { visibility: visible ? 'Hidden' : 'Visible' }, toggle));

  return h('article', { class: `card review${needsFollow(r) ? ' review--follow' : ''}` }, [
    h('div', { class: 'review__head' }, [
      h('span', {}, [
        h('b', { dir: 'auto', text: r.name || '—' }),
        h('small', { text: [typeLabel(r.type), r.at ? formatDate(r.at, locale(), { dateStyle: 'medium' }) : ''].filter(Boolean).join(' · ') }),
      ]),
      h('span', { class: 'review__stars', text: stars(r.rating) }),
    ]),
    h('p', { dir: 'auto', text: r.message || '' }),
    h('div', { class: 'review__meta' }, [h('span', { class: 'cell-muted', text: `${t('regs.h.mobile')}: ` }), mobile]),
    isTrue(r.followUpRequired) ? h('label', { class: 'field field--inline review__follow' }, [t('fb.followStatus'), status]) : null,
    h('label', { class: 'field' }, [t('fb.notes'), notes]),
    h('div', { class: 'bar' }, [
      h('span', { class: `pill ${visible ? 'pill--ok' : ''}`, text: t(visible ? 'fb.visible' : 'fb.hidden') }),
      toggle,
      h('label', { class: 'switch switch--sm' }, [home, t('fb.home')]),
      h('label', { class: 'switch switch--sm' }, [t('fb.order'), order]),
      saveNotes,
    ]),
  ]);
}

function renderAdmin() {
  $('fb-pending').hidden = true;
  const items = state.admin.feedback;
  const list = $('fb-list');
  const counts = Object.fromEntries(Object.keys(FILTERS).map((k) => [k, (items || []).filter(FILTERS[k]).length]));
  $('fb-filters').replaceChildren(...Object.keys(FILTERS).map((k) => h('button', {
    type: 'button', class: 'chipbtn', 'aria-pressed': String(filter === k), text: `${t(`fb.f.${k}`)} (${counts[k]})`,
    onclick: () => { filter = k; render(); },
  })));
  $('fb-summary').textContent = items ? t('fb.adminSummary', { n: items.length, total: state.admin.feedbackTotal }) : '';
  if (state.admin.feedbackError) { list.replaceChildren(empty(t('load.error', { msg: state.admin.feedbackError }))); return; }
  if (items == null) { list.replaceChildren(empty(t('kpi.loading'))); return; }
  const shown = items.filter(FILTERS[filter]);
  list.replaceChildren(...(shown.length ? shown.map(adminCard) : [empty(t('fb.none'))]));
}

function render() { if (admin()) renderAdmin(); else renderPublic(); }

export function initFeedback() {
  render();
  on('public', () => { if (!admin()) render(); });
  on('admin', (what) => { if (what === 'feedback' && admin()) render(); });
  on('auth', render);
  on('ui-lang', render);
}
