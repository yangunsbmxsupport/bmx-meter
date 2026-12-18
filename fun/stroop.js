// 색깔 헷갈리기: 글자가 아니라 글자의 색깔을 눌러요. 20문제.
// 기록 = 걸린 시간 + 틀릴 때마다 1초 (낮을수록 좋아요, 이 기기에만 남아요)
(function () {
  const F = window.Fun;
  if (F.stroop) return;
  const N = 20, PEN = 1000;
  const C = [
    { n: '빨강', c: '#ff4040' },
    { n: '파랑', c: '#3d8bff' },
    { n: '초록', c: '#2fd35a' },
    { n: '노랑', c: '#ffd23f' }
  ];
  F.stroop = function () {
    const W = F.open('색깔 헷갈리기'); F.egg('stroop');
    let raf = 0;
    W.onClose(() => cancelAnimationFrame(raf));
    menu();
    function menu() {
      cancelAnimationFrame(raf); W.note('');
      const b = F.get('stp');
      W.body.innerHTML = `<div class="fcard"><h3>🎨 글자 말고 <span style="color:#3d8bff">색깔</span>!</h3>
        <p>"<b style="color:#3d8bff">빨강</b>"이라고 쓰여 있어도 파란색이면 <b style="color:#3d8bff">파랑</b>을 눌러요.</p>
        <p class="dim">${N}문제 · 틀리면 1초 더해져요 · ${b != null ? `내 최고 ${F.sec(b, 1)}초` : '아직 기록 없음'}</p>
        <div class="row"><button class="fbtn" type="button">시작</button></div></div>`;
      W.body.querySelector('button').onclick = play;
    }
    function play() {
      if (!F.turn(W)) return;
      W.body.innerHTML = `<div data-w style="font:400 min(22vw,96px)/1.2 'Black Han Sans','Noto Sans KR',sans-serif;margin:auto 0 8px;min-height:1.3em;text-align:center"></div>
        <div data-m style="min-height:1.4em;font-weight:700"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;width:min(100%,420px);margin-bottom:auto">${C.map((x, i) => `<button type="button" data-c="${i}" aria-label="${x.n}" style="height:84px;border-radius:18px;border:3px solid #000;background:${x.c};cursor:pointer;touch-action:manipulation"></button>`).join('')}</div>`;
      const word = W.body.querySelector('[data-w]'), msg = W.body.querySelector('[data-m]');
      let k = 0, ink = 0, bad = 0, t0 = 0, lock = false;
      const tick = () => { W.note(`${k + 1} / ${N} · ${F.sec(performance.now() - t0 + bad * PEN, 1)}초`); raf = requestAnimationFrame(tick); };
      W.body.querySelectorAll('[data-c]').forEach(b => b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (lock) return;
        if (+b.dataset.c === ink) { F.beep(1100, 0.05); msg.textContent = ''; k++; if (k >= N) return done(); next(); }
        else { bad++; F.beep(200, 0.15); F.vib(40); msg.textContent = '앗! 글자 말고 색깔이에요'; msg.style.color = '#ff4d6a'; }
      }));
      function next() {
        const w = Math.floor(Math.random() * 4);
        ink = Math.random() < 0.8 ? (w + 1 + Math.floor(Math.random() * 3)) % 4 : w;
        word.textContent = C[w].n; word.style.color = C[ink].c;
      }
      next(); t0 = performance.now(); tick();
      function done() {
        lock = true; cancelAnimationFrame(raf); W.note('');
        const ms = Math.round(performance.now() - t0 + bad * PEN), r = F.best('stp', ms, true);
        if (r.isNew && r.prev != null) F.cheer(`색깔 ${F.sec(ms, 1)}초`, '🎨 색깔 신기록!');
        W.body.innerHTML = `<div class="fcard"><h3>${bad ? '헷갈렸죠?' : '하나도 안 틀렸어요!'}</h3>
          <p class="big">${F.sec(ms, 1)}<small style="font-size:20px">초</small></p>
          <p>틀린 것 ${bad}개 (하나에 +1초)</p>
          <p class="${r.isNew ? 'new' : 'dim'}">${r.isNew ? (r.prev != null ? '🎉 새 기록!' : '첫 기록!') : `내 최고 ${F.sec(r.best, 1)}초`}</p>
          <div class="row"><button class="fbtn" type="button" data-a>한 판 더</button><button class="fbtn ghost" type="button" data-m>처음으로</button></div></div>`; F.hold(1000);
        W.body.querySelector('[data-a]').onclick = play;
        W.body.querySelector('[data-m]').onclick = menu;
      }
    }
  };
})();
