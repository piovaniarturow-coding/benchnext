import { strings } from './i18n.js';

const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const state = {
  lang: localStorage.getItem('bn-language') === 'it' ? 'it' : 'en',
  session: null, view: 'workbench', tab: 'overview', list: [], batch: null, analysis: null, answer: '', report: null,
  active: localStorage.getItem('bn-batch') || '', pending: false, menu: false
};
const currencies = ['EUR', 'USD', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY'];
const paths = {
  workbench: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',
  batches: 'M3 7h7l2 2h9v11H3zM3 7V4h7l2 2h7v3',
  settings: 'M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4m-6 2v4',
  plus: 'M12 5v14M5 12h14', import: 'M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4',
  export: 'M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4', flask: 'M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8',
  clock: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  monitor: 'M4 5h16v11H4zM2 20h20M8 16l-1 4m9-4 1 4',
  chart: 'M4 19V5m0 14h16M7 14l4-4 3 3 5-6', chip: 'M6 6h12v12H6zM9 9h6v6H9zM9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
  check: 'm5 12 4 4L19 6', fail: 'm6 6 12 12M18 6 6 18', login: 'M14 4h6v16h-6M3 12h12m-4-4 4 4-4 4',
  ai: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3', menu: 'M4 6h16M4 12h16M4 18h16',
  more: 'M5 12h.01M12 12h.01M19 12h.01', pen: 'm7 17-3 1 1-4L16 3l4 4L9 18M13 6l4 4',
  search: 'M10 17a7 7 0 1 1 0-14 7 7 0 0 1 0 14Zm5 0 5 4'
};
const ico = (name, size = 18) => '<svg class="icon" aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>';
function tx(key, values = {}) {
  return (strings[state.lang][key] ?? strings.en[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const t = (key, values) => e(tx(key, values));
const locale = () => state.lang === 'it' ? 'it-IT' : 'en-GB';
const ws = () => state.session?.workspace;
const writable = () => ws()?.license.write;
const money = (amount, compact = false) => new Intl.NumberFormat(locale(), {
  style: 'currency', currency: ws()?.settings.currency ?? 'EUR', ...(compact ? { maximumFractionDigits: 0 } : {})
}).format(amount);
const number = value => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value);
const minute = value => number(value) + ' ' + tx('min');
const percent = value => new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 }).format(value);
const date = (value, time = false) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', ...(time ? { timeStyle: 'short' } : {}) }).format(value);
const path = (extra = '') => '/batches/' + state.batch.id + extra;
const disabled = condition => condition ? ' disabled' : '';
const selected = condition => condition ? ' selected' : '';
const btn = (action, label, icon = '', style = 'secondary', extra = '') =>
  '<button type="button" class="button ' + style + '" data-action="' + action + '" ' + extra + '>' + (icon ? ico(icon) : '') + t(label) + '</button>';
const brand = '<div class="brand"><img src="/icon.svg" width="34" height="34" alt=""><strong>Bench<span>Next</span></strong></div>';
const language = () => '<select class="locale" aria-label="' + t('language') + '" data-language><option value="en"' + selected(state.lang === 'en') + '>EN</option><option value="it"' + selected(state.lang === 'it') + '>IT</option></select>';
function themeChoice() {
  const current = window.benchTheme.get();
  return '<label class="theme-control"><span class="theme-glyph" aria-hidden="true">' + ico('monitor', 16) +
    '</span><select data-theme-choice aria-label="' + t('theme') + '">' +
    ['system', 'light', 'dark'].map(mode => '<option value="' + mode + '"' + selected(current === mode) + '>' +
    t(mode === 'system' ? 'themeSystem' : mode === 'light' ? 'themeLight' : 'themeDark') + '</option>').join('') + '</select></label>';
}
const statusLabel = value => value === 'personal' ? 'personalState' : value;
const condBadge = value => '<span class="condition ' + value + '">' + t(value === 'failed' ? 'failedState' : value) + '</span>';
let fieldIndex = 0;
function field(label, inner, hint = '') {
  const id = 'field-' + ++fieldIndex;
  const control = inner.replace(/^<(input|select|textarea)\b/, (tag) => tag + ' aria-labelledby="' + id + '"' +
    (hint ? ' aria-describedby="' + id + '-hint"' : ''));
  return '<label class="field"><span id="' + id + '">' + t(label) + '</span>' + control +
    (hint ? '<small id="' + id + '-hint">' + t(hint) + '</small>' : '') + '</label>';
}
const input = (name, value, extra = '') => '<input name="' + name + '" value="' + e(value) + '" ' + extra + '>';
const numeric = (name, value, max, min = 0) => input(name, value, 'type="number" required min="' + min + '" max="' + max + '" step="any"');
const option = (value, label, current) => '<option value="' + e(value) + '"' + selected(value === current) + '>' + e(label) + '</option>';
const empty = (label, icon = 'flask') => '<div class="empty"><span class="empty-icon">' + ico(icon, 24) + '</span><p>' + t(label) + '</p></div>';
const sectionHead = (title, text = '', actions = '') => '<div class="section-head"><div><h2>' + t(title) + '</h2>' +
  (text ? '<p>' + t(text) + '</p>' : '') + '</div>' + (actions ? '<div class="actions">' + actions + '</div>' : '') + '</div>';
const table = (headings, rows) => '<div class="table-wrap"><table><thead><tr>' + headings.map(h => '<th scope="col">' + (h ? t(h) : '') + '</th>').join('') +
  '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
let noticeTimer, loadVersion = 0;

function tell(key, type = 'success', detail = '') {
  clearTimeout(noticeTimer);
  notice.className = 'notice ' + type;
  notice.textContent = tx(key) + (detail ? ' (' + detail + ')' : '');
  noticeTimer = setTimeout(() => { notice.className = ''; notice.textContent = ''; }, 6500);
}
function hideDialog() { app.querySelector('dialog[open]')?.close(); }

async function api(url, method = 'GET', payload) {
  let res;
  try {
    res = await fetch('/api' + url, { method, ...(payload ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {}) });
  } catch { throw { key: 'network' }; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.error === 'sign_in') {
      state.session = { setup: false, workspace: null };
      state.batch = null; state.analysis = null; state.answer = ''; state.report = null; state.list = [];
      render();
    }
    if (data.error === 'license_expired') {
      state.session = await api('/session');
      state.analysis = null;
      render();
    }
    throw { key: data.error || 'server_error', detail: data.detail };
  }
  return data;
}
function error(err) {
  const form = app.querySelector('dialog[open] form');
  if (!form) return tell(err.key ?? 'server_error', 'danger', err.detail);
  const alert = form.querySelector('.form-error') ?? Object.assign(document.createElement('p'), { className: 'form-error' });
  alert.setAttribute('role', 'alert');
  alert.textContent = tx(err.key ?? 'server_error') + (err.detail ? ' (' + err.detail + ')' : '');
  if (!alert.isConnected) form.prepend(alert);
}

