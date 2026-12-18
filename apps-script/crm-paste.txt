// CRM: the people tab as a CRM. This file REPLACES the crm file in your Apps Script project and also powers the CRM app (/crm).
// Everything the old crm file did still works the same (HQ stage history, the iPhone funnel widget, widget moves).
// To update:
// 1. Open your Apps Script project, open the file crm, select everything and paste this whole file over it. Save.
// 2. Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.
// 3. In the CRM app open Scoreboard > Settings > Setup and press Check Apps Script. It should say Up to date.
// First time only (if you never had a crm file): add a new file named crm, paste, choose crmSetup in the function menu and Run once.
//
// How it works:
// - Every HQ save of the people tab is compared with the Sheet. A stage change adds one line to the tab "stagelog"
//   (append only, never overwritten). New people get the date they were added (column added).
// - GET ?name=funnel&key=<widget key> answers the funnel numbers and the next people to follow up (for the widget).
// - POST {action:'move'|'no', key, personId, ...} moves one person up the funnel or marks a no, from the widget.
//   With the HQ secret code, {action:'move', free:true, toStage, from} moves to any stage (CRM app drag and drop; crm:4).
// - POST {action:'move', op:'set'|'order'|'ping', token, ...} is the CRM app: it changes only whitelisted people fields
//   (next step, next date, last contact, source, hot, waiting, noReason), appends one touchlog line, or appends one order
//   to purchases (an order sent twice is saved once). It needs the HQ secret code, never the widget key.
// The widget key is not the HQ secret code: it only reads the funnel and moves people. crmNewKey() replaces it.

const CRM_SHEET_ID = '1KgBUiaKvBqOBEz-QFHaAoFfofdjNrH4XthGyaU2dVK0';
const CRM_TZ = 'Asia/Jakarta';
const CRM_STAGES = ['Namelist', 'Relationship', 'Prospect', 'Closing', 'TRME Active', 'Customer', 'Warming Partner', 'Partner', 'Not Now'];
const CRM_REASONS = ['not interested', 'money', 'timing', 'other'];
const CRM_GROUP = { 'Namelist': 'new', 'Relationship': 'talking', 'Prospect': 'presented', 'Closing': 'presented', 'Warming Partner': 'presented', 'Customer': 'closed', 'TRME Active': 'closed', 'Partner': 'closed' };
const CRM_UP = { 'Namelist': ['Relationship'], 'Relationship': ['Prospect'], 'Prospect': ['Closing'], 'Closing': ['TRME Active', 'Customer', 'Warming Partner'], 'TRME Active': ['Customer', 'Warming Partner'], 'Customer': ['Warming Partner'], 'Warming Partner': ['Partner'], 'Partner': [], 'Not Now': ['Relationship'] };
const CRM_CAD = { 'Closing': 7, 'Prospect': 14, 'Warming Partner': 14, 'TRME Active': 14, 'Partner': 21, 'Customer': 30, 'Relationship': 60, 'Namelist': 14, 'Not Now': 60 };
const CRM_RANK = { 'Namelist': 0, 'Relationship': 1, 'Prospect': 2, 'Closing': 3, 'Warming Partner': 4, 'TRME Active': 4, 'Customer': 4, 'Partner': 5 };
const CRM_LOG_HEAD = ['date', 'personId', 'name', 'from', 'to', 'reason', 'via'];

// ---- Pure logic (no Sheet calls), tested in node by tests/crm.test.js ----

