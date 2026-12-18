// 숨은 게임 공통 도구: 전체 화면 창, 아이별 최고 기록(이 기기에만), 오늘 날짜 씨앗, 소리
(function () {
  const F = window.Fun = window.Fun || {};
  if (F.open) return;
  const css = `
#dsFun{position:fixed;inset:0;z-index:55;background:#000;color:#f4f4f4;display:flex;flex-direction:column;font:15px/1.45 "Noto Sans KR",system-ui,sans-serif;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;word-break:keep-all}
.ds-back{z-index:56}
#dsFun .fh{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #222}
#dsFun .fh h2{margin:0;font:400 22px/1.2 "Black Han Sans","Noto Sans KR",sans-serif;color:#ff3d9a;flex:1;min-width:0}
#dsFun .fh small{color:#a6a6a6;font:700 13px "Noto Sans KR",sans-serif}
#dsFun .fx{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid #444;background:#1a1a1a;color:#fff;font-size:20px;cursor:pointer}
#dsFun .fb{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;align-items:center;padding:14px;gap:12px}
#dsFun .fbtn{font:700 17px "Noto Sans KR",sans-serif;min-height:50px;padding:0 20px;border-radius:14px;border:2px solid #ff3d9a;background:#ff3d9a;color:#000;cursor:pointer;touch-action:manipulation}
#dsFun .fbtn.ghost{background:#1a1a1a;color:#f4f4f4;border-color:#444}
#dsFun .fbtn:disabled{opacity:.35}
#dsFun .fcard{width:min(100%,460px);padding:16px;border-radius:18px;background:#161616;border:1px solid #2a2a2a;text-align:center}
#dsFun .fcard h3{margin:0 0 6px;font:400 26px/1.2 "Black Han Sans","Noto Sans KR",sans-serif;color:#ff3d9a}
#dsFun .fcard p{margin:6px 0;color:#d6d6d6}
#dsFun .big{font:800 54px/1 "Barlow Condensed","Noto Sans KR",sans-serif;color:#ffd23f}
#dsFun .row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
#dsFun .dim{color:#a6a6a6;font-size:13px}
#dsFun .new{color:#40ff8a;font-weight:700}
#dsFun.lock button:not(.fx){opacity:.35}`;
  F.open = function (title, note) {
    if (!document.getElementById('dsFunCss')) { const s = document.createElement('style'); s.id = 'dsFunCss'; s.textContent = css; document.head.appendChild(s); }
    const box = document.createElement('div');
    box.id = 'dsFun'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
    box.innerHTML = `<div class="fh"><h2></h2><small></small><button class="fx" type="button" aria-label="닫기">✕</button></div><div class="fb"></div>`;
    box.querySelector('h2').textContent = title;
    const small = box.querySelector('small'); small.textContent = note || '';
    document.body.appendChild(box);
    const html = document.documentElement, was = html.style.overflow; html.style.overflow = 'hidden';
    const outs = [];
    const close = () => { outs.forEach(f => { try { f(); } catch (e) {} }); html.style.overflow = was; box.remove(); removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc);
    box.querySelector('.fx').onclick = close;
    return { box, body: box.querySelector('.fb'), note: t => { small.textContent = t; }, close, onClose: f => outs.push(f) };
  };
  // 아이별 최고 기록 (이 기기에만 남아요. 기록장에는 안 보내요)
  const K = 'daese_fun_best';
  const all = () => { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } };
  F.rider = () => (window.Daese && Daese.rider && Daese.rider()) || '';
  F.get = k => (all()[F.rider() || '_'] || {})[k];
  /** 새 기록이면 저장하고 { best, isNew, prev } */
  F.best = function (k, v, lowWins) {
    const a = all(), r = F.rider() || '_', m = a[r] = a[r] || {}, prev = m[k];
    const isNew = prev == null || (lowWins ? v < prev : v > prev);
    if (isNew) { m[k] = v; try { localStorage.setItem(K, JSON.stringify(a)); } catch (e) {} }
    return { best: isNew ? v : prev, isNew, prev };
  };
  F.egg = k => window.Daese && Daese.egg && Daese.egg(k);
  // 오늘 날짜 (한국 시간) 와 씨앗 숫자로 만드는 같은 무작위
  F.today = () => { try { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  F.seed = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  F.rng = function (seed) { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  F.pick = (arr, rnd) => arr[Math.floor((rnd || Math.random)() * arr.length)];
  F.sec = (ms, d) => (ms / 1000).toFixed(d == null ? 2 : d);
  let ac = null;
  F.beep = function (freq, dur, vol) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.frequency.value = freq || 880; o.type = 'square';
      g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + (dur || 0.12) + 0.02);
    } catch (e) {}
  };

  // 게임은 무제한이에요. 대신 판마다 퀴즈를 풀어요: 그 아이의 오늘 1판째 1문제, 2판째 2문제 … 5판째부터는 5문제 (날짜가 바뀌면 다시 1문제)
  // 퀴즈를 다 맞히면 F.grant(게임) 표가 생기고, 판을 시작할 때 F.turn(창) 이 표를 쓰고 오늘 판수를 하나 올려요.
  // 표 없이 다시 하려고 하면 그 게임 퀴즈로 다시 보내요. 관리자 모드인 동안(양꼬치님 시험용)은 표 없이 되고 퀴즈도 늘 1문제예요
  F.ls = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const KD = 'daese_fun_day', MAXQ = 5;
  try { localStorage.removeItem('daese_fun_turn'); } catch (e) {}   // 예전 '5판 하면 30분 쉬기' 기록 지우기
  F.admin = () => { try { return !!(window.Daese && Daese.admin && Daese.admin()); } catch (e) { return false; } };
  const day = () => { const d = F.ls.get(KD, {}); return d.d === F.today() ? d : { d: F.today(), n: {} }; };
  F.played = () => day().n[F.rider() || '_'] || 0;
  F.need = () => F.admin() ? 1 : Math.min(MAXQ, F.played() + 1);
  let ticket = '';
  F.cur = '';
  F.grant = k => { ticket = k || 'game'; F.cur = k || F.cur; };
  F.resting = () => 0;   // 예전 이름 (쉬기 없어요)
  F.turn = function (W) {
    if (!ticket && !F.admin()) { if (W) W.close(); F.again(F.cur); return false; }
    ticket = '';
    const d = day(), r = F.rider() || '_'; d.n[r] = (d.n[r] || 0) + 1; F.ls.set(KD, d);
    return true;
  };
  /** 다시 하기: 그 게임 퀴즈부터 */
  F.again = k => {
    if (!k || !window.DaeseFunLoad) return;
    const go = () => F.room ? F.room(k) : null;
    F.room ? go() : window.DaeseFunLoad('room').then(go).catch(() => window.Daese && Daese.toast('인터넷이 있어야 열려요', 'err'));
  };

  // 학년: 아이(이니셜)마다 한 번 고르면 기록장 아이정보에 남아서 어느 폰에서든 다시 안 물어요.
  // 1월 1일마다 한 학년씩 저절로 올라가요 (양꼬치님: 어쨌든 나이를 먹는 거니까). 9 = 중3 이상
  // 이니셜이 없을 때만 이 기기에 남겨요
  const KG = 'daese_fun_grade', yr = () => new Date().getFullYear(), cap = g => Math.max(1, Math.min(9, g));
  const DP = () => (window.Daese && Daese.prof && Daese.setProf) ? Daese : null;
  F.grade = () => {
    const r = F.rider(), d = DP(), m = F.ls.get(KG, {})[r || '_'];
    if (r && d) {
      const o = d.prof(r);
      if (o.g > 0 && o.gy > 0) return cap(o.g + yr() - o.gy);
      if (m) { const g = cap(m.g + yr() - m.y); d.setProf(r, { g, gy: yr() }); return g; }   // 예전에 이 폰에만 넣어 둔 학년은 기록장으로 옮겨요
      return 0;
    }
    return m ? cap(m.g + yr() - m.y) : 0;
  };
  F.setGrade = g => {
    const r = F.rider(), d = DP();
    if (r && d) d.setProf(r, { g, gy: yr() });
    const a = F.ls.get(KG, {}); a[r || '_'] = { g, y: yr() }; F.ls.set(KG, a);
  };
  /** 다른 폰에서 넣은 학년이 있는지 기록장에서 먼저 받아 와요 (2.5초까지만 기다려요) */
  F.gradeLoad = () => { const d = DP(); return d && d.profFetch && F.rider() ? Promise.race([d.profFetch(true), new Promise(ok => setTimeout(ok, 2500))]) : Promise.resolve(); };
  F.gradeName = g => g <= 6 ? `초${g}` : g <= 8 ? `중${g - 6}` : '중3 이상';
  /** 쉬는 시간 안내 */
  F.rest = function (W, until, head, text) {
    // 남은 시간을 분:초로 세어 줘요. 다 지나면 '다시 해요' 버튼이 나와요
    const left = () => { const t = Math.max(0, Math.ceil((until - Date.now()) / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
    W.body.innerHTML = `<div class="fcard"><h3></h3><p class="big" style="font-variant-numeric:tabular-nums">${left()}</p><p></p><div class="row"><button class="fbtn ghost" type="button">닫기</button></div><button class="lk" type="button" style="background:none;border:0;color:#666;font:12px 'Noto Sans KR',sans-serif;text-decoration:underline;margin-top:10px;cursor:pointer">양꼬치님 풀기</button></div>`;
    W.body.querySelector('h3').textContent = head || '조금 쉬어요';
    W.body.querySelectorAll('p')[1].textContent = text || '눈이랑 손가락 좀 쉬고, 조금 있다 다시 와요';
    W.body.querySelector('button').onclick = W.close;
    const big = W.body.querySelector('.big'), tick = setInterval(() => {
      if (!big.isConnected) return clearInterval(tick);
      big.textContent = left();
      if (Date.now() >= until) { clearInterval(tick); W.body.querySelector('p:not(.big)').textContent = '이제 다시 할 수 있어요'; }
    }, 1000);
    // 관리자 코드를 넣으면 쉬기가 풀리고, 관리자 모드인 동안(창을 닫거나 30분 안 쓰면 꺼져요)은 쉬기 없이 돼요
    W.body.querySelector('.lk').onclick = async () => {
      if (!window.Daese || !Daese.adminLogin) return;
      if (F.admin() || await Daese.adminLogin()) { F.ls.set('daese_fun_quiz', {}); W.close(); Daese.toast('풀었어요. 관리자 모드인 동안은 쉬기 없이 돼요', 'ok'); }
    };
    W.note('');
  };
  // 손 떼고 다시: 게임이 막 끝났거나 퀴즈가 막 떴을 때, 게임하며 막 누르던 손가락이 바로 다음 버튼을 누르지 않게 잠깐 막아요.
  // 막는 동안 누르기 시작한 손가락은 늦게 떼도 안 쳐요 (손을 한 번 떼고 새로 눌러야 해요). ✕ 닫기는 늘 돼요
  let lockTo = 0, downAt = 0;
  F.hold = function (ms) {
    ms = ms || 1000; lockTo = performance.now() + ms;
    const b = document.getElementById('dsFun'); if (!b) return;
    b.classList.add('lock'); setTimeout(() => { if (performance.now() >= lockTo) b.classList.remove('lock'); }, ms + 20);
  };
  const inFun = e => e.target && e.target.closest && e.target.closest('#dsFun') && !e.target.closest('.fx');
  const stop = e => { e.stopPropagation(); e.preventDefault(); };
  document.addEventListener('pointerdown', e => { downAt = performance.now(); if (downAt < lockTo && inFun(e)) stop(e); }, true);
  document.addEventListener('click', e => { if (inFun(e) && (performance.now() < lockTo || (e.detail && downAt < lockTo))) stop(e); }, true);
  F.vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  F.cheer = (label, title) => window.Daese && Daese.celebrate && Daese.celebrate('me', label, title);
})();
