// 대세 게임방: 메뉴로는 안 보여요. 네모를 그리거나, 한 번 찾은 게임 모양을 다시 그리면 열려요.
// 퀴즈를 맞히면 게임이 열려요: 그 아이의 오늘 판수만큼 (1판째 1문제 … 5판째부터 5문제, 날짜가 바뀌면 다시 1문제).
// 문제가 3개 넘게 나오면 반쯤은 셈 문제라서 고정 문제가 천천히 줄어요. 틀리면 바로 다른 문제, 3번 연속 틀리면 5분 쉬기.
// 찍기 막기: 문제가 뜨고 2초 동안은 답 버튼이 안 눌려요 (먼저 읽게).
// 문제: 상식·넌센스·영어·BMX는 모든 학년, 학교에서 배우는 문제는 그 학년부터 (fun/q0~q7.js, 필요할 때만 받아요)
// 셈 문제와 랩타임 문제는 숫자를 매번 새로 만들어요. 한 번 본 문제는 그 아이에게 다시 안 나와요 (다 보면 처음부터)
(function () {
  const F = window.Fun;
  if (F.room) return;
  const PACKS = 8, packs = {};
  F.qpack = (i, txt) => { packs[i] = txt.split('\n').map(l => l.split('|')); };
  const KS = 'daese_fun_seen', KQ = 'daese_fun_quiz';
  const who = () => F.rider() || '_';
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const games = () => window.DaeseFunGames || {};
  const css = `
#dsFun .qq{font:800 24px/1.35 "Noto Sans KR",sans-serif;color:#fff;margin:6px 0 14px;word-break:keep-all}
#dsFun .qa{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#dsFun .qa.one{grid-template-columns:1fr}
#dsFun .qa button{font:700 17px/1.3 "Noto Sans KR",sans-serif;min-height:60px;padding:8px 10px;border-radius:14px;border:2px solid #444;background:#1a1a1a;color:#f4f4f4;cursor:pointer;touch-action:manipulation;word-break:keep-all}
#dsFun .qa button{display:flex;align-items:center;justify-content:center;gap:8px}
#dsFun .qa .qn{flex:none;width:24px;height:24px;border-radius:50%;background:#ff3d9a;color:#000;font:800 13px/24px system-ui,sans-serif;text-align:center}
#dsFun .qa .qt{flex:1;text-align:center}
#dsFun .qa.wait button{opacity:.35}
#dsFun .qa button{transition:opacity .3s}
#dsFun .qa button.ok{background:#1f6b3a;border-color:#40ff8a}
#dsFun .qa button.no{background:#6b1f2a;border-color:#ff4d6a}
#dsFun .gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;width:min(100%,460px)}
#dsFun .gg button{min-height:96px;border-radius:16px;border:2px solid #ff3d9a;background:#1a0a12;color:#fff;font:700 15px/1.3 "Noto Sans KR",sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
#dsFun .gg button i{font-style:normal;font-size:34px}
#dsFun .gg button:disabled{border-color:#333;background:#111;color:#555}
#dsFun .lk{background:none;border:0;color:#a6a6a6;text-decoration:underline;font:13px "Noto Sans KR",sans-serif;cursor:pointer;padding:8px}`;

  // ---------- 문제 만들기 ----------
  function others(a, picks) {
    const out = [], s = new Set([String(a)]);
    for (const v of mix(picks)) { const t = String(v); if (out.length < 3 && !s.has(t) && !(typeof v === 'number' && v < 0)) { s.add(t); out.push(t); } }
    return out;
  }
  function math(g) {
    const t = Math.random(); let q, a;
    if (g <= 1) {
      if (t < 0.5) { const x = R(1, 9), y = R(1, 9); q = `${x} + ${y} = ?`; a = x + y; }
      else { const x = R(6, 18), y = R(1, x - 1); q = `${x} − ${y} = ?`; a = x - y; }
    } else if (g === 2) {
      if (t < 0.4) { const x = R(2, 5), y = R(2, 9); q = `${x} × ${y} = ?`; a = x * y; }
      else if (t < 0.7) { const x = R(11, 49), y = R(5, 40); q = `${x} + ${y} = ?`; a = x + y; }
      else { const x = R(20, 90), y = R(3, x - 5); q = `${x} − ${y} = ?`; a = x - y; }
    } else if (g <= 4) {
      if (t < 0.45) { const x = R(2, 9), y = R(2, 9); q = `${x} × ${y} = ?`; a = x * y; }
      else if (t < 0.7) { const y = R(2, 9), z = R(2, 9); q = `${y * z} ÷ ${y} = ?`; a = z; }
      else { const x = R(100, 500), y = R(20, 300); q = `${x} + ${y} = ?`; a = x + y; }
    } else {
      if (t < 0.35) { const x = R(12, 49), y = R(3, 9); q = `${x} × ${y} = ?`; a = x * y; }
      else if (t < 0.6) { const y = R(3, 12), z = R(11, 30); q = `${y * z} ÷ ${y} = ?`; a = z; }
      else if (t < 0.8) { const x = R(300, 900), y = R(101, x - 50); q = `${x} − ${y} = ?`; a = x - y; }
      else { const x = R(1, 9) * 10, p = [10, 20, 50][R(0, 2)]; q = `${x}의 ${p}%는?`; a = x * p / 100; }
    }
    return { q, a: String(a), w: others(a, [a + 1, a - 1, a + 2, a - 2, a + 10, a - 10, a + 5]) };
  }
  function lap(g) {
    const dec = g >= 3 ? 1 : 0, f = v => v.toFixed(dec);
    const l1 = dec ? R(300, 450) / 10 : R(30, 45), d = dec ? R(1, 25) / 10 : R(1, 4);
    const fast2 = Math.random() < 0.5, l2 = fast2 ? l1 - d : l1 + d, w = fast2 ? 2 : 1, o = 3 - w, u = dec ? 0.1 : 1;
    const a = `${w}랩이 ${f(d)}초 더 빨라요`;
    const pool = [`${o}랩이 ${f(d)}초 더 빨라요`, `${w}랩이 ${f(d + u)}초 더 빨라요`, d - u > 0 ? `${w}랩이 ${f(d - u)}초 더 빨라요` : `${w}랩이 ${f(d + 2 * u)}초 더 빨라요`, `${w}랩이 ${f(d + (dec ? 1 : 10))}초 더 빨라요`];
    return { q: `1랩 ${f(l1)}초, 2랩 ${f(l2)}초. 어느 랩이 몇 초 빨랐을까요?`, a, w: others(a, pool) };
  }
  async function fixed(g) {
    const seen = F.ls.get(KS, {}), mine = new Set(seen[who()] || []);
    const order = mix([...Array(PACKS).keys()]).sort((x, y) => (packs[y] ? 1 : 0) - (packs[x] ? 1 : 0));
    for (let pass = 0; pass < 2; pass++) {
      for (const i of order) {
        if (!packs[i]) { try { await window.DaeseFunLoad('q' + i); } catch (e) { continue; } }
        const L = packs[i]; if (!L) continue;
        const ok = [];
        L.forEach((r, j) => { if (r.length >= 6 && +r[0] <= g && !mine.has(i * 1000 + j)) ok.push(j); });
        if (ok.length) {
          const j = ok[Math.floor(Math.random() * ok.length)], r = L[j];
          mine.add(i * 1000 + j); seen[who()] = [...mine]; F.ls.set(KS, seen);
          return { q: r[1], a: r[2], w: r.slice(3, 6) };
        }
      }
      mine.clear();   // 다 봤으면 처음부터
    }
    return null;
  }
  async function question(g, many) {
    const t = Math.random();
    if (t < (many ? 0.5 : 0.18)) return math(g);
    if (t < (many ? 0.57 : 0.25)) return lap(g);
    return (await fixed(g)) || math(g);
  }

  // ---------- 화면 ----------
  F.room = function (target) {
    if (!document.getElementById('dsFunRoomCss')) { const s = document.createElement('style'); s.id = 'dsFunRoomCss'; s.textContent = css; document.head.appendChild(s); }
    const G = games()[target];
    const W = F.open('대세 게임방');
    const qs = F.ls.get(KQ, {});
    if (!F.admin() && qs.until && Date.now() < qs.until) return F.rest(W, qs.until, '퀴즈를 3번 연속 틀렸어요', '조금 쉬었다가 다시 와요. 새 문제가 기다리고 있어요');
    let alive = true; W.onClose(() => { alive = false; });
    const need = F.need(); let got = 0, first = true;   // 첫 문제(학년 묻기 포함)는 게임하던 손가락이 바로 누르지 않게 잠깐 막아요
    if (window.Daese && Daese.quizFetch) Daese.quizFetch();
    if (F.grade()) ask();
    else { W.body.innerHTML = `<div class="fcard"><p class="dim">잠깐만요…</p></div>`; F.gradeLoad().then(() => { if (alive) F.grade() ? ask() : askGrade(ask); }); }

    function askGrade(next) {
      W.note('');
      const r = F.rider();
      W.body.innerHTML = `<div class="fcard"><h3></h3><p>학년에 맞는 문제를 내 줄게요</p>
        <div class="qa" style="grid-template-columns:repeat(3,1fr)">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(g => `<button type="button" data-g="${g}">${F.gradeName(g)}</button>`).join('')}</div>
        <p class="dim">한 번만 물어봐요. 1월 1일마다 저절로 한 학년 올라가요</p></div>`;
      W.body.querySelector('h3').textContent = (r ? r + ', ' : '') + '몇 학년이에요?';
      W.body.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { F.setGrade(+b.dataset.g); next(); }; });
      if (first) { first = false; F.hold(1000); }
    }
    async function ask() {
      W.note(F.gradeName(F.grade()));
      W.body.innerHTML = `<div class="fcard"><p class="dim">문제 가져오는 중…</p></div>`;
      const g = F.grade(), Q = await question(g, need >= 3);
      if (!alive) return;
      const opts = mix([Q.a, ...Q.w]), long = opts.some(o => o.length > 11 || o.split(' ').some(w => w.length > 5));   // 좁은 폰에서 넘치지 않게 한 줄에 하나
      W.body.innerHTML = `<div class="fcard"><p class="dim"></p><div class="qq"></div><div class="qa${long ? ' one' : ''}"></div><p class="dim" data-m></p></div>`;
      const nm = G ? G.name : '게임방', c = nm.charCodeAt(nm.length - 1), jong = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 > 0;   // 받침 있으면 '이', 없으면 '가'
      W.body.querySelector('.dim').textContent = need > 1 ? `${need}문제 맞히면 ${G ? G.icon + ' ' : ''}${nm}${jong ? '이' : '가'} 열려요 · ${got + 1}/${need}` : `맞히면 ${G ? G.icon + ' ' : ''}${nm}${jong ? '이' : '가'} 열려요`;
      W.body.querySelector('.qq').textContent = Q.q;
      const box = W.body.querySelector('.qa');
      opts.forEach((o, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.o = o;   // 번호는 분홍 동그라미라서 답 글자와 안 헷갈려요
        const n = document.createElement('span'); n.className = 'qn'; n.textContent = i + 1; n.setAttribute('aria-label', (i + 1) + '번');
        const t = document.createElement('span'); t.className = 'qt'; t.textContent = o;
        b.append(n, t);
        b.onclick = () => answer(b, o === Q.a);
        box.appendChild(b);
      });
      const msg = W.body.querySelector('[data-m]'), READ = '문제를 먼저 읽어요';
      box.classList.add('wait'); box.querySelectorAll('button').forEach(x => { x.disabled = true; });
      msg.textContent = READ;
      setTimeout(() => {
        if (!alive || !box.isConnected) return;
        box.classList.remove('wait'); box.querySelectorAll('button').forEach(x => { x.disabled = false; });
        if (msg.textContent === READ) msg.textContent = '';
      }, 2000);
      if (first) { first = false; F.hold(1000); }
      function answer(b, right) {
        box.querySelectorAll('button').forEach(x => { x.disabled = true; if (x.dataset.o === Q.a) x.classList.add('ok'); });
        const s = F.ls.get(KQ, {});
        const qo = window.Daese && Daese.quizAnswer ? Daese.quizAnswer(right) : null;   // 퀴즈 성적은 배지가 돼요 (게임 기록은 아니에요). 관리자 폰은 안 세요
        if (right) {
          F.beep(1320, 0.12); F.vib(20);
          s.wrong = 0; F.ls.set(KQ, s);
          if (qo && qo.ok >= 100) F.egg('quiz100');   // 기록장 값과 같은 수 (다른 폰에서 맞힌 것도 쳐요)
          got++;
          W.body.querySelector('[data-m]').textContent = got >= need ? '딩동댕! 🎉' : `딩동댕! ${need - got}문제 남았어요`;
          setTimeout(() => alive && (got >= need ? go() : ask()), got >= need ? 700 : 900);
        } else {
          b.classList.add('no'); F.beep(180, 0.25); F.vib([40, 60, 40]);
          s.wrong = (s.wrong || 0) + 1;
          if (s.wrong >= 3 && !F.admin()) { s.wrong = 0; s.until = Date.now() + 5 * 60e3; }
          F.ls.set(KQ, s);
          W.body.querySelector('[data-m]').textContent = `정답: ${Q.a}${s.until && s.until > Date.now() ? '' : ' · 다른 문제 나가요!'}`;
          setTimeout(() => {
            if (!alive) return;
            if (s.until && s.until > Date.now()) F.rest(W, s.until, '퀴즈를 3번 연속 틀렸어요', '조금 쉬었다가 다시 와요. 새 문제가 기다리고 있어요');
            else ask();
          }, 1800);
        }
      }
    }
    function go() {
      if (!target) return grid();
      start(target);
    }
    function start(k) {
      const g = games()[k];
      if (!g) return grid();
      F.grant(k);   // 퀴즈를 다 맞혔으니 한 판 표
      if (g.run) { if (!F.turn(W)) return; W.close(); if (window[g.run]) window[g.run](); return; }
      if (g.href) { if (!F.turn(W)) return; if (window.DaeseFunPass) window.DaeseFunPass(); location.href = g.href; return; }
      W.close();
      window.DaeseFunLoad(k).then(() => Fun[k]()).catch(() => window.Daese && Daese.toast('인터넷이 있어야 열려요', 'err'));
    }
    function grid() {
      F.egg('room');
      W.note(F.gradeName(F.grade()));
      const mine = (window.Daese && Daese.eggs && Daese.eggs()) || [];
      const all = games();
      W.body.innerHTML = `<p class="dim">찾은 게임만 열려요</p><div class="gg"></div><button class="lk" type="button">학년 바꾸기</button>`;
      const box = W.body.querySelector('.gg');
      // 몇 개가 남았는지는 안 보여 줘요
      Object.keys(all).filter(k => mine.includes(k)).forEach(k => {
        const g = all[k], b = document.createElement('button');
        b.type = 'button'; b.innerHTML = `<i>${g.icon}</i><span></span>`;
        b.querySelector('span').textContent = g.name; b.onclick = () => start(k);
        box.appendChild(b);
      });
      if (Object.keys(all).some(k => !mine.includes(k))) box.insertAdjacentHTML('beforeend', '<button type="button" disabled><i>❓</i><span>아직 더 숨어 있어요</span></button>');
      W.body.querySelector('.lk').onclick = () => askGrade(grid);
    }
  };
})();