// Dates are text yyyy-mm-dd. A cell typed as a real date comes back like "Tue Oct 13 2026 00:00:00 GMT+0700": read that too.
const CRM_MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function crmDate_(v) {
  const s = String(v == null ? '' : v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = /^(?:[A-Za-z]{3},? )?([A-Za-z]{3}) (\d{1,2}),? (\d{4})/.exec(s);
  if (m) { const i = CRM_MON.indexOf(m[1].toLowerCase()); if (i > -1) return m[3] + '-' + ('0' + (i + 1)).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  return '';
}
function crmDay_(iso) { const p = iso.split('-'); return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
function crmIso_(day) { return new Date(day * 864e5).toISOString().slice(0, 10); }
function crmAddDays_(iso, n) { return crmIso_(crmDay_(iso) + n); }
// Same day n months later; a day the target month does not have becomes its last day (2026-11-30 + 3 = 2027-02-28).
function crmAddMonths_(iso, n) {
  const p = iso.split('-'), y = +p[0], mo = +p[1] - 1 + n, d = +p[2];
  const ty = y + Math.floor(mo / 12), tm = ((mo % 12) + 12) % 12, dim = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return crmIso_(Math.floor(Date.UTC(ty, tm, Math.min(d, dim)) / 864e5));
}
function crmUp_(stage) { return (CRM_UP[stage] || []).slice(); }
// Drag and drop in the CRM app (b.free): any stage except Not Now (that needs a reason), Merged and the stage they are in now.
function crmFreeOk_(from, to) { return CRM_STAGES.indexOf(to) > -1 && to !== 'Not Now' && to !== 'Merged' && to !== from; }
// Same phone rule as phone_() in apps-script.gs.
function crmPhone_(v) {
  const d = String(v == null ? '' : v).replace(/\D/g, '');
  if (d.length === 8) return '65' + d;
  if (d.indexOf('620') === 0) return '62' + d.slice(3);
  if (d.charAt(0) === '0') return '62' + d.slice(1);
  if (d.charAt(0) === '8') return '62' + d;
  return d;
}
function crmIg_(v) {
  return String(v == null ? '' : v).trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/^instagram\.com\//i, '')
    .replace(/[?#].*$/, '').replace(/^@+/, '').replace(/\/+$/, '').replace(/[^A-Za-z0-9._]/g, '');
}
function crmName_(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

// Compares the people tab before and after an HQ save. Mutates newRows (added, noReason) and returns the stagelog lines.
function crmPeopleDiff_(oldRows, newRows, today) {
  const byId = {}, byName = {};
  (oldRows || []).forEach(r => {
    const id = String(r.id || ''), nm = crmName_(r.name);
    if (id && !(id in byId)) byId[id] = r;
    if (nm && !(nm in byName)) byName[nm] = r;
  });
  const lines = [];
  (newRows || []).forEach(r => {
    const id = String(r.id || ''), nm = crmName_(r.name);
    // Match by id. Fall back to the name only for a Sheet row that has no id yet (HQ gives ids to rows without one),
    // so a new person who shares a name with someone else is never read as a stage change of that person.
    let old = id ? byId[id] || null : null;
    if (!old && nm && byName[nm] && (!id || !String(byName[nm].id || ''))) old = byName[nm];
    if (!r.added) r.added = old && old.added ? old.added : (old ? '' : today);
    // A device that read the tab before noReason existed sends rows without it: keep what the Sheet has.
    if (!('noReason' in r)) r.noReason = old && old.noReason ? old.noReason : '';
    if (!old) return;
    const from = String(old.stage || ''), to = String(r.stage || '');
    if (from === to) return;
    lines.push({ date: today, personId: id || String(old.id || ''), name: String(r.name || ''), from: from, to: to, reason: to === 'Not Now' ? String(r.noReason || '') : '', via: 'hq' });
    if (to !== 'Not Now') r.noReason = '';
  });
  return lines;
}

function crmGroup_(stage) { return CRM_GROUP[stage] || ''; }
function crmOnHold_(r) { return String(r.waiting) === '1' || /^\s*(on hold|waiting)/i.test(String(r.nextAction || '')); }
function crmPerson_(r, why) {
  const phone = crmPhone_(r.phone), ig = crmIg_(r.ig), st = String(r.stage || '');
  return { id: String(r.id || ''), name: String(r.name || '').trim(), stage: st, group: crmGroup_(st), phone: phone, ig: ig,
    wa: phone ? 'https://wa.me/' + phone : '', igUrl: ig ? 'https://instagram.com/' + ig : '', why: why, up: crmUp_(st) };
}

function crmSummary_(people, log, today) {
  people = people || []; log = log || [];
  const td = crmDay_(today), dow = new Date(td * 864e5).getUTCDay();
  const win = { today: today, week: crmIso_(td - ((dow + 6) % 7)), month: today.slice(0, 8) + '01' };
  const y = +today.slice(0, 4), mo = +today.slice(5, 7), dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const inWin = (d, k) => !!d && d >= win[k] && d <= today;
  const keys = ['today', 'week', 'month'];
  const newNames = { today: 0, week: 0, month: 0 }, groups = { new: 0, talking: 0, presented: 0, closed: 0 }, stages = {};
  let untouched = 0;
  const cur = {};
  people.forEach(r => {
    const st = String(r.stage || ''), a = crmDate_(r.added), g = crmGroup_(st);
    if (r.id) cur[String(r.id)] = st;
    keys.forEach(k => { if (inWin(a, k)) newNames[k]++; });
    if (st) stages[st] = (stages[st] || 0) + 1;
    if (g) groups[g]++;
    if (st === 'Namelist' && !String(r.lastContact || '').trim()) untouched++;
  });
  // Log lines in the order they were written (append only); a stable sort by date keeps that order within a day.
  const L = log.map((x, i) => ({ d: crmDate_(x.date), id: String(x.personId || ''), from: String(x.from || ''), to: String(x.to || ''), i: i }))
    .filter(x => x.d && x.id).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i));
  const moves = { today: 0, week: 0, month: 0 }, saidNo = { today: 0, week: 0, month: 0 };
  keys.forEach(k => {
    const first = {}, last = {}, no = {};
    L.forEach(x => {
      if (!inWin(x.d, k)) return;
      if (!(x.id in first)) first[x.id] = x.from;
      last[x.id] = x.to;
      if (x.to === 'Not Now') no[x.id] = 1;
    });
    Object.keys(first).forEach(id => {
      const a = CRM_RANK[first[id]], b = CRM_RANK[last[id]];
      if (a != null && b != null && b > a) moves[k]++;
    });
    Object.keys(no).forEach(id => { if (cur[id] === 'Not Now') saidNo[k]++; });
  });
  // Queue: active funnel only (new, talking, presented), not waiting or on hold.
  const act = people.filter(r => String(r.name || '').trim() && ['new', 'talking', 'presented'].indexOf(crmGroup_(String(r.stage || ''))) > -1 && !crmOnHold_(r));
  const queue = [], seen = {};
  const take = (r, why) => { const k = String(r.id || '') || 'n:' + crmName_(r.name); if (seen[k]) return; seen[k] = 1; queue.push(crmPerson_(r, why)); };
  act.map(r => ({ r: r, d: crmDate_(r.nextDate) })).filter(x => x.d && x.d <= today)
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).forEach(x => take(x.r, 'Follow-up due'));
  act.filter(r => r.stage === 'Namelist' && !String(r.lastContact || '').trim()).map(r => ({ r: r, d: crmDate_(r.added) }))
    .sort((a, b) => (a.d === b.d ? 0 : !a.d ? 1 : !b.d ? -1 : a.d < b.d ? 1 : -1)).forEach(x => take(x.r, 'New name, not contacted yet'));
  act.filter(r => ['talking', 'presented'].indexOf(crmGroup_(String(r.stage || ''))) > -1 && !String(r.nextDate || '').trim())
    .map(r => ({ r: r, d: crmDate_(r.lastContact) })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).forEach(x => take(x.r, 'No next step yet'));
  const q5 = queue.slice(0, 5);
  return { ok: true, today: today, month: today.slice(0, 7), daysLeft: dim - +today.slice(8, 10),
    newNames: newNames, moves: moves, groups: groups, stages: stages, untouched: untouched, saidNo: saidNo,
    next: q5[0] || null, queue: q5 };
}

// One widget (or HQ) action on one people row. Returns { set: {column: value}, line } or { error, message }.
function crmApply_(row, b, today) {
  const from = String(row.stage || ''), name = String(row.name || '').trim() || 'This person';
  if (b.from != null && b.from !== '' && String(b.from) !== from) return { error: 'changed', stage: from, message: name + ' is in ' + (from || 'no stage') + ' now, not ' + b.from + '. Refresh and try again.' };
  const set = {};
  let to, reason = '';
  // Drag and drop (b.free): any stage crmFreeOk_ allows; the rest is the same as a move up (dates, stagelog line).
  if (b.action === 'move' && b.free === true) {
    to = String(b.toStage == null ? '' : b.toStage);
    if (!crmFreeOk_(from, to)) return { error: 'bad-stage', message: name + ' cannot be moved from ' + (from || 'no stage') + ' to ' + (to || 'no stage') + '.' };
    set.stage = to; set.lastContact = today; set.noReason = '';
    const fnd = crmDate_(row.nextDate);
    if (!fnd || fnd <= today) set.nextDate = crmAddDays_(today, CRM_CAD[to] || 14);
    return { set: set, line: { date: today, personId: String(row.id || ''), name: String(row.name || ''), from: from, to: to, reason: '', via: b.via || 'widget' } };
  }
  if (b.action === 'move') {
    const ups = crmUp_(from);
    if (b.toStage != null && b.toStage !== '') {
      to = String(b.toStage);
      if (CRM_STAGES.indexOf(to) < 0 || ups.indexOf(to) < 0) return { error: 'bad-stage', message: name + ' cannot move from ' + (from || 'no stage') + ' to ' + to + '.' };
    } else {
      if (!ups.length) return { error: 'no-next', message: name + ' is already a ' + from + '. There is no next stage.' };
      to = ups[0];
    }
    set.stage = to; set.lastContact = today; set.noReason = '';
    const nd = crmDate_(row.nextDate);
    if (!nd || nd <= today) set.nextDate = crmAddDays_(today, CRM_CAD[to] || 14);
  } else if (b.action === 'no') {
    reason = String(b.reason || '').toLowerCase();
    if (CRM_REASONS.indexOf(reason) < 0) return { error: 'bad-reason', message: 'Pick a reason: not interested, money, timing or other.' };
    if (from === 'Not Now') return { error: 'bad-stage', message: name + ' is already in Not Now.' };
    to = 'Not Now';
    set.stage = to; set.noReason = reason; set.nextDate = crmAddMonths_(today, 3); set.nextAction = 'Try again'; set.waiting = '';
  } else return { error: 'bad-request', message: 'Unknown action.' };
  return { set: set, line: { date: today, personId: String(row.id || ''), name: String(row.name || ''), from: from, to: to, reason: reason, via: b.via || 'widget' } };
}

// ---- CRM app (op set / order / ping): pure helpers ----

const CRM_SET_KEYS = ['nextDate', 'nextAction', 'lastContact', 'source', 'hot', 'waiting', 'noReason', 'phone', 'ig'];
const CRM_DATE_KEYS = ['nextDate', 'lastContact'];
const CRM_FLAG_KEYS = ['hot', 'waiting'];
const CRM_PUR_HEAD = ['id', 'pid', 'date', 'product', 'qty', 'days', 'gv', 'amount', 'note', 'src'];
const CRM_TOUCH_HEAD = ['id', 'pid', 'date', 'type', 'result', 'note', 'method', 'interest'];
const CRM_NO_STAGE_CHANGE = ['Customer', 'TRME Active', 'Partner', 'Warming Partner'];
function crmText_(v, max) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max || 500); }
// Numbers typed in the app ("1.500.000", "Rp 250,000", "2"): digits only, '' when empty.
function crmNum_(v) { const s = String(v == null ? '' : v).trim(); if (/^\d+(\.\d+)?$/.test(s)) return String(Math.round(Number(s))); return s.replace(/\D/g, ''); }
// b.set -> { set: {field: text} } or { error, message }. Only whitelisted fields; dates become yyyy-mm-dd ('' clears).
function crmSetFields_(set) {
  if (!set || typeof set !== 'object' || Array.isArray(set) || !Object.keys(set).length) return { error: 'bad-request', message: 'Nothing to save.' };
  const out = {};
  const keys = Object.keys(set);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], v = set[k];
    if (CRM_SET_KEYS.indexOf(k) < 0) return { error: 'bad-field', message: 'The CRM app cannot change ' + k + '.' };
    if (CRM_DATE_KEYS.indexOf(k) > -1) {
      const d = crmDate_(v);
      if (!d && String(v == null ? '' : v).trim()) return { error: 'bad-date', message: 'The date for ' + k + ' is not a date.' };
      out[k] = d;
    } else if (CRM_FLAG_KEYS.indexOf(k) > -1) out[k] = (v === true || String(v) === '1') ? '1' : '';
    else if (k === 'noReason') {
      const r = crmText_(v, 40).toLowerCase();
      if (r && CRM_REASONS.indexOf(r) < 0) return { error: 'bad-reason', message: 'Pick a reason: not interested, money, timing or other.' };
      out[k] = r;
    } else if (k === 'phone') {
      // Kept as typed (trimmed); 8 to 15 digits once spaces, dashes, dots, brackets and a leading + are taken out. '' clears it.
      const t = crmText_(v, 40), d = t.replace(/[\s\-.()\[\]]/g, '').replace(/^\+/, '');
      if (t && !/^\d{8,15}$/.test(d)) return { error: 'bad-phone', message: 'The phone number should have 8 to 15 digits, like 0812 3456 7890.' };
      out[k] = t;
    } else if (k === 'ig') {
      // The bare username: no @, no instagram.com link. '' clears it.
      const g = crmText_(v, 200).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/^instagram\.com\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^@+/, '');
      if (g && !/^[A-Za-z0-9._]{1,30}$/.test(g)) return { error: 'bad-ig', message: 'The Instagram username can only have letters, numbers, dots and underscores (up to 30).' };
      out[k] = g;
    } else out[k] = crmText_(v, k === 'source' ? 60 : 500);
  }
  return { set: out };
}
// b.touch -> one touchlog row (or null when there is none).
function crmTouchRow_(t, pid, today, id) {
  if (!t || typeof t !== 'object') return null;
  return { id: id, pid: String(pid), date: today, type: crmText_(t.type, 40) || 'chat', result: crmText_(t.result, 60), note: crmText_(t.note, 1000), method: crmText_(t.method, 40), interest: '' };
}
// b (op order) -> { row } for the purchases tab, or { error, message }.
function crmOrderRow_(b, today) {
  const oid = crmText_(b.oid, 80);
  if (!oid) return { error: 'bad-request', message: 'The order has no id. Update the CRM app and try again.' };
  const pid = crmText_(b.personId, 120);
  if (!pid) return { error: 'bad-request', message: 'Pick who ordered.' };
  let date = today;
  if (b.date != null && String(b.date).trim()) { date = crmDate_(b.date); if (!date) return { error: 'bad-date', message: 'The order date is not a date.' }; }
  return { row: { id: oid, pid: pid, date: date, product: crmText_(b.product, 120), qty: crmNum_(b.qty), days: crmNum_(b.days), gv: crmNum_(b.gv), amount: crmNum_(b.amount), note: crmText_(b.note, 500), src: 'crm' } };
}
// What an order changes on the person: lastOrder when newer, and Customer (with a stagelog line) when asked.
function crmOrderPlan_(row, order, markCustomer, today) {
  const set = {}, lo = crmDate_(row.lastOrder), st = String(row.stage || '');
  if (!lo || order.date > lo) set.lastOrder = order.date;
  let line = null;
  if (markCustomer === true && CRM_NO_STAGE_CHANGE.indexOf(st) < 0) {
    set.stage = 'Customer'; set.lastContact = today;
    line = { date: today, personId: String(row.id || ''), name: String(row.name || ''), from: st, to: 'Customer', reason: '', via: 'crm' };
  }
  return { set: set, line: line, stage: set.stage || st };
}
// An object as one row in the order of a header row.
function crmRowValues_(head, obj) { return head.map(k => (obj[k] == null ? '' : String(obj[k]))); }

