/**
 * Coaches & Gallery: what the website shows right now (Coaches / Gallery tabs, published rows only).
 */
import { $, h, table, empty } from '../core/dom.js?v=9';
import { CONFIG } from '../config.js?v=9';
import { state, on } from '../state.js?v=9';
import { can } from '../services/perms.js?v=9';
import { t, getUiLang } from '../i18n.js?v=9';
import { tabEditor, nextId } from './tabEditor.js?v=9';
import { isTrue as truthy } from '../services/admin.js?v=9';

const pick = (item, field) => (getUiLang() === 'ar' && item[`${field}_ar`]) || item[field] || item[`${field}_ar`] || '';
const isTrue = (v) => v === true || String(v).toLowerCase() === 'true';
const safeImg = (src) => (/^https:\/\//i.test(src || '') ? src : '');

function avatar(item) {
  const src = safeImg(item.image);
  return src ? h('img', { class: 'avatar', src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('span', { class: 'avatar', 'aria-hidden': 'true' });
}

function renderCoaches() {
  const list = $('coach-list');
  const coaches = state.pub.coaches;
  $('c-coaches').textContent = coaches ? coaches.length : '…';
  if (state.pub.errors.content) { list.replaceChildren(empty(t('load.error', { msg: state.pub.errors.content }))); return; }
  if (coaches == null) { list.replaceChildren(empty(t('kpi.loading'))); return; }
  if (!coaches.length) { list.replaceChildren(empty(t('media.noCoaches'))); return; }
  const hasHome = coaches.some((c) => 'show_on_home' in c);
  list.replaceChildren(table(['coach', 'home', 'order', 'page'].map((c) => t(`media.h.${c}`)), coaches.map((c) => h('tr', {}, [
    h('td', {}, h('div', { class: 'who' }, [avatar(c), h('div', {}, [
      h('div', { class: 'cell-strong', text: pick(c, 'name') }),
      h('div', { class: 'cell-sub', text: [c.id, pick(c, 'role')].filter(Boolean).join(' · ') }),
    ])])),
    h('td', { text: hasHome ? t(isTrue(c.show_on_home) ? 'media.yes' : 'media.no') : t('media.yes') }),
    h('td', { text: c.home_order || c.order || '—' }),
    h('td', {}, h('a', { href: `${CONFIG.SITE_URL}coach.html?c=${encodeURIComponent(c.id || '')}`, target: '_blank', rel: 'noopener noreferrer', text: t('media.open') })),
  ]))));
}

function renderGallery() {
  const list = $('gallery-list');
  const photos = state.pub.gallery;
  $('c-gallery').textContent = photos ? photos.length : '…';
  if (state.pub.errors.content) { list.replaceChildren(empty(t('load.error', { msg: state.pub.errors.content }))); return; }
  if (photos == null) { list.replaceChildren(empty(t('kpi.loading'))); return; }
  if (!photos.length) { list.replaceChildren(empty(t('media.noPhotos'))); return; }
  list.replaceChildren(h('div', { class: 'gallery' }, photos.map((p) => {
    const src = safeImg(p.src);
    return h('figure', { class: 'photo' }, [
      src ? h('img', { src, alt: pick(p, 'alt'), loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('div', { class: 'ph', text: t('media.noImage') }),
      h('figcaption', { class: 'photo__meta' }, [
        h('b', { text: p.id || '' }),
        p.category ? h('span', { class: 'pill', text: p.category }) : null,
        h('span', { dir: 'auto', text: pick(p, 'caption') || pick(p, 'alt') }),
      ]),
    ]);
  })));
}

const admin = () => can('coaches');
const CATS = ['', 'training', 'matches', 'events', 'team', 'campus'];
const pair = (key, type = 'text') => [{ key, type }, { key: `${key}_ar`, type, rtl: true }];
let coachEd = null;
let galleryEd = null;

function renderAdmin() {
  const rows = state.admin.content;
  $('c-coaches').textContent = rows ? rows.coaches.rows.length : '…';
  $('c-gallery').textContent = rows ? rows.gallery.rows.length : '…';
  if (!coachEd) {
    coachEd = tabEditor({
      tab: 'coaches', root: $('coach-list'),
      fields: [
        { key: 'id', type: 'text', newOnly: true }, { key: 'slug', type: 'text' },
        ...pair('name'), ...pair('role'),
        { key: 'kind', type: 'select', options: ['', 'head', 'assistant'] }, { key: 'order', type: 'number' },
        { key: 'image', type: 'image', full: true },
        ...pair('intro', 'textarea'), ...pair('specialization'), ...pair('experience'),
        ...pair('bio', 'textarea'), ...pair('philosophy', 'textarea'), ...pair('specializations', 'textarea'),
        ...pair('qualifications', 'textarea'), ...pair('stats', 'textarea'), ...pair('achievements', 'textarea'),
        ...pair('timeline', 'textarea'), { key: 'about_photo', type: 'image', full: true }, { key: 'photos', type: 'textarea' },
        { key: 'home_order', type: 'number' },
        { key: 'published', type: 'bool' }, { key: 'show_on_home', type: 'bool' },
      ],
      newRow: (r) => ({ id: nextId(r, 'C'), name: '', published: false }),
      title: (r) => r.name || r.name_ar, sub: (r) => r.role || r.role_ar,
      badge: (r) => (r.published ? [r.show_on_home ? t('media.onHome') : t('media.published'), 'pill--ok'] : [t('media.hidden'), '']),
      hint: () => t('media.coachesHint'),
    });
  } else coachEd.render();
  if (!galleryEd) {
    galleryEd = tabEditor({
      tab: 'gallery', root: $('gallery-list'),
      fields: [
        { key: 'id', type: 'text', newOnly: true }, { key: 'category', type: 'select', options: CATS },
        { key: 'src', type: 'image', full: true }, ...pair('alt'), ...pair('caption'),
        { key: 'order', type: 'number' }, { key: 'published', type: 'bool' },
      ],
      newRow: (r) => ({ id: nextId(r, 'G'), src: '', category: '', published: false }),
      title: (r) => r.caption || r.alt || r.src, sub: (r) => (r.category ? t(`opt.category.${r.category}`) : ''),
      badge: (r) => (r.published ? [t('media.published'), 'pill--ok'] : [t('media.hidden'), '']),
      hint: () => t('media.galleryHint'),
    });
  } else galleryEd.render();
}

function render() {
  if (admin()) { renderAdmin(); return; }
  coachEd = null; galleryEd = null;
  renderCoaches(); renderGallery();
}

export function initMedia() {
  render();
  on('public', () => { if (!admin()) render(); });
  on('auth', render);
  on('admin', (what) => { if (what === 'content' && admin()) { $('c-coaches').textContent = state.admin.content?.coaches.rows.length ?? '…'; $('c-gallery').textContent = state.admin.content?.gallery.rows.length ?? '…'; } });
  on('ui-lang', () => { if (!admin()) render(); });
}
export { truthy };
