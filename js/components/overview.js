/**
 * Overview: key numbers (each opens its section), what needs attention, and whether each Apps Script answers.
 */
import { $, h } from '../core/dom.js?v=9';
import { state, on, visibleMisses } from '../state.js?v=9';
import { isTrue } from '../services/admin.js?v=9';
import { t } from '../i18n.js?v=9';

const count = (list) => (list == null ? t('kpi.loading') : String(list.length));

function kpi(go, key, value) {
  return h('button', { type: 'button', class: 'kpi', 'data-go': go }, [
    h('span', { class: 'kpi__label', text: t(`kpi.${key}`) }),
    h('span', { class: 'kpi__value', text: value }),
    h('span', { class: 'kpi__src', text: t(`kpi.${key}.src`) }),
  ]);
}

const WEEK = 7 * 24 * 3600 * 1000;
const fbWaiting = () => (state.admin.feedback || []).filter((r) => String(r.visibility || '').toLowerCase() !== 'visible').length;
const fbFollow = () => (state.admin.feedback || []).filter((r) => isTrue(r.followUpRequired) && r.followUpStatus !== 'Resolved').length;
const regsWeek = () => (state.admin.regs || []).filter((r) => Date.now() - new Date(r.at).getTime() < WEEK).length;

function renderKpis() {
  const bot = state.chatbotLoaded;
  const site = state.auth.site === 'on';
  const published = state.server.faq.filter((r) => r.published !== false).length;
  $('kpis').replaceChildren(...[
    kpi('chatbot', 'misses', bot ? String(visibleMisses().length) : t('kpi.loading')),
    kpi('chatbot', 'faq', bot ? String(published) : t('kpi.loading')),
    kpi('content', 'areas', count(state.pub.areas)),
    kpi('coaches', 'coaches', count(state.pub.coaches)),
    kpi('coaches', 'photos', count(state.pub.gallery)),
    kpi('feedback', 'reviews', count(state.pub.reviews)),
    site ? kpi('registrations', 'regsWeek', state.admin.regs ? String(regsWeek()) : t('kpi.loading')) : kpi('registrations', 'regs', t('kpi.na')),
    site ? kpi('feedback', 'fbWaiting', state.admin.feedback ? String(fbWaiting()) : t('kpi.loading')) : null,
  ].filter(Boolean));
}

function todo(go, key, vars) {
  return h('button', { type: 'button', class: 'todo', 'data-go': go }, [
    h('span', {}, [h('b', { text: t(`todo.${key}`, vars) }), h('small', { text: t(`todo.${key}.sub`) })]),
    h('span', { 'aria-hidden': 'true', text: document.documentElement.dir === 'rtl' ? '←' : '→' }),
  ]);
}

function renderAttention() {
  const items = [];
  if (state.chatbotLoaded) {
    const n = visibleMisses().length;
    if (n) items.push(todo('chatbot', 'misses', { n }));
    if (!state.server.faq.length) items.push(todo('chatbot', 'noFaq'));
    if (!state.server.settings.botName_en && !state.server.settings.botName_ar) items.push(todo('chatbot', 'noName'));
  }
  if (state.auth.chatbot !== 'on') items.push(todo('chatbot', 'botLocked'));
  if (state.pub.areas && !state.pub.areas.length && !state.pub.errors.content) items.push(todo('content', 'noAreas'));
  if (state.auth.site === 'on') {
    const w = fbWaiting();
    const f = fbFollow();
    if (f) items.push(todo('feedback', 'fbFollow', { n: f }));
    if (w) items.push(todo('feedback', 'fbWaiting', { n: w }));
  } else items.push(todo('registrations', state.auth.site === 'denied' ? 'siteDenied' : 'waiting'));
  if (!items.length) items.push(h('p', { class: 'hint hint--inline', text: t('todo.none') }));
  $('attention').replaceChildren(...items);
}

function healthRow(key) {
  const hs = state.pub.health[key] || { status: 'checking' };
  const info = hs.info || {};
  const sub = [
    info.version ? t('health.version', { v: info.version }) : '',
    key === 'chatbot' && info.activeAreas != null ? t('health.areas', { n: info.activeAreas }) : '',
  ].filter(Boolean).join(' · ');
  const pill = { ok: ['pill pill--ok', 'health.ok'], down: ['pill pill--warn', 'health.down'], checking: ['pill', 'health.checking'] }[hs.status];
  return h('div', { class: 'health' }, [
    h('span', {}, [h('b', { text: t(`health.${key}`) }), sub ? h('small', { text: sub }) : null]),
    h('span', { class: pill[0], text: t(pill[1]) }),
  ]);
}

function render() {
  renderKpis();
  renderAttention();
  $('health').replaceChildren(...['chatbot', 'site', 'feedback'].map(healthRow));
}

export function initOverview() {
  render();
  ['loaded', 'public', 'misses', 'faq', 'settings', 'ui-lang', 'auth', 'admin'].forEach((ev) => on(ev, render));
}
