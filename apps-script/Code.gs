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
 */

const TEAM_CODE = '여기에-팀코드';   // ← 팀원에게 알려 줄 코드로 바꾸세요 (예: daese2027)

const RIDER_TAB = '선수';
const FIXED = ['날짜시간', '이니셜', '기록ID'];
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
    switch (p.action) {
      case 'riders': return out_({ ok: true, riders: riders_() });
      case 'addRider': return withLock_(() => { touchRider_(cleanRider_(p.rider), null, false); return { ok: true, riders: riders_() }; });
      case 'list': return out_({ ok: true, apps: list_() });
      case 'save': return withLock_(() => save_(p));
      default: return out_({ ok: false, error: 'action' });
    }
  } catch (err) {
    return out_({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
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
  const app = cleanApp_(p.app), rider = cleanRider_(p.rider);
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

  touchRider_(rider, when, !found);
  return { ok: true, id: id, updated: !!found };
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

// ---------- 보드로 보내기 ----------
function list_() {
  const out = [];
  SpreadsheetApp.getActive().getSheets().forEach(sh => {
    const name = sh.getName();
    if (name === RIDER_TAB || sh.getLastRow() < 1 || sh.getLastColumn() < FIXED.length) return;
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    if (headers[0] !== FIXED[0] || headers[1] !== FIXED[1]) return;
    const count = sh.getLastRow() - 1;
    const start = Math.max(2, sh.getLastRow() - MAX_ROWS + 1);
    const rows = count > 0 ? sh.getRange(start, 1, sh.getLastRow() - start + 1, headers.length).getValues()
      .map(r => r.map(v => v instanceof Date ? v.toISOString() : v)) : [];
    out.push({ name: name, headers: headers, rows: rows });
  });
  return out;
}
