/* 대세 공통 — 대세 기록장(구글 시트) 연결, 이니셜·팀 코드, 이니셜 고르기 창
 * 모든 대세 페이지(보드, 미터, 앞으로 힐타임·게이트·자세)가 이 파일 하나를 같이 써요.
 * 이니셜과 팀 코드는 기기마다 한 번만 고르면 모든 대세 페이지에 똑같이 적용돼요.
 */
(function () {
  // ▼ 구글 시트에서 [배포] 후 받은 웹 앱 주소 (https://script.google.com/macros/s/…/exec)
  const API = 'https://script.google.com/macros/s/AKfycbxF9KP80PyLSl6dAAreB_DLxTww6Ii69cRc0ONbJqyuuAfegeVQ815-H5767rNiuWK6Dg/exec';

  const K_RIDER = 'daese_rider', K_CODE = 'daese_code', K_ADMIN = 'daese_admin', K_KIDS = 'daese_kids';
  const KIDS_MAX = 6;
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
  // 관리자 코드: 이 창(탭)에만, 앱·웹을 닫으면 사라져요. 닫지 않아도 30분 동안 안 쓰면 꺼져요 (아이가 폰을 만져도 안전하게)
  const ADMIN_IDLE = 30 * 60000;
  const adminGet = () => {
    try {
      const o = JSON.parse(sessionStorage.getItem(K_ADMIN) || 'null');
      if (!o || !o.c) return '';
      if (!(Date.now() - o.t < ADMIN_IDLE)) { sessionStorage.removeItem(K_ADMIN); return ''; }
      o.t = Date.now(); sessionStorage.setItem(K_ADMIN, JSON.stringify(o));
      return o.c;
    } catch (e) { return ''; }
  };
  const adminSet = c => { try { c ? sessionStorage.setItem(K_ADMIN, JSON.stringify({ c, t: Date.now() })) : sessionStorage.removeItem(K_ADMIN); } catch (e) {} };
  set(K_ADMIN, '');   // 예전처럼 폰에 계속 남겨 둔 관리자 코드는 지워요
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RIDER_RE = /^[A-Z가-힣ㄱ-ㅎ]{1,6}$/;
  const NEW_RE = /^[A-Z]{3,4}$/;   // 새로 쓰는 이니셜은 성까지 영어 세 글자 (예: 홍길동 → HGD)
  const ERR = {
    code: '팀 코드가 맞지 않아요.',
    setup: '기록장 스크립트에 팀 코드가 아직 안 들어갔어요.',
    net: '기록장에 연결하지 못했어요. 인터넷을 확인해 주세요.',
    noapi: '기록장 주소가 아직 연결되지 않았어요.',
    admin: '관리자 코드가 맞지 않아요.',
    adminSetup: '기록장 스크립트에 관리자 코드가 아직 안 들어갔어요.',
    adminSame: '관리자 코드가 팀 코드와 같아요. 기록장 스크립트에서 다르게 바꿔 주세요.',
    rider: '명단에 없는 이니셜이라 저장하지 않았어요. 양꼬치님께 이니셜을 넣어 달라고 말해 주세요.',
    limit: '숫자가 너무 크거나 작아서 저장하지 않았어요. 다시 확인해 주세요.',
    many: '오늘은 이 도구에 기록을 너무 많이 저장했어요. 내일 다시 해 주세요.'
  };
  const K_LEFT = 'daese_left';   // 팀을 나간 아이 (보드 대회 결과에서 빼요)
  // 이 기기에서 고른 아이들 (부모님 폰 하나로 아이 여럿 기록할 때 칩으로 바로 바꿔요)
  const kids = () => { try { const a = JSON.parse(get(K_KIDS) || '[]'); return Array.isArray(a) ? a.filter(r => RIDER_RE.test(r)).slice(0, KIDS_MAX) : []; } catch (e) { return []; } };
  const setKids = a => set(K_KIDS, a.length ? JSON.stringify(a.slice(0, KIDS_MAX)) : '');
  const addKid = r => { if (!RIDER_RE.test(r)) return; const a = kids(); if (a.includes(r)) return; a.push(r); setKids(a.length > KIDS_MAX ? a.slice(-KIDS_MAX) : a); };
  const dropKid = r => setKids(kids().filter(x => x !== r));
  const readList = k => { try { const a = JSON.parse(get(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  // 명단에서 빠진 아이(팀을 나간 아이)는 이 폰 칩과 내 이니셜에서도 빼요
  function tidyKids(list) {
    if (!Array.isArray(list) || !list.length) return;
    const a = kids(), keep = a.filter(r => list.includes(r));
    if (keep.length !== a.length) setKids(keep);
    const me = get(K_RIDER);
    if (me && me !== '-' && !list.includes(me)) { set(K_RIDER, keep[0] || ''); notify(); }
  }
  const notify = () => { try { window.dispatchEvent(new CustomEvent('daese-rider')); } catch (e) {} };
  const fail = (e, msg) => { const x = new Error(msg || ERR[e] || '기록장에서 오류가 났어요.'); x.kind = e; return x; };

  async function send(body, post) {
    let res;
    try {
      res = post
        ? await fetch(API, { method: 'POST', body: JSON.stringify(body) }) // text/plain 이라 미리 묻는 요청 없이 바로 가요
        : await fetch(API + '?' + new URLSearchParams(body), { cache: 'no-store' });
    } catch (e) { throw fail('net'); }
    let j;
    try { j = await res.json(); } catch (e) { throw fail('net'); }
    if (!j.ok) throw fail(j.error, j.error === 'server' ? '기록장 오류: ' + (j.message || '') : j.error === 'limit' && j.message ? ERR.limit.replace('숫자가', `${j.message.replace(/ [^ ]*$/, '')} 숫자가`) : '');
    if (j.renamed) follow(j.renamed);
    if (Array.isArray(j.left)) set(K_LEFT, j.left.length ? JSON.stringify(j.left) : '');
    return j;
  }
  async function call(params, post) {
    if (!API) throw fail('noapi');
    return send(Object.assign({ code: get(K_CODE) }, params), post);
  }

  // ---------- 못 보낸 기록 보관함 ----------
  // 언덕·트랙에서 신호가 없으면 기록을 이 폰에 넣어 두고, 신호가 잡히면 저절로 보내요.
  // 기록ID가 같으면 기록장에서 같은 줄을 고쳐 써서, 두 번 가도 줄이 두 개 생기지 않아요.
  const K_OUT = 'daese_outbox', OUT_MAX = 300;
  const outbox = () => { try { const a = JSON.parse(get(K_OUT) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const setOut = a => { set(K_OUT, a.length ? JSON.stringify(a.slice(-OUT_MAX)) : ''); drawOut(); };
  const sameItem = (a, b) => a.app === b.app && a.id === b.id && a.at === b.at && a.rider === b.rider;   // 보내는 동안 다른 아이로 옮겼으면 다시 보내요
  function keepOut(item) { const a = outbox().filter(x => !(x.app === item.app && x.id === item.id)); a.push(item); setOut(a); }

  // ---------- 다른 아이로 옮긴 기록 ----------
  // 저장한 뒤 "다른 아이로 옮기기"를 누르면, 그 기록ID를 나중에 다시 저장해도(랩타임은 바퀴마다 같은 줄을 고쳐 써요) 옮긴 아이로 가요.
  const K_MOVED = 'daese_moved';
  const movedMap = () => { try { return JSON.parse(get(K_MOVED) || '{}') || {}; } catch (e) { return {}; } };
  function setMoved(app, id, from, to) {
    const m = movedMap(); m[app + '|' + id] = { from, to, t: Date.now() };
    const keys = Object.keys(m).sort((a, b) => m[b].t - m[a].t).slice(0, 60), out = {};
    keys.forEach(k => { out[k] = m[k]; });
    set(K_MOVED, JSON.stringify(out));
  }
  /** 이 기록이 누구 것으로 가야 하는지. 페이지가 다른 아이를 직접 골랐으면 그 아이예요 */
  function whoFor(app, id, rider) {
    const m = movedMap()[app + '|' + id];
    return m && m.from === rider ? m.to : rider;
  }
  const lastItems = {};   // 이 폰에서 방금 저장한 기록 (옮길 때 다시 보내려고 기억해요)
  const QUIET_APPS = () => [EGG_APP, BDAY_APP, PROF_APP, QUIZ_APP];

  /** 기록 저장. opts.rider: 이 아이로 (안 주면 지금 고른 아이), opts.quiet: 저장 뒤 '다른 아이로' 줄을 안 띄워요 */
  async function save(app, values, id, opts) {
    if (!API) throw fail('noapi');
    opts = opts || {};
    id = id || newId();
    // 첫 기다림 전에 이니셜을 읽어요 (페이지가 저장을 부르고 바로 이니셜을 되돌려 놔요)
    const rider = whoFor(app, id, opts.rider || get(K_RIDER));
    const item = { code: get(K_CODE), action: 'save', app, rider, id, at: new Date().toISOString(), values };
    lastItems[app + '|' + id] = { at: item.at, values, rider };
    const quiet = opts.quiet || QUIET_APPS().includes(app);
    try {
      const j = await send(item, true);
      setOut(outbox().filter(x => !(x.app === item.app && x.id === item.id)));   // 같은 기록의 옛 보관본은 이제 필요 없어요
      setTimeout(flush, 300);
      if (!quiet) moveBar(app, id, (j && j.rider) || rider);
      return j;
    } catch (e) {
      if (e.kind !== 'net') throw e;
      keepOut(item);
      if (!quiet) moveBar(app, id, rider);
      return { ok: true, id: item.id, rider: item.rider, queued: true };
    }
  }

  /** 기록 하나를 다른 아이 이니셜로 옮겨요. src: { at, values } (보드에서 옮길 때 그 줄 값) */
  async function move(app, id, to, src) {
    if (!RIDER_RE.test(to || '')) throw fail('', '이니셜이 맞지 않아요.');
    const key = app + '|' + id;
    const box = outbox(), q = box.find(x => x.app === app && x.id === id);
    let from = q ? q.rider : (lastItems[key] || {}).rider || (src && src.rider) || '';
    if (q) {   // 아직 못 보낸 기록이면 보관함에서 이니셜만 바꿔요
      q.rider = to; setOut(box);
      done();
      return { ok: true, queued: true };
    }
    let j;
    try { j = await call({ action: 'move', app, id, to }, true); }
    catch (e) {
      // 기록장 스크립트가 아직 옛 버전이거나 그 줄을 못 찾으면: 같은 기록ID로 새 이니셜과 같은 값을 다시 보내서 그 줄을 고쳐 써요
      if (e.kind !== 'action' && e.kind !== 'gone') throw e;
      const s = src || lastItems[key];
      if (!s || !s.values) throw fail('', '이 기록은 여기서 옮길 수 없어요. 보드 관리 모드에서 옮겨 주세요.');
      const item = { code: get(K_CODE), action: 'save', app, rider: to, id, at: s.at || new Date().toISOString(), values: s.values };
      try { j = await send(item, true); }
      catch (e2) { if (e2.kind !== 'net') throw e2; keepOut(item); j = { ok: true, queued: true }; }
    }
    if (j && j.from) from = j.from;
    done();
    return j;
    function done() {
      if (from) setMoved(app, id, from, to);
      if (lastItems[key]) lastItems[key].rider = to;
      try { window.dispatchEvent(new CustomEvent('daese-moved', { detail: { app, id, from, to } })); } catch (e) {}
    }
  }

  // 저장한 뒤 몇 초 동안 화면 아래에 "YHD 기록 · 다른 아이로" 줄을 띄워요 (아이를 안 바꾸고 잰 기록을 바로 옮기게)
  let mvEl = null, mvTimer = 0;
  const mvHidden = {};   // ✕로 닫은 기록은 다시 안 띄워요
  function moveBar(app, id, rider, force) {
    if (!force && (kids().length < 2 || mvHidden[app + '|' + id])) return;
    style();
    clearTimeout(mvTimer);
    if (!mvEl) { mvEl = document.createElement('div'); mvEl.className = 'ds-mv'; mvEl.setAttribute('role', 'status'); document.body.appendChild(mvEl); }
    const others = kids().filter(r => r !== rider);
    mvEl.innerHTML = `<div class="ds-mvTop"><span>저장한 기록</span><b>${esc(rider)}</b><button type="button" data-mv="open">다른 아이로 옮기기</button><button type="button" class="ds-mvX" data-mv="x" aria-label="닫기">✕</button></div>`;
    mvEl.hidden = false;
    const hide = () => { if (mvEl) mvEl.hidden = true; clearTimeout(mvTimer); };
    const arm = ms => { clearTimeout(mvTimer); mvTimer = setTimeout(hide, ms); };
    arm(9000);
    mvEl.onclick = async e => {
      const b = e.target.closest('button[data-mv]'); if (!b) return;
      const act = b.dataset.mv;
      if (act === 'x') { mvHidden[app + '|' + id] = 1; hide(); return; }
      if (act === 'open') {
        arm(20000);
        mvEl.innerHTML = `<div class="ds-mvTop"><span><b>${esc(rider)}</b> 기록을 누구 것으로?</span><button type="button" class="ds-mvX" data-mv="x" aria-label="닫기">✕</button></div><div class="ds-mvKids">${others.map(r => `<button type="button" data-mv="to" data-r="${esc(r)}">${esc(r)}</button>`).join('')}<button type="button" class="ds-mvMore" data-mv="more">다른 이니셜</button></div>`;
        return;
      }
      let to = b.dataset.r;
      if (act === 'more') {
        hide();
        const keep = get(K_RIDER);
        to = await pick({ title: `${rider} 기록을 누구 것으로 옮길까요?`, note: '고른 아이 기록으로 옮겨요. 지금 고른 아이는 그대로예요.', remember: false });
        set(K_RIDER, keep);
        if (!to || to === rider) return;
      }
      if (!to) return;
      hide();
      try {
        await move(app, id, to);
        const cur = get(K_RIDER);
        if (cur === rider) toast(`${to} 기록으로 옮겼어요. 지금은 ${rider} 차례로 되어 있어요`, 'ok', { label: `${to}로 바꾸기`, run: () => { set(K_RIDER, to); notify(); } });
        else toast(`${to} 기록으로 옮겼어요 ✓`, 'ok');
      } catch (err) { toast(err.message, 'bad'); }
    };
  }

  /** 재는 화면에 지금 누구 기록인지 크게 보여 줘요. rider: 이니셜, '-'는 연습, ''는 아직 안 고름 */
  function whoTag(el, rider) {
    if (!el) return;
    style();
    el.classList.add('ds-who');
    const r = rider === undefined ? get(K_RIDER) : rider;
    el.classList.toggle('none', !r || r === '-');
    el.innerHTML = r === '-' ? '<small>지금</small><b>연습</b><small>저장 안 함</small>' : r ? `<small>지금 기록</small><b>${esc(r)}</b>` : '<small>지금 기록</small><b>누구?</b>';
  }

  // ---------- 아이 정보 (폰에 먼저 저장하고 기록장 아이정보 탭에도 맞춰 둬요. 공개 저장소에는 절대 안 올라가요) ----------
  // 몸무게·키·크랭크 길이·자전거 무게·기어·타이어. 이니셜만 누르면 대세 페달·여러 명·자세가 저절로 불러와요.
  const K_PROF = 'daese_prof';
  const TIRES = [['20x1-1/8', '20 x 1-1/8 (451)', 1555], ['20x1-3/8', '20 x 1-3/8 (451)', 1595], ['20x1.5', '20 x 1.5 (406)', 1475], ['20x1.6', '20 x 1.6 (406)', 1490], ['20x1.75', '20 x 1.75 (406)', 1515], ['20x1.85', '20 x 1.85 (406)', 1530], ['20x2.0', '20 x 2.0 (406)', 1555], ['24x1.75', '24 x 1.75 크루저 (507)', 1825]];
  const PROF_FIELDS = [
    ['w', '몸무게', 'kg', 15, 150, '예: 30'], ['h', '키', 'cm', 80, 220, '예: 130'], ['crank', '크랭크 길이', 'mm', 80, 190, '예: 140'],
    ['bike', '자전거 무게', 'kg', 4, 20, '예: 9'], ['ring', '체인링 이빨', '개', 20, 60, '예: 44'], ['cog', '코그 이빨', '개', 9, 30, '예: 16']
  ];
  const PROF_RANGE = { wheel: [1000, 2300] }; PROF_FIELDS.forEach(f => { PROF_RANGE[f[0]] = [f[3], f[4]]; });
  const PROF_APP = '아이정보', PROF_ID = r => 'p-' + r;
  const PROF_COLS = { w: '몸무게(kg)', h: '키(cm)', crank: '크랭크(mm)', bike: '자전거 무게(kg)', ring: '체인링(개)', cog: '코그(개)', tire: '타이어', wheel: '바퀴 둘레(mm)', sen: '센서', g: '학년', gy: '학년 정한 해', ad: '어른' };   // ad: 'Y' 어른 · 'N' 아이 (비어 있으면 ADULTS 기본 명단을 따라요)   // g·gy: 게임방 퀴즈 학년 (1~9, 7 = 중1). 해가 바뀌면(1월 1일) 한 학년씩 올라가요   // sen: 그 아이가 쓰는 센서 이름 (쉼표로, 듀오는 둘)
  const profAll = () => { try { const m = JSON.parse(get(K_PROF) || '{}'); return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; } };
  const prof = r => (r && profAll()[r]) || {};
  // 같이 타는 어른들: 순위에는 그대로 나오고, 배지·포도송이·공식훈련 인원에서는 빠져요 (아이들 배지를 어른이 가져가지 않게)
  // 기본 명단은 여기, 관리 모드에서 아이정보 '어른' 칸(Y/N)으로 바꿀 수 있어요. 이니셜만 써요
  const ADULTS = ['YJM', 'SDJ', 'JYH', 'LJY', 'KKY'];
  const isAdult = r => { if (!r) return false; const a = prof(r).ad; return a === 'Y' ? true : a === 'N' ? false : ADULTS.includes(r); };
  /** 아이 정보 바꾸기. 이 폰에 넣고 기록장 아이정보 탭에도 보내요 (신호가 없으면 보관했다가 보내요) */
  function setProf(r, patch, local) {
    if (!RIDER_RE.test(r || '')) return;
    const m = profAll(), o = Object.assign({}, m[r] || {});
    let changed = false;
    Object.keys(patch).forEach(k => {
      if (!PROF_COLS[k]) return;
      const v = patch[k], rg = PROF_RANGE[k];
      if (rg && typeof v === 'number' && isFinite(v) && v > 0 && (v < rg[0] || v > rg[1])) return;   // 치는 중인 숫자(예: 32를 치다 3)는 넘겨요
      if (v === '' || v == null || (typeof v === 'number' && !(isFinite(v) && v > 0))) { if (k in o) { delete o[k]; changed = true; } }
      else if (o[k] !== v) { o[k] = v; changed = true; }
    });
    if (o.tire && !o.wheel) { const t = TIRES.find(x => x[0] === o.tire); if (t) { o.wheel = t[2]; changed = true; } }
    if (!changed && !local) return;
    o._t = local || Date.now();
    m[r] = o;
    set(K_PROF, JSON.stringify(m));
    try { window.dispatchEvent(new CustomEvent('daese-prof', { detail: { rider: r } })); } catch (e) {}
    if (!local) profPush(r, o);
  }
  // 기록장 스크립트가 아이정보를 받는 새 버전일 때만 보내요 (옛 버전은 훈련 기록으로 세어 버려요)
  const K_PROF_SRV = 'daese_prof_srv';
  const profWait = {};
  function profPush(r) {   // 칸을 고치는 동안은 기다렸다가 마지막 값만 한 번 보내요
    if (!API || !get(K_CODE) || !get(K_PROF_SRV)) return;
    clearTimeout(profWait[r]);
    profWait[r] = setTimeout(() => { delete profWait[r]; profSend(r, prof(r)); }, 1500);
  }
  function profSend(r, o) {
    const values = {};
    Object.keys(PROF_COLS).forEach(k => { values[PROF_COLS[k]] = o[k] != null ? o[k] : ''; });
    save(PROF_APP, values, PROF_ID(r), { rider: r, quiet: true }).catch(() => {});
  }
  // 기록장에 있는 아이 정보가 이 폰 것보다 새것이면 받아 와요 (다른 폰에서 넣은 값)
  function profMerge(rows) {
    if (!Array.isArray(rows)) return;
    const m = profAll(); let ch = [];
    rows.forEach(x => {
      const r = String(x.rider || ''); if (!RIDER_RE.test(r)) return;
      const t = Date.parse(x.at || '') || 0, mine = m[r];
      if (mine && (mine._t || 0) >= t) return;
      const o = { _t: t };
      Object.keys(PROF_COLS).forEach(k => { const v = x[PROF_COLS[k]]; if (v !== '' && v != null) o[k] = k === 'tire' || k === 'sen' || k === 'ad' ? String(v) : +v; });
      m[r] = o; ch.push(r);
    });
    if (!ch.length) return;
    set(K_PROF, JSON.stringify(m));
    ch.forEach(r => { try { window.dispatchEvent(new CustomEvent('daese-prof', { detail: { rider: r } })); } catch (e) {} });
  }
  function profRows(apps) {   // 보드처럼 기록장 전체를 받을 때 같이 들어 있는 아이정보 탭
    const t = (apps || []).find(a => a && a.name === PROF_APP); if (!t) return;
    profMerge(t.rows.map(row => { const o = { at: row[0], rider: row[1] }; t.headers.forEach((h, i) => { if (i > 2) o[h] = row[i]; }); return o; }));
  }
  let profAt = 0, profP = null;
  function profFetch(force) {
    if (!API || !get(K_CODE)) return Promise.resolve();
    if (profP) return profP;
    if (!force && Date.now() - profAt < 60e3) return Promise.resolve();
    profAt = Date.now();
    profP = call({ action: 'profiles' }).then(j => {
      if (!Array.isArray(j.profiles)) return;
      set(K_PROF_SRV, '1');
      profMerge(j.profiles);
      // 이 폰에서 고치고 아직 기록장에 없는(또는 더 새) 정보는 올려요
      const srv = {}; j.profiles.forEach(x => { srv[x.rider] = Date.parse(x.at || '') || 0; });
      const m = profAll();
      Object.keys(m).forEach(r => { const o = m[r]; if (o && Object.keys(o).some(k => PROF_COLS[k]) && (o._t || 0) > (srv[r] || 0) + 1000) profPush(r, o); });
    }).catch(() => {}).then(() => { profP = null; });
    return profP;
  }
  // 예전에 폼(크랭크·키)과 페달(몸무게·자전거)에 따로 넣어 둔 값을 한 번 옮겨 와요
  (function migrate() {
    if (get('daese_prof_v1')) return;
    try {
      const m = profAll();
      const body = JSON.parse(localStorage.getItem('daese_form_body') || '{}') || {};
      Object.keys(body).forEach(r => {
        if (!RIDER_RE.test(r)) return;
        const b = body[r] || {}, o = m[r] = m[r] || {};
        if (b.c > 0 && !o.crank) o.crank = +b.c;
        if (b.h > 0 && !o.h) o.h = +b.h;
      });
      const me = get(K_RIDER);
      if (RIDER_RE.test(me)) {
        const g = k => { try { const v = localStorage.getItem('bmxpc_' + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } };
        const o = m[me] = m[me] || {};
        if (+g('wgt') > 0 && !o.w) o.w = +g('wgt');
        if (+g('bike') > 0 && !o.bike) o.bike = +g('bike');
        if (+g('ring') > 0 && !o.ring) o.ring = +g('ring');
        if (+g('cog') > 0 && !o.cog) o.cog = +g('cog');
        if (g('tire') && !o.tire) o.tire = String(g('tire'));
        if (+g('wheel') > 0 && !o.wheel) o.wheel = +g('wheel');
      }
      Object.keys(m).forEach(r => { if (!Object.keys(m[r] || {}).length) delete m[r]; else m[r]._t = m[r]._t || Date.now(); });
      if (Object.keys(m).length) set(K_PROF, JSON.stringify(m));
    } catch (e) {}
    set('daese_prof_v1', '1');
  })();
  /** 아이 정보 칸들 (고르기 창 안에 넣어요) */
  function profHtml(r) {
    const o = prof(r);
    return PROF_FIELDS.map(([k, l, u, mn, mx, ph]) => `<label class="ds-pf">${l} <small>${u}</small><input class="ds-code" type="number" inputmode="decimal" data-pf="${k}" min="${mn}" max="${mx}" placeholder="${ph}" value="${o[k] != null ? esc(o[k]) : ''}"></label>`).join('')
      + `<label class="ds-pf ds-pfw">타이어<select data-pf="tire"><option value="">모름</option>${TIRES.map(t => `<option value="${t[0]}"${o.tire === t[0] ? ' selected' : ''}>${t[1]}</option>`).join('')}</select></label>`;
  }
  function profRead(box, r) {
    const p = {};
    box.querySelectorAll('[data-pf]').forEach(el => {
      const k = el.dataset.pf;
      if (k === 'tire') {   // 타이어를 바꾸면 바퀴 둘레도 그 크기 기본값으로
        p.tire = el.value;
        if (!el.value) p.wheel = '';
        else if (prof(r).tire !== el.value) { const t = TIRES.find(x => x[0] === el.value); if (t) p.wheel = t[2]; }
        return;
      }
      const f = PROF_FIELDS.find(x => x[0] === k), v = parseFloat(el.value);
      p[k] = v >= f[3] && v <= f[4] ? v : '';
    });
    return p;
  }


  let flushing = false;
  async function flush() {
    if (flushing || !API || !outbox().length) return 0;
    flushing = true;
    const done = [], sent = [];
    try {
      for (const item of outbox()) {
        try { await send(item, true); done.push(item); sent.push(item); continue; }
        catch (e) {
          if (e.kind === 'net') break;
          if (e.kind === 'code' && get(K_CODE) && item.code !== get(K_CODE)) {   // 팀 코드를 고쳐 넣었으면 새 코드로
            try { await send(Object.assign({}, item, { code: get(K_CODE) }), true); done.push(item); sent.push(item); continue; }
            catch (e2) { if (e2.kind === 'net') break; }
          }
          if (['server', 'rider', 'limit', 'many'].includes(e.kind)) { done.push(item); continue; }   // 기록장이 받을 수 없는 기록이에요. 다시 보내도 안 돼요
          break;   // 팀 코드가 틀렸거나 기록장 설정 전: 고칠 때까지 기다려요
        }
      }
    } finally { flushing = false; }
    if (done.length) setOut(outbox().filter(x => !done.some(d => sameItem(d, x))));
    const shown = sent.filter(x => !QUIET_APPS().includes(x.app));   // 숨은 비밀은 조용히 보내요
    if (shown.length) {
      try { window.dispatchEvent(new CustomEvent('daese-sent', { detail: { items: shown.map(x => ({ app: x.app, id: x.id, rider: x.rider })) } })); } catch (e) {}
      toast(`이 폰에 보관해 둔 기록 ${shown.length}개를 보드에 보냈어요 ✓`, 'ok');
    }
    return sent.length;
  }
  // 보관함 알림 줄 (첫 화면·보드에 있어요)
  function drawOut() {
    const els = document.querySelectorAll('[data-ds-outbox]');
    if (!els.length) return;
    style();
    const n = outbox().filter(x => !QUIET_APPS().includes(x.app)).length;
    els.forEach(el => {
      el.hidden = !n;
      el.className = 'ds-out';
      el.innerHTML = n ? `<span>이 폰에 아직 못 보낸 기록 <b>${n}개</b>. 신호가 잡히면 저절로 보내요.</span><button type="button">지금 보내기</button>` : '';
      const b = el.querySelector('button');
      if (b) b.onclick = async () => { b.disabled = true; b.textContent = '보내는 중…'; const k = await flush(); if (!k && outbox().length) toast('아직 신호가 없어요. 잡히면 저절로 보내요.', 'bad'); drawOut(); };
    });
  }
  window.addEventListener('online', () => flush());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush(); });
  setInterval(() => { if (outbox().length) flush(); }, 20000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { drawOut(); setTimeout(flush, 1500); });
  else { setTimeout(drawOut, 0); setTimeout(flush, 1500); }

  /** 관리자가 이니셜을 바꾸면(예: HD → YHD) 이 기기의 내 이니셜과 우리 아이 칩도 새 이니셜로 */
  function follow(map) {
    const to = r => { for (let i = 0; i < 5 && r && map[r]; i++) r = map[r]; return r; };
    let changed = false;
    const me = get(K_RIDER), me2 = to(me);
    if (me2 !== me && RIDER_RE.test(me2)) { set(K_RIDER, me2); changed = true; }
    const a = kids(), b = [];
    a.forEach(r => { const n = to(r); if (RIDER_RE.test(n) && !b.includes(n)) b.push(n); });
    if (b.join() !== a.join()) { setKids(b); changed = true; }
    if (changed) notify();
  }

  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
  /** 같은 영상 파일이면 언제 올려도 같은 기록ID (크기 + 앞뒤 256KB 내용으로 만들어요).
   *  그래서 같은 영상을 다시 분석하면 보드에 새 줄이 생기지 않고 같은 줄을 고쳐 써요 */
  async function fileId(file, tag) {
    try {
      const K = 262144, n = file.size;
      const head = new Uint8Array(await file.slice(0, Math.min(n, K)).arrayBuffer());
      const tail = new Uint8Array(await file.slice(Math.max(0, n - K), n).arrayBuffer());
      const meta = new TextEncoder().encode(`${tag || ''}|${n}|`);
      const all = new Uint8Array(meta.length + head.length + tail.length);
      all.set(meta); all.set(head, meta.length); all.set(tail, meta.length + head.length);
      let hex = '';
      if (crypto.subtle && crypto.subtle.digest) {
        const h = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
        for (let i = 0; i < 14; i++) hex += h[i].toString(16).padStart(2, '0');
      } else {
        // 아주 오래된 브라우저: 간단한 해시 두 개
        let a = 2166136261, b = 5381;
        for (let i = 0; i < all.length; i++) { a = Math.imul(a ^ all[i], 16777619); b = (Math.imul(b, 33) + all[i]) | 0; }
        hex = (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
      }
      return 'v-' + hex;
    } catch (e) { return newId(); }
  }

  // ---------- 아이폰 소리 ----------
  // 아이폰은 무음 모드(벨 소리 끔)이면 웹 소리를 막아요. 버튼을 누를 때 소리 없는 짧은 음악을 같이 틀면
  // 아이폰이 이 페이지를 "음악 재생"으로 보고 무음 모드에서도 소리를 내요. 마이크를 쓰는 동안은 필요 없어요.
  const SILENT = 'data:audio/wav;base64,UklGRsQPAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAPAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
  let keepEl = null;
  const sound = {
    /** 버튼을 누른 순간에 불러요. type: 'playback'(소리만) 또는 'play-and-record'(마이크도) */
    on(type) {
      type = type || 'playback';
      try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {}
      if (type !== 'playback') return;
      try {
        if (!keepEl) {
          keepEl = new Audio(SILENT); keepEl.loop = true; keepEl.preload = 'auto';
          keepEl.setAttribute('playsinline', ''); keepEl.setAttribute('x-webkit-airplay', 'deny');
        }
        const p = keepEl.play(); if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    },
    off() { try { if (keepEl) keepEl.pause(); } catch (e) {} },
    /** 소리 장치 시계가 실제로 가는지 확인해요. 안 가면 소리가 안 나고 신호 시간도 틀려요 */
    async ready(ctx, ms) {
      if (!ctx) return false;
      ms = ms || 1500;
      const t0 = performance.now();
      try { if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, ms))]); } catch (e) {}
      const c0 = ctx.currentTime;
      while (performance.now() - t0 < ms + 300) {
        await new Promise(r => setTimeout(r, 50));
        if (ctx.state === 'running' && ctx.currentTime > c0) return true;
      }
      return false;
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') sound.off(); });

  // ---------- 신기록 ----------
  // 저장할 때 그 아이 지난 기록, 팀 전체 기록과 견줘요. 기록장(보드와 같은 최근 기록)을 2분에 한 번만 받아 와요.
  // 신호가 없으면 이 폰에 넣어 둔 최고 기록과 견줘요.
  const K_BEST = 'daese_best';
  let teamApps = null, teamAt = 0, recent = [];
  const shown = {};   // 기록ID마다 이미 축하한 값 (랩타임은 바퀴마다 같은 줄을 고쳐 저장해요)
  async function best(app, field, rider, id, v, opts) {
    opts = opts || {};
    v = +v;
    if (!(v > 0) || !rider || !RIDER_RE.test(rider)) return '';
    const low = !opts.higher;
    const better = (a, b) => b == null || (low ? a < b - 1e-9 : a > b + 1e-9);
    const kT = app + '|' + field, kP = kT + '|' + rider;
    let C = {}; try { C = JSON.parse(get(K_BEST) || '{}') || {}; } catch (e) {}
    let pb = null, tb = null, have = false;
    try {
      if (!teamApps || Date.now() - teamAt > 120e3) {
        const apps = await Promise.race([D.list(), new Promise((_, no) => setTimeout(() => no(fail('net')), 8000))]);
        teamApps = apps; teamAt = Date.now(); recent = [];
      }
      const t = teamApps.find(a => a.name === app);
      if (t) {
        const ci = t.headers.indexOf(field);
        if (ci >= 0) for (const r of t.rows) {
          if (String(r[2]) === String(id)) continue;
          const x = +r[ci]; if (!(x > 0)) continue;
          if (better(x, tb)) tb = x;
          if (String(r[1]) === rider && better(x, pb)) pb = x;
        }
      }
      for (const o of recent) {
        if (o.k !== kT || o.id === id) continue;
        if (better(o.v, tb)) tb = o.v;
        if (o.rider === rider && better(o.v, pb)) pb = o.v;
      }
      have = true;
      // 받아 온 팀·개인 최고를 이 폰에도 적어 둬요 (신호가 없을 때 팀 신기록을 잘못 축하하지 않게)
      if (tb != null && better(tb, C[kT] && C[kT].v)) C[kT] = { v: tb, id: 'srv' };
      if (pb != null && better(pb, C[kP] && C[kP].v)) C[kP] = { v: pb, id: 'srv' };
    } catch (e) {}
    if (!have) {   // 신호 없음: 이 폰에 넣어 둔 값
      const p = C[kP], q = C[kT];
      if (p && p.id !== id) pb = p.v;
      if (q && q.id !== id) tb = q.v;
    }
    recent = recent.filter(o => !(o.k === kT && o.id === id)); recent.push({ k: kT, id, rider, v });
    if (better(v, C[kP] && C[kP].v)) C[kP] = { v, id };
    if (better(v, C[kT] && C[kT].v)) C[kT] = { v, id };
    set(K_BEST, JSON.stringify(C));
    const kind = tb != null && better(v, tb) ? 'team' : pb != null && better(v, pb) ? 'me' : '';
    lucky(opts.num != null ? String(opts.num) : (Number.isInteger(v) ? String(v) : v.toFixed(2)), kind && opts.show !== false ? 3200 : 400);
    if (!kind) return '';
    const sk = kT + '|' + id;   // 웨이트처럼 한 기록에 종목이 여러 개면 종목마다 따로 봐요
    if (shown[sk] && shown[sk].kind === 'team' && kind === 'me') return '';
    if (shown[sk] && !better(v, shown[sk].v)) return '';
    shown[sk] = { v, kind };
    if (opts.show !== false) celebrate(kind, opts.label || `${rider} ${v}`);
    return kind;
  }

  // 숨은 재미 ① 행운의 숫자: 11.11, 7.77, 12.34, 3.21, 333처럼 숫자가 재미있으면 반짝 배지가 떠요
  // (같은 숫자 셋 이상, 하나씩 늘거나 줄어드는 숫자 셋 이상, 앞뒤가 같은 네 자리 이상)
  let luckyAt = 0;
  function luckyKind(str) {
    const raw = String(str), d = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''), n = parseFloat(raw);
    const t = new Date(), mmdd = String(t.getMonth() + 1) + String(t.getDate()).padStart(2, '0');
    if (d === '1004') return '천사 숫자 😇';
    if (d === '314' || d === '3141') return '원주율 π';
    if (d === '119') return '불 끄러 출동 🚒';
    if (d === '112') return '경찰 출동 🚓';
    if (d === '486') return '사랑해 숫자 💗';
    if (d === '1111') return '빼빼로 숫자';
    if (d.length >= 3 && d === mmdd) return '오늘 날짜 숫자 📅';
    if (/^7+$/.test(d) && d.length >= 2) return '럭키 세븐 🍀';
    if (d.length >= 3 && /^(\d)\1+$/.test(d)) return '같은 숫자';
    if (d.length >= 3) {
      let up = true, dn = true;
      for (let i = 1; i < d.length; i++) { if (+d[i] !== +d[i - 1] + 1) up = false; if (+d[i] !== +d[i - 1] - 1) dn = false; }
      if (up) return '계단 숫자 📈';
      if (dn) return '거꾸로 계단 📉';
    }
    if (d.length >= 4 && d === [...d].reverse().join('')) return '거울 숫자 🪞';
    if (d.length >= 4 && /^(\d\d)\1$/.test(d)) return '쌍둥이 숫자 👯';
    if (n >= 100 && Number.isInteger(n) && n % 100 === 0) return '딱 떨어지는 숫자 🎯';
    if (/\.00$/.test(raw) && n > 0) return '딱 떨어지는 숫자 🎯';
    return '';
  }
  function lucky(str, wait) {
    const k = luckyKind(str);
    if (!k || Date.now() - luckyAt < 6000) return '';
    luckyAt = Date.now();
    setTimeout(() => {
      const b = document.createElement('div');
      b.className = 'ds-lucky';
      b.innerHTML = `<i>✦</i><b>행운의 숫자!</b><span>${String(str).replace(/[<>&]/g, '')}</span><small>${k}</small><i>✦</i>`;
      document.body.appendChild(b);
      try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch (e) {}
      setTimeout(() => b.remove(), 3000);
      setTimeout(() => egg('lucky'), 3100);
    }, wait || 0);
    return k;
  }

  // 숨은 재미 ② 명절·기념일: 그날이 되면 화면에 그날다운 것이 날아다니고, 그날 처음 열면 인사가 떠요.
  // 기록을 재는 화면(카메라·마이크·센서)은 정확도가 먼저라 빼요. 주소에 ?fest=halloween 처럼 붙이면 언제든 미리 볼 수 있어요
  const LUNAR = { 2026: ['02-17', '09-25'], 2027: ['02-07', '09-15'], 2028: ['01-27', '10-03'], 2029: ['02-13', '09-22'], 2030: ['02-03', '09-12'], 2031: ['01-23', '10-01'] }; // 설날, 추석 (한국천문연구원 음양력 기준)
  const FESTS = {
    newyear: { greet: '🎉 새해 복 많이 받으세요! 올해도 신기록 가자!', fx: 'rise', g: ['🎉', '✨', '🎊'] },
    seollal: { greet: '🪁 설날이에요! 새해 복 많이 받으세요', fx: 'rise', g: ['🪁', '🧧', '✨'] },
    valentine: { greet: '🍫 발렌타인데이! 오늘 초콜릿 먹고 힘내요', fx: 'rise', g: ['💗', '🍫', '💕'] },
    samil: { greet: '🇰🇷 삼일절, 대한독립 만세!', fx: 'rise', g: ['🇰🇷'] },
    whiteday: { greet: '🍭 화이트데이! 사탕 먹고 힘내요', fx: 'fall', g: ['🍬', '🍭'] },
    fools: { greet: '', fx: 'fall', g: ['🤡'], few: true },
    children: { greet: '🎈 어린이날 축하해요! 오늘의 주인공은 바로 너!', fx: 'rise', g: ['🎈', '🎈', '🎁', '🚲'] },
    liberation: { greet: '🇰🇷 광복절이에요. 대한민국 만세!', fx: 'rise', g: ['🇰🇷'] },
    chuseok: { greet: '🌕 즐거운 추석! 보름달에 소원 빌어요', fx: 'moon', g: ['🐇', '🌾', '✨'] },
    hangul: { greet: '한글날! 가나다라마바사 ㅎㅎ', fx: 'fall', g: ['ㄱ', 'ㄴ', 'ㄷ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅎ'], text: true },
    halloween: { greet: '🎃 해피 할로윈! 트릭 오어 트릿!', fx: 'float', g: ['🎃', '🦇', '👻', '🦇'] },
    pepero: { greet: '빼빼로데이! 오늘은 1이 네 개 (11.11)', fx: 'pepero', g: [] },
    christmas: { greet: '🎄 메리 크리스마스!', fx: 'snow', g: ['🎄', '🎅', '⛄'] },
    daese: { greet: '🎂 오늘은 대세 생일이에요! 2026년 12월 14일에 태어났어요', fx: 'rise', g: ['🎂', '🎉', '🚲', '🎈'] },
    yearend: { greet: '🎆 올 한 해 정말 수고했어요! 내년엔 더 빠르게', fx: 'rise', g: ['🎆', '✨'] },
  };
  function festOf(d, plain) {
    const q = plain ? '' : (location.search.match(/[?&]fest=(\w+)/) || [])[1];
    if (q && FESTS[q]) return q;
    if (!plain && /[?&]snow\b/.test(location.search)) return 'christmas';
    const m = d.getMonth() + 1, day = d.getDate(), md = `${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const near = s => { if (!s) return false; const [a, b] = s.split('-').map(Number), t = new Date(d.getFullYear(), a - 1, b); return Math.abs(new Date(d.getFullYear(), m - 1, day) - t) <= 864e5 * 1.01; }; // 전날~다음 날
    const L = LUNAR[d.getFullYear()] || [];
    if (near(L[0])) return 'seollal';
    if (near(L[1])) return 'chuseok';
    return ({ '01-01': 'newyear', '02-14': 'valentine', '03-01': 'samil', '03-14': 'whiteday', '04-01': 'fools', '05-05': 'children', '08-15': 'liberation', '10-09': 'hangul', '11-11': 'pepero', '12-14': 'daese', '12-31': 'yearend' })[md]
      || (m === 10 && day >= 25 ? 'halloween' : m === 12 && day >= 20 && day <= 25 ? 'christmas' : '');
  }
  const festId = festOf(new Date());
  const measuring = () => /\/(hilltime|gate|laptime|meter|randomgate|clip|form|live)\//.test(location.pathname);
  // 오늘 이 기기에서 처음이면 true (같은 날 여러 번 놀라지 않게)
  function once(key) {
    const t = new Date(), k = 'daese_once', day = `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`;
    let o = {}; try { o = JSON.parse(get(k) || '{}') || {}; } catch (e) {}
    if (/[?&]fest=/.test(location.search)) return true;
    if (o[key] === day) return false;
    o[key] = day; set(k, JSON.stringify(o)); return true;
  }
  // ---------- 숨은 비밀(이스터에그) 모으기: 아이 이니셜마다 따로 모아요 ----------
  // 찾은 비밀은 기록장 '숨은비밀' 탭에 이니셜별로 저장해서, 폰이나 브라우저를 바꿔도 이어져요.
  // 이니셜을 고르기 전에 찾은 것은 이 폰에 두었다가, 이니셜을 고르면 그 아이 것으로 옮겨요.
  const EGGS = { wheelie: '윌리 자전거', backwheelie: '거꾸로 윌리', secret: '비밀 팀 기록판', grape: '포도 냠냠', credits: '만든 사람들',
    owl: '밤 올빼미', rooster: '새벽 꼬끼오', clock: '행운의 시계', lucky: '행운의 숫자', fest: '기념일 인사', fools: '만우절 장난',
    roll: '바렐 롤', swarm: '자전거 떼', game: 'BMX 펌핑 게임', game30: '펌핑 2단계', game50: '펌핑 3단계', game70: '펌핑 무한 모드', game100: '펌핑 100점', word: '비밀 이니셜',
    dance: '순위 춤', tilt: '기울어진 리포트', flex: '근육 자랑', guide: '사용법 박사', fairy: '날씨 요정', tour: '트랙 투어',
    line: '라인 그리기', lineace: '라인 박사',
    puzzle: '대세 퍼즐', puzzle6: '퍼즐 6×6', gonogo: '출발 신호 참기', course: '코스 외우기', stroop: '색깔 헷갈리기', lapmath: '랩타임 계산',
    room: '대세 게임방', quiz100: '퀴즈 100개', eagle: '황금 독수리', crash: '와장창' };
  const EGG_APP = '숨은비밀', K_EGG = 'daese_eggs_by', K_EGG_SENT = 'daese_eggs_sent', K_EGG_WAIT = 'daese_eggs_wait';
  set('daese_eggs', '');   // 이니셜별 저장 전(폰에만 모으던 때) 것은 테스트였어서 새로 시작해요
  const eggList = a => (Array.isArray(a) ? a : []).filter((k, i, s) => EGGS[k] && s.indexOf(k) === i);
  const readMap = k => { try { const o = JSON.parse(get(k) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const eggWait = () => { try { return eggList(JSON.parse(get(K_EGG_WAIT) || '[]')); } catch (e) { return []; } };
  /** 그 아이가 찾은 비밀 (기록장에서 받은 것 + 이 폰에서 찾은 것) */
  const eggsOf = r => r ? eggList(readMap(K_EGG)[r]) : eggWait();
  const eggs = () => eggsOf(get(K_RIDER));
  function eggPut(k, r, keys) { const m = readMap(k); if (keys.length) m[r] = keys; else delete m[r]; set(k, JSON.stringify(m)); }
  // 기록ID가 이니셜+비밀이라서 여러 번 보내도 한 줄만 생겨요
  const eggId = (r, k) => 'egg-' + (/^[A-Z]+$/.test(r) ? r : [...r].map(c => c.codePointAt(0).toString(36)).join('')) + '-' + k;
  const eggBusy = new Set();
  function eggSend(r, keys) {
    if (!API || !get(K_CODE) || !r) return;
    keys.filter(k => !eggBusy.has(r + k)).forEach((k, i) => {
      eggBusy.add(r + k);
      setTimeout(() => {
        if (get(K_RIDER) !== r) { eggBusy.delete(r + k); return; }   // 그사이 다른 아이로 바꿨으면 나중에 그 아이 차례에 보내요
        save(EGG_APP, { 비밀: EGGS[k], 키: k }, eggId(r, k))
          .then(() => eggPut(K_EGG_SENT, r, eggList(readMap(K_EGG_SENT)[r]).concat(k)))   // 신호 없으면 보관함에서 저절로 가요
          .catch(() => {}).then(() => eggBusy.delete(r + k));
      }, 400 * i);
    });
  }
  // 이니셜을 고르기 전에 찾은 비밀을 지금 아이 것으로 옮기고, 기록장에 아직 안 보낸 것을 보내요
  function eggSync() {
    const r = get(K_RIDER);
    if (!r) return;
    const wait = eggWait();
    if (wait.length) { eggPut(K_EGG, r, eggsOf(r).concat(wait.filter(k => !eggsOf(r).includes(k)))); set(K_EGG_WAIT, ''); }
    const sent = eggList(readMap(K_EGG_SENT)[r]), todo = eggsOf(r).filter(k => !sent.includes(k));
    if (todo.length) eggSend(r, todo);
  }
  // 기록장에 있는 것이 기준이에요 (관리자가 지운 비밀은 다른 폰에서도 사라져요). 아직 못 보낸 것만 이 폰 것을 더해요
  function eggFrom(r, server) {
    const sentBefore = eggList(readMap(K_EGG_SENT)[r]), unsent = eggsOf(r).filter(k => !sentBefore.includes(k) && !server.includes(k));
    eggPut(K_EGG_SENT, r, server);
    eggPut(K_EGG, r, server.concat(unsent));
  }
  // 다른 폰에서 찾은 비밀 받아 오기 (보드·리포트는 기록을 받을 때 같이 받아요)
  // 받기에 성공했을 때만 '받았음' 표시를 해요 (실패하면 다음에 다시 받아요)
  const eggGot = {};
  let listP = null;   // 보드·리포트가 기록 전체를 받는 중이거나 받았으면, 숨은 비밀을 따로 또 묻지 않아요 (그 안에 같이 와요)
  function eggFetch() {
    const r = get(K_RIDER);
    if (!API || !get(K_CODE) || !r || !navigator.onLine) return Promise.resolve();
    if (listP) return listP.then(() => {}, () => { listP = null; return eggFetch(); });
    try { if (sessionStorage.getItem('daese_egg_got') === r) return Promise.resolve(); } catch (e) {}
    if (eggGot[r]) return eggGot[r];
    return (eggGot[r] = call({ action: 'history', rider: r, since: '', apps: EGG_APP })
      .then(j => { eggRows(j.apps, r); try { sessionStorage.setItem('daese_egg_got', r); } catch (e) {} })
      .catch(() => {}).then(() => { delete eggGot[r]; }));
  }
  /** 게임 열기 전: 지금 아이가 다른 폰에서 찾은 비밀까지 받아 둬요 (오래 걸리면 ms 뒤에 그냥 가요) */
  const eggReady = ms => Promise.race([eggFetch(), new Promise(ok => setTimeout(ok, ms || 3000))]);
  // history 줄: [분, 기록ID, …] (한 아이), list 줄: [날짜, 이니셜, 기록ID, …] (모든 아이)
  function eggRows(apps, onlyRider) {
    const t = (apps || []).find(a => a && a.name === EGG_APP), by = {};
    if (onlyRider) by[onlyRider] = [];
    if (t && Array.isArray(t.rows)) t.rows.forEach(x => {
      const r = onlyRider || String(x[1] || ''), k = String((onlyRider ? x[1] : x[2]) || '').split('-').pop();
      if (r && EGGS[k]) (by[r] = by[r] || []).push(k);
    });
    if (!onlyRider) { const s = readMap(K_EGG_SENT); Object.keys(s).forEach(r => { by[r] = by[r] || []; }); }   // 다 지워진 아이도 맞춰요
    Object.keys(by).forEach(r => eggFrom(r, eggList(by[r])));
  }
  /** 관리자: 그 아이가 찾은 숨은 비밀을 모두 지워요 (기록장과 이 폰) */
  async function eggClear(r) {
    const have = eggList(readMap(K_EGG)[r]), sent = eggList(readMap(K_EGG_SENT)[r]);
    for (const k of new Set(have.concat(sent))) await call({ action: 'delete', app: EGG_APP, id: eggId(r, k), admin: adminGet() }, true);
    eggPut(K_EGG, r, []); eggPut(K_EGG_SENT, r, []);
    if (get(K_RIDER) === r) set(K_EGG_WAIT, '');
    setOut(outbox().filter(x => !(x.app === EGG_APP && x.rider === r)));
  }
  // ---------- 퀴즈 성적: 게임방 퀴즈는 공부라서 배지가 돼요 (게임 기록은 숨은 비밀에만) ----------
  // 기록장 '퀴즈' 탭에 아이마다 하루 한 줄, 그날까지 모두 센 값을 고쳐 써요. 관리자 폰(어른 시험용)은 안 세요
  const QUIZ_APP = '퀴즈', K_QUIZ = 'daese_quiz_by', K_QUIZ_TAB = 'daese_quiz_tab';
  const QUIZ_COLS = { n: '푼 문제', ok: '맞힌 문제', best: '최고 연속', run: '지금 연속' };
  const idPart = r => /^[A-Z]+$/.test(r) ? r : [...r].map(c => c.codePointAt(0).toString(36)).join('');
  const ymd = d => '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  /** 그 아이 퀴즈 성적 { n 푼 문제, ok 맞힌 문제, best 최고 연속, run 지금 연속 } */
  function quizOf(r) { const o = readMap(K_QUIZ)[r] || {}; return { n: +o.n || 0, ok: +o.ok || 0, best: +o.best || 0, run: +o.run || 0 }; }
  function quizPut(r, o) { const m = readMap(K_QUIZ); m[r] = o; set(K_QUIZ, JSON.stringify(m)); }
  // 기록장 값이 이 폰 것보다 많이 풀었으면 (다른 폰에서 푼 것) 그걸로 이어 가요
  function quizTake(r, o) { if (r && o && o.n > quizOf(r).n) quizPut(r, { n: o.n, ok: Math.min(o.n, o.ok), best: o.best, run: o.run }); }
  const quizWait = {};
  function quizAnswer(right) {
    const r = get(K_RIDER);
    if (!r || adminGet()) return null;
    const o = quizOf(r);
    o.n++; if (right) { o.ok++; o.run++; o.best = Math.max(o.best, o.run); } else o.run = 0;
    quizPut(r, o);
    clearTimeout(quizWait[r]);
    quizWait[r] = setTimeout(() => { delete quizWait[r]; quizSend(r); }, 1200);   // 빨리 여러 문제를 풀면 마지막 값만 보내요
    return o;
  }
  function quizSend(r) {
    if (!API || !get(K_CODE)) return;
    // 다른 폰에서 푼 것을 아직 못 받았으면 먼저 받아요 (작은 값으로 오늘 줄을 덮어쓰지 않게)
    if (!quizHave[r]) { if (navigator.onLine && get(K_RIDER) === r) quizFetch().then(() => { if (quizHave[r]) quizSend(r); }); return; }
    const o = quizOf(r), values = {};
    Object.keys(QUIZ_COLS).forEach(k => { values[QUIZ_COLS[k]] = o[k]; });
    save(QUIZ_APP, values, 'quiz-' + idPart(r) + '-' + ymd(new Date()), { rider: r, quiet: true }).catch(() => {});
  }
  const rowQuiz = (headers, get2) => { const o = {}; Object.keys(QUIZ_COLS).forEach(k => { const i = headers.indexOf(QUIZ_COLS[k]); o[k] = i >= 0 ? +get2(i) || 0 : 0; }); return o; };
  // 다른 폰에서 푼 것 받아 오기 (게임방을 열 때, 한 번만)
  const quizHave = {}, quizGot = {};
  function quizFetch() {
    const r = get(K_RIDER);
    if (!API || !get(K_CODE) || !r || !navigator.onLine) return Promise.resolve();
    try { if (sessionStorage.getItem('daese_quiz_got') === r) { quizHave[r] = true; return Promise.resolve(); } } catch (e) {}
    if (quizGot[r]) return quizGot[r];
    return (quizGot[r] = call({ action: 'history', rider: r, since: '', apps: QUIZ_APP }).then(j => {
      const t = (j.apps || []).find(a => a && a.name === QUIZ_APP);
      let b = null; if (t && t.rows) t.rows.forEach(x => { const o = rowQuiz(t.headers, i => x[i + 2]); if (!b || o.n > b.n) b = o; });
      quizTake(r, b); quizHave[r] = true;
      try { sessionStorage.setItem('daese_quiz_got', r); } catch (e) {}
    }).catch(() => {}).then(() => { delete quizGot[r]; }));
  }
  // 보드처럼 기록장 전체를 받을 때: 모든 아이 퀴즈 줄을 이 폰에 넣어 둬요 (배지 계산용)
  function quizRows(apps) {
    const t = (apps || []).find(a => a && a.name === QUIZ_APP);
    if (!t) { set(K_QUIZ_TAB, ''); return; }
    const rows = (t.rows || []).map(x => Object.assign({ at: x[0], rider: String(x[1] || '') }, rowQuiz(t.headers, i => x[i]))).filter(o => o.rider);
    set(K_QUIZ_TAB, JSON.stringify(rows));
    const last = {}; rows.forEach(o => { if (!last[o.rider] || o.n > last[o.rider].n) last[o.rider] = o; });
    Object.keys(last).forEach(r => quizTake(r, last[r]));
    Object.keys(readMap(K_QUIZ)).concat(Object.keys(last)).forEach(r => { quizHave[r] = true; });
  }
  /** 기록장 퀴즈 탭 줄들 [{ at, rider, n, ok, best, run }] (하루 한 줄, 그날까지 센 값) */
  function quizTab() { try { const a = JSON.parse(get(K_QUIZ_TAB) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  // ---------- 생일: 관리자가 보드에서 넣은 월·일 (기록장 '생일' 탭, 이니셜별. 태어난 해는 안 받아요) ----------
  // 공개 사이트 코드에는 생일을 넣지 않아요. 팀 코드가 있어야 받을 수 있어요
  const BDAY_APP = '생일', K_BDAY = 'daese_bdays';
  const bdayMap = () => readMap(K_BDAY);
  const bdayKeep = (r, v) => { const m = bdayMap(); if (v) m[r] = v; else delete m[r]; set(K_BDAY, JSON.stringify(m)); };
  /** 그 아이 생일 (월*100+일, 예: 1214). 모르면 0 */
  const bdayOf = r => +bdayMap()[r] || 0;
  /** 그 날짜가 그 아이 생일인지 (2월 29일생은 평년엔 2월 28일) */
  function isBday(r, d) {
    const b = bdayOf(r); if (!b) return false;
    d = d || new Date();
    const m = d.getMonth() + 1, day = d.getDate(), y = d.getFullYear(), leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return b === m * 100 + day || (b === 229 && !leap && m === 2 && day === 28);
  }
  // list 줄: [날짜, 이니셜, 기록ID, 생일…] (모든 아이, 마지막 줄이 맞아요). 기록장에 없는 아이는 지워요
  function bdayRows(apps) {
    const t = (apps || []).find(a => a && a.name === BDAY_APP); if (!t) { set(K_BDAY, ''); return; }
    const col = (t.headers || []).indexOf('생일'), m = {};
    if (col >= 0) (t.rows || []).forEach(x => { const r = String(x[1] || ''), v = +x[col]; if (r) m[r] = v >= 101 && v <= 1231 ? v : 0; });
    Object.keys(m).forEach(r => { if (!m[r]) delete m[r]; });
    set(K_BDAY, Object.keys(m).length ? JSON.stringify(m) : '');
  }
  // 첫 화면: 이 폰 아이들 생일을 하루 한 번 기록장에서 받아요 (가벼운 요청, 아이마다 '생일' 탭만)
  async function bdayFetch() {
    if (!API || !get(K_CODE) || !navigator.onLine) return;
    const rs = [...new Set(kids().concat(get(K_RIDER) || []))].filter(Boolean);
    const day = new Date().toDateString();
    for (const r of rs) {
      try { if (sessionStorage.getItem('daese_bday_' + r) === day) continue; sessionStorage.setItem('daese_bday_' + r, day); } catch (e) {}
      try {
        const j = await call({ action: 'history', rider: r, since: '', apps: BDAY_APP });
        const t = (j.apps || []).find(a => a.name === BDAY_APP), col = t ? t.headers.indexOf('생일') : -1;
        const last = t && col >= 0 && t.rows.length ? +t.rows.sort((a, b) => a[0] - b[0])[t.rows.length - 1][col + 2] : 0;
        bdayKeep(r, last >= 101 && last <= 1231 ? last : 0);
      } catch (e) {}
    }
  }
  /** 관리자: 그 아이 생일 넣기 (월·일). 0이면 지우기. 아이마다 한 줄이라 다시 넣으면 고쳐 써요 */
  async function setBday(r, mmdd) {
    const id = 'bday-' + (/^[A-Z]+$/.test(r) ? r : [...r].map(c => c.codePointAt(0).toString(36)).join(''));
    await call({ action: 'save', app: BDAY_APP, rider: r, id, at: new Date().toISOString(), values: { 생일: mmdd || '' } }, true);
    bdayKeep(r, mmdd);
  }
  function egg(id) {
    if (!EGGS[id]) return false;
    const r = get(K_RIDER), have = eggsOf(r);
    if (have.includes(id)) return false;
    if (r) { eggPut(K_EGG, r, have.concat(id)); eggSend(r, [id]); }
    else set(K_EGG_WAIT, JSON.stringify(have.concat(id)));
    const n = have.length + 1, all = Object.keys(EGGS).length;
    // 남은 개수는 안 알려 줘요 (찾는 재미). 다 찾으면 그때만 크게 축하해요
    if (n === all) celebrate('team', `${r && kids().length > 1 ? r + ', ' : ''}숨은 비밀을 모두 찾았어요`, '🕵️ 비밀 탐정!');
    else toast(`🥚 ${r && kids().length > 1 ? r + ' ' : ''}숨은 비밀 발견! ${EGGS[id]} · 지금까지 ${n}개`, 'ok');
    return true;
  }
  // 밤 12시~새벽 5시에 열면 올빼미가 나와요 (하루 한 번)
  function owl() {
    const h = new Date().getHours();
    if (h >= 5 || measuring() || !once('owl')) return;
    setTimeout(() => { toast('🦉 부엉부엉… 이 시간엔 자야 내일 더 빨라져요. 잘 자요!', 'ok'); setTimeout(() => egg('owl'), 3500); }, 1200);
  }
  // 새벽 5~7시엔 꼬끼오, 시계가 11:11 · 12:34 같은 숫자면 행운의 시계
  function clockEggs() {
    if (measuring()) return;
    const t = new Date(), h = t.getHours(), hm = `${String(h).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    if (h >= 5 && h < 7 && once('rooster')) setTimeout(() => { toast('🐓 꼬끼오! 이렇게 일찍 일어나다니, 오늘 신기록 냄새가 나요', 'ok'); setTimeout(() => egg('rooster'), 3500); }, 1400);
    else if (['11:11', '12:34', '22:22', '10:10', '12:12', '21:21', '01:23', '23:45', '00:00', '13:13', '14:14', '15:15', '16:16', '17:17', '18:18', '19:19', '20:20'].includes(hm) && once('clock-' + hm))
      setTimeout(() => { toast(`⏰ 지금 ${hm}! 시계도 행운의 숫자예요. 소원 하나 빌어요`, 'ok'); setTimeout(() => egg('clock'), 3500); }, 1400);
  }
  // 빠르게 여러 번 누르는 곳이 많아서, 두 번 톡톡 눌러 확대하는 것만 꺼요 (두 손가락 확대는 그대로)
  try { const st = document.createElement('style'); st.textContent = '*{touch-action:manipulation}'; (document.head || document.documentElement).appendChild(st); } catch (e) {}
  // 위 줄(헤더)은 검정 바탕에 흰 제목이에요. 분홍은 화면마다 가장 중요한 것 하나(기록·큰 숫자·주 버튼)에만 써요 (정모님 규칙 2026-12-18). 첫 화면 제목 줄(.hd)은 바탕과 같은 검정이라 빼요 (회색 줄 생김, 2026-12-18). 분홍은 제목·주요 버튼·지금 값에만 써서 덜 어지럽게 (2026-12-18)
  try {
    const st = document.createElement('style');
    // 맥에서는 검정 바탕 분홍 큰 글자가 번져 보여요(그림자처럼). 글자를 또렷하게 그려요 (2026-12-18)
    st.textContent = 'html{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}h1,h2,h3{font-synthesis:none}'
      + 'html body>header:not(.hd),html body>div>header{background:#0d0d0d;color:#f4f4f4;border-bottom:1px solid #262626}'
      + 'html header h1,html header h1 a{color:#f4f4f4}'
      + 'html header .desc{color:#9a9a9a;opacity:1}'
      + 'html header .tic{filter:invert(1);opacity:.9}'
      + 'html header a.home,html header button{background:#1d1d1d;color:#f4f4f4;border:1px solid #333}'
      + 'html header a.home:hover,html header button:hover{border-color:#555}';
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}
  // 아이폰 사파리는 빈 곳을 두 번 톡톡 누르면 위 설정이 있어도 확대될 때가 있어요.
  // 두 번째 톡은 확대를 막고, 누른 것은 그대로 눌리게 해 줘요 (글자 넣는 칸은 건드리지 않아요)
  let tapT = 0, tapX = 0, tapY = 0;
  document.addEventListener('touchend', e => {
    if (e.touches.length || e.changedTouches.length !== 1) { tapT = 0; return; }
    const p = e.changedTouches[0], now = Date.now(), el = e.target;
    const again = now - tapT < 350 && Math.abs(p.clientX - tapX) < 40 && Math.abs(p.clientY - tapY) < 40;
    tapT = again ? 0 : now; tapX = p.clientX; tapY = p.clientY;
    if (!again || !e.cancelable || !el || !el.closest || el.closest('input,select,textarea,[contenteditable],video,audio')) return;
    e.preventDefault();
    try { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: p.clientX, clientY: p.clientY })); } catch (x) {}
  }, { passive: false });
  const ready = f => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', f) : setTimeout(f, 0);
  ready(owl); ready(clockEggs);
  ready(() => setTimeout(() => { eggSync(); if (!measuring()) eggFetch(); }, 2500));
  window.addEventListener('daese-rider', () => setTimeout(() => { eggSync(); eggFetch(); }, 800));
  // 기록장 미리 깨우기: 한동안 안 쓴 기록장은 첫 대답이 1초쯤 더 걸려요. 보드·리포트가 아닌 화면을 열면
  // 팀 코드 없이 가볍게 한 번 불러 깨워 둬요 (기록장은 코드부터 보고 바로 답해서 시트를 안 읽어요). 4분에 한 번만
  function wakeSheet() {
    if (!API || !navigator.onLine || /\/(board|report|perf)\//.test(location.pathname)) return;
    const t = +get('daese_wake') || 0;
    if (Date.now() - t < 240000) return;
    set('daese_wake', String(Date.now()));
    fetch(API + '?action=wake', { cache: 'no-store' }).catch(() => {});
  }
  ready(() => setTimeout(wakeSheet, 400));
  /**
   * 게임·퀴즈를 열 때: 이 폰에 아이가 2명 넘으면 '누가 해요?' 이니셜을 한 번 골라요 (고른 아이로 숨은 비밀·퀴즈가 남아요).
   * 한 명뿐이면 묻지 않아요. 고른 이니셜을 돌려주고, 닫으면 null
   */
  function whoPlays() {
    const a = kids(), cur = get(K_RIDER);
    if (a.length < 2) return Promise.resolve(cur || '');
    style();
    return new Promise(resolve => {
      const back = document.createElement('div'); back.className = 'ds-back'; back.style.zIndex = 58;
      back.innerHTML = `<div class="ds-box" role="dialog" aria-modal="true" aria-labelledby="dsWT"><h2 id="dsWT">누가 해요?</h2><p>고른 아이 이름으로 숨은 비밀과 퀴즈가 남아요</p>
  <div class="ds-kids ds-whop">${a.map(r => `<button type="button" data-r="${esc(r)}" aria-pressed="${r === cur}">${esc(r)}</button>`).join('')}</div>
  <div class="ds-row"><button type="button" id="dsWX">닫기</button></div></div>`;
      document.body.appendChild(back);
      const close = v => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', onKey);
      back.addEventListener('click', e => {
        if (e.target === back || e.target.id === 'dsWX') return close(null);
        const b = e.target.closest('button[data-r]'); if (!b) return;
        const r = b.dataset.r;
        if (r !== get(K_RIDER)) { set(K_RIDER, r); notify(); }
        close(r);
      });
    });
  }
  // 재는 화면 이니셜 줄: 평소엔 이 폰 아이만, '다른 아이'를 누르면 이 화면에서는 팀 전체가 보여요
  let allRiders = false;
  function chipList(list, cur) {
    list = list || [];
    const mine = kids().filter(r => list.includes(r));
    if (!mine.length && list.includes(get(K_RIDER))) mine.push(get(K_RIDER));
    if (cur && cur !== '-' && list.includes(cur) && !mine.includes(cur)) mine.push(cur);
    if (allRiders || !mine.length) return { list: mine.concat(list.filter(r => !mine.includes(r))), more: false };
    return { list: mine, more: list.some(r => !mine.includes(r)) };
  }
  function festival() {
    if (!festId) return;
    const F = FESTS[festId], forced = /[?&](fest=|snow\b)/.test(location.search);
    if (measuring() && !forced) return;
    if (F.greet && once('fest-' + festId)) { setTimeout(() => toast(F.greet, 'ok'), 900); setTimeout(() => egg('fest'), 4200); }
    try { if (matchMedia('(prefers-reduced-motion: reduce)').matches && !forced) return; } catch (e) {}
    const cv = document.createElement('canvas');
    cv.className = 'ds-snow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    const g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    const fit = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    fit(); addEventListener('resize', fit);
    const fx = F.fx, R = Math.random;
    const N = fx === 'snow' ? Math.round(Math.min(70, W / 8)) : F.few ? 6 : fx === 'pepero' ? 18 : Math.round(Math.min(22, W / 22));
    const mk = (fresh) => {
      const up = fx === 'rise';
      return { x: R() * W, y: fresh ? (up ? H + 30 : -30) : R() * H, s: (fx === 'snow' ? 0.4 + R() * 1.1 : 0.35 + R() * 0.7) * (up ? -1 : 1), w: R() * 6.28, r: 1 + R() * 2.6,
        z: 18 + R() * 16, ch: F.g.length ? F.g[Math.floor(R() * F.g.length)] : '', rot: (R() - 0.5) * 0.8, emo: fx === 'snow' && R() < 0.06 };
    };
    const P = Array.from({ length: N }, () => mk(false));
    let last = 0, t0 = performance.now();
    const step = t => {
      if (!document.hidden && t - last > 33) {
        last = t; g.clearRect(0, 0, W, H);
        if (fx === 'moon') { // 큰 보름달이 천천히 떠올라요
          const k = Math.min(1, (t - t0) / 4000), y = H * (0.42 - 0.22 * k), rr = Math.min(W, H) * 0.16;
          const gr = g.createRadialGradient(W * 0.78, y, rr * 0.2, W * 0.78, y, rr * 2.2);
          gr.addColorStop(0, 'rgba(255,236,150,.55)'); gr.addColorStop(1, 'rgba(255,236,150,0)');
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(255,232,140,.9)'; g.beginPath(); g.arc(W * 0.78, y, rr, 0, 6.283); g.fill();
        }
        for (const f of P) {
          f.w += 0.02;
          if (fx === 'float') { f.x += Math.cos(f.w) * 0.9 + 0.25; f.y += Math.sin(f.w * 1.3) * 0.7; if (f.x > W + 40) f.x = -40; }
          else { f.y += f.s; f.x += Math.sin(f.w) * 0.5; }
          if (f.s > 0 && f.y > H + 40) Object.assign(f, mk(true));
          if (f.s < 0 && f.y < -40) Object.assign(f, mk(true));
          if (fx === 'snow' && !f.emo) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.283); g.fill(); continue; }
          if (fx === 'pepero') { // 빼빼로: 과자 막대 + 초콜릿
            g.save(); g.translate(f.x, f.y); g.rotate(f.rot + Math.sin(f.w) * 0.2); g.lineCap = 'round';
            g.strokeStyle = '#e8c48a'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 18); g.stroke();
            g.strokeStyle = '#5a2d12'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 8); g.stroke();
            g.restore(); continue;
          }
          g.save(); g.globalAlpha = fx === 'float' ? 0.8 : 0.9; g.translate(f.x, f.y); g.rotate(f.rot * Math.sin(f.w));
          g.font = F.text ? `700 ${f.z + 4}px "Noto Sans KR",sans-serif` : `${f.z}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
          g.fillStyle = '#ff3d9a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.emo ? '❄' : f.ch, 0, 0);
          g.restore();
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', festival); else setTimeout(festival, 0);

  // 축하 폭죽: 화면 전체에 터지고, 그동안에도 버튼은 그대로 눌려요
  let party = null;
  // 축하는 매번 모양이 달라요: 불꽃 · 꽃가루 대포 · 별 · 이모지 비 · 풍선 (바로 전과 같은 건 피해요)
  const CEL_MODES = ['fire', 'cannon', 'stars', 'emoji', 'balloon'];
  const CEL_TITLES = ['개인 신기록!', '신기록 달성!', '또 해냈다!', '최고 기록 경신!', '기록 깼다!'];
  function celebrate(kind, label, title) {
    const team = kind === 'team';
    if (party) party.stop();
    let mode = 'fire';
    if (!team) { const lastM = get('daese_cel_last'); const ms = CEL_MODES.filter(m => m !== lastM); mode = ms[(Math.random() * ms.length) | 0]; set('daese_cel_last', mode); }
    const extra = team ? ['emoji', 'stars', 'cannon'][(Math.random() * 3) | 0] : '';
    if (!title && !team) title = CEL_TITLES[(Math.random() * CEL_TITLES.length) | 0];
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:58;pointer-events:none';
    const ban = document.createElement('div');
    ban.setAttribute('role', 'status');
    ban.className = 'ds-cel' + (team ? ' team' : '');
    ban.innerHTML = `<b>${esc(title || (team ? '팀 신기록!' : '개인 신기록!'))}</b>${label ? `<span>${esc(label)}</span>` : ''}`;
    style();
    document.body.appendChild(cv); document.body.appendChild(ban);
    let flash = null;
    if (team) { flash = document.createElement('div'); flash.className = 'ds-flash'; document.body.appendChild(flash); }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; };
    fit(); window.addEventListener('resize', fit);
    const cx = cv.getContext('2d');
    const W = () => cv.width, H = () => cv.height;
    const PINK = ['#ff3d9a', '#ff8cc6', '#ffffff', '#40d9ff', '#ffd23f'];
    const GOLD = ['#ffd23f', '#ffe98a', '#ffb400', '#ffffff', '#ff3d9a', '#40d9ff'];
    const cols = team ? GOLD : PINK;
    const P = [], R = [];
    const pick = a => a[(Math.random() * a.length) | 0];
    function burst(x, y, n, sp, ring, shape) {
      const c1 = pick(cols), c2 = pick(cols);
      for (let i = 0; i < n; i++) {
        const a = ring ? i / n * Math.PI * 2 : Math.random() * Math.PI * 2;
        const v = (ring ? 1 : 0.35 + Math.random() * 0.65) * sp * dpr;
        P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 0.012 + Math.random() * 0.012, c: Math.random() < 0.5 ? c1 : c2, s: (shape === 'star' ? 5 : team ? 2.6 : 2.2) * dpr, tw: team && Math.random() < 0.35, sh: shape || '', r: Math.random() * 6 });
      }
    }
    // 아래 양쪽 구석에서 쏘는 꽃가루 대포
    function cannon(left, n) {
      for (let i = 0; i < n; i++) {
        const a = (left ? -1 : -1) * (Math.PI / 2 - (left ? 1 : -1) * (0.25 + Math.random() * 0.45)), v = (9 + Math.random() * 9) * dpr;
        P.push({ x: left ? 0 : W(), y: H(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 0.006 + Math.random() * 0.006, c: pick(cols), s: (3 + Math.random() * 3) * dpr, sh: 'rect', r: Math.random() * 6 });
      }
    }
    // 이모지 비 · 풍선
    const E = [];
    const EMO = team ? ['🏆', '👑', '⭐', '🥇'] : /배지/.test(title || '') ? ['🏅', '✨', '🎖️', '⭐'] : ['🚲', '⭐', '🔥', '💪', '🏅', '⚡'];
    function emojis(n, up) {
      for (let i = 0; i < n; i++) E.push({ ch: up ? '🎈' : pick(EMO), x: Math.random() * W(), y: up ? H() + Math.random() * H() * 0.5 : -Math.random() * H() * 0.7, vy: (up ? -(2 + Math.random() * 2) : 2.5 + Math.random() * 3) * dpr, r: up ? 0 : (Math.random() - 0.5), vr: up ? 0 : (Math.random() - 0.5) * 0.06, s: (up ? 34 + Math.random() * 22 : 24 + Math.random() * 18) * dpr, w: Math.random() * 6 });
    }
    function rocket(delay) {
      R.push({ t: delay, x: W() * (0.15 + Math.random() * 0.7), y: H() + 10, vy: -(H() / 60) * (0.9 + Math.random() * 0.25), ty: H() * (0.15 + Math.random() * 0.3) });
    }
    const t0 = performance.now();
    const plan = [];
    if (team) {
      for (let i = 0; i < 9; i++) rocket(i * 170 + Math.random() * 80);
      plan.push([1700, () => { burst(W() / 2, H() * 0.32, 160, 9, true); burst(W() / 2, H() * 0.32, 120, 6); }]);
      plan.push([2050, () => { burst(W() * 0.2, H() * 0.28, 110, 7); burst(W() * 0.8, H() * 0.28, 110, 7); }]);
    } else if (mode === 'fire') {
      [[0.25, 0.3], [0.75, 0.25], [0.5, 0.2], [0.3, 0.45], [0.7, 0.42]].forEach(([fx, fy], i) => plan.push([i * 260, () => burst(W() * fx, H() * fy, 70, 6)]));
    } else if (mode === 'stars') {
      [[0.5, 0.3], [0.22, 0.22], [0.78, 0.22], [0.35, 0.5], [0.65, 0.5]].forEach(([fx, fy], i) => plan.push([i * 220, () => burst(W() * fx, H() * fy, 26, 5.5, true, 'star')]));
    }
    if (mode === 'cannon' || extra === 'cannon') { plan.push([0, () => { cannon(true, 90); cannon(false, 90); }]); plan.push([700, () => { cannon(true, 50); cannon(false, 50); }]); }
    if (extra === 'stars') plan.push([2300, () => burst(W() / 2, H() * 0.5, 30, 7, true, 'star')]);
    if (mode === 'emoji' || extra === 'emoji') emojis(team ? 40 : 34);
    if (mode === 'balloon') emojis(26, true);
    plan.sort((a, b) => a[0] - b[0]);
    // 위에서 내려오는 종이 꽃가루
    const flakes = [];
    for (let i = 0; i < (team ? 160 : mode === 'fire' || mode === 'stars' ? 70 : 0); i++) flakes.push({ x: Math.random() * W(), y: -Math.random() * H() * 0.6, vy: (1.5 + Math.random() * 2.5) * dpr, vx: (Math.random() - 0.5) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: pick(cols), w: (5 + Math.random() * 5) * dpr });
    const END = team ? 4200 : mode === 'balloon' || mode === 'emoji' ? 3600 : 2800;
    let raf = 0, last = t0;
    function frame(now) {
      const t = now - t0, dt = Math.min(2, (now - last) / 16.7); last = now;
      while (plan.length && plan[0][0] <= t) plan.shift()[1]();
      cx.clearRect(0, 0, W(), H());
      cx.globalCompositeOperation = 'lighter';
      for (let i = R.length - 1; i >= 0; i--) {
        const r = R[i];
        if (t < r.t) continue;
        r.y += r.vy * dt;
        cx.fillStyle = '#ffe98a'; cx.beginPath(); cx.arc(r.x, r.y, 3 * dpr, 0, 7); cx.fill();
        cx.fillStyle = 'rgba(255,210,63,.35)'; cx.fillRect(r.x - 1 * dpr, r.y, 2 * dpr, 40 * dpr);
        if (r.y <= r.ty) { burst(r.x, r.y, 120, 7.5, Math.random() < 0.4); R.splice(i, 1); }
      }
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        p.vx *= 0.975; p.vy = p.vy * 0.975 + 0.07 * dpr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.fade * dt;
        if (p.life <= 0) { P.splice(i, 1); continue; }
        cx.globalAlpha = p.tw ? p.life * (0.4 + 0.6 * Math.random()) : p.life;
        cx.fillStyle = p.c;
        if (p.sh === 'star') { cx.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? p.s * 0.45 : p.s, aa = p.r + k * Math.PI / 5; cx.lineTo(p.x + Math.cos(aa) * rr, p.y + Math.sin(aa) * rr); } cx.closePath(); cx.fill(); p.r += 0.05 * dt; }
        else if (p.sh === 'rect') { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r += 0.15 * dt); cx.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); cx.restore(); }
        else { cx.beginPath(); cx.arc(p.x, p.y, p.s, 0, 7); cx.fill(); }
      }
      cx.globalCompositeOperation = 'source-over';
      cx.globalAlpha = Math.max(0, Math.min(1, (END - t) / 600));
      for (const f of flakes) {
        f.y += f.vy * dt; f.x += f.vx * dt + Math.sin((t + f.w * 50) / 300) * 0.6 * dpr; f.r += f.vr * dt;
        cx.save(); cx.translate(f.x, f.y); cx.rotate(f.r); cx.fillStyle = f.c; cx.fillRect(-f.w / 2, -f.w / 4, f.w, f.w / 2); cx.restore();
      }
      cx.globalAlpha = Math.max(0, Math.min(1, (END - t) / 600));
      cx.textAlign = 'center'; cx.textBaseline = 'middle';
      for (const e of E) {
        e.y += e.vy * dt; e.r += e.vr * dt; const sx = e.vy < 0 ? Math.sin((t / 500) + e.w) * 1.2 * dpr : 0; e.x += sx;
        cx.save(); cx.translate(e.x, e.y); cx.rotate(e.r); cx.font = `${e.s}px sans-serif`; cx.fillText(e.ch, 0, 0); cx.restore();
      }
      cx.globalAlpha = 1;
      if (t < END) raf = requestAnimationFrame(frame); else stop();
    }
    function stop() {
      cancelAnimationFrame(raf); window.removeEventListener('resize', fit);
      cv.remove(); ban.remove(); if (flash) flash.remove(); party = null;
    }
    party = { stop };
    raf = requestAnimationFrame(frame);
    if (team) fanfare();
    try { if (navigator.vibrate) navigator.vibrate(team ? [80, 60, 80, 60, 200] : 60); } catch (e) {}
  }
  // 팀 신기록 팡파르 (1초 남짓). 무음 모드인 아이폰에서는 안 날 수 있어요
  function fanfare() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ac = new AC(), t = ac.currentTime + 0.05, g = ac.createGain();
      g.gain.value = 0.18; g.connect(ac.destination);
      [[523.3, 0, 0.14], [659.3, 0.14, 0.14], [784, 0.28, 0.14], [1046.5, 0.42, 0.55], [784, 0.42, 0.55], [1318.5, 0.62, 0.45]].forEach(([f, s, d]) => {
        const o = ac.createOscillator(), e = ac.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        e.gain.setValueAtTime(0, t + s); e.gain.linearRampToValueAtTime(1, t + s + 0.02); e.gain.exponentialRampToValueAtTime(0.001, t + s + d);
        o.connect(e); e.connect(g); o.start(t + s); o.stop(t + s + d + 0.05);
      });
      setTimeout(() => { try { ac.close(); } catch (e) {} }, 1800);
    } catch (e) {}
  }

  /** 한 아이 정보만 고치는 창 (여러 명 페달처럼 고르기 창 없이 바로). need: 'w' 면 몸무게 칸에 먼저 맞춰요 */
  function profEdit(r, opts) {
    opts = opts || {};
    style();
    return new Promise(resolve => {
      if (!RIDER_RE.test(r || '')) { resolve(null); return; }
      const back = document.createElement('div'); back.className = 'ds-back';
      back.innerHTML = `<div class="ds-box" role="dialog" aria-modal="true" aria-labelledby="dsPT">
  <h2 id="dsPT">${esc(r)} 아이 정보</h2>
  <p>${esc(opts.note || '모르는 칸은 비워 둬요. 이 폰과 팀 기록장에 저장해서 다른 폰에서도 이니셜만 누르면 불러와요.')}</p>
  <div class="ds-pfs">${profHtml(r)}</div>
  <div class="ds-row"><button id="dsPCancel">닫기</button><button class="ds-go" id="dsPOk">저장</button></div>
</div>`;
      document.body.appendChild(back);
      const end = v => { back.remove(); resolve(v); };
      back.querySelector('#dsPCancel').onclick = () => end(null);
      back.querySelector('#dsPOk').onclick = () => { const p = profRead(back, r); setProf(r, p); end(prof(r)); };
      back.addEventListener('click', e => { if (e.target === back) end(null); });
      const f = back.querySelector(`[data-pf="${opts.need || 'w'}"]`);
      if (f) setTimeout(() => { try { f.focus(); } catch (e) {} }, 50);
    });
  }

  const D = {
    configured: !!API,
    rider: () => get(K_RIDER),
    code: () => get(K_CODE),
    setRider: r => set(K_RIDER, r),
    setCode: c => set(K_CODE, c),
    newId,
    fileId,
    riders: () => call({ action: 'riders' }).then(j => { tidyKids(j.riders); try { if (Array.isArray(j.riders)) localStorage.setItem('daese_roster', JSON.stringify(j.riders)); } catch (e) {} return j.riders; }),
    /** 지난번에 받아 둔 명단 (화면을 바로 그리려고. 새 명단은 riders()로) */
    ridersCached: () => { try { const a = JSON.parse(get('daese_roster') || '[]'); return Array.isArray(a) ? a.filter(r => typeof r === 'string') : []; } catch (e) { return []; } },
    /** 기록 탭들 ('숨은비밀' 탭은 빼고, 아이들 찾은 비밀로 따로 챙겨요) */
    list: () => (listP = call({ action: 'list' }).then(j => { eggRows(j.apps); try { if (get(K_RIDER)) sessionStorage.setItem('daese_egg_got', get(K_RIDER)); } catch (e) {} bdayRows(j.apps); profRows(j.apps); quizRows(j.apps); return (j.apps || []).filter(a => !QUIET_APPS().includes(a.name)); })),
    /** 한 선수의 옛 기록 (날짜와 숫자만). since를 주면 그 뒤에 들어온 줄만 */
    history: (rider, since, apps) => call({ action: 'history', rider, since: since || '', apps: (apps || []).join(',') }).then(j => j.apps),
    /** 관리자: 새 아이 이니셜 넣기 */
    addRider: r => call({ action: 'addRider', rider: r, admin: adminGet() }, true).then(j => j.riders),
    /** 팀을 나간 아이 이니셜 */
    left: () => readList(K_LEFT),
    /** 기록 저장. 같은 id로 다시 보내면 그 줄을 고쳐 써요. 신호가 없으면 이 폰에 보관하고 { queued: true }를 돌려줘요 */
    save,
    /** 기록 하나를 다른 아이로 옮기기 (app, id, 새 이니셜, 보드에서 옮길 때 { at, values, rider }) */
    move,
    /** 재는 화면에 지금 누구 기록인지 크게: whoTag(넣을 곳, 이니셜) */
    whoTag,
    /** 아이 정보 (폰 + 기록장 아이정보 탭): prof(이니셜) → { w 몸무게, h 키, crank, bike, ring, cog, tire, wheel, sen 센서 이름(쉼표) }, setProf(이니셜, 바꿀 값) */
    prof,
    setProf,
    /** 어른인지 (순위엔 나오고 배지는 안 받아요). setAdult(이니셜, true/false): 관리 모드에서 바꿔요 */
    isAdult,
    setAdult: (r, yes) => setProf(r, { ad: yes ? 'Y' : 'N' }),
    askAdult,
    choose2,
    profFetch,
    profEdit,
    TIRES,
    /** 보관해 둔 기록 수, 지금 보내기 */
    pending: () => outbox().filter(x => !QUIET_APPS().includes(x.app)).length,
    flush,
    /** 개인·팀 신기록인지 보고 축하해요. 돌려주는 값: 'team' | 'me' | '' */
    best,
    celebrate,
    lucky,
    luckyKind,
    /** 오늘 명절·기념일 이름 ('' 이면 평범한 날). 'fools' = 만우절 */
    fest: () => festId,
    /** 그 날짜가 무슨 날인지 (주소의 ?fest= 는 안 봐요). 보드 기념일 배지용 */
    festOn: d => festOf(d, true),
    once,
    /** 게임방 퀴즈: quizAnswer(맞았나) 성적 더하기, quizOf(이니셜), quizFetch() 다른 폰 것 받기, quizTab() 모든 아이 줄 */
    quizAnswer, quizOf, quizFetch, quizTab,
    /** 게임·퀴즈 열 때 이 폰 아이가 2명 넘으면 '누가 해요?' (고른 이니셜, 닫으면 null). eggReady(ms): 지금 아이 숨은 비밀 받아 두기 */
    whoPlays, eggReady,
    /** 재는 화면 이니셜 칩: chipList(팀 명단, 지금 이니셜) → { list, more }. more면 '다른 아이' 버튼, 누르면 showAllRiders() */
    chipList, showAllRiders: () => { allRiders = true; },
    /** 숨은 비밀 찾음 (처음이면 알려 주고 true). eggs: 지금 아이가 찾은 비밀들, eggsOf(이니셜), EGGS: 모든 비밀 이름 */
    egg,
    eggs,
    eggsOf,
    eggClear,
    /** 생일: bdayOf(이니셜) → 1214 같은 수, isBday(이니셜, 날짜), bdayFetch(), setBday(이니셜, 1214) (관리자) */
    bdayOf,
    isBday,
    bdayFetch,
    setBday,
    EGGS,
    /** 페이지를 닫거나 다른 앱으로 넘어갈 때 조용히 보내기 */
    beacon(app, values, id, rider) {
      const who = rider || get(K_RIDER);
      if (!API || !navigator.sendBeacon || !who || who === '-') return false;
      const body = JSON.stringify({ code: get(K_CODE), action: 'save', app, rider: whoFor(app, id, who), id, at: new Date().toISOString(), values });
      try { return navigator.sendBeacon(API, new Blob([body], { type: 'text/plain;charset=utf-8' })); } catch (e) { return false; }
    },
    /** 팀 로고 투표: 팀 코드 없이도 돼요. 기기마다 한 표 (다시 고르면 바뀌어요) */
    /** 관리자 (지우기). 관리자 코드는 이 기기에만 저장돼요. */
    admin: () => adminGet(),
    setAdmin: c => adminSet(c),
    checkAdmin: c => call({ action: 'admin', admin: c }, true),
    del: (app, id) => call({ action: 'delete', app, id, admin: adminGet() }, true),
    /** 관리자: 그 아이 기록을 모두 지우고 명단에서 빼요. left면 팀을 나간 아이로 기억해요 */
    delRider: (r, left) => call({ action: 'deleteRider', rider: r, admin: adminGet(), left: left ? 1 : '' }, true).then(j => { if (left) { bdayKeep(r, 0); set(K_EGG, JSON.stringify((m => (delete m[r], m))(readMap(K_EGG)))); } return j; }),
    /** 한 선수의 이니셜을 모든 기록에서 바꿔요 (관리자) */
    renameRider: (from, to) => call({ action: 'renameRider', from, to, admin: adminGet() }, true),
    newRe: NEW_RE,
    adminLogin,
    pick,
    toast,
    /** 이 기기 아이들 (고른 순서). 2명 넘으면 kidBar가 칩으로 보여 줘요 */
    kids,
    dropKid: r => { dropKid(r); notify(); },
    /** 팀 명단에서 이 기기 아이들을 앞으로 */
    kidsFirst: list => { const k = kids().filter(r => list.includes(r)); return k.concat(list.filter(r => !k.includes(r))); },
    kidBar,
    /** 아이폰 무음 모드에서도 소리 내기, 소리 장치 확인 */
    sound
  };
  window.Daese = D;

  // ---------- 새 버전 확인 ----------
  // 깃허브 페이지는 화면을 10분쯤 저장해 두고 써요. 그래서 홈 화면 아이콘으로 열면 고친 화면이 늦게 보일 수 있어요.
  // 열 때마다 이 페이지가 서버에서 새로 바뀌었는지 물어보고, 바뀌었으면 한 번만 새로 열어요.
  // 이미 누르기 시작했거나 앱으로 돌아왔을 때는 쓰던 걸 날리지 않게 '새로 열기' 알림만 띄워요.
  (function () {
    if (!/^https?:$/.test(location.protocol) || !window.fetch) return;
    const mine = Date.parse(document.lastModified);
    if (!mine) return;
    const KEY = 'daese_upd:' + location.pathname;
    let touched = false, last = 0;
    ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, () => { touched = true; }, { once: true, capture: true }));
    async function check(auto) {
      last = Date.now();
      try {
        // no-cache: 저장해 둔 화면을 서버에 확인받고, 바뀌었으면 새 화면으로 바꿔 넣어요 (다음 새로 열기에 그대로 쓰여요)
        const r = await fetch(location.pathname + location.search, { cache: 'no-cache', credentials: 'same-origin' });
        const lm = Date.parse(r.headers.get('last-modified') || '');
        if (!r.ok || !lm || lm <= mine + 1000) return;
        let tried = ''; try { tried = sessionStorage.getItem(KEY) || ''; } catch (e) {}
        if (tried === String(lm)) return; // 이 버전으로 이미 한 번 새로 열었어요. 또 열지 않아요
        const go = () => { try { sessionStorage.setItem(KEY, String(lm)); } catch (e) {} location.reload(); };
        if (auto && !touched) go();
        else toast('대세가 새로 바뀌었어요', '', { label: '새로 열기', run: go });
      } catch (e) {}
    }
    setTimeout(() => check(true), 0);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 5 * 60e3) check(false); });
  })();

  // ---------- 새로고침해도 보던 자리 그대로 ----------
  // 화면을 얼마나 내려 봤는지 기억했다가, 새로고침(제목 누르기 포함)이나 뒤로 가기로 다시 열면 기록이 다 그려진 뒤 그 자리로 가요.
  // 손가락으로 먼저 움직이면 그만둬요.
  (function () {
    const KEY = 'daese_y:' + location.pathname;
    let nav = ''; try { nav = (performance.getEntriesByType('navigation')[0] || {}).type || ''; } catch (e) {}
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ y: Math.round(scrollY), q: location.search })); } catch (e) {} };
    addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); });
    let saved = null; try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!/^(reload|back_forward)$/.test(nav) || !saved || !(saved.y > 0) || saved.q !== location.search) return;
    let stop = false;
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(t => addEventListener(t, () => { stop = true; }, { once: true, passive: true, capture: true }));
    const t0 = Date.now();
    (function tick() {
      if (stop) return;
      const max = document.documentElement.scrollHeight - innerHeight;
      if (max >= saved.y - 2) return scrollTo(0, saved.y);
      if (Date.now() - t0 > 5000) return max > 0 && scrollTo(0, max);
      setTimeout(tick, 120);
    })();
  })();

  // ---------- 도구 제목을 누르면 새로고침 (처음으로 가는 건 처음 버튼만) ----------
  document.addEventListener('click', e => {
    const h = e.target.closest && e.target.closest('header:not(.hd) h1');
    if (!h || e.defaultPrevented || e.button) return;
    e.preventDefault();
    // 보드·리포트처럼 새로고침 버튼이 있는 화면은 페이지를 다시 열지 않고 기록만 새로 받아요 (계속 눌러도 글자가 깜빡이지 않게)
    const rb = document.getElementById('reload');
    if (rb && !rb.hidden) { if (!rb.disabled) rb.click(); return; }
    // 다른 화면은 연 지 2초 안에 또 누르면 넘겨요. 연달아 다시 열면 글꼴을 받는 동안 글자가 바뀌어 깜빡여요
    if (performance.now() < 2000) return;
    if (typeof window.dsBusy === 'function' && window.dsBusy() && !confirm('지금 재는 중이에요. 새로고침하면 멈춰요. 새로고침할까요?')) return;
    location.reload();
  });

  // ---------- 화면 조각 (다크 테마, 분홍 포인트) ----------
  const css = `
header:not(.hd) h1{cursor:pointer}
.ds-back{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px}
.ds-box{width:min(420px,100%);max-height:100%;overflow-y:auto;background:#141414;color:#f4f4f4;border-radius:16px;padding:18px;font:15px/1.45 "Noto Sans KR",system-ui,sans-serif;box-shadow:0 10px 40px #000}
.ds-box h2{margin:0 0 4px;font:400 21px/1.2 "Black Han Sans","Noto Sans KR",sans-serif;color:#f4f4f4}
.ds-box p{margin:6px 0;color:#a6a6a6;font-size:14px}
.ds-box label{display:block;margin-top:14px;font-size:14px;color:#d0d0d0}
.ds-box input{display:block;width:100%;margin-top:6px;min-height:46px;font:700 18px "Noto Sans KR",sans-serif;background:#222;color:#fff;border:1px solid #444;border-radius:10px;padding:0 12px;text-transform:uppercase;box-sizing:border-box}
.ds-box input.ds-code{text-transform:none}
.ds-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.ds-chips button,.ds-row button{font:700 16px "Noto Sans KR",sans-serif;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid #444;background:#262626;color:#f4f4f4;cursor:pointer}
.ds-chips button[aria-pressed=true]{background:#f4f4f4;color:#000;border-color:#f4f4f4}
.ds-row{display:flex;gap:8px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap}
.ds-row .ds-go{background:#ff3d9a;color:#000;border-color:#ff3d9a}
.ds-row .ds-skip{margin-right:auto;background:none;border:0;color:#a6a6a6;text-decoration:underline;font-weight:400;font-size:14px;padding:0 4px}
.ds-err{color:#ff8a5c!important;min-height:1.2em}
.ds-toast{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:60;display:flex;gap:10px;align-items:center;max-width:calc(100% - 24px);background:#222;color:#fff;border:1px solid #444;border-radius:12px;padding:10px 14px;font:700 15px "Noto Sans KR",sans-serif;box-shadow:0 6px 24px #000}
.ds-toast.ok{border-color:#ff3d9a}.ds-toast.bad{border-color:#ff520d}
.ds-kids{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ds-kids[hidden]{display:none}
.ds-kids .ds-kl{font:700 13px "Noto Sans KR",sans-serif;color:#a6a6a6;margin-right:2px}
.ds-kids button{min-height:40px;min-width:52px;padding:0 12px;border-radius:12px;border:1px solid #444;background:#262626;color:#f4f4f4;font:800 19px "Barlow Condensed","Noto Sans KR",sans-serif;letter-spacing:.5px;cursor:pointer;touch-action:manipulation}
.ds-kids button[aria-pressed=true]{background:#f4f4f4;color:#000;border-color:#f4f4f4}
.ds-kids button.ds-add{min-width:0;border-style:dashed;color:#a6a6a6;font:700 14px "Noto Sans KR",sans-serif}
.ds-kids button.ds-first{border-style:solid;border-color:#555;color:#f4f4f4}
.ds-whop{margin-top:14px;justify-content:center;gap:10px}
.ds-whop button{min-height:56px;min-width:84px;font-size:24px}
.ds-mine{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.ds-mine span{display:inline-flex;align-items:center;gap:2px;padding:0 2px 0 10px;border:1px solid #5a2340;border-radius:10px;font:800 16px "Barlow Condensed","Noto Sans KR",sans-serif}
.ds-mine button{min-height:36px;min-width:36px;border:0;background:none;color:#a6a6a6;font-size:16px;cursor:pointer}
.ds-out{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;padding:10px 12px;border:1px solid #ffb400;border-radius:12px;background:#221a05;color:#ffe9a8;font:14px/1.4 "Noto Sans KR",sans-serif}
.ds-out[hidden]{display:none}
.ds-out button{margin-left:auto;font:700 14px "Noto Sans KR",sans-serif;min-height:40px;padding:0 14px;border-radius:10px;border:0;background:#ffb400;color:#000;cursor:pointer}
.ds-cel{position:fixed;left:50%;top:22%;z-index:59;pointer-events:none;transform:translate(-50%,-50%);text-align:center;white-space:nowrap;padding:14px 22px 16px;border-radius:24px;background:rgba(0,0,0,.72);box-shadow:0 0 0 2px rgba(255,61,154,.55),0 10px 40px rgba(0,0,0,.6);animation:dsPop 2.8s cubic-bezier(.2,1.6,.4,1) both}
.ds-cel b{display:block;font:400 clamp(34px,11vw,64px)/1.1 "Black Han Sans","Noto Sans KR",sans-serif;color:#ff3d9a;text-shadow:0 0 18px rgba(255,61,154,.8),0 3px 0 #000}
.ds-cel span{display:inline-block;margin-top:6px;padding:4px 14px;border-radius:999px;background:rgba(0,0,0,.75);color:#fff;font:800 clamp(20px,6vw,30px)/1.2 "Barlow Condensed","Noto Sans KR",sans-serif;letter-spacing:.5px}
.ds-cel.team{top:34%;background:rgba(20,12,0,.78);box-shadow:0 0 0 3px #ffd23f,0 0 50px rgba(255,210,63,.6);animation:dsTeam 4.2s cubic-bezier(.2,1.6,.4,1) both}
.ds-cel.team b{font-size:clamp(46px,16vw,96px);color:#ffd23f;text-shadow:0 0 26px rgba(255,210,63,.95),0 0 60px rgba(255,61,154,.7),0 4px 0 #000;animation:dsGlow .5s ease-in-out infinite alternate}
.ds-cel.team span{background:#ffd23f;color:#000;font-size:clamp(24px,8vw,40px)}
.ds-flash{position:fixed;inset:0;z-index:57;pointer-events:none;background:radial-gradient(circle at 50% 35%,rgba(255,226,120,.85),rgba(255,180,0,.35) 45%,rgba(0,0,0,0) 75%);animation:dsFlash 1.6s ease-out both}
@keyframes dsPop{0%{opacity:0;transform:translate(-50%,-50%) scale(.3)}12%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1)}}
@keyframes dsTeam{0%{opacity:0;transform:translate(-50%,-50%) scale(.2) rotate(-8deg)}10%{opacity:1;transform:translate(-50%,-50%) scale(1.25) rotate(3deg)}18%{transform:translate(-50%,-50%) scale(1) rotate(0)}22%{transform:translate(-52%,-50%)}25%{transform:translate(-48%,-50%)}28%{transform:translate(-50%,-50%)}85%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.05)}}
@keyframes dsGlow{from{filter:brightness(1)}to{filter:brightness(1.35)}}
@keyframes dsFlash{0%{opacity:0}8%{opacity:1}25%{opacity:.4}35%{opacity:.9}100%{opacity:0}}
.ds-lucky{position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom));z-index:59;pointer-events:none;display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:999px;background:linear-gradient(90deg,#3a2a00,#1a1033);border:2px solid #ffd23f;box-shadow:0 0 24px rgba(255,210,63,.55);color:#fff;white-space:nowrap;transform:translateX(-50%);animation:dsLucky 3s ease both}
.ds-lucky b{font:400 20px "Black Han Sans","Noto Sans KR",sans-serif;color:#ffd23f}
.ds-lucky span{font:800 24px "Barlow Condensed","Noto Sans KR",sans-serif;letter-spacing:.5px}
.ds-lucky small{font:700 12px "Noto Sans KR",sans-serif;color:#cfc3ff}
.ds-lucky i{font-style:normal;color:#ffd23f;animation:dsTw .4s ease-in-out infinite alternate}
@keyframes dsLucky{0%{opacity:0;transform:translate(-50%,30px) scale(.6)}12%{opacity:1;transform:translate(-50%,0) scale(1.08)}20%{transform:translate(-50%,0) scale(1)}85%{opacity:1}100%{opacity:0;transform:translate(-50%,-20px)}}
@keyframes dsTw{from{opacity:.3;transform:scale(.7) rotate(0)}to{opacity:1;transform:scale(1.2) rotate(45deg)}}
.ds-snow{position:fixed;inset:0;width:100%;height:100%;z-index:56;pointer-events:none}
.ds-mv{position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:58;width:min(440px,calc(100% - 24px));background:#1b1b1b;color:#fff;border:2px solid #ff3d9a;border-radius:14px;padding:8px 10px;box-shadow:0 6px 24px #000;font:700 15px "Noto Sans KR",sans-serif;box-sizing:border-box}
.ds-mv[hidden]{display:none}
.ds-mvTop{display:flex;align-items:center;gap:8px}
.ds-mvTop>span{color:#bbb;font-size:13px}
.ds-mvTop>span b{color:#ff3d9a}
.ds-mvTop>b{font:800 26px "Barlow Condensed","Noto Sans KR",sans-serif;color:#ff3d9a;letter-spacing:.5px}
.ds-mv button{font:700 14px "Noto Sans KR",sans-serif;min-height:40px;padding:0 12px;border-radius:10px;border:1px solid #444;background:#262626;color:#fff;cursor:pointer;touch-action:manipulation}
.ds-mvTop button[data-mv=open]{margin-left:auto;background:#ff3d9a;color:#000;border-color:#ff3d9a}
.ds-mvTop .ds-mvX{min-width:40px;padding:0;margin-left:auto}
.ds-mvTop button[data-mv=open]+.ds-mvX{margin-left:0}
.ds-mvKids{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.ds-mvKids button[data-r]{font:800 21px "Barlow Condensed","Noto Sans KR",sans-serif;min-width:64px;min-height:46px}
.ds-who{display:flex;align-items:baseline;justify-content:center;gap:8px;flex-wrap:wrap;margin:0 0 4px;color:#a6a6a6;font:700 13px "Noto Sans KR",sans-serif;line-height:1.1}
.ds-who b{font:800 clamp(34px,10vw,54px)/1 "Barlow Condensed","Noto Sans KR",sans-serif;color:#f4f4f4;letter-spacing:1px}
.ds-who.none b{color:#777;font-size:clamp(26px,7vw,36px)}
.ds-pd{margin-top:14px;border:1px solid #333;border-radius:12px;padding:8px 12px}
.ds-pd[hidden]{display:none}
.ds-pd summary{cursor:pointer;font-weight:700;min-height:30px;color:#d0d0d0}
.ds-pd summary span{color:#a6a6a6;font-weight:400;font-size:13px}
.ds-pfs{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px}
.ds-box .ds-pf{margin-top:8px;font-size:13px}
.ds-box .ds-pf input,.ds-box .ds-pf select{min-height:42px;font-size:17px}
.ds-box .ds-pf select{display:block;width:100%;margin-top:6px;background:#222;color:#fff;border:1px solid #444;border-radius:10px;padding:0 8px;font:700 15px "Noto Sans KR",sans-serif;box-sizing:border-box}
.ds-pfw{grid-column:1/-1}
.ds-toast button{font:700 14px "Noto Sans KR",sans-serif;min-height:36px;padding:0 12px;border-radius:10px;border:0;background:#ff3d9a;color:#000;cursor:pointer}
`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); };

  let toastEl = null, toastTimer = 0;
  function toast(msg, kind, action) {
    style();
    if (toastEl) toastEl.remove();
    clearTimeout(toastTimer);
    toastEl = document.createElement('div');
    toastEl.className = 'ds-toast ' + (kind || '');
    toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = `<span>${esc(msg)}</span>`;
    if (action) {
      const b = document.createElement('button'); b.textContent = action.label;
      b.onclick = () => { toastEl.remove(); toastEl = null; action.run(); };
      toastEl.appendChild(b);
    }
    document.body.appendChild(toastEl);
    if (!action) toastTimer = setTimeout(() => { if (toastEl) { toastEl.remove(); toastEl = null; } }, 3500);
  }

  /**
   * 이 기기 아이들 칩 줄. 아이가 2명 넘을 때만 보여요. 누르면 바로 그 아이로 바뀌어요.
   * el: 넣을 곳, onChange: 바뀐 뒤 부를 함수, opts.locked: 바꾸면 안 될 때 이유 글을 돌려주는 함수
   */
  function kidBar(el, onChange, opts) {
    if (!el) return;
    style(); opts = opts || {};
    el.classList.add('ds-kids');
    const draw = () => {
      const cur = get(K_RIDER), a = kids();
      if (opts.always && cur && RIDER_RE.test(cur) && !a.includes(cur)) a.unshift(cur);   // 예전에 고른 아이 하나만 있는 기기
      // always: 첫 화면처럼 아이가 0·1명이어도 칩 줄을 보여요 (0명이면 '+ 내 이니셜' 하나)
      el.hidden = !opts.always && a.length < 2;
      if (el.hidden) { el.innerHTML = ''; return; }
      el.innerHTML = '<span class="ds-kl">우리 아이</span>' + a.map(r => `<button type="button" data-r="${esc(r)}" aria-pressed="${r === cur}" aria-label="${esc(r)}${r === cur ? ' (지금)' : ''}">${esc(r)}</button>`).join('') + (a.length ? '<button type="button" class="ds-add" data-add="1">+ 아이</button>' : '<button type="button" class="ds-add ds-first" data-add="1" id="me">+ 내 이니셜</button>');
    };
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const why = opts.locked && opts.locked();
      if (why) { toast(why, 'bad'); return; }
      if (b.dataset.add) { await pick({ title: kids().length ? '아이 더하기' : '이 기기로 누가 타나요?' }); }
      else if (b.dataset.r !== get(K_RIDER)) { set(K_RIDER, b.dataset.r); notify(); }
      else if (opts.always) { await pick({ title: '이 기기로 누가 타나요?' }); draw(); if (onChange) onChange(); }
      else return;
    });
    window.addEventListener('daese-rider', () => { draw(); if (onChange) onChange(); });
    draw();
  }

  /** 코드 칸: 폰 비밀번호처럼 앞 글자는 ●로 가리고, 방금 친 글자만 1초 보여요. 진짜 값은 input.real() */
  function maskLast(inp) {
    let real = '', shown = '', t = 0;
    const paint = last => { shown = '●'.repeat(Math.max(0, real.length - (last ? 1 : 0))) + (last ? real.slice(-1) : ''); inp.value = shown; };
    inp.addEventListener('input', () => {
      const v = inp.value; let k = 0;
      while (k < v.length && k < shown.length && v[k] === shown[k]) k++;   // 앞에서 그대로인 글자까지는 예전 값
      const typed = v.length > shown.length;
      real = real.slice(0, k) + v.slice(k).replace(/●/g, '');
      clearTimeout(t); paint(typed);
      if (typed) t = setTimeout(() => paint(false), 1000);
    });
    inp.real = () => real;
  }

  /** 관리자 코드 넣는 창. 맞으면 true, 닫으면 false. */
  /** 둘 중 하나 고르기 창: choose2({ title, note, a, b }) → 'a' · 'b' · null(닫기) */
  function choose2(o) {
    style();
    return new Promise(resolve => {
      const back = document.createElement('div'); back.className = 'ds-back';
      back.innerHTML = `<div class="ds-box" role="dialog" aria-modal="true" aria-labelledby="dsCT">
  <h2 id="dsCT">${esc(o.title || '')}</h2>${o.note ? `<p>${esc(o.note)}</p>` : ''}
  <div class="ds-row"><button class="ds-go" id="dsCA" style="flex:1">${esc(o.a)}</button><button class="ds-go" id="dsCB" style="flex:1">${esc(o.b)}</button></div>
  <div class="ds-row"><button id="dsCX">닫기</button></div>
</div>`;
      document.body.appendChild(back);
      const close = v => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', onKey);
      back.querySelector('#dsCA').onclick = () => close('a');
      back.querySelector('#dsCB').onclick = () => close('b');
      back.querySelector('#dsCX').onclick = () => close(null);
      back.addEventListener('click', e => { if (e.target === back) close(null); });
    });
  }
  /** 새 이니셜을 만들 때 어른인지 아이인지 물어요. true 어른 · false 아이 · null 그만 */
  async function askAdult(r) {
    const c = await choose2({ title: `${r}는 아이예요, 어른이에요?`, note: '어른은 순위에는 나오지만 배지와 포도송이는 안 받아요.', a: '아이', b: '어른' });
    return c === 'a' ? false : c === 'b' ? true : null;
  }
  function adminLogin() {
    style();
    return new Promise(resolve => {
      const back = document.createElement('div'); back.className = 'ds-back';
      back.innerHTML = `<div class="ds-box" role="dialog" aria-modal="true" aria-labelledby="dsAT">
  <h2 id="dsAT">관리자 모드</h2>
  <p>관리자 코드를 넣으면 이 기기에서 기록을 지울 수 있어요. 팀 코드와는 다른 코드예요.</p>
  <label>관리자 코드<input class="ds-code" id="dsAdmin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
  <p class="ds-err" id="dsAErr"></p>
  <div class="ds-row"><button id="dsACancel">닫기</button><button class="ds-go" id="dsAOk">확인</button></div>
</div>`;
      document.body.appendChild(back);
      const q = id => back.querySelector('#' + id);
      const input = q('dsAdmin'), err = q('dsAErr'), ok = q('dsAOk');
      maskLast(input);
      const close = v => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') close(false); if (e.key === 'Enter' && document.activeElement === input) ok.click(); };
      document.addEventListener('keydown', onKey);
      q('dsACancel').onclick = () => close(false);
      back.addEventListener('click', e => { if (e.target === back) close(false); });
      ok.onclick = async () => {
        const c = input.real().trim();
        if (!c) { err.textContent = '관리자 코드를 넣어 주세요.'; input.focus(); return; }
        ok.disabled = true; err.textContent = '확인하는 중…';
        try { await D.checkAdmin(c); adminSet(c); close(true); }
        catch (e) { err.textContent = e.message; ok.disabled = false; input.select(); }
      };
      input.focus();
    });
  }

  /**
   * 이니셜(과 처음이면 팀 코드)을 고르는 창. 고른 이니셜을 돌려주고, 건너뛰면 null.
   * opts: { title, note, skipLabel, remember }
   * remember: false 면 이 기기 아이들 칩에 더하지 않아요 (주행 하나만 누구 기록인지 고를 때)
   */
  function pick(opts) {
    opts = opts || {};
    style();
    return new Promise(resolve => {
      const back = document.createElement('div'); back.className = 'ds-back';
      const needCode = !get(K_CODE);
      back.innerHTML = `<div class="ds-box" role="dialog" aria-modal="true" aria-labelledby="dsT">
  <h2 id="dsT">${esc(opts.title || '누가 타나요?')}</h2>
  <p>${esc(opts.note || '이 기기에서 한 번 고르면 대세 페달·보드에 똑같이 적용돼요. 기록은 이니셜로만 저장돼요.')}</p>
  ${opts.remember === false ? '' : '<p>아이가 여럿이면 한 명씩 골라 두세요. 위쪽 <b>우리 아이</b> 칩으로 바로 바꿔요.</p>'}
  <label>팀 코드<input class="ds-code" id="dsCode" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="코치님께 받은 코드"></label>
  <div id="dsList"><label>이니셜 고르기</label><div class="ds-chips" id="dsChips"><p>명단 불러오는 중…</p></div></div>
  <label>이니셜 쓰기 (새 아이는 관리자 폰에서만 넣어요)<input id="dsNew" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="예: 홍길동 → HGD"></label>
  <details class="ds-pd" id="dsProfW" hidden><summary>아이 정보 <span id="dsProfS"></span></summary><p>한 번 넣으면 이니셜만 눌러도 대세 페달·자세가 저절로 써요. 모르는 칸은 비워 두고 나중에 채워도 돼요. 이 폰과 팀 기록장에만 저장해요.</p><div class="ds-pfs" id="dsProf"></div></details>
  <div id="dsMineW"${opts.remember === false ? ' hidden' : ''}><label>이 기기 아이 칩</label><div class="ds-mine" id="dsMine"></div></div>
  <p class="ds-err" id="dsErr"></p>
  <div class="ds-row">${opts.skipLabel ? `<button class="ds-skip" id="dsSkip">${esc(opts.skipLabel)}</button>` : ''}<button id="dsCancel">닫기</button><button class="ds-go" id="dsOk">확인</button></div>
</div>`;
      document.body.appendChild(back);
      const $ = id => back.querySelector('#' + id);
      const codeIn = $('dsCode'), newIn = $('dsNew'), chips = $('dsChips'), err = $('dsErr');
      codeIn.value = get(K_CODE);
      if (!needCode) codeIn.parentElement.style.display = 'none';
      let chosen = get(K_RIDER);
      const chosenBefore = chosen;
      const mine = $('dsMine'), mineW = $('dsMineW');
      const drawMine = () => {
        const a = kids();
        if (opts.remember === false || !a.length) { mineW.hidden = true; return; }
        mineW.hidden = false;
        mine.innerHTML = a.map(r => `<span>${esc(r)}<button type="button" data-x="${esc(r)}" aria-label="${esc(r)} 칩 빼기" title="이 기기 칩에서 빼기 (기록은 그대로)">✕</button></span>`).join('');
      };
      mine.addEventListener('click', e => { const b = e.target.closest('button[data-x]'); if (!b) return; dropKid(b.dataset.x); drawMine(); notify(); });
      drawMine();
      const close = v => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', onKey);

      // 아이 정보 (몸무게·키·자전거): 고른 아이 것을 보여 주고 확인을 누르면 저장해요
      const profW = $('dsProfW'), profBox = $('dsProf'), profS = $('dsProfS');
      let profFor = '', profDirty = false;
      function drawProf(r) {
        if (opts.remember === false || !RIDER_RE.test(r || '')) { profW.hidden = true; profFor = ''; return; }
        profW.hidden = false; profFor = r; profDirty = false;
        profBox.innerHTML = profHtml(r);
        const o = prof(r), n = Object.keys(o).filter(k => PROF_COLS[k] && k !== 'wheel' && k !== 'sen' && k !== 'g' && k !== 'gy' && k !== 'ad').length;
        profS.textContent = `${r} · ${n ? n + '칸 채움' : '비어 있음'}`;
        profW.open = !(o.w > 0);
      }
      profBox.addEventListener('input', () => { profDirty = true; });
      window.addEventListener('daese-prof', function onP(e) { if (!document.body.contains(back)) { window.removeEventListener('daese-prof', onP); return; } if (!profDirty && e.detail && e.detail.rider === profFor) drawProf(profFor); });
      drawProf(chosen && chosen !== '-' ? chosen : '');
      profFetch();

      let roster = null;
      function drawChips(list) {
        roster = list;
        if (!list.length) { chips.innerHTML = '<p>아직 명단이 없어요. 양꼬치님이 보드 관리 모드에서 이니셜을 넣으면 나와요.</p>'; return; }
        chips.innerHTML = list.map(r => `<button type="button" data-r="${esc(r)}" aria-pressed="${r === chosen}">${esc(r)}</button>`).join('');
      }
      chips.addEventListener('click', e => {
        const b = e.target.closest('button[data-r]'); if (!b) return;
        chosen = b.dataset.r; newIn.value = '';
        chips.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
        drawProf(chosen);
      });
      newIn.addEventListener('input', () => {
        if (newIn.value) chips.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', false));
        const t = newIn.value.trim().toUpperCase();
        if (NEW_RE.test(t)) { if (t !== profFor) drawProf(t); } else if (!t) drawProf(chosen); else drawProf('');
      });

      async function load() {
        if (!API) { chips.innerHTML = '<p>기록장 연결 전이라 명단이 없어요. 아래에 이니셜을 써 주세요.</p>'; return; }
        if (!get(K_CODE)) { chips.innerHTML = '<p>팀 코드를 넣고 확인을 누르면 명단이 나와요.</p>'; return; }
        try { drawChips(await D.riders()); err.textContent = ''; }
        catch (e) {
          chips.innerHTML = '';
          err.textContent = e.message;
          if (e.kind === 'code') { codeIn.parentElement.style.display = ''; set(K_CODE, ''); }
        }
      }
      load();

      $('dsCancel').onclick = () => close(null);
      if ($('dsSkip')) $('dsSkip').onclick = () => close('');
      back.addEventListener('click', e => { if (e.target === back) close(null); });
      $('dsOk').onclick = async () => {
        err.textContent = '';
        const code = codeIn.value.trim();
        if (API && !code) { err.textContent = '팀 코드를 넣어 주세요.'; codeIn.focus(); return; }
        if (code !== get(K_CODE)) {
          set(K_CODE, code);
          if (API) {
            try { drawChips(await D.riders()); }
            catch (e) { err.textContent = e.message; if (e.kind === 'code') set(K_CODE, ''); return; }
            if (!newIn.value.trim() && !chosen) { err.textContent = '이니셜을 고르거나 써 주세요.'; return; }
          }
        }
        const typed = newIn.value.trim().toUpperCase();
        // 숨은 재미: 이니셜 칸에 특별한 글자를 쓰면 대답해요 (저장은 안 해요)
        const WORDS = { BMX: '🚲 BMX는 이니셜이 아니라 우리 종목이에요!', LOL: '🤣 많이 웃었으면 이제 페달 밟으러 가요', ZZZ: '😴 졸리면 자고 와요. 잠도 훈련이에요',
          ABC: '🔤 A B C 다음은? B M X!', WIN: '🏆 이길 준비 됐지요? 대세 파이팅!', GO: '🟢 출발! 게이트가 열렸어요', HI: '👋 안녕! 오늘도 왔네요', KING: '👑 왕이 되고 싶으면 배지를 모아요', LOVE: '💗 자전거도 너를 좋아해요', DAE: '🌏 대전·세종 = 대세!', SE: '🌏 대전·세종 = 대세!' };
        if (WORDS[typed]) { err.textContent = WORDS[typed]; newIn.value = ''; egg('word'); return; }
        const r = typed || chosen;
        if (!r) { err.textContent = '이니셜을 고르거나 써 주세요.'; newIn.focus(); return; }
        if (typed && !NEW_RE.test(typed)) { err.textContent = '이니셜은 성까지 영어 세 글자로 써 주세요. 예: 홍길동 → HGD'; newIn.focus(); return; }
        if (!RIDER_RE.test(r)) { err.textContent = '이니셜을 고르거나 써 주세요.'; newIn.focus(); return; }
        if (typed && API && !(roster && roster.includes(typed))) {
          // 명단에 없는 새 이니셜은 관리자 폰에서만 넣어요 (아이들이 아무 이니셜이나 만들지 못하게)
          if (!adminGet()) { err.textContent = roster ? '명단에 없는 이니셜이에요. 위에서 고르거나, 새 아이는 양꼬치님께 넣어 달라고 해 주세요.' : '명단을 받지 못했어요. 인터넷을 확인하고 다시 해 주세요.'; newIn.focus(); return; }
          $('dsOk').disabled = true;
          const grown = await askAdult(r);
          if (grown == null) { $('dsOk').disabled = false; return; }
          try { await D.addRider(r); setProf(r, { ad: grown ? 'Y' : 'N' }); }
          catch (e) { err.textContent = e.message; $('dsOk').disabled = false; return; }
        }
        set(K_RIDER, r);
        if (profFor === r && profDirty) setProf(r, profRead(profBox, r));
        if (opts.remember !== false) { const before = kids(); if (!before.length && chosenBefore && chosenBefore !== r) addKid(chosenBefore); addKid(r); }
        close(r);
        if (opts.remember !== false) notify();
      };
      (needCode && API ? codeIn : newIn).focus();
    });
  }
})();
