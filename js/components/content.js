/**
 * Website Content: the words of every page (Texts tab, one page at a time), the header menu (Menu tab: which links
 * show), branches (Areas tab) and contact & social links (Contact tab).
 * With admin access (token) everything is edited and saved to the content sheet; without it, it is shown read-only.
 * Menu and Contact become editable as soon as the website script knows those tabs (loadContent returns them).
 */
import { $, h, table, empty } from '../core/dom.js?v=9';
import { can } from '../services/perms.js?v=9';
import { toast, busy } from '../core/ui.js?v=9';
import { CONFIG } from '../config.js?v=9';
import { state, on } from '../state.js?v=9';
import { saveContent, isTrue } from '../services/admin.js?v=9';
import { loadSiteTexts, pageOf, PAGES } from '../services/siteTexts.js?v=9';
import { errorText } from '../services/api.js?v=9';
import { tabEditor, nextId } from './tabEditor.js?v=9';
import { t, getUiLang } from '../i18n.js?v=9';

const admin = () => can('content');

/* ---------------- branches ---------------- */
function renderBranchesPublic() {
  const list = $('branch-list');
  if (state.pub.errors.content) { list.replaceChildren(empty(t('load.error', { msg: state.pub.errors.content }))); return; }
  if (state.pub.areas == null) { list.replaceChildren(empty(t('kpi.loading'))); return; }
  if (!state.pub.areas.length) { list.replaceChildren(empty(t('content.noBranches'))); return; }
  list.replaceChildren(table(['id', 'en', 'ar', 'order', 'status'].map((c) => t(`content.h.${c}`)), state.pub.areas.map((a) => h('tr', {}, [
    h('td', { class: 'cell-muted', text: a.id || '' }),
    h('td', { class: 'cell-strong', dir: 'ltr', text: a.name || '' }),
    h('td', { dir: 'rtl', text: a.name_ar || '' }),
    h('td', { text: a.order || '—' }),
    h('td', {}, h('span', { class: 'pill pill--ok', text: t('content.active') })),
  ]))));
}

let branchEditor = null;
function renderBranches() {
  // Security V1: editing branches needs Website Content AND Registrations edit (a branch is also a registration tab).
  if (!admin() || !(can('content', 'edit') && can('registrations', 'edit'))) { branchEditor = null; renderBranchesPublic(); return; }
  if (!branchEditor) {
    branchEditor = tabEditor({
      tab: 'areas', root: $('branch-list'),
      fields: [
        { key: 'id', type: 'text', newOnly: true }, { key: 'order', type: 'number' },
        { key: 'name', type: 'text' }, { key: 'name_ar', type: 'text', rtl: true },
        { key: 'active', type: 'bool' },
      ],
      newRow: (rows) => ({ id: nextId(rows, 'L'), name: '', name_ar: '', active: false, order: '' }),
      title: (r) => r.name, sub: (r) => r.name_ar,
      badge: (r) => (r.active ? [t('content.active'), 'pill--ok'] : [t('content.closed'), '']),
      hint: () => t('content.branchesEditHint'),
    });
  } else branchEditor.render();
}

/* ---------------- contact & social (Contact tab) ----------------
 * Contract: key + value. No row = the website's built-in value; an EMPTY value = that link is hidden. */
const CONTACT_KEYS = ['whatsappNumber', 'facebook', 'instagram', 'tiktok', 'youtube'];
const SOCIAL_HOSTS = { facebook: /(^|\.)(facebook\.com|fb\.com)$/i, instagram: /(^|\.)instagram\.com$/i, tiktok: /(^|\.)tiktok\.com$/i, youtube: /(^|\.)(youtube\.com|youtu\.be)$/i };
const contactDefault = (k) => (k === 'whatsappNumber' ? CONFIG.CONTACT.whatsappNumber : CONFIG.CONTACT.socials[k] || '');
const supports = (tab) => admin() && !!state.admin.supports?.has(tab);
let contactError = '';