async function getList() {
  state.list = await api('/batches');
}
async function loadBatch(id, tab = 'overview') {
  const token = ++loadVersion;
  state.active = id; state.tab = tab; state.pending = true; state.analysis = null; state.answer = ''; state.report = null;
  if (state.batch?.id !== id) state.batch = null;
  localStorage.setItem('bn-batch', id);
  render();
  try {
    const batch = await api('/batches/' + id);
    if (token !== loadVersion) return;
    state.batch = batch;
    if (writable()) {
      const analysis = await api('/batches/' + id + '/analysis');
      if (token === loadVersion) state.analysis = analysis;
    }
  } finally {
    if (token === loadVersion) { state.pending = false; render(); }
  }
}
async function start() {
  state.session = await api('/session');
  if (ws()) {
    await getList();
    state.active = (state.list.find(b => b.id === state.active) ?? state.list[0])?.id ?? '';
    if (state.active) return loadBatch(state.active);
  }
  render();
}

function gate() {
  const { setup, remoteSetup } = state.session;
  return '<div class="gate"><section class="gate-brand">' + brand +
    '<div class="gate-story"><div class="gate-symbol"><span></span>' + ico('chip', 104) + '</div><h1>' + t('productLead') +
    '</h1><p>' + t('productText') + '</p></div></section><main class="gate-main"><div class="gate-language">' + themeChoice() + language() +
    '</div><section class="gate-form"><h2>' + t(setup ? 'setupTitle' : 'signTitle') + '</h2><p>' + t(setup ? 'setupText' : 'signText') + '</p>' +
    '<form data-form="' + (setup ? 'setup' : 'login') + '">' +
    (setup ? field('name', input('name', '', 'required maxlength="100" autocomplete="organization"')) : '') +
    field('password', input('password', '', 'required type="password" minlength="12" maxlength="128" autocomplete="' + (setup ? 'new-password' : 'current-password') + '"'), setup ? 'passwordHint' : '') +
    (setup ? '<fieldset><legend>' + t('mode') + '</legend><div class="mode-choice">' +
      ['personal', 'business'].map((mode, i) => '<label><input type="radio" name="mode" value="' + mode + '"' + (i ? '' : ' checked') + '><span><b>' + t(mode) + '</b><small>' + t(mode + 'Hint') + '</small></span></label>').join('') +
      '</div></fieldset>' +
      (remoteSetup ? field('setupToken', input('token', '', 'required type="password" autocomplete="off"')) : '') +
      '<label class="check"><input type="checkbox" name="demo" checked><span>' + t('sampleOnboarding') + '</span></label>' +
      '<label class="check"><input type="checkbox" name="terms" required><span>' + t('terms') + ' <a href="' + (state.lang === 'it' ? '/TERMINI.txt' : '/LICENSE.txt') + '" target="_blank" rel="noopener">' + t('termsLink') + '</a></span></label>' : '') +
    '<button type="submit" class="button primary gate-submit">' + t(setup ? 'createWorkspace' : 'signIn') + '</button></form></section></main></div>';
}
function navButton(view, label, icon) {
  return '<button type="button" class="nav-link ' + (state.view === view ? 'active' : '') + '" data-action="navigate" data-view="' + view + '"' +
    (state.view === view ? ' aria-current="page"' : '') + '>' + ico(icon) + t(label) + '</button>';
}
function shell(content) {
  const w = ws();
  return '<div class="shell"><aside class="sidebar ' + (state.menu ? 'open' : '') + '">' + brand +
    '<div class="side-main"><nav aria-label="' + t('workspace') + '">' +
    navButton('workbench', 'workbench', 'workbench') + navButton('batches', 'batchLibrary', 'batches') + navButton('settings', 'settings', 'settings') +
    '</nav></div><div class="side-bottom"><div class="side-workspace"><span class="avatar">' + e(w.name.slice(0, 2).toUpperCase()) + '</span>' +
    '<div><b>' + e(w.name) + '</b><small>' + t(statusLabel(w.license.state)) + '</small></div></div>' +
    btn('logout', 'signOut', 'login', 'side-signout') + '</div></aside>' +
    '<div class="main-shell"><header class="topbar"><div class="breadcrumb"><button type="button" class="icon-button menu-toggle" data-action="menu" aria-label="' + t('openMenu') + '" aria-expanded="' + state.menu + '">' + ico('menu') + '</button>' +
    '<span>' + t(state.view === 'batches' ? 'batchLibrary' : state.view) + '</span>' +
    (state.view === 'workbench' && state.batch ? '<span class="crumb-divider" aria-hidden="true">/</span><strong>' + e(state.batch.name) + '</strong>' : '') +
    '</div><div class="top-actions">' + themeChoice() + language() + '</div></header>' +
    '<main class="main-content">' + (!writable() ? '<div class="locked" role="status">' + ico('lock') + '<span>' + t('readOnly') + '</span>' +
      (state.view !== 'settings' ? btn('navigate', 'license', '', 'quiet', 'data-view="settings"') : '') + '</div>' : '') +
    content + '</main></div></div>';
}
function batchActions() {
  return btn('import', 'import', 'import', 'secondary', disabled(!writable())) +
    btn('new', 'newBatch', 'plus', 'primary', disabled(!writable()));
}
function batchList() {
  return '<div class="page-head"><div><h1>' + t('allBatches') + '</h1></div><div class="actions">' + batchActions() + '</div></div>' +
    '<section class="card library">' + (state.list.length ? state.list.map(b => '<button class="batch-row" type="button" data-action="open" data-id="' + e(b.id) + '"><span class="tile-icon">' + ico('batches', 22) +
      '</span><span class="batch-row-title"><strong>' + e(b.name) + '</strong><span>' + t('numberOfDevices', { n: b.devices }) + ' · ' + t('numberOfParts', { n: b.parts }) + '</span></span>' +
      '<span class="batch-unknown">' + t('untestedCount', { n: b.unknown }) + '</span><span class="muted">' + e(date(b.updated)) + '</span><span class="row-open">' + t('open') + '</span></button>').join('')
      : empty('listEmpty', 'batches')) + '</section>';
}
function workbench() {
  const b = state.batch;
  if (!b) {
    if (state.pending) return '<p role="status">' + t('running') + '</p>';
    return '<div class="page-head"><h1>' + t('workbench') + '</h1></div><section class="card start">' +
      '<div class="start-icon">' + ico('batches', 38) + '</div><h2>' + t('start') + '</h2><p>' + t('startText') + '</p><div class="actions">' + batchActions() +
      btn('sample', 'demo', 'flask', 'secondary', disabled(!writable())) + '</div></section>';
  }
  const tabs = [['overview', 'overview'], ['plan', 'plan'], ['devices', 'devices'], ['inventory', 'inventory'], ['history', 'history'], ['hardware', 'hardware'], ['ai', 'ai']];
  const current = { overview, plan, devices, inventory, history, hardware, ai }[state.tab];
  return '<div class="page-head"><div><h1>' + e(b.name) + '</h1><p>' +
    t('numberOfDevices', { n: b.devices.length }) + ' <span aria-hidden="true">·</span> ' +
    t('numberOfParts', { n: b.parts.length }) + ' <span aria-hidden="true">·</span> ' +
    t('untestedCount', { n: [...b.parts, ...b.devices].filter(x => x.state === 'unknown').length }) + '</p></div>' +
    '<div class="actions"><details class="utility"><summary class="button secondary">' + ico('export') + t('export') + '</summary><div class="utility-list">' +
    btn('exportJson', 'exportJson', '', 'quiet') + btn('exportPlan', 'exportPlan', '', 'quiet', disabled(!state.analysis)) + '</div></details>' +
    '<details class="utility"><summary class="button secondary icon-button" aria-label="' + t('edit') + '">' + ico('more') + '</summary><div class="utility-list">' +
    btn('rename', 'rename', 'pen', 'quiet', disabled(!writable())) + btn('deleteBatch', 'deleteBatch', '', 'quiet danger-text', disabled(!writable())) + '</div></details>' +
    btn('new', 'newBatch', 'plus', 'primary', disabled(!writable())) + '</div></div>' +
    '<nav class="tabs" aria-label="' + t('currentBatch') + '">' + tabs.map(([id, label]) =>
      '<button type="button" data-action="tab" data-tab="' + id + '" class="' + (state.tab === id ? 'selected' : '') + '"' +
      (state.tab === id ? ' aria-current="page"' : '') + '>' + (id === 'ai' || id === 'hardware' ? ico(id === 'ai' ? 'ai' : 'chip', 15) : '') + t(label) + '</button>').join('') +
    '</nav>' + current();
}
function metric(icon, label, value, sub = '') {
  return '<div class="card metric"><span class="tile-icon">' + ico(icon, 19) + '</span><div><div class="metric-label">' + t(label) +
    '</div><strong>' + e(value) + '</strong>' + (sub ? '<small>' + e(sub) + '</small>' : '') + '</div></div>';
}
function overview() {
  const a = state.analysis;
  if (!a) return state.pending ? '<p role="status">' + t('running') + '</p>' : '<section class="card">' + empty('readOnly', 'lock') + '</section>';
  const p = a.plan;
  const repaired = p.rows.filter(r => r.action === 'repair').length;
  const next = a.tests[0];
  const latest = state.batch.history.at(-1);
  return '<div class="metrics">' + metric('chart', 'value', money(p.total), '+' + money(p.uplift) + ' · ' + tx('uplift')) +
    metric('monitor', 'repairable', repaired + ' / ' + state.batch.devices.length) +
    metric('clock', 'budget', minute(a.remaining), tx('timeRecorded', { time: minute(state.batch.history.reduce((sum, item) => sum + item.minutes, 0)) })) + '</div>' +
    '<div class="dashboard-grid"><section class="next-card">' + (next ? nextTest(next) :
      '<div class="next-heading"><span class="next-icon">' + ico('flask', 23) + '</span><span>' + t('next') +
      '</span></div><h2>' + t('none') + '</h2><p>' + t('noneText') + '</p>') + '</section>' +
    '<section class="card snapshot">' + sectionHead('plan') +
    '<div class="value-track" aria-hidden="true"><progress max="' + Math.max(1, p.total) + '" value="' + Math.max(0, p.baseline) + '"></progress></div>' +
    '<div class="snapshot-price"><span>' + t('baseline') + '</span><strong>' + e(money(p.baseline)) + '</strong></div>' +
    '<div class="snapshot-price"><span>' + t('uplift') + '</span><strong>+' + e(money(p.uplift)) + '</strong></div>' +
    '<div class="snapshot-price total"><span>' + t('value') + '</span><strong>' + e(money(p.total)) + '</strong></div>' +
    '<p class="plan-proof">' + ico(p.exact ? 'check' : 'clock', 15) + (p.exact ? t('exact') : t('bounded', { gap: money(p.gap) })) +
    '</p>' + btn('tab', 'viewPlan', '', 'secondary', 'data-tab="plan"') + '</section></div>' +
    '<section class="card queue">' + sectionHead('diagnosis', 'diagnosisText') +
    (a.tests.length ? table(['rank', 'subject', 'testTime', 'probability', 'expected', ''], a.tests.map((r, i) =>
      '<tr><td class="rank">' + (i + 1) + '</td><td><strong>' + e(r.id) + '</strong><small>' + t(r.field === 'parts' ? 'nextPart' : 'nextDevice') +
      '</small>' + (r.follow ? '<small>' + t('followIfPass', r.follow) + '</small>' : '') + '</td><td>' + e(minute(r.firstMinutes ?? r.minutes)) + '</td><td>' + e(percent(r.p)) + '</td><td class="positive">+' + e(money(r.net)) +
      '</td><td class="row-actions">' + observeButton(r.field, r.id) + '</td></tr>')) : empty('none')) +
    '<div class="queue-foot">' + t('assessment', a) + (!a.exactScenarios ? ' · ' + t('approx') : '') + '</div></section>' +
    (latest ? '<div class="last-result">' + ico('clock') + t('latest') + ' · <strong>' + e(latest.item) + '</strong> ' + condBadge(latest.outcome) + '</div>' : '');
}
function nextTest(row) {
  const part = row.field === 'parts' ? state.batch.parts.find(p => p.id === row.id) : null;
  const device = row.field === 'devices' ? state.batch.devices.find(d => d.id === row.id) : null;
  const subtitle = part ? part.group + ' · ' + (part.source ? tx('donorSource') + ' ' + part.source : tx('stock')) : device.name;
  return '<div class="next-heading"><span class="next-icon">' + ico('flask', 23) + '</span><span>' + t('next') + '</span></div>' +
    '<h2>' + t(part ? 'nextPart' : 'nextDevice') + ' <span>' + e(row.id) + '</span></h2><p>' + e(subtitle) + '</p>' +
    '<div class="next-metrics"><div><span>' + t('expected') + '</span><strong>+' + e(money(row.net)) + '</strong></div>' +
    '<div><span>' + t('testTime') + '</span><strong>' + e(minute(row.firstMinutes ?? row.minutes)) + '</strong></div><div><span>' +
    t('probability') + '</span><strong>' + e(percent(row.p)) + '</strong></div></div>' +
    '<div class="next-footer">' + observeButton(row.field, row.id, 'mint') +
    '<details class="scenario"><summary>' + t('diagnostics') + '</summary><div>' + t('projectedPass') + ' <b>' + e(money(row.passTotal)) +
    '</b><br>' + t('projectedFail') + ' <b>' + e(money(row.failTotal)) + '</b>' +
    purchaseNotes(row.purchasesOnPass) + (row.follow ? '<br>' + t('pairPass') + ' <b>' + e(money(row.bothTotal)) + '</b>' + purchaseNotes(row.purchasesAfterBoth) + '<br>' + t('continuation', row.follow) : '') +
    (row.changed.length ? '<br>' + t('affected') + ' · ' + e(row.changed.join(', ')) : '') + '</div></details></div>';
}
function purchaseNotes(orders = []) {
  return orders.length ? '<br>' + t('orders') + ' · ' + e(orders.map(o =>
    o.group + ' ' + number(o.from) + ' → ' + number(o.to)).join(', ')) : '';
}
function observeButton(type, id, style = 'secondary small') {
  return btn('observe', 'record', '', style, 'data-type="' + type + '" data-id="' + e(id) + '"' + disabled(!writable()));
}
function plan() {
  if (!state.analysis) return '<section class="card">' + empty(state.pending ? 'running' : 'readOnly', 'lock') + '</section>';
  const p = state.analysis.plan;
  return '<section class="card">' + sectionHead('plan', 'planText', btn('exportPlan', 'exportPlan', 'export')) +
    (p.rows.length ? table(['device', 'action', 'parts', 'net'], p.rows.map(r =>
      '<tr><td><strong>' + e(r.device) + '</strong></td><td><span class="condition ' + r.action + '">' + t(r.action) + '</span></td><td>' +
      (r.assignment.map(a => '<small><b>' + t(a.kind === 'donor' ? 'donorSource' : a.kind) + '</b> · ' +
        e(a.group + (a.id ? ' / ' + a.id : '') + (a.source ? ' / ' + a.source : '')) + ' · ' + e(money(a.cost)) + '</small>').join('') || '—') +
      '</td><td class="money">' + e(money(r.value)) + '</td></tr>')) : empty('noRows', 'monitor')) +
    '<div class="queue-foot">' + (p.exact ? t('exact') : t('bounded', { gap: money(p.gap) })) + '</div></section>' +
    '<section class="card">' + sectionHead('orders') + (p.orders.length ? table(['group', 'quantity', 'unitCost'], p.orders.map(r =>
      '<tr><td><strong>' + e(r.group) + '</strong></td><td>' + e(r.quantity) + '</td><td>' + e(money(r.unitCost)) + '</td></tr>'))
      : empty('noOrders', 'chip')) + '</section>';
}
function editor(type, index, canObserve, id) {
  if (!writable()) return '';
  return '<div class="actions edit-actions">' + (canObserve ? observeButton(type, id) : '') +
    btn('editItem', 'edit', 'pen', 'secondary small', 'data-type="' + type + '" data-index="' + index + '"') + '</div>';
}
const add = (type, label) => btn('editItem', label, 'plus', 'primary', 'data-type="' + type + '"' + disabled(!writable()));
function devices() {
  const ds = state.batch.devices;
  return '<section class="card">' + sectionHead('devices', 'devicesText', add('devices', 'addDevice')) +
    (ds.length ? table(['device', 'state', 'resale', 'salvageValue', 'needs', ''], ds.map((d, i) =>
      '<tr><td><strong>' + e(d.id) + '</strong><small>' + e(d.name) + '</small></td><td>' + condBadge(d.state) +
      '</td><td>' + e(money(d.resale)) + '</td><td>' + e(money(d.salvage)) + '</td><td>' + (d.needs.length ? e(d.needs.join(', ')) : '—') +
      '</td><td>' + editor('devices', i, d.state === 'unknown', d.id) + '</td></tr>')) : empty('inventoryEmpty', 'monitor')) + '</section>';
}
function inventory() {
  const { parts, catalog } = state.batch;
  return '<section class="card">' + sectionHead('partsList', 'inventoryText', add('parts', 'addPart')) +
    (parts.length ? table(['id', 'group', 'sourceDevice', 'state', 'unitCost', ''], parts.map((p, i) =>
      '<tr><td><strong>' + e(p.id) + '</strong></td><td>' + e(p.group) + '</td><td>' + (p.source ? e(p.source) : t('stockOnly')) +
      '</td><td>' + condBadge(p.state) + '</td><td>' + e(money(p.cost)) + '</td><td>' + editor('parts', i, p.state === 'unknown', p.id) + '</td></tr>')) :
      empty('noParts', 'chip')) + '</section><section class="card">' + sectionHead('priceList', '', add('catalog', 'addPrice')) +
    (catalog.length ? table(['group', 'unitCost', ''], catalog.map((p, i) =>
      '<tr><td><strong>' + e(p.group) + '</strong></td><td>' + e(money(p.cost)) + '</td><td>' + editor('catalog', i, false) + '</td></tr>')) :
      empty('noPrices', 'chip')) + '</section>';
}
function hardwareDeviceField() {
  return field('linkDevice', '<select name="device">' + option('', tx('unassigned'), '') +
    state.batch.devices.map(d => option(d.id, d.id + ' · ' + d.name, null)).join('') + '</select>', 'linkDeviceHint');
}

