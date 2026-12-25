/**
 * Keeps one chatbot engine built from the current draft (so edits can be tried before saving).
 * engine.js / texts.js are imported from the SAME files the website uses (maintained with the chatbot); they are never copied here.
 */
import { CONFIG } from '../config.js?v=9';
import { state, on, emit } from '../state.js?v=9';

let mod = null; // { createEngine, tr }
let engine = null;
let timer;
let pending = false;

const url = (file) => `${CONFIG.BOT_BASE_URL}${file}?v=${CONFIG.BOT_VERSION}`;

/** Resolves when the bot files are loaded (rejects if the website's bot files cannot be reached). */
export const botReady = Promise.all([import(url('engine.js')), import(url('texts.js'))]).then(([e, x]) => {
  mod = { createEngine: e.createEngine, tr: x.tr };
  build();
  emit('bot', true);
  return true;
}).catch((err) => {
  console.error('[PLV:dashboard bot]', err);
  emit('bot', false);
  throw err;
});
botReady.catch(() => {});

const publishedFaq = () => state.draft.filter((r) => r.published !== false &&
  (String(r.answer || '').trim() || String(r.answer_ar || '').trim()));

function build() {
  if (!mod) return;
  engine = mod.createEngine({
    faq: publishedFaq(),
    areas: state.server.areas,
    coaches: state.server.coaches,
    links: {
      ...CONFIG.SITE_LINKS,
      whatsappNumber: CONFIG.CONTACT.whatsappNumber.replace(/\D/g, ''),
      socials: CONFIG.CONTACT.socials,
    },
    botName: { ar: state.draftSettings.botName_ar, en: state.draftSettings.botName_en },
    tr: mod.tr,
  });
}
const rebuildSoon = () => {
  pending = true;
  clearTimeout(timer);
  timer = setTimeout(() => { pending = false; build(); }, 150);
};

on('loaded', build);
on('faq', build);
on('settings', rebuildSoon);
on('faq:edit', rebuildSoon);

/** The current engine. Throws if the bot files are not loaded yet. */
export function getEngine() {
  if (!mod) throw new Error('bot files not loaded');
  if (!engine || pending) { clearTimeout(timer); pending = false; build(); }
  return engine;
}
export const tr = (lang, key, vars) => (mod ? mod.tr(lang, key, vars) : '');
