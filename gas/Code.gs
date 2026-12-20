/**
 * 日程調整（×が多い候補日は自動で除外）— Google Apps Script 版
 *
 * データはこのスクリプトを入れたスプレッドシートの
 * 「events」「answers」シートに保存されます（初回に自動作成）。
 */

// スプレッドシートのID（空なら、このスクリプトを入れたスプレッドシートを使う）
const SHEET_ID = '';
const SHEET_EV = 'events';
const SHEET_ANS = 'answers';
const MARKS = { o: 1, t: 1, x: 1 };

/* ---------- Web ページ ---------- */
function doGet(e) {
  const id = String((e && e.parameter && e.parameter.e) || '');
  const t = HtmlService.createTemplateFromFile('Index');
  t.initialEvent = /^[a-z0-9]{1,40}$/.test(id) ? id : '';
  t.baseUrl = ScriptApp.getService().getUrl();
  return t.evaluate()
    .setTitle('日程調整')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 外部ページ用 API（GitHub Pages などから呼ぶ） ---------- */
function doPost(e) {
  const fns = { getEvent: getEvent, createEvent: createEvent, saveSettings: saveSettings,
    deleteEvent: deleteEvent, saveAnswer: saveAnswer, deleteAnswer: deleteAnswer };
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fn = fns[req.fn];
    if (!fn) throw new Error('不明な操作です');
    const r = fn.apply(null, Array.isArray(req.args) ? req.args : []);
    out = { ok: true, data: r ? JSON.parse(r) : null };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- シート操作 ---------- */
function sheet_(name, header) {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive();
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.appendRow(header);
    s.setFrozenRows(1);
  }
  return s;
}
function evSheet_() { return sheet_(SHEET_EV, ['id', 'title', 'json', 'updatedAt']); }
function ansSheet_() { return sheet_(SHEET_ANS, ['eventId', 'answerId', 'name', 'json', 'updatedAt']); }

function rows_(s) { return s.getDataRange().getValues(); }
function findRow_(values, col, val) {
  for (let i = 1; i < values.length; i++) if (String(values[i][col]) === val) return i + 1;
  return 0;
}
// シートに表示する文字が数式として解釈されないようにする
function plain_(v) { v = String(v); return /^[=+\-@]/.test(v) ? "'" + v : v; }
function uid_() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function str_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function checkId_(id) {
  id = String(id || '');
  if (!/^[a-z0-9]{1,40}$/.test(id)) throw new Error('IDが正しくありません');
  return id;
}

function readEvent_(id) {
  const ev = rows_(evSheet_());
  const r = findRow_(ev, 0, id);
  if (!r) return null;
  const event = JSON.parse(ev[r - 1][2]);
  event.id = id;
  const answers = rows_(ansSheet_()).slice(1)
    .filter(row => String(row[0]) === id)
    .map(row => Object.assign(JSON.parse(row[3]), { id: String(row[1]) }))
    .sort((a, b) => (a.at || 0) - (b.at || 0));
  return { event: event, answers: answers };
}
function writeEvent_(id, event, rowIndex) {
  const s = evSheet_();
  const json = JSON.stringify({
    title: event.title, memo: event.memo, cands: event.cands,
    threshold: event.threshold, minResp: event.minResp, createdAt: event.createdAt
  });
  const row = [id, plain_(event.title), json, new Date()];
  if (rowIndex) s.getRange(rowIndex, 1, 1, 4).setValues([row]);
  else s.appendRow(row);
}
function cands_(list) {
  return (list || []).map(l => str_(l, 80)).filter(Boolean).slice(0, 100)
    .map(label => ({ id: uid_(), label: label }));
}

/* ---------- ページから呼ぶ関数（戻り値は JSON 文字列） ---------- */
function getEvent(id) {
  return JSON.stringify(readEvent_(checkId_(id)));
}

function createEvent(data) {
  data = data || {};
  const title = str_(data.title, 100);
  const cands = cands_(data.cands);
  if (!title) throw new Error('イベント名を入れてください');
  if (!cands.length) throw new Error('候補日程を1つ以上入れてください');
  const id = uid_();
  withLock_(() => writeEvent_(id, {
    title: title, memo: str_(data.memo, 1000), cands: cands,
    threshold: 80, minResp: 4, createdAt: Date.now()
  }, 0));
  return JSON.stringify({ id: id });
}

function saveSettings(id, data) {
  id = checkId_(id);
  data = data || {};
  return withLock_(() => {
    const ev = rows_(evSheet_());
    const r = findRow_(ev, 0, id);
    if (!r) throw new Error('イベントが見つかりません');
    const event = JSON.parse(ev[r - 1][2]);
    event.threshold = Math.min(100, Math.max(1, parseInt(data.threshold, 10) || 80));
    event.minResp = Math.min(100, Math.max(1, parseInt(data.minResp, 10) || 4));
    event.cands = (event.cands || []).concat(cands_(data.addCands)).slice(0, 100);
    writeEvent_(id, event, r);
    return JSON.stringify(readEvent_(id));
  });
}

function deleteEvent(id) {
  id = checkId_(id);
  withLock_(() => {
    const es = evSheet_();
    const r = findRow_(rows_(es), 0, id);
    if (r) es.deleteRow(r);
    const as = ansSheet_();
    const vals = rows_(as);
    for (let i = vals.length - 1; i >= 1; i--) if (String(vals[i][0]) === id) as.deleteRow(i + 1);
  });
  return JSON.stringify({ ok: true });
}

function saveAnswer(eventId, answerId, data) {
  eventId = checkId_(eventId);
  data = data || {};
  const name = str_(data.name, 40);
  if (!name) throw new Error('名前を入れてください');
  return withLock_(() => {
    const cur = readEvent_(eventId);
    if (!cur) throw new Error('イベントが見つかりません');
    const valid = {};
    cur.event.cands.forEach(c => { valid[c.id] = 1; });
    const marks = {};
    Object.keys(data.marks || {}).forEach(k => {
      const m = data.marks[k];
      if (valid[k] && MARKS[m]) marks[k] = m;
    });
    const s = ansSheet_();
    const vals = rows_(s);
    let r = 0, at = Date.now();
    if (answerId) {
      answerId = checkId_(answerId);
      r = findRow_(vals, 1, answerId);
      if (r && String(vals[r - 1][0]) !== eventId) throw new Error('回答が見つかりません');
      if (r) at = JSON.parse(vals[r - 1][3]).at || at;
    } else {
      answerId = uid_();
    }
    const row = [eventId, answerId, plain_(name),
      JSON.stringify({ name: name, comment: str_(data.comment, 200), marks: marks, at: at }), new Date()];
    if (r) s.getRange(r, 1, 1, 5).setValues([row]);
    else s.appendRow(row);
    return JSON.stringify(readEvent_(eventId));
  });
}

function deleteAnswer(eventId, answerId) {
  eventId = checkId_(eventId);
  answerId = checkId_(answerId);
  return withLock_(() => {
    const s = ansSheet_();
    const vals = rows_(s);
    const r = findRow_(vals, 1, answerId);
    if (r && String(vals[r - 1][0]) === eventId) s.deleteRow(r);
    return JSON.stringify(readEvent_(eventId));
  });
}