// ---- Sheet side ----

function crmToday_() { return Utilities.formatDate(new Date(), CRM_TZ, 'yyyy-MM-dd'); }
function crmKeyOk_(k) {
  if (typeof k !== 'string' || !k) return false;
  const want = PropertiesService.getScriptProperties().getProperty('WIDGET_KEY');
  return !!want && k === want;
}
function crmNewKey_() { return Utilities.getUuid().replace(/-/g, ''); }
function crmUrl_(key) {
  let u = ''; try { u = ScriptApp.getService().getUrl() || ''; } catch (err) { u = ''; }
  return (u || '<your /exec web app address>') + '?name=funnel&key=' + key;
}
// Run once from the editor.
function crmSetup() {
  const p = PropertiesService.getScriptProperties();
  let key = p.getProperty('WIDGET_KEY');
  if (!key) { key = crmNewKey_(); p.setProperty('WIDGET_KEY', key); }
  const s = ss_();
  if (s.getId() !== CRM_SHEET_ID) Logger.log('Warning: this script writes to the Sheet ' + s.getId() + ', not the HQ Data Sheet ' + CRM_SHEET_ID + '. Check SSID in the script properties.');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    crmLogSheet_();
    crmCol_(sh_('people'), 'added'); crmCol_(sh_('people'), 'noReason');
  } finally { lock.releaseLock(); }
  Logger.log('CRM is set up. Widget key: ' + key);
  Logger.log('Widget address: ' + crmUrl_(key));
  Logger.log('If that address ends in /dev, use your /exec deployment address instead (Deploy > Manage deployments), with the same ?name=funnel&key=... at the end.');
}
// Run from the editor to replace the widget key (the old one stops working at once).
function crmNewKey() {
  const key = crmNewKey_();
  PropertiesService.getScriptProperties().setProperty('WIDGET_KEY', key);
  Logger.log('New widget key: ' + key);
  Logger.log('Widget address: ' + crmUrl_(key));
  Logger.log('If that address ends in /dev, use your /exec deployment address instead.');
}
// The stagelog tab with its header row (made if missing).
function crmLogSheet_() {
  const s = sh_('stagelog');
  if (s.getLastRow() < 1 || !String(s.getRange(1, 1).getValue()).trim()) s.getRange(1, 1, 1, CRM_LOG_HEAD.length).setNumberFormat('@').setValues([CRM_LOG_HEAD]);
  return s;
}
// 1-based column of a header name; appends the header at the end if missing (never touches existing data).
function crmCol_(s, name) {
  const lc = s.getLastColumn(), h = lc ? s.getRange(1, 1, 1, lc).getValues()[0].map(x => String(x).trim()) : [];
  const i = h.indexOf(name);
  if (i > -1) return i + 1;
  s.getRange(1, lc + 1).setNumberFormat('@').setValue(name);
  return lc + 1;
}
// Appends stagelog lines. Never overwrites or clears. The caller holds the script lock.
function crmAppend_(lines) {
  if (!lines || !lines.length) return;
  const s = crmLogSheet_(), lc = Math.max(s.getLastColumn(), CRM_LOG_HEAD.length);
  const h = s.getRange(1, 1, 1, lc).getValues()[0].map(x => String(x).trim());
  CRM_LOG_HEAD.forEach(k => { if (h.indexOf(k) < 0) { h.push(k); s.getRange(1, h.length).setNumberFormat('@').setValue(k); } });
  const out = lines.map(l => h.map(k => (l[k] == null ? '' : String(l[k]))));
  const g = s.getRange(s.getLastRow() + 1, 1, out.length, h.length);
  g.setNumberFormat('@'); g.setValues(out);
}
function crmFunnel_() {
  const o = crmSummary_(read_('people'), read_('stagelog'), crmToday_());
  o.updated = Utilities.formatDate(new Date(), CRM_TZ, 'yyyy-MM-dd HH:mm');
  return o;
}
// Widget write: b.action 'move' (personId, toStage?, from?) or 'no' (personId, reason, from?). via = 'widget' or 'hq'.
function crmAction_(b, via) {
  if (b.op) { if (via !== 'hq') return { error: 'token', message: 'The CRM app needs the HQ secret code.' }; return crmOp_(b); }
  ss_(); // make sure the sheet exists before taking the lock
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const s = sh_('people'), today = crmToday_();
    const vals = s.getDataRange().getValues();
    if (vals.length < 2) return { error: 'not-found', message: 'The people tab is empty.' };
    const h = vals[0].map(x => String(x).trim()), idc = h.indexOf('id');
    const pidv = String(b.personId == null ? '' : b.personId);
    let ri = -1;
    if (idc > -1 && pidv) for (let r = 1; r < vals.length; r++) if (String(vals[r][idc]) === pidv) { ri = r; break; }
    if (ri < 0) return { error: 'not-found', message: 'This person is not in the people tab any more. Refresh the widget.' };
    const row = {}; h.forEach((k, i) => { if (k) row[k] = String(vals[ri][i]); });
    // free (drag and drop) only with the HQ secret code, never with the widget key
    const res = crmApply_(row, { action: b.action, toStage: b.toStage, from: b.from, reason: b.reason, via: via, free: b.free === true && via === 'hq' }, today);
    if (res.error) return res;
    backup_('people');
    Object.keys(res.set).forEach(k => {
      const c = crmCol_(s, k);
      s.getRange(ri + 1, c).setNumberFormat('@').setValue(String(res.set[k]));
    });
    crmAppend_([res.line]);
    SpreadsheetApp.flush();
    return { ok: true, person: { id: res.line.personId, name: res.line.name, from: res.line.from, to: res.line.to }, summary: crmFunnel_() };
  } finally { lock.releaseLock(); }
}