const hardwareUnits = { ramGiB: 'GiB', availableGiB: 'GiB', totalGiB: 'GiB', diskGB: 'GB',
  sampleMiB: 'MiB', charge: '%', capacity: '%', temperatureC: '°C', voltageV: 'V', powerHours: 'h',
  wearPercent: '%', dpi: 'dpi', coverage: '%', peakLevel: '%' };
function reportTable(report) {
  const platform = { linux: 'Linux', win32: 'Windows', darwin: 'macOS', android: 'Android', ios: 'iOS / iPadOS', other: tx('otherPlatform') };
  return '<p class="report-meta">' + e(platform[report.platform]) + ' · ' + e(date(Date.parse(report.collected), true)) +
    ' · ' + t(report.source === 'usb' ? 'usbReading' : report.source === 'browser' ? 'browserReading' : report.quick ? 'quickCheck' : 'inventoryScan') + '</p>' +
    table(['hardwareItem', 'result', 'measurement'], report.checks.map(c => {
      const readings = c.metrics.map(m => {
        const value = typeof m.value === 'number' ? number(m.value) + (hardwareUnits[m.key] ? ' ' + hardwareUnits[m.key] : '') : m.key === 'networkState' ? tx(m.value === 'online' ? 'networkReportedOnline' : 'networkReportedOffline') : m.value;
        return '<small>' + t(m.key) + ' · <b>' + e(value) + '</b></small>';
      }).join('');
      return '<tr><td><strong>' + t('hardware_' + c.kind) + '</strong>' + (c.name ? '<small>' + e(c.name) + '</small>' : '') +
        '</td><td><span class="condition diag-' + c.status + '">' + t('hardware_' + c.status) + '</span><small>' +
        t(c.reason) + '</small></td><td>' + (readings || '—') + '</td></tr>';
    }));
}

