/**
 * Accessible tab groups (WAI-ARIA pattern): click, or arrow keys / Home / End when a tab has focus.
 * Every [role=tablist][data-group] on the page is one group. The chatbot group also emits 'tab' (its tab name).
 */
import { emit } from '../state.js?v=9';

const groupEl = (group) => document.querySelector(`[role="tablist"][data-group="${group}"]`);
const tabsOf = (list) => [...list.querySelectorAll('[role="tab"]')];

export function selectGroupTab(group, name, { focus = false } = {}) {
  const list = groupEl(group);
  if (!list) return;
  for (const tab of tabsOf(list)) {
    const active = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (panel) panel.hidden = !active;
  }
  emit(`tab:${group}`, name);
  if (group === 'chatbot') emit('tab', name);
}

/** Chatbot tabs (used by the FAQ editor and the save bar). */
export const selectTab = (name, opts) => selectGroupTab('chatbot', name, opts);

export function initTabs() {
  for (const list of document.querySelectorAll('[role="tablist"][data-group]')) {
    const group = list.dataset.group;
    for (const tab of tabsOf(list)) {
      tab.addEventListener('click', () => selectGroupTab(group, tab.dataset.tab));
      tab.addEventListener('keydown', (e) => {
        const tabs = tabsOf(list);
        const i = tabs.indexOf(tab);
        const rtl = document.documentElement.dir === 'rtl';
        const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
        let next = null;
        if (step) next = tabs[(i + step + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); selectGroupTab(group, next.dataset.tab, { focus: true }); }
      });
    }
  }
}
