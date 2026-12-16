/**
 * 대세 기록장 — 대전BMX유소년팀 훈련 기록을 모으는 구글 시트 스크립트
 *
 * 이 파일 전체를 구글 시트의 [확장 프로그램 > Apps Script]에 붙여 넣어요.
 * 아래 TEAM_CODE만 우리 팀 코드로 바꾸고 배포하면 끝이에요.
 * 시트 탭(미터, 선수 …)과 제목 줄은 첫 기록이 들어올 때 저절로 만들어져요.
 *
 * - 기록 탭: 앱마다 한 탭 (예: "미터"). 한 줄 = 한 번 탄 기록.
 *   A열 날짜시간, B열 이니셜, C열 기록ID, D열부터 앱이 보낸 값.
 *   앱이 새 항목을 보내면 오른쪽에 열이 하나 더 생겨요.
 * - 선수 탭: 이니셜, 처음 기록, 마지막 기록, 기록 수. 새 이니셜은 저절로 추가돼요.
 * - 지우기: 대세 보드에서 관리자 코드를 넣은 기기만 기록을 지울 수 있어요.
 *   시트에서 줄을 직접 지워도 돼요.
 * - 이니셜 바꾸기: 관리자 모드에서 한 선수의 이니셜을 바꾸면(예: HD → YHD) 모든 탭의 기록이 새 이니셜로 옮겨가요.
 *   옛 이니셜은 기억해 두어서, 아직 옛 이니셜을 쓰는 기기에서 저장해도 새 이니셜로 들어가고
 *   그 기기도 다음에 기록장에 연결될 때 새 이니셜로 저절로 바뀌어요.
 * - 처음 정한 두 글자 이니셜(HD 등)은 이 스크립트를 배포한 뒤 첫 연결 때 한 번 저절로 세 글자로 바뀌어요 (AUTO_RENAME).
 */

const TEAM_CODE = '여기에-팀코드';   // ← 팀원에게 알려 줄 코드로 바꾸세요 (예: daese2027)
const ADMIN_CODE = '여기에-관리자코드'; // ← 정모님만 아는 지우기용 코드. 팀 코드와 다르게, 길게 정하세요.

const RIDER_TAB = '선수';
const FIXED = ['날짜시간', '이니셜', '기록ID'];
const NOT_RECORDS = ['숨은비밀', '생일'];   // 훈련 기록이 아닌 탭 (선수 탭의 기록 수에 안 세요)
const MAX_ROWS = 3000;               // 탭마다 보드로 보내는 최근 기록 수

function doGet(e) { return handle_(e && e.parameter || {}); }

function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) {}
  return handle_(p);
}