function hardware() {
  const reports = [...(state.batch.hardwareReports ?? [])].reverse();
  const host = Boolean(ws().localDiagnostics);
  const scanButtons = host ? btn('scanHardware', 'inventoryScan', 'chip', 'secondary',
    'data-quick="false"' + disabled(!writable())) +
    btn('scanHardware', 'quickCheck', 'flask', 'primary', 'data-quick="true"' + disabled(!writable())) : '';
  const importButton = btn('importHardware', 'importHardware', 'import', 'secondary', disabled(!writable()));
  const screenButton = btn('displayTest', 'displayTest', 'monitor', 'secondary');
  const prompt = '<section class="card">' + sectionHead('hardware', 'hardwareText') +
    '<div class="hardware-tools"><p>' + t(host ? 'localDiagnostics' : 'hostedDiagnostics') + '</p><div class="actions">' +
    scanButtons + importButton + screenButton + '</div><div id="scan-status" role="status"></div></div>' +
    '<details class="collector-guide"><summary>' + t('scanOther') + '</summary><p>' + t('collectorGuide') + '</p>' +
    '<code>node benchnext-hardware.mjs --quick &gt; report.json</code>' +
    '<a href="/benchnext-hardware.mjs" download="benchnext-hardware.mjs" class="button secondary small">' + ico('export') + t('downloadCollector') +
    '</a><p>' + t('collectorWindows') + '</p></details></section>';
  const mobileURL = '/mobile-check.html?lang=' + state.lang;
  const mobileCard = '<section class="card">' + sectionHead('mobileHardware', 'mobileHardwareText') +
    '<div class="hardware-tools"><div class="actions"><a href="' + mobileURL +
    '" target="_blank" rel="noopener" class="button secondary">' + ico('monitor') + t('openMobile') + '</a>' +
    (host ? btn('listMobile', 'listMobile', 'chip', 'secondary', disabled(!writable())) :
      btn('copyMobile', 'copyMobile', '', 'secondary')) + '</div><p>' + t(host ? 'mobileLocal' : 'mobileHosted') + '</p></div></section>';
  const preview = state.report ? '<section class="card">' + sectionHead('hardwareReport', 'reportUnsaved',
    btn('exportHardware', 'exportReport', 'export') + btn('saveHardware', 'saveReport', '', 'primary', disabled(!writable()))) +
    reportTable(state.report) + '</section>' : '';
  const saved = '<section class="card">' + sectionHead('savedReports', 'savedReportsText') +
    (reports.length ? '<div class="saved-reports">' + reports.map(entry => {
      const attributes = 'data-id="' + e(entry.id) + '"';
      const linked = state.batch.history.some(h => h.hardwareReport === entry.id);
      const entryDevice = state.batch.devices.find(d => d.id === entry.device);
      return '<details class="saved-report"><summary><span>' + ico('chip') + '<b>' + e(entry.label || tx('unassigned')) + '</b></span><small>' +
        e(date(Date.parse(entry.report.collected), true)) + '</small></summary>' +
        '<div class="report-actions actions">' + btn('exportHardware', 'exportReport', 'export', 'secondary small', attributes) +
        (writable() && entryDevice?.state === 'unknown' ? btn('observe', 'record', '', 'primary small',
          'data-type="devices" data-id="' + e(entryDevice.id) + '" data-report="' + e(entry.id) + '"') : '') +
        (writable() && !linked ? btn('removeHardware', 'remove', '', 'quiet small danger-text', attributes) : '') + '</div>' +
        reportTable(entry.report) + '</details>';
    }).join('') + '</div>' : empty('noHardwareReports', 'chip')) + '</section>';
  return prompt + mobileCard + preview + saved;
}

