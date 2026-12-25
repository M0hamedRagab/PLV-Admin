/**
 * Shared state + a tiny event bus. Components read `state` and re-render on the events they care about:
 *   loaded       chatbot data came from the sheet (the chatbot section re-renders)
 *   public       public website data (branches, coaches, gallery, reviews, health) changed
 *   faq          FAQ rows were added / removed / imported (the list re-renders)
 *   faq:edit     a field was typed in (only the bot is rebuilt; the list keeps focus)
 *   misses       the unanswered-questions list changed
 *   settings     the bot name changed
 *   regs         a test registration was added
 *   log          the conversation log was loaded
 *   tab          a chatbot tab was selected (detail = its name)
 *   section      a dashboard section was opened (detail = its name)
 *   dirty        unsaved FAQ changes appeared / were saved or discarded
 *   lang         the language of the test chat changed
 *   ui-lang      the dashboard language changed
 *   bot          the bot files finished loading (or failed)
 *   auth:expired a password / token stopped working (detail.source = 'chatbot' | 'site')
 *   auth         what this sign-in can do changed (state.auth)
 *   admin        website admin data changed (registrations, content, feedback, emails)
 */
import { CONFIG } from './config.js?v=9';
import { local } from './core/storage.js?v=9';

export const state = {
  // Chatbot data as last read from / saved to the bot sheet.
  server: { faq: [], version: '', misses: [], settings: {}, areas: [], coaches: [] },
  chatbotLoaded: false,
  // Being edited here (saved with "Save to the sheet").
  draft: [],
  draftSettings: {},
  dirty: false,
  // Unanswered questions turned into FAQ rows: removed from the list after the next successful save.
  fromMiss: new Set(),
  hiddenMisses: new Set(),
  // Test-chat registrations (memory only, never sent).
  regs: [],
  // Conversation log (loaded when its tab is opened). null = not loaded yet.
  log: null,
  logTotal: 0,
  siteLang: local.get(CONFIG.STORAGE.chatLang) === 'ar' ? 'ar' : 'en',
  // Public website data, read exactly like the website reads it. null = not loaded yet.
  pub: { areas: null, coaches: null, gallery: null, texts: null, reviews: null, errors: {}, health: {} },
  // What this sign-in can do:
  //   site    'on' (token for the registration / content / feedback scripts) | 'off' (scripts without admin actions yet) | 'denied'
  //   chatbot 'on' | 'locked' (needs the password again, e.g. after a refresh) | 'denied'
  auth: { site: 'off', chatbot: 'locked', user: null }, // user = { name, role, perms, reveal, export, mustChange } or null (owner on old scripts)
  // Website admin data (memory only: never written to any browser storage).
  admin: {
    regs: null, regsTotal: 0, regsArea: '', regsError: '', revealed: new Map(),
    content: null, contentError: '',
    feedback: null, feedbackTotal: 0, feedbackError: '', fbRevealed: new Map(),
    emails: null,
  },
};

/** Forget every piece of admin data (sign-out). */
export function resetAdmin() {
  Object.assign(state.admin, {
    regs: null, regsTotal: 0, regsArea: '', regsError: '', revealed: new Map(),
    content: null, contentError: '', feedback: null, feedbackTotal: 0, feedbackError: '', fbRevealed: new Map(), emails: null,
  });
}

const bus = new EventTarget();
export const on = (name, handler) => bus.addEventListener(name, (e) => handler(e.detail));
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));

export function setDirty(value) {
  if (state.dirty === value) return;
  state.dirty = value;
  emit('dirty', value);
}

export const clone = (value) => JSON.parse(JSON.stringify(value));
export const visibleMisses = () => state.server.misses.filter((m) => !state.hiddenMisses.has(m.id));
export const savedFaqIds = () => new Set(state.server.faq.map((r) => r.id));

export function botName(lang) {
  const s = state.draftSettings;
  return (lang === 'ar' ? s.botName_ar : s.botName_en) || s.botName_en || s.botName_ar || '';
}