function handle_(p) {
  try {
    if (TEAM_CODE === '여기에-팀코드') return out_({ ok: false, error: 'setup' });
    if (String(p.code || '') !== TEAM_CODE) return out_({ ok: false, error: 'code' });
    autoRename_();
    if (ADMIN_ACTIONS.indexOf(p.action) >= 0) {
      const bad = adminError_(p);
      if (bad) return out_({ ok: false, error: bad });
    }
    switch (p.action) {
      case 'riders': return out_({ ok: true, riders: riders_(), renamed: aliases_() });
      case 'addRider': return withLock_(() => { touchRider_(cleanRider_(p.rider), null, false); return { ok: true, riders: riders_() }; });
      case 'list': return out_({ ok: true, apps: list_(), renamed: aliases_() });
      case 'history': return out_({ ok: true, apps: history_(p) });
      case 'save': return withLock_(() => save_(p));
      case 'admin': return out_({ ok: true });
      case 'delete': return withLock_(() => delete_(p));
      case 'deleteRider': return withLock_(() => deleteRider_(p));
      case 'renameRider': return withLock_(() => renameRider_(p));
      default: return out_({ ok: false, error: 'action' });
    }
  } catch (err) {
    return out_({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
}

// ---------- 관리자 (지우기) ----------
const ADMIN_ACTIONS = ['admin', 'delete', 'deleteRider', 'renameRider'];
function adminError_(p) {
  if (!ADMIN_CODE || ADMIN_CODE === '여기에-관리자코드') return 'adminSetup';
  if (ADMIN_CODE === TEAM_CODE) return 'adminSame';
  if (String(p.admin || '') !== ADMIN_CODE) { Utilities.sleep(1500); return 'admin'; } // 마구 넣어 보기 늦추기
  return '';
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return out_(fn()); } finally { lock.releaseLock(); }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- 값 다듬기 ----------
function cleanRider_(r) {
  r = String(r || '').trim().toUpperCase();
  if (!/^[A-Z가-힣ㄱ-ㅎ]{1,6}$/.test(r)) throw new Error('이니셜은 영어 대문자나 한글 1~6글자예요');
  return r;
}
function cleanApp_(a) {
  a = String(a || '').trim();
  if (!/^[가-힣A-Za-z0-9 ]{1,20}$/.test(a) || a === RIDER_TAB) throw new Error('앱 이름이 맞지 않아요');
  return a;
}
function cleanValue_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : '';
  if (typeof v === 'boolean') return v ? '예' : '아니오';
  if (v == null) return '';
  v = String(v).slice(0, 60);
  return /^[=+\-@]/.test(v) ? "'" + v : v;   // 시트 수식으로 읽히지 않게
}
function cleanTime_(at) {
  const t = new Date(at), now = new Date();
  return isNaN(t) || Math.abs(t - now) > 3 * 864e5 ? now : t;
}

// ---------- 기록 저장 (같은 기록ID면 그 줄을 고쳐 써요) ----------
function save_(p) {
  const app = cleanApp_(p.app), rider = alias_(cleanRider_(p.rider));
  const id = String(p.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || Utilities.getUuid();
  const values = p.values && typeof p.values === 'object' ? p.values : {};
  const keys = Object.keys(values).slice(0, 40).map(k => String(k).trim().slice(0, 30)).filter(k => k && FIXED.indexOf(k) < 0);

  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(app);
  if (!sh) {
    sh = ss.insertSheet(app);
    sh.getRange(1, 1, 1, FIXED.length).setValues([FIXED]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  let headers = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), FIXED.length)).getValues()[0].map(String);
  const missing = keys.filter(k => headers.indexOf(k) < 0);
  if (missing.length) {
    sh.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    headers = headers.concat(missing);
  }

  const when = cleanTime_(p.at);
  const row = headers.map(h => h === '날짜시간' ? when : h === '이니셜' ? rider : h === '기록ID' ? id
    : (Object.prototype.hasOwnProperty.call(values, h) ? cleanValue_(values[h]) : ''));

  let found = null;
  if (sh.getLastRow() > 1) {
    found = sh.getRange(2, 3, sh.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  }
  if (found) sh.getRange(found.getRow(), 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);

  if (NOT_RECORDS.indexOf(app) < 0) touchRider_(rider, when, !found);   // 숨은 비밀·생일은 훈련 기록 수에 안 세요
  return { ok: true, id: id, updated: !!found, rider: rider };
}

// ---------- 선수 명단 ----------
function riderSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(RIDER_TAB);
  if (!sh) {
    sh = ss.insertSheet(RIDER_TAB, 0);
    sh.getRange(1, 1, 1, 4).setValues([['이니셜', '처음 기록', '마지막 기록', '기록 수']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('B:C').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  return sh;
}
function riders_() {
  const sh = riderSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])).filter(Boolean).sort();
}
function touchRider_(rider, when, isNew) {
  const sh = riderSheet_();
  const n = sh.getLastRow() - 1;
  const cell = n > 0 ? sh.getRange(2, 1, n, 1).createTextFinder(rider).matchEntireCell(true).findNext() : null;
  if (!cell) { sh.appendRow([rider, when || '', when || '', when && isNew ? 1 : 0]); return; }
  if (!when) return;
  const r = cell.getRow(), cur = sh.getRange(r, 2, 1, 3).getValues()[0];
  sh.getRange(r, 2, 1, 3).setValues([[cur[0] || when, when, (+cur[2] || 0) + (isNew ? 1 : 0)]]);
}

// ---------- 기록 탭들 ----------
function recordSheets_() {
  return SpreadsheetApp.getActive().getSheets().filter(sh => {
    if (sh.getName() === RIDER_TAB || sh.getLastRow() < 1 || sh.getLastColumn() < FIXED.length) return false;
    const h = sh.getRange(1, 1, 1, FIXED.length).getValues()[0].map(String);
    return h[0] === FIXED[0] && h[1] === FIXED[1] && h[2] === FIXED[2];
  });
}

// ---------- 보드로 보내기 ----------
function list_() {
  return recordSheets_().map(sh => {
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const count = sh.getLastRow() - 1;
    const start = Math.max(2, sh.getLastRow() - MAX_ROWS + 1);
    const rows = count > 0 ? sh.getRange(start, 1, sh.getLastRow() - start + 1, headers.length).getValues()
      .map(r => r.map(v => v instanceof Date ? v.toISOString() : v)) : [];
    return { name: sh.getName(), headers: headers, rows: rows, total: Math.max(0, count) };
  });
}

// ---------- 한 선수의 옛 기록 (보드에서 이니셜을 고르면) ----------
// 보드는 탭마다 최근 MAX_ROWS줄만 받아요. 그보다 오래된 기록은 선수 한 명 것만, 날짜와 숫자만 보내서 가볍게 해요.
// since를 주면 그 시각 뒤에 들어온 줄부터만 봐요 (보드가 한 번 받은 기록은 기기에 넣어 두고 새것만 받아요).
// 줄 하나: [날짜시간(1970년부터 분), 기록ID, 숫자 값들…]. 숫자가 아닌 값(메모 같은 것)은 null이에요.
function history_(p) {
  const rider = alias_(cleanRider_(p.rider));
  const since = p.since ? new Date(p.since) : null;
  const only = p.apps ? String(p.apps).split(',') : null;
  return recordSheets_().filter(sh => !only || only.indexOf(sh.getName()) >= 0).map(sh => {
    const name = sh.getName(), last = sh.getLastRow(), lastCol = sh.getLastColumn();
    if (last < 2) return { name: name, headers: [], rows: [] };
    let start = 2;
    if (since && !isNaN(since)) {
      // 줄은 거의 시간 순서로 쌓여요. since 뒤 첫 줄부터 끝까지 읽어요
      const dates = sh.getRange(2, 1, last - 1, 1).getValues();
      let i = 0;
      while (i < dates.length && !(dates[i][0] instanceof Date && dates[i][0] >= since)) i++;
      start = 2 + i;
      if (start > last) return { name: name, headers: [], rows: [] };
    }
    const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    const mine = sh.getRange(start, 1, last - start + 1, lastCol).getValues()
      .filter(r => String(r[1]) === rider && r[0] instanceof Date);
    const cols = [];
    for (let c = 3; c < lastCol; c++) if (mine.some(r => typeof r[c] === 'number')) cols.push(c);
    return {
      name: name,
      headers: cols.map(c => headers[c]),
      rows: mine.map(r => [Math.round(r[0].getTime() / 60000), String(r[2])].concat(cols.map(c => typeof r[c] === 'number' ? r[c] : null)))
    };
  });
}

// ---------- 지우기 (관리자 코드가 맞을 때만) ----------
function delete_(p) {
  const app = cleanApp_(p.app);
  const id = String(p.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
  const sh = SpreadsheetApp.getActive().getSheetByName(app);
  if (!id || !sh || sh.getLastRow() < 2) return { ok: true, deleted: 0 };
  const cell = sh.getRange(2, 3, sh.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  if (!cell) return { ok: true, deleted: 0 };
  const rider = String(sh.getRange(cell.getRow(), 2).getValue());
  sh.deleteRow(cell.getRow());
  recountRider_(rider);
  return { ok: true, deleted: 1 };
}

/** 한 선수의 기록을 모든 탭에서 지우고, 선수 명단에서도 빼요. */
function deleteRider_(p) {
  const rider = cleanRider_(p.rider);
  let deleted = 0;
  recordSheets_().forEach(sh => {
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const col = sh.getRange(2, 2, n, 1).getValues().map(r => String(r[0]));
    for (let i = col.length - 1; i >= 0;) {      // 아래에서부터, 붙어 있는 줄은 한 번에
      if (col[i] !== rider) { i--; continue; }
      let j = i;
      while (j > 0 && col[j - 1] === rider) j--;
      sh.deleteRows(j + 2, i - j + 1);
      deleted += i - j + 1;
      i = j - 1;
    }
  });
  const rs = riderSheet_();
  if (rs.getLastRow() > 1) {
    const cell = rs.getRange(2, 1, rs.getLastRow() - 1, 1).createTextFinder(rider).matchEntireCell(true).findNext();
    if (cell) rs.deleteRow(cell.getRow());
  }
  return { ok: true, deleted: deleted, riders: riders_() };
}

/** 지운 뒤 선수 탭의 처음·마지막 기록과 기록 수를 다시 세요. */
function recountRider_(rider) {
  const rs = riderSheet_();
  if (rs.getLastRow() < 2) return;
  const cell = rs.getRange(2, 1, rs.getLastRow() - 1, 1).createTextFinder(rider).matchEntireCell(true).findNext();
  if (!cell) return;
  let first = null, last = null, count = 0;
  recordSheets_().forEach(sh => {
    const n = sh.getLastRow() - 1;
    if (n < 1 || NOT_RECORDS.indexOf(sh.getName()) >= 0) return;
    sh.getRange(2, 1, n, 2).getValues().forEach(r => {
      if (String(r[1]) !== rider) return;
      count++;
      const t = r[0] instanceof Date ? r[0] : null;
      if (t && (!first || t < first)) first = t;
      if (t && (!last || t > last)) last = t;
    });
  });
  rs.getRange(cell.getRow(), 2, 1, 3).setValues([[first || '', last || '', count]]);
}

// ---------- 이니셜 바꾸기 (관리자 코드가 맞을 때만) ----------
// 바뀐 이니셜은 스크립트 속성 'renamed'에 {옛: 새}로 기억해요.
function aliases_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('renamed') || '{}'); } catch (e) { return {}; }
}
function alias_(rider) {
  const a = aliases_();
  for (let i = 0; i < 5 && a[rider]; i++) rider = a[rider];
  return rider;
}

// 두 글자 이니셜을 성까지 세 글자로 한 번에 바꾸는 표. 배포 후 첫 연결 때 한 번만 돌아요.
const AUTO_RENAME = { HD: 'YHD', JI: 'LJI', JY: 'PJY', MS: 'PMS', TS: 'PTS', WC: 'JWC', WJ: 'JWJ', BR: 'LBR', HY: 'JHY', IH: 'SLH', IC: 'SLC' };
const AUTO_RENAME_KEY = 'autoRename3';
function autoRename_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(AUTO_RENAME_KEY)) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;               // 다른 연결이 바꾸는 중이면 다음에
  try {
    if (props.getProperty(AUTO_RENAME_KEY)) return;
    const rs = riderSheet_();
    const have = {};
    if (rs.getLastRow() > 1) rs.getRange(2, 1, rs.getLastRow() - 1, 1).getValues().forEach(r => { have[String(r[0])] = true; });
    let moved = 0;
    Object.keys(AUTO_RENAME).forEach(from => {
      const to = AUTO_RENAME[from];
      if (have[from]) { moved += renameRider_({ from: from, to: to }).moved; return; }
      const a = aliases_();                       // 기록이 없어도 옛 이니셜 기기가 따라오게 기억만 해요
      if (!a[from] && !a[to]) { a[from] = to; props.setProperty('renamed', JSON.stringify(a)); }
    });
    props.setProperty(AUTO_RENAME_KEY, new Date().toISOString() + ' moved ' + moved);
  } finally { lock.releaseLock(); }
}

