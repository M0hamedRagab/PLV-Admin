/**
 * Generic editor for one tab of the website content sheet (Areas, Coaches, Gallery).
 * The whole tab is edited as a draft and saved in one request (saveContent): rows not sent are removed.
 * Only fields that exist BOTH in the allowed list (the contract) and in the sheet's row-1 titles are shown and sent.
 */
import { h, empty } from '../core/dom.js?v=9';
import { toast, busy } from '../core/ui.js?v=9';
import { state, on, clone } from '../state.js?v=9';
import { saveContent, isTrue } from '../services/admin.js?v=9';
import { errorText } from '../services/api.js?v=9';
import { t } from '../i18n.js?v=9';

const safeImg = (src) => (/^https:\/\//i.test(src || '') ? src : '');

/**
 * fields: [{ key, type: 'text'|'textarea'|'bool'|'number'|'select'|'image', options?, rtl?, full?, newOnly? }]
 * newRow(rows) → a new row object; title(row) / sub(row) → summary text; badge(row) → [label, cls] | null
 */
export function tabEditor({ tab, root, fields, newRow, title, sub, badge, hint }) {
  let draft = null; // [{ ...row, _new?: true }]
  let dirty = false;
  let open = new Set();
  let error = '';

  const part = () => state.admin.content?.[tab];
  const activeFields = () => {
    const cols = new Set(part()?.columns || []);
    return fields.filter((f) => cols.has(f.key));
  };

  function fromServer() {
    draft = (part()?.rows || []).map((r) => {
      const row = { ...r };
      for (const f of fields) if (f.type === 'bool') row[f.key] = isTrue(r[f.key]);
      return row;
    });
    dirty = false;
    error = '';
  }

  let barEl = null;
  const markDirty = () => { if (!dirty) { dirty = true; paintBar(); } };

  function input(row, f) {
    const v = row[f.key];
    let el;
    if (f.type === 'bool') {
      el = h('input', { type: 'checkbox' });
      el.checked = !!v;
      el.addEventListener('change', () => { row[f.key] = el.checked; markDirty(); });
      return h('label', { class: 'switch' }, [el, t(`col.${f.key}`)]);
    }
    if (f.type === 'select') {
      el = h('select', {}, f.options.map((o) => h('option', { value: o, text: o ? t(`opt.${f.key}.${o}`) : '—' })));
      el.value = v ?? '';
    } else if (f.type === 'textarea') {
      el = h('textarea', { dir: f.rtl ? 'rtl' : 'auto', rows: 3, maxlength: 400 });
      el.value = v ?? '';
    } else {
      el = h('input', {
        type: f.type === 'number' ? 'number' : 'text', dir: f.rtl ? 'rtl' : f.type === 'image' ? 'ltr' : 'auto',
        maxlength: 400, readonly: f.newOnly && !row._new ? true : null,
      });
      el.value = v ?? '';
    }
    el.addEventListener('input', () => { row[f.key] = el.value; markDirty(); });
    el.addEventListener('change', () => { row[f.key] = el.value; markDirty(); });
    const parts = [t(`col.${f.key}`), el];
    if (f.type === 'image' && safeImg(v)) parts.push(h('img', { class: 'thumb', src: safeImg(v), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }));
    return h('label', { class: `field${f.full || f.type === 'textarea' ? ' full' : ''}` }, parts);
  }

  function card(row) {
    const id = row.id || '';
    const b = badge ? badge(row) : null;
    const details = h('details', { class: `rowcard${row._new ? ' is-new' : ''}` }, [
      h('summary', {}, [
        h('span', { class: 'rowcard__id', text: id || '—' }),
        h('span', { class: 'rowcard__title', dir: 'auto', text: title(row) || t('row.untitled') }),
        sub ? h('span', { class: 'rowcard__sub', dir: 'auto', text: sub(row) }) : null,
        b ? h('span', { class: `pill ${b[1]}`, text: b[0] }) : null,
      ]),
      h('div', { class: 'rowcard__body' }, [
        h('div', { class: 'grid' }, activeFields().filter((f) => f.type !== 'bool').map((f) => input(row, f))),
        h('div', { class: 'bar' }, [
          ...activeFields().filter((f) => f.type === 'bool').map((f) => input(row, f)),
          h('button', {
            type: 'button', class: 'btn btn--danger btn--sm', text: t('row.delete'),
            onclick: () => {
              if (!confirm(t('row.confirmDelete', { id: id || title(row) || '' }))) return;
              draft = draft.filter((r) => r !== row);
              dirty = true;
              render();
            },
          }),
        ]),
      ]),
    ]);
    if (open.has(row)) details.open = true;
    details.addEventListener('toggle', () => { if (details.open) open.add(row); else open.delete(row); });
    return details;
  }

  async function save(button) {
    const allowed = activeFields();
    const rows = draft.map((r) => Object.fromEntries(allowed.map((f) => [f.key, f.type === 'bool' ? !!r[f.key] : String(r[f.key] ?? '').trim()])));
    const ids = new Set();
    for (const r of rows) {
      if (!/^[A-Za-z0-9_-]{1,20}$/.test(r.id)) { error = t('row.badId', { id: r.id || '—' }); render(); return; }
      if (ids.has(r.id)) { error = t('row.dupId', { id: r.id }); render(); return; }
      ids.add(r.id);
    }
    await busy(button, async () => {
      try {
        const count = await saveContent(tab, rows);
        fromServer();
        open = new Set();
        toast(t('row.saved', { count }));
      } catch (err) {
        error = err.code === 'conflict' ? t('row.conflict') : errorText(err);
      }
      render();
    }, t('save.saving'));
  }

  function paintBar() {
    if (!barEl) return;
    const saveBtn = h('button', { type: 'button', class: 'btn btn--primary btn--sm', text: t('row.save'), disabled: !dirty });
    saveBtn.addEventListener('click', () => save(saveBtn));
    barEl.replaceChildren(...[
      h('button', {
        type: 'button', class: 'btn btn--ghost btn--sm', text: t('row.add'),
        onclick: () => { const r = { ...newRow(draft), _new: true }; draft.unshift(r); open.add(r); dirty = true; render(); },
      }),
      saveBtn,
      dirty ? h('button', { type: 'button', class: 'btn btn--ghost btn--sm', text: t('row.discard'), onclick: () => { fromServer(); render(); } }) : null,
      dirty ? h('span', { class: 'pill pill--warn', text: t('row.unsaved') }) : null,
    ].filter(Boolean));
  }

  function render() {
    if (!part()) {
      root.replaceChildren(empty(state.admin.contentError ? t('load.error', { msg: state.admin.contentError }) : t('kpi.loading')));
      return;
    }
    if (!draft) fromServer();
    barEl = h('div', { class: 'bar' });
    paintBar();
    root.replaceChildren(
      hint ? h('p', { class: 'hint', text: hint() }) : '',
      barEl,
      error ? h('p', { class: 'form-err', role: 'alert', text: error }) : '',
      draft.length ? h('div', { class: 'rows' }, draft.map(card)) : empty(t('row.none')),
    );
  }

  on('admin', (what) => { if (what === 'content' && !dirty) { draft = null; render(); } });
  on('ui-lang', render);
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  render();
  return { get dirty() { return dirty; }, render };
}

/** Next free id like L004 / C012 / G031 for a prefix. */
export function nextId(rows, prefix) {
  const n = rows.reduce((max, r) => {
    const m = String(r.id || '').match(new RegExp(`^${prefix}(\\d+)$`));
    return m ? Math.max(max, parseInt(m[1], 10)) : max;
  }, 0) + 1;
  return `${prefix}${String(n).padStart(3, '0')}`;
}
export { clone };
