/**
 * The texts the website lets the dashboard edit (EDITABLE_TEXTS in the website's js/config.js), the page each one is on,
 * and their default English / Arabic wording (js/i18n.js). Both files are READ AS TEXT and parsed; nothing is run.
 *
 * EDITABLE_TEXTS may list plain keys ('hero.title1') or { key: 'hero.title1', page: 'home' }. Without a page, the page
 * is guessed from the key's first part (pageOf below).
 */
import { CONFIG } from '../config.js?v=9';

let cache = null;

const unescape = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\n/g, '\n').replace(/\\(['"\\])/g, '$1');

/** { 'hero.title1': 'Train with purpose.', ... } for one language block of i18n.js. */
function parseBlock(src) {
  const out = {};
  const re = /'([A-Za-z0-9_.]+)'\s*:\s*'((?:\\.|[^'\\])*)'/g;
  let m;
  while ((m = re.exec(src))) out[m[1]] = unescape(m[2]);
  return out;
}

async function getText(url) {
  const res = await fetch(url, { cache: 'no-store', credentials: 'omit' });
  if (!res.ok) throw new Error(String(res.status));
  return res.text();
}

/** Resolves to { keys: [...], en: {...}, ar: {...} }. Never rejects: on failure keys/defaults are empty. */
export function loadSiteTexts() {
  if (cache) return cache;
  cache = (async () => {
    const out = { keys: [], pages: {}, en: {}, ar: {} };
    try {
      const cfg = await getText(CONFIG.SITE_CONFIG_URL);
      const list = cfg.match(/EDITABLE_TEXTS\s*:\s*\[([\s\S]*?)\]/);
      if (list) {
        const body = list[1];
        for (const m of body.matchAll(/\{\s*key\s*:\s*'([A-Za-z0-9_.]+)'\s*,\s*page\s*:\s*'([a-z]+)'\s*\}/g)) {
          out.keys.push(m[1]);
          out.pages[m[1]] = m[2];
        }
        const plain = body.replace(/\{[^}]*\}/g, '');
        for (const m of plain.matchAll(/'([A-Za-z0-9_.]+)'/g)) if (!out.keys.includes(m[1])) out.keys.push(m[1]);
      }
    } catch (err) { console.warn('[PLV:dashboard texts] list', err); }
    try {
      const src = await getText(CONFIG.SITE_I18N_URL);
      const en = src.indexOf('en: {');
      const ar = src.indexOf('ar: {');
      if (en !== -1 && ar !== -1) {
        out.en = parseBlock(en < ar ? src.slice(en, ar) : src.slice(en));
        out.ar = parseBlock(en < ar ? src.slice(ar) : src.slice(ar, en));
      }
    } catch (err) { console.warn('[PLV:dashboard texts] defaults', err); }
    return out;
  })();
  return cache;
}

/** The pages the dashboard shows texts for, in menu order. "all" = on every page (menu, footer, announcement). */
export const PAGES = ['home', 'programs', 'coaches', 'coach', 'gallery', 'feedback', 'all'];

const PREFIX_PAGE = {
  hero: 'home', about: 'home', programs: 'home', why: 'home', coaches: 'home', gallery: 'home', feedback: 'home', cta: 'home',
  reg: 'programs', area: 'programs', pos: 'programs',
  chp: 'coaches', coach: 'coaches',
  gp: 'gallery',
  nav: 'all', footer: 'all', announcement: 'all', register: 'all', social: 'all', lang: 'all', skip: 'all', meta: 'all',
};

/** The page a text is on: from the website's list when it says so, otherwise guessed from the key. */
export function pageOf(key, pages = {}) {
  if (pages[key] && PAGES.includes(pages[key])) return pages[key];
  if (/^feedback\.(page|form)\./.test(key)) return 'feedback';
  return PREFIX_PAGE[key.split('.')[0]] || 'all';
}
