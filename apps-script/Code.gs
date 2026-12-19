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
 * - 선수 탭: 이니셜, 처음 기록, 마지막 기록, 기록 수. 명단에 있는 이니셜만 저장할 수 있어요.
 *   새 아이는 대세 보드 관리 모드에서 넣고, 팀을 나간 아이는 관리 모드에서 내보내요 (기록도 모두 지워요).
 * - 장난 입력 막기: 말이 안 되는 숫자(LIMITS)와 하루에 너무 많은 새 기록(DAY_MAX)은 받지 않아요.
 * - 지우기: 대세 보드에서 관리자 코드를 넣은 기기만 기록을 지울 수 있어요.
 *   시트에서 줄을 직접 지워도 돼요. 그때는 보드에 최대 10분 뒤 보여요 (기록장이 답을 10분 기억해요).
 * - 기록 옮기기: 아이를 안 바꾸고 잰 기록은 저장 직후 폰에서, 또는 대세 보드 관리 모드에서 다른 아이로 옮겨요 (move).
 * - 아이 정보: 아이정보 탭에 아이마다 한 줄 (몸무게·키·크랭크·자전거·기어·타이어). 다른 폰에서도 이니셜만 누르면 따라와요.
 * - 이니셜 바꾸기: 관리자 모드에서 한 선수의 이니셜을 바꾸면(예: HD → YHD) 모든 탭의 기록이 새 이니셜로 옮겨가요.
 *   옛 이니셜은 기억해 두어서, 아직 옛 이니셜을 쓰는 기기에서 저장해도 새 이니셜로 들어가고
 *   그 기기도 다음에 기록장에 연결될 때 새 이니셜로 저절로 바뀌어요.
 * - 처음 정한 두 글자 이니셜(HD 등)은 이 스크립트를 배포한 뒤 첫 연결 때 한 번 저절로 세 글자로 바뀌어요 (AUTO_RENAME).
 */

const TEAM_CODE = '여기에-팀코드';   // ← 팀원에게 알려 줄 코드로 바꾸세요 (예: daese2027)
const ADMIN_CODE = '여기에-관리자코드'; // ← 정모님만 아는 지우기용 코드. 팀 코드와 다르게, 길게 정하세요.