// ---- CRM app: Sheet side ----

// Appends one row, matched to the tab's headers. Missing headers are added at the end (crmCol_). The caller holds the lock.
function crmAppendRow_(name, head, obj) {
  const s = sh_(name);
  if (s.getLastRow() < 1 || !String(s.getRange(1, 1).getValue()).trim()) s.getRange(1, 1, 1, head.length).setNumberFormat('@').setValues([head]);
  Object.keys(obj).forEach(k => crmCol_(s, k));
  const lc = s.getLastColumn(), h = s.getRange(1, 1, 1, lc).getValues()[0].map(x => String(x).trim());
  const g = s.getRange(s.getLastRow() + 1, 1, 1, h.length);
  g.setNumberFormat('@'); g.setValues([crmRowValues_(h, obj)]);
}
// The people row of an id: { s, ri (0-based in values), h, row } or null.
function crmFind_(pid) {
  const s = sh_('people'), vals = s.getDataRange().getValues();
  if (vals.length < 2) return null;
  const h = vals[0].map(x => String(x).trim()), idc = h.indexOf('id'), sc = h.indexOf('stage');
  if (idc < 0 || !pid) return null;
  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][idc]) !== pid) continue;
    if (sc > -1 && String(vals[r][sc]) === 'Merged') continue;
    const row = {}; h.forEach((k, i) => { if (k) row[k] = String(vals[r][i]); });
    return { s: s, ri: r, h: h, row: row };
  }
  return null;
}
function crmWrite_(f, set) {
  Object.keys(set).forEach(k => {
    const c = crmCol_(f.s, k);
    f.s.getRange(f.ri + 1, c).setNumberFormat('@').setValue(String(set[k]));
  });
}
// The CRM app's own changes: {op:'ping'|'set'|'order', personId, ...}. Called from crmAction_ with the HQ secret code only.
function crmOp_(b) {
  ss_(); // make sure the sheet exists before taking the lock
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const op = String(b.op || ''), today = crmToday_(), pid = String(b.personId == null ? '' : b.personId);
    if (op === 'ping') return { ok: true, crm: 4 };
    if (op === 'set') {
      const v = crmSetFields_(b.set);
      if (v.error) return v;
      const f = crmFind_(pid);
      if (!f) return { error: 'not-found', message: 'This person is not in the people tab any more. Refresh and try again.' };
      const touch = crmTouchRow_(b.touch, pid, today, 'crm' + Date.now());
      backup_('people');
      crmWrite_(f, v.set);
      if (touch) crmAppendRow_('touchlog', CRM_TOUCH_HEAD, touch);
      SpreadsheetApp.flush();
      const person = { id: pid }; Object.keys(v.set).forEach(k => { person[k] = v.set[k]; });
      return { ok: true, person: person };
    }
    if (op === 'order') {
      const o = crmOrderRow_(b, today);
      if (o.error) return o;
      const ps = sh_('purchases'), pv = ps.getDataRange().getValues();
      if (pv.length > 1) {
        const ic = pv[0].map(x => String(x).trim()).indexOf('id');
        if (ic > -1) for (let r = 1; r < pv.length; r++) if (String(pv[r][ic]) === o.row.id) return { ok: true, dup: true };
      }
      const f = crmFind_(o.row.pid);
      if (!f) return { error: 'not-found', message: 'This person is not in the people tab any more. Refresh and try again.' };
      crmAppendRow_('purchases', CRM_PUR_HEAD, o.row);
      const plan = crmOrderPlan_(f.row, o.row, b.markCustomer, today);
      if (Object.keys(plan.set).length) { backup_('people'); crmWrite_(f, plan.set); }
      if (plan.line) crmAppend_([plan.line]);
      SpreadsheetApp.flush();
      return { ok: true, order: o.row, stage: plan.stage };
    }
    return { error: 'bad-request', message: 'Unknown CRM op.' };
  } finally { lock.releaseLock(); }
}
