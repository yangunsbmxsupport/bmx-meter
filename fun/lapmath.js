// 랩타임 계산: 두 랩 기록을 보고 어느 랩이 몇 초 빨랐는지 골라요. 8문제.
// 초1~2는 소수 없이, 초3~4는 소수 한 자리, 초5부터는 두 자리 (학년을 안 골랐으면 한 자리)
// 기록 = 걸린 시간 + 틀릴 때마다 3초 (낮을수록 좋아요, 이 기기에만 남아요)
(function () {
  const F = window.Fun;
  if (F.lapmath) return;
  const N = 8, PEN = 3000;
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function make() {
    const g = F.grade ? F.grade() : 0, dec = !g ? 1 : g <= 2 ? 0 : g <= 4 ? 1 : 2, m = 10 ** dec, f = v => (v / m).toFixed(dec);
    const l1 = R(30 * m, 45 * m), d = R(1, dec ? Math.round(2.5 * m) : 4), fast2 = Math.random() < 0.5;
    const l2 = fast2 ? l1 - d : l1 + d, w = fast2 ? 2 : 1, o = 3 - w;
    const a = `${w}랩이 ${f(d)}초 더 빨라요`, s = new Set([a]), opts = [a];
    for (const t of [`${o}랩이 ${f(d)}초 더 빨라요`, `${w}랩이 ${f(d + 1)}초 더 빨라요`, `${w}랩이 ${f(d + m)}초 더 빨라요`, d > 1 ? `${w}랩이 ${f(d - 1)}초 더 빨라요` : `${w}랩이 ${f(d + 2)}초 더 빨라요`, `${o}랩이 ${f(d + 1)}초 더 빨라요`]) {
      if (opts.length < 4 && !s.has(t)) { s.add(t); opts.push(t); }
    }
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    return { l1: f(l1), l2: f(l2), a, opts };
  }
  F.lapmath = function () {
    const W = F.open('랩타임 계산'); F.egg('lapmath');
    let raf = 0;
    W.onClose(() => cancelAnimationFrame(raf));
    menu();
    function menu() {
      cancelAnimationFrame(raf); W.note('');
      const b = F.get('lap');
      W.body.innerHTML = `<div class="fcard"><h3>⏱️ 어느 랩이 빨랐을까?</h3>
        <p>두 랩 기록을 보고 더 빠른 랩과<br>몇 초 차이인지 골라요.</p>
        <p class="dim">${N}문제 · 틀리면 3초 더해져요 · ${b != null ? `내 최고 ${F.sec(b, 1)}초` : '아직 기록 없음'}</p>
        <div class="row"><button class="fbtn" type="button">시작</button></div></div>`;
      W.body.querySelector('button').onclick = play;
    }
    function play() {
      if (!F.turn(W)) return;
      let k = 0, bad = 0, lock = false, Q = null;
      const t0 = performance.now();
      const tick = () => { W.note(`${k + 1} / ${N} · ${F.sec(performance.now() - t0 + bad * PEN, 1)}초`); raf = requestAnimationFrame(tick); };
      tick(); next();
      function next() {
        Q = make(); lock = false;
        const row = (n, v) => `<div style="display:flex;justify-content:space-between;align-items:baseline;padding:10px 16px;border-radius:14px;background:#161616;border:1px solid #2a2a2a"><span style="color:#a6a6a6;font-weight:700">${n}랩</span><span style="font:800 44px/1 'Barlow Condensed','Noto Sans KR',sans-serif;color:#ffd23f">${v}<small style="font-size:18px;color:#a6a6a6"> 초</small></span></div>`;
        W.body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;width:min(100%,420px)">${row(1, Q.l1)}${row(2, Q.l2)}</div>
          <div data-m style="min-height:1.4em;font-weight:700"></div>
          <div style="display:grid;grid-template-columns:1fr;gap:8px;width:min(100%,420px)">${Q.opts.map(o => `<button type="button" class="fbtn ghost" style="min-height:58px;padding:0 8px"></button>`).join('')}</div>`;
        const msg = W.body.querySelector('[data-m]');
        W.body.querySelectorAll('button.fbtn').forEach((b, i) => {
          b.textContent = Q.opts[i];
          b.onclick = () => {
            if (lock) return;
            if (Q.opts[i] === Q.a) {
              lock = true; F.beep(1100, 0.06); b.style.background = '#1f6b3a'; b.style.borderColor = '#40ff8a';
              k++; setTimeout(() => k >= N ? done() : next(), 350);
            } else { bad++; F.beep(200, 0.15); F.vib(40); b.disabled = true; msg.textContent = '다시 골라 봐요 (+3초)'; msg.style.color = '#ff4d6a'; }
          };
        });
      }
      function done() {
        cancelAnimationFrame(raf); W.note('');
        const ms = Math.round(performance.now() - t0 + bad * PEN), r = F.best('lap', ms, true);
        if (r.isNew && r.prev != null) F.cheer(`랩타임 계산 ${F.sec(ms, 1)}초`, '⏱️ 계산 신기록!');
        W.body.innerHTML = `<div class="fcard"><h3>${bad ? '계산 끝!' : '하나도 안 틀렸어요!'}</h3>
          <p class="big">${F.sec(ms, 1)}<small style="font-size:20px">초</small></p>
          <p>틀린 것 ${bad}개 (하나에 +3초)</p>
          <p class="${r.isNew ? 'new' : 'dim'}">${r.isNew ? (r.prev != null ? '🎉 새 기록!' : '첫 기록!') : `내 최고 ${F.sec(r.best, 1)}초`}</p>
          <div class="row"><button class="fbtn" type="button" data-a>한 판 더</button><button class="fbtn ghost" type="button" data-m>처음으로</button></div></div>`; F.hold(1000);
        W.body.querySelector('[data-a]').onclick = play;
        W.body.querySelector('[data-m]').onclick = menu;
      }
    }
  };
})();
