// 출발 신호 참기: 초록불에만 화면을 눌러요. 노란불·빨간불, 소리만 날 때는 참아요. 12번 나와요.
// 기록 = 초록불 평균 반응 시간 + 실수마다 0.1초 (낮을수록 좋아요, 이 기기에만 남아요)
(function () {
  const F = window.Fun;
  if (F.gonogo) return;
  const N = 12, GO = 7, PEN = 100;
  F.gonogo = function () {
    const W = F.open('출발 신호 참기'); F.egg('gonogo');
    let tm = 0, dead = false;
    W.onClose(() => { dead = true; clearTimeout(tm); });
    const later = (f, ms) => { clearTimeout(tm); tm = setTimeout(() => { if (!dead) f(); }, ms); };
    menu();
    function menu() {
      clearTimeout(tm); W.note('');
      const b = F.get('gng');
      W.body.innerHTML = `<div class="fcard"><h3>🚦 초록불에만 출발!</h3>
        <p>초록불이 켜지면 화면을 바로 눌러요.<br>노란불·빨간불이거나 소리만 날 때는 꾹 참아요.</p>
        <p class="dim">${N}번 나와요 · ${b != null ? `내 최고 ${F.sec(b)}초` : '아직 기록 없음'}</p>
        <div class="row"><button class="fbtn" type="button">시작</button></div></div>`;
      W.body.querySelector('button').onclick = play;
    }
    function play() {
      if (!F.turn(W)) return;
      const kinds = Array(GO).fill('go').concat(['yellow', 'red', 'sound', 'yellow', 'sound']).slice(0, N);
      for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
      W.body.innerHTML = `<div data-stage style="flex:1;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;touch-action:manipulation;cursor:pointer">
        <div data-light style="width:min(62vmin,300px);height:min(62vmin,300px);border-radius:50%;background:#262626;border:6px solid #333;transition:background .05s"></div>
        <div data-msg style="font:800 22px 'Noto Sans KR',sans-serif;min-height:1.5em;text-align:center">준비…</div></div>`;
      const stage = W.body.querySelector('[data-stage]'), light = W.body.querySelector('[data-light]'), msg = W.body.querySelector('[data-msg]');
      const COL = { go: '#2fd35a', yellow: '#ffd23f', red: '#ff3b3b' };
      let i = -1, phase = 'idle', shown = 0;
      const rts = []; let miss = 0;
      const say = (t, c) => { msg.textContent = t; msg.style.color = c || '#f4f4f4'; };
      stage.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (phase === 'wait') { miss++; F.beep(200, 0.2); F.vib(60); say('앗, 너무 빨라요!', '#ff4d6a'); return next(900); }
        if (phase !== 'show') return;
        const k = kinds[i];
        if (k === 'go') {
          const rt = performance.now() - shown;
          if (rt < 100) { miss++; say('앗, 너무 빨라요!', '#ff4d6a'); }
          else { rts.push(rt); F.beep(1320, 0.06); say(`${F.sec(rt)}초`, '#40ff8a'); }
        } else { miss++; F.beep(200, 0.2); F.vib(60); say('참아야 해요!', '#ff4d6a'); }
        next(800);
      });
      next(600);
      function next(ms) {
        phase = 'idle'; light.style.background = '#262626';
        later(() => {
          i++; W.note(`${Math.min(i + 1, N)} / ${N}`);
          if (i >= N) return done();
          phase = 'wait'; say('준비…');
          later(show, 900 + Math.random() * 1500);
        }, ms);
      }
      function show() {
        const k = kinds[i]; phase = 'show'; shown = performance.now(); say('');
        if (k === 'sound') F.beep(880, 0.15); else light.style.background = COL[k];
        if (k === 'go') { F.beep(880, 0.15); later(() => { miss++; say('놓쳤어요', '#ffd23f'); next(700); }, 1500); }
        else later(() => { say('잘 참았어요 👍', '#40ff8a'); next(600); }, 1000);
      }
      function done() {
        phase = 'idle'; W.note('');
        const avg = rts.length ? rts.reduce((a, b) => a + b) / rts.length : 1500;
        const rec = Math.round(avg + miss * PEN), b = F.best('gng', rec, true);
        if (b.isNew && b.prev != null) F.cheer(`출발 신호 ${F.sec(rec)}초`, '🚦 출발 신기록!');
        W.body.innerHTML = `<div class="fcard"><h3>${miss ? '조금만 더 참아 봐요' : '실수 없이 완벽해요!'}</h3>
          <p class="big">${F.sec(rec)}<small style="font-size:20px">초</small></p>
          <p>반응 평균 ${F.sec(avg)}초 · 실수 ${miss}번 (한 번에 +0.1초)</p>
          <p class="${b.isNew ? 'new' : 'dim'}">${b.isNew ? (b.prev != null ? '🎉 새 기록!' : '첫 기록!') : `내 최고 ${F.sec(b.best)}초`}</p>
          <div class="row"><button class="fbtn" type="button" data-a>한 판 더</button><button class="fbtn ghost" type="button" data-m>처음으로</button></div></div>`; F.hold(1000);
        W.body.querySelector('[data-a]').onclick = play;
        W.body.querySelector('[data-m]').onclick = menu;
      }
    }
  };
})();
