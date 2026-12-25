/**
 * Website Content > Logo (owner only): pick one of the logos that ship with the website. One choice changes the header,
 * footer, registration page and chat button together. "Previous" brings back the logo used before the last change.
 * Only the logo's name is saved (Logo tab of the content sheet); the website and the script accept known names only.
 */
import { $, h } from '../core/dom.js?v=9';
import { toast, busy } from '../core/ui.js?v=9';
import { CONFIG } from '../config.js?v=9';
import { state, on } from '../state.js?v=9';
import { isOwner } from '../services/perms.js?v=9';
import { saveContent } from '../services/admin.js?v=9';
import { errorText } from '../services/api.js?v=9';
import { selectGroupTab } from './tabs.js?v=9';
import { t } from '../i18n.js?v=9';

const IDS = Object.keys(CONFIG.LOGOS);
// On this computer the website is the folder above the dashboard; online it is the live site.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const fileUrl = (name) => `${LOCAL ? '../' : CONFIG.SITE_URL}assets/images/${name}`;

let picked = ''; // chosen here, not saved yet
let error = '';

const allowed = () => state.auth.site === 'on' && isOwner();
const editable = () => allowed() && !!state.admin.supports?.has('logo');
const saved = (key) => {
  const v = (state.admin.content?.logo?.rows || []).find((r) => r.key === key)?.value;
  return IDS.includes(v) ? v : '';
};
const current = () => saved('current') || CONFIG.LOGO_DEFAULT;

async function save(id, button) {
  const now = current();
  await busy(button, async () => {
    try {
      await saveContent('logo', [{ key: 'current', value: id }, { key: 'previous', value: now }]);
      picked = ''; error = '';
      toast(t('logo.saved'));
    } catch (err) {
      error = err.code === 'conflict' ? t('row.conflict') : errorText(err);
    }
  }, t('save.saving'));
  render();
}

function option(id, on) {
  const files = CONFIG.LOGOS[id];
  const img = (name, side) => h('span', { class: `logo-opt__bg logo-opt__bg--${side}` }, h('img', { src: fileUrl(name), alt: '', loading: 'lazy' }));
  const input = h('input', { type: 'radio', name: 'site-logo', value: id, checked: id === on, disabled: !editable() });
  input.addEventListener('change', () => { picked = id === current() ? '' : id; error = ''; render(); document.querySelector('input[name="site-logo"]:checked')?.focus(); });
  return h('label', { class: 'logo-opt' }, [
    h('span', { class: 'logo-opt__pics' }, [img(files[0], 'dark'), img(files[1], 'light')]),
    h('span', { class: 'logo-opt__name' }, [
      input, h('span', { class: 'cell-strong', text: t(`logo.name.${id}`) }),
      id === current() ? h('span', { class: 'pill pill--ok', text: t('logo.current') }) : null,
    ]),
  ]);
}

function render() {
  const tab = $('ctab-logo');
  tab.hidden = !allowed();
  if (tab.hidden) {
    if (tab.getAttribute('aria-selected') === 'true') selectGroupTab('content', 'texts');
    picked = ''; error = '';
    $('logo-list').replaceChildren(); $('logo-actions').replaceChildren();
    return;
  }
  $('logo-pending').hidden = editable() || !state.admin.content;
  $('logo-list').replaceChildren(...IDS.map((id) => option(id, picked || current())));
  if (!editable()) { $('logo-actions').replaceChildren(); return; }

  const saveBtn = h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: t('logo.save'), disabled: !picked });
  saveBtn.addEventListener('click', () => save(picked, saveBtn));
  const prev = saved('previous');
  const prevBtn = prev && prev !== current()
    ? h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('logo.back', { name: t(`logo.name.${prev}`) }) }) : null;
  if (prevBtn) prevBtn.addEventListener('click', () => save(prev, prevBtn));
  $('logo-actions').replaceChildren(...[
    saveBtn, prevBtn,
    picked ? h('span', { class: 'pill pill--warn', text: t('row.unsaved') }) : null,
    h('p', { class: 'form-err', role: 'alert', text: error }),
  ].filter(Boolean));
}

export function initLogo() {
  render();
  on('auth', render);
  on('admin', (what) => { if (what === 'content') render(); });
  on('ui-lang', render);
}
