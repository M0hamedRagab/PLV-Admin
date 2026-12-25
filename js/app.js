/**
 * PLV Admin Dashboard — entry point. Wires the components; each one owns its part of the page.
 *
 *   config.js              public settings (script links, contact, bot files location)
 *   i18n.js                dashboard language (English default, Arabic optional)
 *   state.js               shared state + event bus
 *   services/api.js        requests to the Apps Scripts (password, errors)
 *   services/data.js       chatbot: load / edit / save (contract: the chatbot admin API contract)
 *   services/public.js     website data as the website reads it (branches, coaches, gallery, reviews, health)
 *   bot/runtime.js         the website's bot files, built on the current FAQ draft (test chat, batch test)
 *   components/*.js        the parts of the page
 */
import { $ } from './core/dom.js?v=9';
import { toast } from './core/ui.js?v=9';
import { CONFIG } from './config.js?v=9';
import { local } from './core/storage.js?v=9';
import { state, on, emit, visibleMisses } from './state.js?v=9';
import { initTabs } from './components/tabs.js?v=9';
import { initNav } from './components/nav.js?v=9';
import { initOverview } from './components/overview.js?v=9';
import { initRegsPage } from './components/regsPage.js?v=9';
import { initContent } from './components/content.js?v=9';
import { initLogo } from './components/logo.js?v=9';
import { initMedia } from './components/media.js?v=9';
import { initFeedback } from './components/feedback.js?v=9';
import { initChat } from './components/chat.js?v=9';
import { initFaqEditor } from './components/faqEditor.js?v=9';
import { initMisses } from './components/misses.js?v=9';
import { initRegistrations } from './components/registrations.js?v=9';
import { initConversations } from './components/conversations.js?v=9';
import { initBatch } from './components/batch.js?v=9';
import { initSettings } from './components/settings.js?v=9';
import { initFiles } from './components/files.js?v=9';
import { initSaveBar } from './components/saveBar.js?v=9';
import { initAuth } from './components/auth.js?v=9';
import { initUsers } from './components/users.js?v=9';
import { can } from './services/perms.js?v=9';
import { t, applyStatic, setUiLang } from './i18n.js?v=9';

function initToolbar() {
  const buttons = document.querySelectorAll('[data-site-lang]');
  const mark = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.siteLang === state.siteLang)));
  buttons.forEach((b) => b.addEventListener('click', () => {
    state.siteLang = b.dataset.siteLang;
    local.set(CONFIG.STORAGE.chatLang, state.siteLang);
    mark();
    emit('lang');
  }));
  mark();
  $('debug').addEventListener('change', (e) => toast(t(e.target.checked ? 'debug.on' : 'debug.off')));
  document.querySelectorAll('[data-ui-lang]').forEach((b) => b.addEventListener('click', () => setUiLang(b.dataset.uiLang)));
}

/** Unanswered-questions badge on the Chatbot menu item. */
function initBadge() {
  const paint = () => {
    const n = state.chatbotLoaded ? visibleMisses().length : 0;
    $('nav-miss').hidden = !n;
    $('nav-miss').textContent = n;
  };
  ['loaded', 'misses'].forEach((ev) => on(ev, paint));
}

/** The chatbot section shows the unlock box while the chatbot server still needs the password. */
function initBotLock() {
  const paint = () => {
    const locked = state.auth.chatbot !== 'on';
    $('bot-lock').hidden = !locked;
    $('bot-tools').hidden = locked;
    $('bot-layout').hidden = locked;
  };
  on('auth', paint);
  paint();
  // "Read-only" notes disappear once the website scripts accept this sign-in.
  const ro = () => document.querySelectorAll('.ro-note').forEach((n) => { n.hidden = state.auth.site === 'on'; });
  on('auth', ro);
  ro();
}

applyStatic();
initTabs();
initNav();
initToolbar();
initBadge();
initBotLock();
initOverview();
initRegsPage();
initContent();
initLogo();
initMedia();
initFeedback();
initChat();
initFaqEditor();
initMisses();
initRegistrations();
initConversations();
initBatch();
initSettings();
initFiles();
initSaveBar();
initUsers();
initAuth();

/** "View only" sections: edit controls are hidden (the scripts refuse edits anyway: `forbidden`). */
function applyReadOnly() {
  for (const sec of ['content', 'coaches', 'feedback']) {
    const panel = document.querySelector(`[data-section-panel="${sec}"]`);
    const ro = can(sec) && !can(sec, 'edit');
    panel.toggleAttribute('data-readonly', ro);
    let note = panel.querySelector('.view-only');
    if (!note) { note = document.createElement('div'); note.className = 'note view-only'; panel.prepend(note); }
    note.textContent = t('perm.viewOnly');
    note.hidden = !ro;
  }
}
on('auth', applyReadOnly);
on('ui-lang', applyReadOnly);
applyReadOnly();