let scanPending = false;
async function runHardware(quick) {
  if (scanPending) return;
  const status = app.querySelector('#scan-status');
  const batch = state.batch?.id;
  scanPending = true;
  status.textContent = tx('scanningHardware');
  try {
    const report = await api('/hardware/scan', 'POST', { quick });
    if (state.batch?.id === batch && ws()) {
      state.report = report;
      if (state.tab === 'hardware' && state.view === 'workbench') render();
    }
  } finally {
    scanPending = false;
    status.textContent = '';
  }
}

async function listMobile() {
  const batch = state.batch?.id;
  dialog('listMobile', '<div class="dialog-body"><p role="status">' + t('scanningHardware') + '</p></div>');
  const pending = app.querySelector('dialog[open]');
  let result;
  try { result = await api('/hardware/mobile/list', 'POST', {}); }
  catch (err) { if (pending.isConnected) hideDialog(); throw err; }
  if (!pending.isConnected || state.batch?.id !== batch) return;
  const { devices, tools, errors } = result;
  const candidates = devices.filter(device => ['ready', 'detected'].includes(device.state));
  const label = (device, index) => (device.platform === 'android' ? 'Android' : 'iPhone / iPad') +
    ' · ' + (device.name || tx('usbDeviceNumber', { n: index + 1 }));
  const unsupported = (tools.android ? '' : '<p>' + t('adbMissing') + '</p>') + (tools.ios ? '' : '<p>' + t('appleToolsMissing') + '</p>') +
    (errors?.android || errors?.ios ? '<p>' + t('usbToolError') + '</p>' : '');
  const detail = '<p>' + t('usbAuthorized') + '</p>' + unsupported + (devices.length ?
    '<ul class="usb-devices">' + devices.map((device, index) => '<li>' + e(label(device, index)) + ' · ' +
      t('usbState_' + device.state) + '</li>').join('') + '</ul>' : '<p>' + t('usbNone') + '</p>') +
    '<div class="actions">' + btn('listMobile', 'scanAgain', '', 'secondary small') + '</div>';
  if (!candidates.length) return dialog('listMobile', '<div class="dialog-body">' + detail + '</div>');
  dialog('listMobile', dialogForm('mobileScan', detail + field('usbSelection', '<select name="handle" required>' +
    option('', tx('usbSelectPlaceholder'), '') + candidates.map(device => option(device.handle, label(device, devices.indexOf(device)), '')).join('') +
    '</select>'), 'inventoryScan'));
}

const screenPatterns = ['screenWhite', 'screenBlack', 'screenRed', 'screenGreen', 'screenBlue'];
let screenStep = 0;
function openDisplayTest() {
  screenStep = 0;
  dialog('displayTest', '<div class="screen-controls"><p>' + t('displayInstructions') + '</p><div class="actions">' +
    btn('displayColor', 'previousColor', '', 'secondary small', 'data-step="-1"') +
    '<span class="screen-indicator" role="status"></span>' +
    btn('displayColor', 'nextColor', '', 'primary small', 'data-step="1"') +
    btn('displayFull', 'fullScreen', '', 'secondary small') +
    btn('cancel', 'close', '', 'secondary small') + '</div></div>');
  app.querySelector('dialog').classList.add('screen-dialog');
  displayPattern(0);
}
function displayPattern(step) {
  screenStep = (screenStep + step + screenPatterns.length) % screenPatterns.length;
  const screen = app.querySelector('dialog[open]');
  screen.dataset.pattern = screenPatterns[screenStep];
  screen.querySelector('.screen-indicator').textContent = tx(screenPatterns[screenStep]) +
    ' · ' + (screenStep + 1) + '/' + screenPatterns.length;
}