const RIDER_TAB = '선수';
const FIXED = ['날짜시간', '이니셜', '기록ID'];
const NOT_RECORDS = ['숨은비밀', '생일', '아이정보', '퀴즈'];   // 훈련 기록이 아닌 탭 (선수 탭의 기록 수에 안 세요)
const PROF_TAB = '아이정보';                 // 아이마다 몸무게·키·크랭크·자전거·기어·타이어 한 줄 (팀 코드가 있어야 받아요)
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
    seedRoster_();
    if (ADMIN_ACTIONS.indexOf(p.action) >= 0) {
      const bad = adminError_(p);
      if (bad) return out_({ ok: false, error: bad });
    }
    if (WRITE_ACTIONS.indexOf(p.action) >= 0) bust_();   // 고치기 전에도, 고친 뒤에도 기억해 둔 답을 버려요
    switch (p.action) {
      case 'riders': return out_({ ok: true, riders: cached_('riders', riders_), renamed: aliases_(), left: left_() });
      case 'addRider': return withLock_(() => addRider_(p));
      case 'list': return out_({ ok: true, apps: cached_('list', list_), renamed: aliases_(), left: left_() });
      case 'history': return out_({ ok: true, apps: history_(p) });
      case 'save': return withLock_(() => save_(p));
      case 'admin': return out_({ ok: true });
      case 'delete': return withLock_(() => delete_(p));
      case 'deleteRider': return withLock_(() => deleteRider_(p));
      case 'renameRider': return withLock_(() => renameRider_(p));
      case 'move': return withLock_(() => move_(p));
      case 'profiles': return out_({ ok: true, profiles: cached_('profiles', profiles_) });
      default: return out_({ ok: false, error: 'action' });
    }
  } catch (err) {
    return out_({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
}

// ---------- 관리자 (지우기) ----------
const ADMIN_ACTIONS = ['admin', 'addRider', 'delete', 'deleteRider', 'renameRider'];   // 새 이니셜도 관리자만 넣어요
function adminError_(p) {
  if (!ADMIN_CODE || ADMIN_CODE === '여기에-관리자코드') return 'adminSetup';
  if (ADMIN_CODE === TEAM_CODE) return 'adminSame';
  if (String(p.admin || '') !== ADMIN_CODE) { Utilities.sleep(1500); return 'admin'; } // 마구 넣어 보기 늦추기
  return '';
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return out_(fn()); } finally { bust_(); lock.releaseLock(); }
}

// ---------- 답 잠깐 기억하기 (빠르게) ----------
// 보드·리포트가 열 때마다 시트를 모두 읽으면 몇 초 걸려요. 한 번 읽은 답을 10분 동안 기억해 두고 바로 줘요.
// 기록을 저장·지우기·옮기기·이니셜 바꾸기 하면 기억을 바로 버려서 새 기록이 곧장 보여요.
// 시트를 손으로 고친 것만 최대 10분 늦게 보여요 (기억이 끝나면 다시 읽어요).
const WRITE_ACTIONS = ['save', 'addRider', 'delete', 'deleteRider', 'renameRider', 'move'];
const CACHE_SEC = 600;
const CACHE_PART = 25000;             // 한 칸에 넣는 글자 수 (구글 캐시는 한 칸 100KB까지, 한글은 한 글자 3바이트)
const CACHE_PARTS = 80;               // 이보다 크면 기억하지 않고 그냥 읽어요
function cacheVer_(c) {
  let v = c.get('ver');
  if (!v) { v = Utilities.getUuid().slice(0, 8); c.put('ver', v, 21600); }
  return v;
}
function bust_() {
  try { CacheService.getScriptCache().put('ver', Utilities.getUuid().slice(0, 8), 21600); } catch (e) {}
}
function cached_(name, fn) {
  let c = null, key = '';
  try {
    c = CacheService.getScriptCache();
    key = name + '-' + cacheVer_(c);         // 읽는 사이 기록이 바뀌면 열쇠가 달라져서 옛 답은 다시 안 써요
    const n = +(c.get(key) || 0);
    if (n > 0) {
      const keys = [];
      for (let i = 0; i < n; i++) keys.push(key + '-' + i);
      const got = c.getAll(keys);
      if (keys.every(k => got[k] != null)) return JSON.parse(keys.map(k => got[k]).join(''));
    }
  } catch (e) { c = null; }
  const val = fn();
  if (c) {
    try {
      const text = JSON.stringify(val), n = Math.ceil(text.length / CACHE_PART) || 1;
      if (n <= CACHE_PARTS) {
        const put = {};
        for (let i = 0; i < n; i++) put[key + '-' + i] = text.slice(i * CACHE_PART, (i + 1) * CACHE_PART);
        c.putAll(put, CACHE_SEC);
        c.put(key, String(n), CACHE_SEC);   // 조각을 다 넣은 뒤에 '몇 조각'을 적어요
      }
    } catch (e) {}
  }
  return val;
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
  if (riders_().indexOf(rider) < 0) return { ok: false, error: 'rider' };   // 명단(관리자가 넣은 이니셜)에 있는 아이만 저장해요
  const id = String(p.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || Utilities.getUuid();
  const values = p.values && typeof p.values === 'object' ? p.values : {};
  const keys = Object.keys(values).slice(0, 40).map(k => String(k).trim().slice(0, 30)).filter(k => k && FIXED.indexOf(k) < 0);
  for (const k of keys) {                                    // 말이 안 되는 숫자는 받지 않아요 (장난 입력 막기)
    const lim = LIMITS[k], v = values[k];
    if (lim && typeof v === 'number' && (v < lim[0] || v > lim[1])) return { ok: false, error: 'limit', message: k + ' ' + v };
  }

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
  if (!found && !dayCount_(app, rider)) return { ok: false, error: 'many' };
  if (found) sh.getRange(found.getRow(), 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);

  if (NOT_RECORDS.indexOf(app) < 0) touchRider_(rider, when, !found);   // 숨은 비밀·생일은 훈련 기록 수에 안 세요
  return { ok: true, id: id, updated: !!found, rider: rider };
}

// ---------- 장난 입력 막기 ----------
// 칸 이름별로 받을 수 있는 숫자 [가장 작은, 가장 큰]. 아이들 기록으로 넉넉하게 잡았어요
const LIMITS = {
  '제자리 멀리뛰기(cm)': [20, 350], '점프 스쿼트(회)': [0, 300], '푸시업(회)': [0, 200], '플랭크(초)': [0, 900],
  '윗몸일으키기(회)': [0, 300], '벽 앉기(초)': [0, 900], '1분 버피(회)': [0, 50],
  '최대 파워(W)': [0, 2500], '평균 파워(W)': [0, 2500], '가장 빠른 랩(초)': [3, 900], '평균 랩(초)': [3, 900], '랩 수(바퀴)': [0, 200],
  '힐 타임(초)': [0, 30], '반응 시간(초)': [0, 10], '손가락 반응(초)': [0, 10],
  '몸무게(kg)': [15, 150], '키(cm)': [80, 220], '크랭크(mm)': [80, 190], '자전거 무게(kg)': [4, 20], '체인링(개)': [20, 60], '코그(개)': [9, 30], '바퀴 둘레(mm)': [1000, 2300]
};
const DAY_MAX = 60;   // 한 아이가 한 도구에 하루에 새로 저장할 수 있는 기록 수
function dayCount_(app, rider) {
  try {
    const c = CacheService.getScriptCache(), key = 'n-' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd') + '-' + rider + '-' + app;
    const n = +(c.get(key) || 0);
    if (n >= DAY_MAX && NOT_RECORDS.indexOf(app) < 0) return false;
    c.put(key, String(n + 1), 21600);
  } catch (e) {}
  return true;
}

// ---------- 선수 명단 ----------
// 우리 팀 아이들 (대회 결과에 있는 이니셜). 처음 연결 때 한 번 명단에 넣어요. 그 뒤로는 관리자가 보드에서 넣고 빼요
const ROSTER = ['JHY', 'JWC', 'JWJ', 'LBR', 'LJI', 'PJY', 'PMS', 'PTS', 'SLC', 'SLH', 'YHD'];
const ROSTER_KEY = 'roster1';
function seedRoster_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(ROSTER_KEY)) return;
  withLock_(() => {
    if (props.getProperty(ROSTER_KEY)) return {};
    const have = riders_(), gone = left_();
    ROSTER.filter(r => have.indexOf(r) < 0 && gone.indexOf(r) < 0).forEach(r => touchRider_(r, null, false));
    props.setProperty(ROSTER_KEY, new Date().toISOString());
    return {};
  });
}
/** 팀을 나간 아이 (보드 대회 결과에서도 빼요) */
function left_() {
  try { const a = JSON.parse(PropertiesService.getScriptProperties().getProperty('left') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function setLeft_(a) { PropertiesService.getScriptProperties().setProperty('left', JSON.stringify(a)); }
function addRider_(p) {
  const rider = cleanRider_(p.rider);
  touchRider_(rider, null, false);
  const gone = left_();
  if (gone.indexOf(rider) >= 0) setLeft_(gone.filter(r => r !== rider));   // 다시 온 아이
  return { ok: true, riders: riders_(), left: left_() };
}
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
  const v = riderSheet_().getDataRange().getValues();
  return v.slice(1).map(r => String(r[0])).filter(Boolean).sort();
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

// 기록 탭마다 시트 전체를 한 번에 읽어요 (예전엔 탭마다 대여섯 번 나눠 읽어서 느렸어요)
function recordData_() {
  const out = [];
  SpreadsheetApp.getActive().getSheets().forEach(sh => {
    const name = sh.getName();
    if (name === RIDER_TAB) return;
    const v = sh.getDataRange().getValues();
    if (!v.length || v[0].length < FIXED.length) return;
    const h = v[0].map(String);
    if (h[0] !== FIXED[0] || h[1] !== FIXED[1] || h[2] !== FIXED[2]) return;
    out.push({ name: name, headers: h, rows: v.slice(1) });
  });
  return out;
}

// 기록 탭 전체를 10분 동안 기억해 둬요. 한 아이 기록(history)도 시트를 다시 안 읽고 여기서 골라요.
// 날짜는 기억에 넣을 때 {d: 숫자}로 바꾸고, 꺼낼 때 다시 날짜로 돌려요.
function records_() {
  const raw = cached_('records', () => recordData_().map(t => ({
    name: t.name, headers: t.headers,
    rows: t.rows.map(r => r.map(v => v instanceof Date ? { d: v.getTime() } : v))
  })));
  return raw.map(t => ({
    name: t.name, headers: t.headers,
    rows: t.rows.map(r => r.map(v => v && typeof v === 'object' && typeof v.d === 'number' ? new Date(v.d) : v))
  }));
}

// ---------- 보드로 보내기 ----------
function list_() {
  return records_().map(t => {
    const count = t.rows.length;
    const rows = t.rows.slice(Math.max(0, count - MAX_ROWS)).map(r => r.map(v => v instanceof Date ? v.toISOString() : v));
    return { name: t.name, headers: t.headers, rows: rows, total: count };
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
  return records_().filter(t => !only || only.indexOf(t.name) >= 0).map(t => {
    const name = t.name, headers = t.headers, lastCol = headers.length;
    if (!t.rows.length) return { name: name, headers: [], rows: [] };
    let all = t.rows;
    if (since && !isNaN(since)) {
      // 줄은 거의 시간 순서로 쌓여요. since 뒤 첫 줄부터 끝까지 봐요
      let i = 0;
      while (i < all.length && !(all[i][0] instanceof Date && all[i][0] >= since)) i++;
      all = all.slice(i);
      if (!all.length) return { name: name, headers: [], rows: [] };
    }
    const mine = all.filter(r => String(r[1]) === rider && r[0] instanceof Date);
    const cols = [];
    for (let c = 3; c < lastCol; c++) if (mine.some(r => typeof r[c] === 'number')) cols.push(c);
    return {
      name: name,
      headers: cols.map(c => headers[c]),
      rows: mine.map(r => [Math.round(r[0].getTime() / 60000), String(r[2])].concat(cols.map(c => typeof r[c] === 'number' ? r[c] : null)))
    };
  });
}

// ---------- 기록 하나를 다른 아이로 옮기기 ----------
// 아이를 안 바꾸고 잰 기록을 바로잡아요. 기록ID로 줄을 찾아 이니셜만 바꾸고, 두 아이 기록 수를 다시 세요.
function move_(p) {
  const app = cleanApp_(p.app), to = alias_(cleanRider_(p.to));
  if (riders_().indexOf(to) < 0) return { ok: false, error: 'rider' };
  const id = String(p.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
  const sh = SpreadsheetApp.getActive().getSheetByName(app);
  const cell = id && sh && sh.getLastRow() > 1 ? sh.getRange(2, 3, sh.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext() : null;
  if (!cell) return { ok: false, error: 'gone' };
  const rc = sh.getRange(cell.getRow(), 2), from = String(rc.getValue());
  if (from !== to) {
    rc.setValue(to);
    if (NOT_RECORDS.indexOf(app) < 0) { recountRider_(from); recountRider_(to); }
  }
  return { ok: true, id: id, from: from, rider: to };
}

// ---------- 아이 정보 (대세 페달·폼이 이니셜만 누르면 불러와요) ----------
function profiles_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(PROF_TAB);
  if (!sh) return [];
  const v = sh.getDataRange().getValues();
  if (v.length < 2) return [];
  const headers = v[0].map(String);
  return v.slice(1).map(r => {
    const o = { at: r[0] instanceof Date ? r[0].toISOString() : '', rider: String(r[1]) };
    for (let c = 3; c < headers.length; c++) if (r[c] !== '' && r[c] != null) o[headers[c]] = r[c];
    return o;
  }).filter(o => o.rider);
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
  if (p.left) { const gone = left_(); if (gone.indexOf(rider) < 0) { gone.push(rider); setLeft_(gone); } }
  return { ok: true, deleted: deleted, riders: riders_(), left: left_() };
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