function contactProblem(key, value) {
  const v = value.trim();
  if (!v) return '';
  if (key === 'whatsappNumber') return /^\d{8,15}$/.test(v) ? '' : t('contact.badNumber');
  let url;
  try { url = new URL(v); } catch { return t('reason.link'); }
  if (url.protocol !== 'https:' || v.length > 300) return t('reason.link');
  return SOCIAL_HOSTS[key].test(url.hostname) ? '' : t('contact.badHost');
}

function renderContact() {
  const host = $('contact-list');
  const editable = supports('contact');
  $('contact-pending').hidden = editable;
  const saved = Object.fromEntries((state.admin.content?.contact?.rows || []).map((r) => [r.key, String(r.value ?? '')]));
  const inputs = {};
  const hides = {};
  const fields = CONTACT_KEYS.map((k) => {
    const input = h('input', { dir: 'ltr', readonly: !editable, placeholder: contactDefault(k) || t('contact.empty'), maxlength: 300 });
    const hide = h('input', { type: 'checkbox', disabled: !editable });
    if (editable) {
      hide.checked = k in saved && saved[k] === '';
      input.value = saved[k] || '';
    } else input.value = contactDefault(k);
    input.disabled = hide.checked;
    hide.addEventListener('change', () => { input.disabled = hide.checked; });
    inputs[k] = input; hides[k] = hide;
    return h('div', { class: 'field' }, [
      h('label', {}, [t(`contact.${k}`), input]),
      editable ? h('label', { class: 'switch switch--sm' }, [hide, t('contact.hide')]) : null,
    ]);
  });
  host.replaceChildren(...fields);
  if (!editable) { $('contact-actions').replaceChildren(); return; }
  const btn = h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: t('row.save') });
  btn.addEventListener('click', () => {
    const bad = CONTACT_KEYS.filter((k) => !hides[k].checked).map((k) => [k, contactProblem(k, inputs[k].value)]).find(([, p]) => p);
    if (bad) { contactError = `${t(`contact.${bad[0]}`)}: ${bad[1]}`; renderContactError(); inputs[bad[0]].focus(); return; }
    const rows = CONTACT_KEYS
      .filter((k) => hides[k].checked || inputs[k].value.trim())
      .map((k) => ({ key: k, value: hides[k].checked ? '' : inputs[k].value.trim() }));
    busy(btn, async () => {
      try { const n = await saveContent('contact', rows); contactError = ''; toast(t('row.saved', { count: n })); }
      catch (err) { contactError = err.code === 'conflict' ? t('row.conflict') : errorText(err); }
      renderContactError();
    }, t('save.saving'));
  });
  $('contact-actions').replaceChildren(h('p', { class: 'hint', text: t('contact.editHint') }), btn, h('p', { class: 'form-err', role: 'alert', id: 'contact-err' }));
  renderContactError();
}
function renderContactError() { const el = $('contact-err'); if (el) el.textContent = contactError; }

/* ---------------- header menu (Menu tab) ---------------- */
const MENU_ITEMS = ['home', 'programs', 'coaches', 'gallery', 'about', 'contact'];
let menuError = '';

async function renderMenu() {
  const host = $('menu-list');
  const editable = supports('menu');
  $('menu-pending').hidden = editable;
  const site = await loadSiteTexts();
  const saved = Object.fromEntries((state.admin.content?.menu?.rows || []).map((r) => [r.key, r]));
  const boxes = {};
  const rows = MENU_ITEMS.map((k) => {
    const box = h('input', { type: 'checkbox', disabled: !editable });
    box.checked = saved[k] ? isTrue(saved[k].visible) : true; // no row = shown
    boxes[k] = box;
    const label = (getUiLang() === 'ar' ? site.ar[`nav.${k}`] : null) || site.en[`nav.${k}`] || t(`menu.${k}`);
    return h('label', { class: 'menurow' }, [box, h('span', { class: 'cell-strong', text: label }), h('code', { text: k })]);
  });
  host.replaceChildren(
    h('p', { class: 'hint', text: t('menu.hint') }),
    ...rows,
    h('div', { class: 'menurow menurow--fixed' }, [h('span', { class: 'pill pill--ok', text: t('menu.always') }), h('span', { text: t('menu.alwaysItems') })]),
  );
  if (!editable) { $('menu-actions').replaceChildren(); return; }
  const btn = h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: t('row.save') });
  btn.addEventListener('click', () => busy(btn, async () => {
    const out = MENU_ITEMS.map((k) => ({ key: k, visible: boxes[k].checked })); // contract: key + visible only
    try { const n = await saveContent('menu', out); menuError = ''; toast(t('row.saved', { count: n })); }
    catch (err) { menuError = err.code === 'conflict' ? t('row.conflict') : errorText(err); }
    $('menu-err').textContent = menuError;
  }, t('save.saving')));
  $('menu-actions').replaceChildren(btn, h('p', { class: 'form-err', role: 'alert', id: 'menu-err', text: menuError }));
}

