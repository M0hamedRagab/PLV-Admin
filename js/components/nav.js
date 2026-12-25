/**
 * Sidebar sections. The open section is kept in the address (#chatbot) and remembered for the next visit.
 */
import { $ } from '../core/dom.js?v=9';
import { CONFIG } from '../config.js?v=9';
import { local } from '../core/storage.js?v=9';
import { state, on, emit } from '../state.js?v=9';
import { t } from '../i18n.js?v=9';
import { can, isOwner, hasUsers } from '../services/perms.js?v=9';

export const SECTIONS = ['overview', 'registrations', 'content', 'coaches', 'feedback', 'chatbot', 'users'];

/** Sections this user may open. Without the website scripts (read-only mode) everything public stays visible. */
function allowed(name) {
  if (name === 'overview') return true;
  if (name === 'chatbot') return isOwner();
  if (name === 'users') return isOwner() && hasUsers();
  if (state.auth.site !== 'on') return true; // public read-only view
  return can(name);
}

function applyAccess() {
  document.querySelectorAll('[data-section]').forEach((b) => { b.hidden = !allowed(b.dataset.section); });
  $('change-pw').hidden = !hasUsers();
  $('who').hidden = !hasUsers();
  if (hasUsers()) $('who').textContent = t('who.as', { name: state.auth.user.name });
  if (!allowed(current)) showSection('overview');
}
let current = 'overview';

function paintTitle() {
  $('section-title').textContent = t(`sec.${current}`);
  $('section-sub').textContent = t(`sec.${current}.sub`);
}

export function showSection(name, { focus = false } = {}) {
  current = SECTIONS.includes(name) && allowed(name) ? name : 'overview';
  document.querySelectorAll('[data-section]').forEach((b) => {
    if (b.dataset.section === current) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-section-panel]').forEach((p) => { p.hidden = p.dataset.sectionPanel !== current; });
  paintTitle();
  local.set(CONFIG.STORAGE.section, current);
  if (location.hash.slice(1) !== current) history.replaceState(null, '', `#${current}`);
  if (focus) $('main').focus({ preventScroll: true });
  window.scrollTo(0, 0);
  emit('section', current);
}

export const currentSection = () => current;

export function initNav() {
  document.querySelectorAll('[data-section]').forEach((b) => b.addEventListener('click', () => showSection(b.dataset.section, { focus: true })));
  // Any element with data-go="section" (overview cards, attention items) opens that section.
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) showSection(go.dataset.go, { focus: true });
  });
  window.addEventListener('hashchange', () => showSection(location.hash.slice(1)));
  $('site-link').href = CONFIG.SITE_URL;
  on('ui-lang', () => { paintTitle(); applyAccess(); });
  on('auth', applyAccess);
  applyAccess();
  showSection(location.hash.slice(1) || local.get(CONFIG.STORAGE.section) || 'overview');
}