/** 한 선수의 이니셜을 모든 탭에서 바꿔요. 새 이니셜이 이미 있으면 두 선수 기록을 합쳐요. */
function renameRider_(p) {
  const from = cleanRider_(p.from), to = cleanRider_(p.to);
  if (from === to) return { ok: true, moved: 0, riders: riders_(), renamed: aliases_() };
  let moved = 0;
  recordSheets_().forEach(sh => {
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const rng = sh.getRange(2, 2, n, 1), col = rng.getValues();
    let hit = 0;
    col.forEach(r => { if (String(r[0]) === from) { r[0] = to; hit++; } });
    if (hit) { rng.setValues(col); moved += hit; }
  });
  const rs = riderSheet_();
  const find = r => rs.getLastRow() > 1 ? rs.getRange(2, 1, rs.getLastRow() - 1, 1).createTextFinder(r).matchEntireCell(true).findNext() : null;
  const old = find(from), cur = find(to);
  if (old && cur) rs.deleteRow(old.getRow());
  else if (old) old.setValue(to);
  else if (!cur) touchRider_(to, null, false);
  recountRider_(to);

  const a = aliases_();
  delete a[to];                                   // 새 이니셜이 예전에 다른 이니셜로 바뀐 적이 있으면 풀어요
  Object.keys(a).forEach(k => { if (a[k] === from) a[k] = to; });
  a[from] = to;
  PropertiesService.getScriptProperties().setProperty('renamed', JSON.stringify(a));
  return { ok: true, moved: moved, riders: riders_(), renamed: a };
}
