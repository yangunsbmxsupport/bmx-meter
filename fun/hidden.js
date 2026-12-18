// 첫 화면 숨은 게임 여는 곳. 화면 빈 곳(버튼·링크 말고)에 손가락(맥은 마우스)으로 모양을 그려요.
// 처음 찾을 때는 그 게임이 바로 열리고, 한 번 찾은 게임은 퀴즈를 맞혀야 열려요.
// 네모를 그리면 퀴즈 → 찾은 게임 모음(대세 게임방)이 열려요. 메뉴로는 안 보여요.
// 게임 코드는 열 때만 받아서 첫 화면 무게는 그대로예요. 대세 도구 쓰는 데는 아무 영향이 없어요.
// 새 게임 넣기: GAMES에 한 줄 (모양, 이름, 그림, 숨은 비밀 키 = 파일 이름) + fun/<키>.js 에 Fun.<키> = function () {…}
(function () {
  const V = 14;
  const GAMES = window.DaeseFunGames = {
    puzzle: { shape: 'O', name: '대세 퍼즐', icon: '🧩' },
    gonogo: { shape: 'V', name: '출발 신호 참기', icon: '🚦' },
    course: { shape: 'Z', name: '코스 외우기', icon: '🧠' },
    stroop: { shape: 'C', name: '색깔 헷갈리기', icon: '🎨' },
    lapmath: { shape: 'L', name: '랩타임 계산', icon: '⏱️' },
    line: { name: '라인 그리기', icon: '🛣️', href: 'line/' },   // 경기장 이름 3초 꾹 (weather.js), 따로 있는 페이지
    game: { name: 'BMX 펌핑 게임', icon: '🚲', run: 'DaesePump' }   // 첫 화면 자전거 그림 꾹 (index.html). 끝나고 다시 할 때도 한 판으로 세요 (퀴즈부터)
  };
  let busy = false;
  const add = src => new Promise((ok, no) => {
    if (document.querySelector(`script[data-fun="${src}"]`)) return ok();
    const s = document.createElement('script');
    s.src = `fun/${src}.js?v=${V}`; s.dataset.fun = src; s.onload = ok;
    s.onerror = () => { s.remove(); no(); };
    document.head.appendChild(s);
  });
  /** 게임 열기. 이 폰 아이가 2명 넘으면 '누가 해요?' 먼저. 이미 찾은 게임이면 퀴즈부터 (room). arg: 라인 그리기 경기장 */
  async function open(key, arg) {
    if (busy || document.getElementById('dsFun')) return;
    // 인터넷이 없으면 숨은 게임·게임방은 안 열려요 (처음 찾을 때도). 훈련 도구는 그대로예요
    if (!navigator.onLine) { window.Daese && Daese.toast('인터넷이 있어야 열려요', 'err'); return; }
    busy = true;
    try {
      const D = window.Daese;
      if (D && D.whoPlays && (await D.whoPlays()) === null) return;   // 닫으면 안 열어요
      if (D && D.eggReady) await D.eggReady(3000);                     // 그 아이가 다른 폰에서 찾은 것까지 보고 정해요
      const found = key !== 'room' && D && D.eggs && D.eggs().includes(key);
      if (GAMES[key] && GAMES[key].href) {
        if (arg) { try { localStorage.setItem('daese_line_track', arg); } catch (e) {} }
        if (!found) { pass(); location.href = GAMES[key].href + (arg ? '?t=' + encodeURIComponent(arg) : ''); return; }
      }
      if (GAMES[key] && GAMES[key].run && !found) {   // 처음 찾을 때는 퀴즈 없이 바로 (오늘 판수에는 세요)
        await add('kit');
        Fun.grant(key); Fun.turn(null); window[GAMES[key].run](); return;
      }
      const files = key === 'room' || found ? ['kit', 'room'] : ['kit', key];
      await files.reduce((p, f) => p.then(() => add(f)), Promise.resolve());
      if (key !== 'room' && !found) Fun.grant(key);   // 처음 찾을 때는 퀴즈 없이 한 판
      key === 'room' ? Fun.room() : found ? Fun.room(key) : Fun[key]();
    } catch (e) { window.Daese && Daese.toast('인터넷이 있어야 열려요', 'err'); }
    finally { busy = false; }
  }
  // 따로 있는 페이지(라인 그리기)는 여기서 열어 줬다는 표시를 남겨요 (주소로 바로 들어가면 첫 화면으로)
  const pass = () => { try { sessionStorage.setItem('daese_line_pass', String(Date.now())); } catch (e) {} };
  window.DaeseFunPass = pass;
  window.DaeseFunOpen = open; window.DaeseFunLoad = add;
  window.DaeseGames = { open, played: () => {} };   // weather.js·line/ 이 찾는 이름

  // ---------- 모양 알아보기 ----------
  const D8 = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
  const LINES = { 'E SW E': 'Z', 'SE NE': 'V', 'S NE': 'V', 'SE N': 'V', 'S E': 'L', 'SE NE SE NE': 'W', 'N SE N': 'N' };
  function rdp(p, eps) {
    if (p.length < 3) return p;
    const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let k = 0, dm = 0;
    for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > dm) { dm = d; k = i; } }
    return dm > eps ? rdp(p.slice(0, k + 1), eps).slice(0, -1).concat(rdp(p.slice(k), eps)) : [a, b];
  }
  function shape(p) {
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), size = Math.max(w, h);
    if (size < Math.max(90, 0.22 * Math.min(innerWidth, innerHeight))) return null;
    const gap = Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) / size;
    // 꺾인 선 먼저 (네모가 동그라미로 읽히지 않게): Z, V, L, W, N, 네모
    // 처음과 끝이 붙은 선도 잘 펴지게, 시작점에서 가장 먼 점에서 둘로 나눠 펴요
    let far = 0; p.forEach((v, i) => { if (Math.hypot(v[0] - p[0][0], v[1] - p[0][1]) > Math.hypot(p[far][0] - p[0][0], p[far][1] - p[0][1])) far = i; });
    const q = far > 0 && far < p.length - 1 ? rdp(p.slice(0, far + 1), 0.1 * size).slice(0, -1).concat(rdp(p.slice(far), 0.1 * size)) : rdp(p, 0.1 * size), dirs = [];
    for (let i = 1; i < q.length; i++) {
      const dx = q[i][0] - q[i - 1][0], dy = q[i][1] - q[i - 1][1];
      if (Math.hypot(dx, dy) < 0.15 * size) continue;
      const d = D8[(Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) + 8) % 8];
      if (dirs[dirs.length - 1] !== d) dirs.push(d);
    }
    // 네모는 테두리 상자를 거의 꽉 채워요 (동그라미는 약 0.79)
    let area = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) area += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
    const fill = Math.abs(area / 2) / (w * h || 1);
    if (gap < 0.25 && dirs.length >= 4 && fill > 0.86) {
      if (dirs.length === 5 && dirs[4] === dirs[0]) dirs.pop();
      const ix = dirs.map(d => D8.indexOf(d));
      if (dirs.length === 4 && ix.every(i => i % 2 === 0)) { const s = (ix[1] - ix[0] + 8) % 8; if ((s === 2 || s === 6) && ix.every((v, i) => !i || (v - ix[i - 1] + 8) % 8 === s)) return 'box'; }
    }
    // 동그라미·C (꼭짓점이 많은 둥근 선)
    const cx = xs.reduce((a, b) => a + b) / p.length, cy = ys.reduce((a, b) => a + b) / p.length;
    const r = p.map(q => Math.hypot(q[0] - cx, q[1] - cy)), rm = r.reduce((a, b) => a + b) / r.length;
    const cv = Math.sqrt(r.reduce((a, b) => a + (b - rm) ** 2, 0) / r.length) / rm;
    let turn = 0, prev = Math.atan2(p[0][1] - cy, p[0][0] - cx);
    for (const q of p) { const a = Math.atan2(q[1] - cy, q[0] - cx); let d = a - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turn += d; prev = a; }
    const laps = Math.abs(turn) / (2 * Math.PI), round = w / h < 2 && h / w < 2;
    if (round && cv < 0.3 && laps >= 0.83) return 'O';
    if (round && cv < 0.3 && laps >= 0.5 && gap > 0.3) { const mx = (p[0][0] + p[p.length - 1][0]) / 2 - cx, my = (p[0][1] + p[p.length - 1][1]) / 2 - cy; if (mx > Math.abs(my)) return 'C'; }
    return LINES[dirs.join(' ')] || null;
  }
  const byShape = s => s === 'box' ? 'room' : Object.keys(GAMES).find(k => GAMES[k].shape === s);

  // ---------- 그리는 손가락 따라가기 ----------
  const skip = t => !t.closest || !t.closest('main,.hd') || t.closest('a,button,input,select,textarea,label,.wx,[contenteditable]');
  let pts = null, t0 = 0;
  function start(x, y, t) { pts = skip(t) ? null : [[x, y]]; t0 = Date.now(); }
  function move(x, y) { if (pts && pts.length < 800) { const p = pts[pts.length - 1]; if (Math.hypot(x - p[0], y - p[1]) > 3) pts.push([x, y]); } }
  function end() {
    const p = pts; pts = null;
    if (!p || p.length < 10 || Date.now() - t0 > 5000) return;
    const k = byShape(shape(p));
    if (k) open(k);
  }
  document.addEventListener('touchstart', e => { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY, e.target); else pts = null; }, { passive: true });
  document.addEventListener('touchmove', e => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY); else pts = null; }, { passive: true });
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', () => { pts = null; }, { passive: true });
  let lastTouch = 0;
  document.addEventListener('touchend', () => { lastTouch = Date.now(); }, { passive: true });
  document.addEventListener('mousedown', e => { if (e.button === 0 && Date.now() - lastTouch > 800) start(e.clientX, e.clientY, e.target); });
  document.addEventListener('mousemove', e => { if (pts && e.buttons & 1) move(e.clientX, e.clientY); });
  document.addEventListener('mouseup', () => { if (pts && pts.length > 1) end(); else pts = null; });
  window.DaeseFunShape = shape;
})();
