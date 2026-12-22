/**
 * 日程調整（×が多い候補日は自動で除外）— Google Apps Script
 *
 * データはこのスクリプトを入れたスプレッドシートの
 * 「events」「answers」シートに保存されます（初回に自動作成）。
 * 画面は GitHub Pages（index.html）から doPost で呼ばれます。
 */

// スプレッドシートのID（空なら、このスクリプトを入れたスプレッドシートを使う）
const SHEET_ID = '';
const SHEET_EV = 'events';
const SHEET_ANS = 'answers';
const MARKS = { o: 1, t: 1, x: 1 };
const DRINKS = { lots: '好き（飲み放題）', some: '嗜む程度（1・2杯）', none: '飲まない' };

/* ---------- Web ページ（Apps Script だけで表示する場合） ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const id = String(p.e || '');
  const key = String(p.admin || '');
  const t = HtmlService.createTemplateFromFile('Index');
  t.initialEvent = /^[a-z0-9]{1,40}$/.test(id) ? id : '';
  t.initialKey = /^[a-z0-9]{16,64}$/.test(key) ? key : '';
  t.baseUrl = ScriptApp.getService().getUrl();
  return t.evaluate()
    .setTitle('日程調整')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 外部ページ用 API ---------- */
function doPost(e) {
  const fns = {
    getEvent: getEvent, createEvent: createEvent, saveSettings: saveSettings,
    deleteEvent: deleteEvent, saveAnswer: saveAnswer, deleteAnswer: deleteAnswer,
    decideEvent: decideEvent, claimAdmin: claimAdmin
  };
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
function uid_() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function secret_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }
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