function history() {
  const rows = [...state.batch.history].reverse();
  return '<section class="card">' + sectionHead('activity', 'activityText') +
    (rows.length ? table(['date', 'subject', 'result', 'testTime'], rows.map(h => '<tr><td>' + e(date(h.at, true)) + '</td><td><strong>' +
      e(h.item) + '</strong>' + (h.hardwareReport ? '<br>' + btn('viewHardware', 'viewReport', '', 'quiet small', 'data-id="' + e(h.hardwareReport) + '"') : '') + '</td><td>' + condBadge(h.outcome) + '</td><td>' + e(minute(h.minutes)) + '</td></tr>')) : empty('noHistory', 'clock')) + '</section>';
}
function ai() {
  return '<section class="card form-card">' + sectionHead('aiTitle', 'aiText') +
    (!writable() ? empty('readOnly', 'lock') : ws().settings.aiProvider === 'off' ? '<div class="settings-body"><p>' + t('aiOff') +
      '</p>' + btn('navigate', 'settings', 'settings', 'secondary', 'data-view="settings"') + '</div>' :
      '<form data-form="assistant" class="settings-body">' +
      field('question', '<textarea name="question" maxlength="1200" required placeholder="' + t('questionExample') + '"></textarea>') +
      '<label class="check"><input name="consent" type="checkbox" required><span>' + t('consent') + '</span></label>' +
      '<button type="submit" class="button primary">' + ico('ai') + t('ask') + '</button><div id="ai-response" aria-live="polite">' +
      aiAnswer() + '</div></form>') + '</section>';
}
function aiAnswer() {
  return state.answer ? '<div class="ai-answer"><h3>' + t('aiAnswer') + '</h3><p>' + e(state.answer) +
    '</p><small>' + t('aiEstimate') + '</small></div>' : '';
}
function settings() {
  const w = ws(), s = w.settings, license = w.license;
  const setupKey = w.mode === 'business' ? '<p>' + t('licenseText') + '</p><div class="license-id"><div><span>' + t('workspaceId') +
    '</span><code>' + e(w.id) + '</code></div>' + btn('copyLicense', 'copyRequest', '', 'secondary small') + '</div>' +
    (w.issuerConfigured ? '<form data-form="license"><div class="settings-actions">' +
      field('activationCode', input('token', '', 'required maxlength="4000" autocomplete="off"')) +
      '<button type="submit" class="button primary">' + t('activate') + '</button></div></form>' : '<p class="muted">' + t('issuerMissing') + '</p>') : '';
  return '<div class="page-head"><h1>' + t('settings') + '</h1></div><div class="settings-grid"><div>' +
    '<section class="card">' + sectionHead('appearance', 'languageText') + '<div class="settings-body horizontal">' + t('language') + language() + '</div><div class="settings-body horizontal">' + t('theme') + themeChoice() + '</div></section>' +
    '<form data-form="settings"><section class="card">' + sectionHead('economics', 'economyText') +
    '<fieldset class="settings-body fields-two"' + disabled(!writable()) + '>' +
    field('hourly', numeric('hourly', s.hourly, 10000)) + field('budgetLabel', numeric('testBudget', s.testBudget, 2880)) +
    field('currency', '<select name="currency">' + currencies.map(c => option(c, c, s.currency)).join('') + '</select>', 'currencyHint') +
    '</fieldset></section><section class="card">' + sectionHead('ai', 'aiConfigText') + '<fieldset class="settings-body"' + disabled(!writable()) + '>' +
    '<div class="fields-two">' + field('aiProvider', '<select name="aiProvider">' +
    ['off', 'openai', 'ollama'].map(v => option(v, tx(v), s.aiProvider)).join('') + '</select>') +
    field('aiModel', input('aiModel', s.aiModel, 'maxlength="150" placeholder="gpt-4.1-mini / llama3.2"')) + '</div>' +
    (w.managedOllama ? '<p>' + t('managedOllama') + '</p>' : field('ollamaPort', numeric('ollamaPort', s.ollamaPort ?? 11434, 65535, 1), 'ollamaPortHint')) +
    field('apiKey', input('apiKey', '', 'type="password" autocomplete="off" maxlength="400"'), w.hasApiKey ? 'keySaved' : 'keyNone') +
    (w.hasApiKey ? '<label class="check"><input type="checkbox" name="clearKey"><span>' + t('clearKey') + '</span></label>' : '') + '</fieldset></section>' +
    '<button type="submit" class="button primary"' + disabled(!writable()) + '>' + t('save') + '</button></form></div><div>' +
    '<section class="card">' + sectionHead('license') + '<div class="settings-body"><div class="license-status"><span>' + t('licenseState') +
    '</span><strong class="condition ' + (license.write ? 'good' : 'failed') + '">' + t(statusLabel(license.state)) + '</strong></div>' +
    '<div class="license-status"><span>' + t('expiry') + '</span><strong>' + (license.expires ? e(date(license.expires, true)) : t('noExpiry')) +
    '</strong></div>' + setupKey + '</div></section><section class="card">' + sectionHead('account', 'invalidate') +
    '<form data-form="password" class="settings-body">' +
    field('currentPassword', input('current', '', 'type="password" required minlength="12" maxlength="128" autocomplete="current-password"')) +
    field('newPassword', input('password', '', 'type="password" required minlength="12" maxlength="128" autocomplete="new-password"')) +
    field('confirmPassword', input('confirm', '', 'type="password" required minlength="12" maxlength="128" autocomplete="new-password"')) +
    '<button type="submit" class="button secondary">' + t('changePassword') + '</button></form></section></div></div>';
}
function render() {
  document.documentElement.lang = state.lang;
  document.title = (ws() && state.batch && state.view === 'workbench' ? state.batch.name + ' | ' : '') + 'BenchNext';
  if (!state.session) { app.innerHTML = '<div class="loading-shell" role="status">' + t('loading') + '</div>'; return; }
  app.innerHTML = ws() ? shell(state.view === 'settings' ? settings() : state.view === 'batches' ? batchList() : workbench()) : gate();
}