/* ---------------- Home page texts ---------------- */
let textDraft = null; // { key: { text, text_ar, published } }
let textDirty = false;
let textError = '';
let textFilter = '';
let textPage = 'home';

function textsFromServer() {
  textDraft = {};
  for (const r of state.admin.content?.texts?.rows || []) {
    textDraft[r.key] = { text: r.text || '', text_ar: r.text_ar || '', published: isTrue(r.published) };
  }
  textDirty = false;
  textError = '';
}

async function saveTexts(button, keys) {
  const rows = Object.entries(textDraft)
    .filter(([key, v]) => keys.includes(key) && (v.text.trim() || v.text_ar.trim() || v.published))
    .map(([key, v]) => ({ key, text: v.text.trim(), text_ar: v.text_ar.trim(), published: !!v.published }));
  await busy(button, async () => {
    try {
      const count = await saveContent('texts', rows);
      textsFromServer();
      toast(t('texts.saved', { count }));
    } catch (err) {
      textError = err.code === 'conflict' ? t('row.conflict') : errorText(err);
    }
    renderTexts();
  }, t('save.saving'));
}

async function renderTexts() {
  const host = $('text-list');
  $('texts-pending').hidden = admin();
  if (!admin()) {
    host.replaceChildren(h('div', { class: 'chips' }, ['hero', 'about', 'why', 'cta', 'announce'].map((k) => h('span', { class: 'pill', text: t(`text.${k}`) }))));
    return;
  }
  if (!state.admin.content) { host.replaceChildren(empty(state.admin.contentError ? t('load.error', { msg: state.admin.contentError }) : t('kpi.loading'))); return; }
  const site = await loadSiteTexts();
  if (!site.keys.length) { host.replaceChildren(empty(t('texts.noList'))); return; }
  if (!textDraft) textsFromServer();

  const ORDER = ['announcement', 'hero', 'about', 'programs', 'why', 'coaches', 'gallery', 'feedback', 'cta', 'register', 'footer'];
  const rank = (g) => (ORDER.includes(g) ? ORDER.indexOf(g) : ORDER.length);
  const groups = new Map();
  const counts = Object.fromEntries(PAGES.map((p) => [p, 0]));
  for (const key of site.keys) counts[pageOf(key, site.pages)]++;
  const pageKeys = site.keys.filter((k) => pageOf(k, site.pages) === textPage);
  for (const key of [...pageKeys].sort((a, b) => rank(a.split('.')[0]) - rank(b.split('.')[0]))) {
    const g = key.split('.')[0];
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(key);
  }
  const q = textFilter.trim().toLowerCase();
  const match = (key) => !q || key.toLowerCase().includes(q) || `${site.en[key] || ''} ${site.ar[key] || ''} ${textDraft[key]?.text || ''} ${textDraft[key]?.text_ar || ''}`.toLowerCase().includes(q);

  const saveBtn = h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: t('row.save'), disabled: !textDirty });
  saveBtn.addEventListener('click', () => saveTexts(saveBtn, site.keys));
  const mark = () => { if (!textDirty) { textDirty = true; saveBtn.disabled = false; unsaved.hidden = false; } };
  const unsaved = h('span', { class: 'pill pill--warn', text: t('row.unsaved'), hidden: !textDirty });
  const search = h('input', { type: 'search', class: 'search', placeholder: t('texts.search'), 'aria-label': t('texts.search') });
  search.value = textFilter;
  search.addEventListener('input', () => {
    textFilter = search.value;
    for (const row of host.querySelectorAll('[data-key]')) row.hidden = !match(row.dataset.key);
  });

  const rowFor = (key) => {
    const v = textDraft[key] || (textDraft[key] = { text: '', text_ar: '', published: false });
    const lines = Math.min(6, Math.max(2, ...[site.en[key], site.ar[key], v.text, v.text_ar].map((x) => String(x || '').split('\n').length)));
    const en = h('textarea', { dir: 'ltr', rows: lines, maxlength: 400, placeholder: site.en[key] || '' });
    en.value = v.text;
    const ar = h('textarea', { dir: 'rtl', rows: lines, maxlength: 400, placeholder: site.ar[key] || '' });
    ar.value = v.text_ar;
    const pub = h('input', { type: 'checkbox' });
    pub.checked = v.published;
    const onText = () => {
      v.text = en.value; v.text_ar = ar.value;
      if (!pub.checked && (en.value.trim() || ar.value.trim())) { pub.checked = true; v.published = true; }
      mark();
    };
    en.addEventListener('input', onText);
    ar.addEventListener('input', onText);
    pub.addEventListener('change', () => { v.published = pub.checked; mark(); });
    return h('div', { class: 'textrow', 'data-key': key, hidden: !match(key) }, [
      h('div', { class: 'textrow__key' }, [h('code', { text: key }), h('label', { class: 'switch switch--sm' }, [pub, t('texts.use')])]),
      h('label', { class: 'field' }, [t('texts.en'), en]),
      h('label', { class: 'field' }, [t('texts.ar'), ar]),
    ]);
  };

  const pageChips = h('div', { class: 'chips', role: 'group', 'aria-label': t('texts.pages') }, PAGES.map((p) => h('button', {
    type: 'button', class: 'chipbtn', 'aria-pressed': String(textPage === p),
    text: `${t(`page.${p}`)} (${counts[p]})`,
    onclick: () => { textPage = p; renderTexts(); },
  })));
  host.replaceChildren(
    pageChips,
    h('p', { class: 'hint', text: `${t(`page.${textPage}.hint`)} ${t('texts.hint')}` }),
    h('div', { class: 'bar' }, [search, saveBtn, unsaved]),
    pageKeys.length ? '' : empty(t('texts.noneOnPage')),
    textError ? h('p', { class: 'form-err', role: 'alert', text: textError }) : '',
    ...[...groups.entries()].map(([g, keys], i) => h('details', { class: 'rowcard', open: i === 0 ? true : null }, [
      h('summary', {}, [h('span', { class: 'rowcard__title', text: t(`tgroup.${g}`) === `tgroup.${g}` ? g : t(`tgroup.${g}`) }), h('span', { class: 'rowcard__sub', text: t('texts.count', { n: keys.length }) })]),
      h('div', { class: 'rowcard__body' }, keys.map(rowFor)),
    ])),
  );
  // Rows of other pages keep their draft: saving sends every page's texts.
}

export function initContent() {
  renderBranches(); renderContact(); renderTexts(); renderMenu();
  on('public', () => { if (!admin()) renderBranchesPublic(); });
  on('auth', () => { renderBranches(); textDraft = null; renderTexts(); renderMenu(); renderContact(); });
  on('admin', (what) => {
    if (what !== 'content') return;
    if (!textDirty) { textDraft = null; renderTexts(); }
    renderMenu(); renderContact();
  });
  on('ui-lang', () => { renderContact(); renderTexts(); renderMenu(); if (!admin()) renderBranchesPublic(); });
  window.addEventListener('beforeunload', (e) => { if (textDirty) { e.preventDefault(); e.returnValue = ''; } });
}