function loadEvent_(id) {
  const vals = rows_(evSheet_());
  const r = findRow_(vals, 0, id);
  if (!r) return null;
  return { row: r, event: JSON.parse(vals[r - 1][2]) };
}
function saveEvent_(id, event, row) {
  const s = evSheet_();
  const data = Object.assign({}, event);
  delete data.id;
  const line = [id, plain_(event.title), JSON.stringify(data), new Date()];
  if (row) s.getRange(row, 1, 1, 4).setValues([line]);
  else s.appendRow(line);
}
// 主催者キーは画面に返さない
function publicEvent_(id, event) {
  const e = Object.assign({}, event, { id: id, hasAdmin: !!event.adminKey });
  delete e.adminKey;
  delete e.pageUrl;
  return e;
}
function readEvent_(id) {
  const got = loadEvent_(id);
  if (!got) return null;
  const answers = rows_(ansSheet_()).slice(1)
    .filter(row => String(row[0]) === id)
    .map(row => {
      const a = Object.assign(JSON.parse(row[3]), { id: String(row[1]) });
      a.locked = !!a.editKey;
      delete a.editKey; // 記入者の鍵は返さない
      return a;
    })
    .sort((a, b) => (a.at || 0) - (b.at || 0));
  return { event: publicEvent_(id, got.event), answers: answers };
}
function auth_(event, key) {
  if (!event.adminKey) return; // 主催者リンクを発行する前の古いイベント
  if (String(key || '') !== event.adminKey) throw new Error('主催者用のリンクから開いたときだけ変更できます');
}
function cands_(list) {
  return (list || []).map(l => str_(l, 80)).filter(Boolean).slice(0, 200)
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
  const pageUrl = /^https:\/\/[^\s"'<>]{1,300}$/.test(String(data.pageUrl || '')) ? String(data.pageUrl) : '';
  const id = uid_();
  const adminKey = secret_();
  withLock_(() => saveEvent_(id, {
    title: title, memo: str_(data.memo, 1000), cands: cands,
    threshold: 80, minResp: 4, createdAt: Date.now(),
    adminKey: adminKey, decided: '', notify: true, pageUrl: pageUrl
  }, 0));
  return JSON.stringify({ id: id, adminKey: adminKey });
}

// 主催者キーがない古いイベントに、あとから主催者リンクを発行する
function claimAdmin(id) {
  id = checkId_(id);
  return withLock_(() => {
    const got = loadEvent_(id);
    if (!got) throw new Error('イベントが見つかりません');
    if (got.event.adminKey) throw new Error('このイベントにはすでに主催者リンクがあります');
    got.event.adminKey = secret_();
    saveEvent_(id, got.event, got.row);
    return JSON.stringify({ adminKey: got.event.adminKey });
  });
}

function saveSettings(id, key, data) {
  id = checkId_(id);
  data = data || {};
  return withLock_(() => {
    const got = loadEvent_(id);
    if (!got) throw new Error('イベントが見つかりません');
    const event = got.event;
    auth_(event, key);
    event.threshold = Math.min(100, Math.max(1, parseInt(data.threshold, 10) || 80));
    event.minResp = Math.min(100, Math.max(1, parseInt(data.minResp, 10) || 4));
    if (typeof data.notify === 'boolean') event.notify = data.notify;
    event.cands = (event.cands || []).concat(cands_(data.addCands)).slice(0, 200);
    saveEvent_(id, event, got.row);
    return JSON.stringify(readEvent_(id));
  });
}

function decideEvent(id, key, candId) {
  id = checkId_(id);
  candId = String(candId || '');
  return withLock_(() => {
    const got = loadEvent_(id);
    if (!got) throw new Error('イベントが見つかりません');
    auth_(got.event, key);
    if (candId && !(got.event.cands || []).some(c => c.id === candId)) throw new Error('候補日が見つかりません');
    got.event.decided = candId;
    saveEvent_(id, got.event, got.row);
    return JSON.stringify(readEvent_(id));
  });
}

function deleteEvent(id, key) {
  id = checkId_(id);
  withLock_(() => {
    const got = loadEvent_(id);
    if (!got) return;
    auth_(got.event, key);
    evSheet_().deleteRow(got.row);
    const as = ansSheet_();
    const vals = rows_(as);
    for (let i = vals.length - 1; i >= 1; i--) if (String(vals[i][0]) === id) as.deleteRow(i + 1);
  });
  return JSON.stringify({ ok: true });
}

function saveAnswer(eventId, answerId, data, editKey) {
  eventId = checkId_(eventId);
  data = data || {};
  const name = str_(data.name, 40);
  if (!name) throw new Error('名前を入れてください');
  let isNew = !answerId, eventForMail = null;
  const result = withLock_(() => {
    const got = loadEvent_(eventId);
    if (!got) throw new Error('イベントが見つかりません');
    const valid = {};
    (got.event.cands || []).forEach(c => { valid[c.id] = 1; });
    const marks = {};
    Object.keys(data.marks || {}).forEach(k => {
      const m = data.marks[k];
      if (valid[k] && MARKS[m]) marks[k] = m;
    });
    const drinks = (Array.isArray(data.drinks) ? data.drinks : []).filter((d, i, a) => DRINKS[d] && a.indexOf(d) === i);
    if (!str_(data.place, 100)) throw new Error('都合のいい場所を入れてください');
    if (!str_(data.food, 300)) throw new Error('食べ物のアレルギー・好き嫌いを入れてください（なければ「特になし」）');
    if (!drinks.length) throw new Error('お酒を選んでください');
    const s = ansSheet_();
    const vals = rows_(s);
    let r = 0, at = Date.now(), key = '';
    if (answerId) {
      answerId = checkId_(answerId);
      r = findRow_(vals, 1, answerId);
      if (!r || String(vals[r - 1][0]) !== eventId) throw new Error('回答が見つかりません');
      const prev = JSON.parse(vals[r - 1][3]);
      // 記入した本人（その回答の鍵を持つ人）だけが変更できる
      if (!prev.editKey || String(editKey || '') !== prev.editKey) throw new Error('この回答は、記入した人だけが変更できます');
      at = prev.at || at;
      key = prev.editKey;
    } else {
      answerId = uid_();
      key = secret_();
    }
    const answer = {
      name: name, comment: str_(data.comment, 200), marks: marks, at: at,
      place: str_(data.place, 100), food: str_(data.food, 300), drinks: drinks, editKey: key
    };
    const row = [eventId, answerId, plain_(name), JSON.stringify(answer), new Date()];
    if (r) s.getRange(r, 1, 1, 5).setValues([row]);
    else s.appendRow(row);
    eventForMail = { event: got.event, answer: answer };
    return JSON.stringify(Object.assign(readEvent_(eventId), { mine: { id: answerId, key: key } }));
  });
  if (eventForMail && eventForMail.event.notify !== false) notify_(eventId, eventForMail.event, eventForMail.answer, isNew);
  return result;
}

// 記入した本人、または主催者だけが削除できる
function deleteAnswer(eventId, answerId, key) {
  eventId = checkId_(eventId);
  answerId = checkId_(answerId);
  key = String(key || '');
  return withLock_(() => {
    const s = ansSheet_();
    const vals = rows_(s);
    const r = findRow_(vals, 1, answerId);
    if (r && String(vals[r - 1][0]) === eventId) {
      const prev = JSON.parse(vals[r - 1][3]);
      const got = loadEvent_(eventId);
      const isAuthor = !!prev.editKey && key === prev.editKey;
      const isAdmin = !!got && (got.event.adminKey ? key === got.event.adminKey : false);
      if (!isAuthor && !isAdmin) throw new Error('この回答は、記入した人か主催者だけが削除できます');
      s.deleteRow(r);
    }
    return JSON.stringify(readEvent_(eventId));
  });
}

/* ---------- 回答があったら主催者（このスクリプトの持ち主）にメール ---------- */
function notify_(eventId, event, answer, isNew) {
  try {
    const to = Session.getEffectiveUser().getEmail();
    if (!to) return;
    const sym = { o: '○', t: '△', x: '×' };
    const lines = (event.cands || []).map(c => '  ' + (sym[answer.marks[c.id]] || '－') + '  ' + c.label);
    const extra = [];
    if (answer.place) extra.push('都合のいい場所：' + answer.place);
    if (answer.food) extra.push('アレルギー・好き嫌い等：' + answer.food);
    if (answer.drinks && answer.drinks.length) extra.push('お酒：' + answer.drinks.map(d => DRINKS[d]).join('、'));
    if (answer.comment) extra.push('コメント：' + answer.comment);
    const link = event.pageUrl ? event.pageUrl + '?e=' + eventId : ScriptApp.getService().getUrl() + '?e=' + eventId;
    MailApp.sendEmail({
      to: to,
      subject: '【日程調整】' + event.title + '：' + answer.name + 'さんが' + (isNew ? '回答しました' : '回答を更新しました'),
      body: answer.name + 'さんの回答\n\n' + lines.join('\n') + (extra.length ? '\n\n' + extra.join('\n') : '') +
        '\n\nイベントを開く：' + link + '\n\n※ 通知は、イベントの「主催者向けの設定」で止められます。'
    });
  } catch (err) {
    console.warn('通知メールを送れませんでした: ' + err);
  }
}