function dialog(title, content) {
  app.querySelector('dialog')?.remove();
  app.insertAdjacentHTML('beforeend', '<dialog aria-labelledby="dialog-title"><div class="dialog-head"><h2 id="dialog-title">' + t(title) +
    '</h2><button type="button" class="icon-button" data-action="cancel" aria-label="' + t('close') + '">' + ico('fail') +
    '</button></div>' + content + '</dialog>');
  const element = app.querySelector('dialog');
  element.addEventListener('close', () => element.remove(), { once: true });
  element.showModal();
}
function dialogForm(kind, inner, submit = 'save', extra = '') {
  return '<form data-form="' + kind + '" ' + extra + ' class="dialog-body">' + inner +
    '<div class="dialog-actions">' + btn('cancel', 'cancel', '', 'secondary') + '<button type="submit" class="button primary">' +
    t(submit) + '</button></div></form>';
}
function editItem(type, index) {
  const current = state.batch[type][index];
  const value = current ?? { state: 'unknown', p: .7, test: 10 };
  const idField = field('id', input('id', value.id, 'required maxlength="100"'));
  let inner;
  const conditioning = '<div class="fields-two">' +
    field('state', '<select name="state">' + ['good', 'unknown', 'failed'].map(s => option(s, tx(s === 'failed' ? 'failedState' : s), value.state)).join('') + '</select>') +
    field('probability', numeric('p', Number((value.p * 100).toFixed(6)), 100) + '<small>%</small>') +
    field('testMinutes', numeric('test', value.test, 480, 1)) + '</div>';
  if (type === 'devices') {
    inner = '<div class="fields-two">' + idField + field('model', input('name', value.name, 'required maxlength="100"')) + '</div>' + conditioning +
      '<div class="fields-two">' + field('resale', numeric('resale', value.resale ?? 0, 1000000)) +
      field('salvageValue', numeric('salvage', value.salvage ?? 0, 1000000)) + field('repairTime', numeric('minutes', value.minutes ?? 0, 10000)) + '</div>' +
      field('needs', input('needs', value.needs?.join(', '), 'maxlength="611"'), 'needsHint') +
      field('note', '<textarea name="note" maxlength="1000" rows="2">' + e(value.note) + '</textarea>');
  } else if (type === 'parts') {
    inner = '<div class="fields-two">' + idField + field('group', input('group', value.group, 'required maxlength="100"')) +
      field('sourceDevice', '<select name="source">' + option('', tx('stockOnly'), value.source ?? '') +
        state.batch.devices.map(d => option(d.id, d.id + ' · ' + d.name, value.source)).join('') + '</select>') +
      field('handling', numeric('cost', value.cost ?? 0, 1000000)) + '</div>' + conditioning;
  } else {
    inner = field('group', input('group', value.group, 'required maxlength="100"')) + field('unitCost', numeric('cost', value.cost ?? 0, 1000000));
  }
  if (current) inner += '<div>' + btn('removeItem', 'remove', '', 'quiet danger-text', 'data-type="' + type + '" data-index="' + index + '"') + '</div>';
  dialog(current ? 'edit' : { devices: 'addDevice', parts: 'addPart', catalog: 'addPrice' }[type],
    dialogForm('item', inner, 'save', 'data-type="' + type + '" data-index="' + index + '"'));
}
function observe(type, id, reportId = '') {
  const record = state.batch[type].find(item => item.id === id);
  if (!record) return;
  dialog('record', '<form class="dialog-body" data-form="observe" data-type="' + type + '" data-id="' + e(id) + '" data-report="' + e(reportId) + '">' +
    '<p class="observed"><strong>' + e(id) + '</strong> · ' + e(minute(record.test)) + '</p>' + (reportId ? '<p>' + t('hardwareObserve') + '</p>' : '') + field('actualMinutes', numeric('minutes', record.test, 480, .1)) +
    '<div class="dialog-actions">' + btn('cancel', 'cancel', '', 'secondary') +
    '<button class="button secondary fail-submit" type="submit" name="outcome" value="failed">' + ico('fail') + t('failed') + '</button>' +
    '<button class="button primary" type="submit" name="outcome" value="good">' + ico('check') + t('passed') + '</button></div></form>');
}
function exportFile(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
const filename = batch => batch.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'batch';
const csvCell = val => typeof val === 'number' ? val :
  '"' + String(val ?? '').replace(/^[\s\uFEFF]*[=+\-@\t\r]/, match => "'" + match).replace(/"/g, '""') + '"';
const exportPlan = () => {
  if (!state.analysis) return;
  const { plan } = state.analysis;
  const rows = [['device', 'action', 'net_value', 'currency', 'allocations']];
  for (const r of plan.rows) rows.push([r.device, r.action, Number(r.value.toFixed(2)), ws().settings.currency,
    r.assignment.map(a => [a.kind, a.group, a.id, a.source, a.cost].filter(v => v != null).join(' / ')).join(' | ')]);
  exportFile(filename(state.batch) + '-plan.csv', 'text/csv;charset=utf-8', rows.map(row => row.map(csvCell).join(',')).join('\r\n'));
};
const demoCSV = 'id,name,state,resale,salvage,minutes,probability,test_minutes,needs,note\r\n' +
  'LAP-01,Example laptop,good,210,25,20,0.8,10,LCD-A,Replacement display needed\r\n';

async function createBatch(input) {
  const b = await api('/batches', 'POST', input);
  hideDialog();
  state.view = 'workbench';
  await getList();
  await loadBatch(b.id);
}
async function refreshEdited() {
  hideDialog();
  await getList();
  await loadBatch(state.batch.id, state.tab);
}
async function saveBatch(batch) {
  await api(path(), 'PUT', { batch, revision: state.batch.revision });
  await refreshEdited();
}
async function clickAction(button) {
  const { action, id, type, view, tab } = button.dataset;
  const index = button.dataset.index === undefined ? -1 : Number(button.dataset.index);
  const b = state.batch;
  switch (action) {
    case 'retry': return start();
    case 'menu': state.menu = !state.menu; render(); return;
    case 'navigate':
      state.view = view; state.menu = false;
      if (view === 'workbench' && state.active) return loadBatch(state.active, state.tab);
      render(); return;
    case 'tab': state.tab = tab; render(); return;
    case 'open': state.view = 'workbench'; return loadBatch(id);
    case 'logout':
      await api('/logout', 'POST', {});
      state.session = { setup: false, workspace: null }; state.batch = null; state.analysis = null; state.list = [];
      state.view = 'workbench'; state.tab = 'overview'; state.answer = ''; state.menu = false; render(); return;
    case 'cancel': hideDialog(); return;
    case 'new':
      return dialog('newBatch', dialogForm('new', field('batchName', input('name', '', 'required maxlength="100" autofocus')) +
        '<div class="actions">' + btn('import', 'import', 'import') + btn('sample', 'demo', 'flask') + '</div>', 'newBatch'));
    case 'sample': return createBatch({ kind: 'sample' });
    case 'import': return dialog('import', dialogForm('import', '<p>' + t('importText') + '</p>' +
      field('batchName', input('name', '', 'maxlength="100"')) +
      field('file', '<input type="file" name="file" required accept=".csv,.json,text/csv,application/json">') +
      btn('template', 'template', 'export', 'secondary small'), 'import'));
    case 'template': return exportFile('benchnext-intake.csv', 'text/csv;charset=utf-8', demoCSV);
    case 'rename': return dialog('rename', dialogForm('rename', field('batchName', input('name', b.name, 'required maxlength="100" autofocus'))));
    case 'observe': return observe(type, id, button.dataset.report);
    case 'scanHardware': return runHardware(button.dataset.quick === 'true');
    case 'listMobile': return listMobile();
    case 'copyMobile': {
      const url = new URL('/mobile-check.html?lang=' + state.lang, location.origin).href;
      try { await navigator.clipboard.writeText(url); tell('copied'); }
      catch { dialog('copyMobile', '<div class="dialog-body"><textarea readonly rows="3">' + e(url) + '</textarea></div>'); }
      return;
    }
    case 'importHardware':
      return dialog('importHardware', dialogForm('importHardware', '<p>' + t('importHardwareText') + '</p>' +
        field('file', '<input type="file" name="report" accept=".json,application/json" required>') + hardwareDeviceField(), 'saveReport'));
    case 'saveHardware':
      return dialog('saveReport', dialogForm('saveHardware', hardwareDeviceField(), 'saveReport'));
    case 'exportHardware': {
      const report = id ? b.hardwareReports?.find(r => r.id === id)?.report : state.report;
      if (report) exportFile('benchnext-hardware-' + report.collected.slice(0, 10) + '.json', 'application/json', JSON.stringify(report, null, 2));
      return;
    }
    case 'viewHardware': {
      const entry = b.hardwareReports?.find(r => r.id === id);
      if (entry) dialog('hardwareReport', '<div class="dialog-body"><p>' + e(entry.label || tx('unassigned')) +
        '</p>' + reportTable(entry.report) + '</div>');
      return;
    }
    case 'removeHardware':
      return dialog('remove', dialogForm('removeHardware', '<p>' + t('removeReportConfirm') + '</p>', 'remove', 'data-id="' + e(id) + '"'));
    case 'displayTest': return openDisplayTest();
    case 'displayColor': return displayPattern(Number(button.dataset.step));
    case 'displayFull':
      try { await app.querySelector('dialog[open]')?.requestFullscreen(); }
      catch { return; }
      return;
    case 'editItem': return editItem(type, index);
    case 'deleteBatch':
      return dialog('deleteBatch', dialogForm('delete', '<p>' + t('deleteConfirm') + '</p>', 'deleteBatch'));
    case 'removeItem':
      return dialog('remove', dialogForm('remove', '<p>' + t(type === 'devices' ? 'removeDevice' : 'removeItem') + '</p>',
        'remove', 'data-type="' + type + '" data-index="' + index + '"'));
    case 'copyLicense': {
      const request = JSON.stringify({ workspace: ws().id, organization: ws().name });
      try { await navigator.clipboard.writeText(request); tell('copied'); }
      catch { dialog('workspaceId', '<div class="dialog-body"><textarea readonly rows="3">' + e(request) + '</textarea></div>'); }
      return;
    }
    case 'exportJson': return exportFile(filename(b) + '.json', 'application/json', JSON.stringify(b, null, 2));
    case 'exportPlan': return exportPlan();
  }
}
async function formAction(form, submitter) {
  const data = Object.fromEntries(new FormData(form, submitter));
  const b = state.batch;
  const type = form.dataset.type, index = Number(form.dataset.index);
  switch (form.dataset.form) {
    case 'setup':
      state.session.workspace = await api('/setup', 'POST', { ...data, terms: data.terms === 'on' });
      if (data.demo === 'on') {
        render();
        return createBatch({ kind: 'sample' });
      }
      return start();
    case 'login': await api('/login', 'POST', data); return start();
    case 'new': return createBatch({ name: data.name });
    case 'import': {
      if (!(data.file instanceof File) || !data.file.size) throw { key: 'missingFile' };
      if (data.file.size > 700000) throw { key: 'too_large' };
      const content = await data.file.text();
      if (/\.json$/i.test(data.file.name)) {
        let batch;
        try { batch = JSON.parse(content.replace(/^\uFEFF/, '')); } catch { throw { key: 'invalid_data', detail: 'JSON' }; }
        if (data.name.trim()) batch = { ...batch, name: data.name.trim() };
        return createBatch({ kind: 'json', batch });
      }
      return createBatch({ kind: 'csv', csv: content, name: data.name.trim() || data.file.name.replace(/\.csv$/i, '') });
    }
    case 'item': {
      const next = structuredClone(b);
      let row;
      if (type === 'catalog') row = { group: data.group, cost: Number(data.cost) };
      else if (type === 'parts') row = { ...data, cost: Number(data.cost), source: data.source || null, p: Number(data.p) / 100, test: Number(data.test) };
      else {
        row = { ...data, p: Number(data.p) / 100, test: Number(data.test), resale: Number(data.resale), salvage: Number(data.salvage),
          minutes: Number(data.minutes), needs: data.needs.split(',').map(g => g.trim()).filter(Boolean) };
        const old = next.devices[index];
        if (old && old.id !== row.id) next.parts = next.parts.map(p => p.source === old.id ? { ...p, source: row.id.trim() } : p);
      }
      if (index < 0) next[type].push(row); else next[type][index] = row;
      await saveBatch(next); tell('saved'); return;
    }
    case 'remove': {
      const next = structuredClone(b);
      const [removed] = next[type].splice(index, 1);
      if (type === 'devices') next.parts = next.parts.filter(p => p.source !== removed.id);
      await saveBatch(next); tell('saved'); return;
    }
    case 'rename': await saveBatch({ ...b, name: data.name }); tell('saved'); return;
    case 'delete':
      await api(path(), 'DELETE', { revision: b.revision }); hideDialog();
      state.active = ''; state.batch = null; state.analysis = null;
      state.view = 'batches'; localStorage.removeItem('bn-batch'); await getList(); render(); tell('saved'); return;
    case 'mobileScan': {
      const report = await api('/hardware/mobile/scan', 'POST', { handle: data.handle });
      if (state.batch?.id !== b.id || !form.isConnected) return;
      state.report = report;
      hideDialog();
      render();
      return;
    }
    case 'saveHardware':
    case 'importHardware': {
      let report = state.report;
      if (form.dataset.form === 'importHardware') {
        const file = data.report;
        if (!(file instanceof File) || !file.size) throw { key: 'missingFile' };
        if (file.size > 100000) throw { key: 'too_large' };
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' :
            bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
          report = JSON.parse(new TextDecoder(encoding, { fatal: true }).decode(bytes));
        } catch { throw { key: 'hardware_invalid' }; }
      }
      await api(path('/hardware'), 'POST', { report, device: data.device || null, revision: b.revision });
      state.report = null;
      await refreshEdited(); tell('reportSaved'); return;
    }
    case 'removeHardware':
      await api(path('/hardware'), 'DELETE', { reportId: form.dataset.id, revision: b.revision });
      await refreshEdited(); tell('saved'); return;
    case 'observe':
      if (!data.outcome) return;
      await api(path('/observe'), 'POST', { item: form.dataset.id, field: form.dataset.type, outcome: data.outcome, minutes: Number(data.minutes), revision: b.revision, ...(form.dataset.report ? { reportId: form.dataset.report } : {}) });
      await refreshEdited(); tell('recorded'); return;
    case 'settings':
      state.session.workspace = await api('/settings', 'PUT', { ...data, hourly: Number(data.hourly), testBudget: Number(data.testBudget),
        clearKey: data.clearKey === 'on', ollamaPort: Number(data.ollamaPort ?? ws().settings.ollamaPort ?? 11434) });
      state.analysis = null; render(); tell('saved'); return;
    case 'password':
      if (data.password !== data.confirm) throw { key: 'passwordMismatch' };
      await api('/password', 'POST', { current: data.current, password: data.password });
      form.reset(); tell('saved'); return;
    case 'license':
      state.session.workspace = await api('/license', 'POST', data); render(); tell('licenseSaved'); return;
    case 'assistant': {
      const response = form.querySelector('#ai-response');
      response.textContent = tx('asking');
      try {
        const { result } = await api(path('/assistant'), 'POST', { question: data.question, consent: data.consent === 'on', language: state.lang });
        if (state.batch?.id === b.id) state.answer = result;
        response.innerHTML = aiAnswer();
      } catch (err) { response.textContent = ''; throw err; }
      return;
    }
  }
}

app.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (['logout', 'sample', 'scanHardware'].includes(action)) button.disabled = true;
  Promise.resolve().then(() => clickAction(button)).catch(error).finally(() => {
    if (button.isConnected && ['logout', 'sample', 'scanHardware'].includes(action)) button.disabled = false;
  });
});
app.addEventListener('submit', event => {
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  if (form.dataset.busy) return;
  form.dataset.busy = 'true';
  form.querySelector('.form-error')?.remove();
  const submit = event.submitter;
  const buttons = [...form.querySelectorAll('button[type="submit"]')];
  const pending = formAction(form, submit);
  buttons.forEach(b => { b.disabled = true; });
  pending.catch(error).finally(() => {
    delete form.dataset.busy;
    buttons.forEach(b => { b.disabled = false; });
  });
});
app.addEventListener('change', event => {
  if (!event.target.matches('[data-language]')) return;
  state.lang = event.target.value === 'it' ? 'it' : 'en';
  localStorage.setItem('bn-language', state.lang);
  render();
});
start().catch(err => {
  if (!state.session) app.innerHTML = '<div class="loading-shell"><p>' + t(err.key ?? 'server_error') + '</p>' + btn('retry', 'retry') + '</div>';
  error(err);
});
