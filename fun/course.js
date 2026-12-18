// 코스 외우기: 점프·버름·모글이 나오는 순서를 보고 똑같이 눌러요. 3개부터 시작해서 맞힐 때마다 하나씩 늘어요.
// 기록 = 맞힌 가장 긴 코스 (이 기기에만 남아요)
(function () {
  const F = window.Fun;
  if (F.course) return;
  const PARTS = [
    { n: '점프', e: '⛰️', f: 523 },
    { n: '버름', e: '↪️', f: 659 },
    { n: '모글', e: '〰️', f: 784 }
  ];
  F.course = function () {
    const W = F.open('코스 외우기'); F.egg('course');
    let tm = 0, dead = false;
    W.onClose(() => { dead = true; clearTimeout(tm); });
    const wait = ms => new Promise((ok, no) => { clearTimeout(tm); tm = setTimeout(() => dead ? no() : ok(), ms); });
    menu();
    function menu() {
      clearTimeout(tm); W.note('');
      const b = F.get('crs');
      W.body.innerHTML = `<div class="fcard"><h3>🧠 코스를 외워요</h3>
        <p>점프·버름·모글이 차례로 반짝여요.<br>끝나면 똑같은 순서로 눌러요. 맞힐 때마다 코스가 길어져요.</p>
        <p class="dim">${b != null ? `내 최고 ${b}개` : '아직 기록 없음'}</p>
        <div class="row"><button class="fbtn" type="button">시작</button></div></div>`;
      W.body.querySelector('button').onclick = play;
    }
    function play() {
      if (!F.turn(W)) return;
      W.body.innerHTML = `<div data-msg style="font:800 22px 'Noto Sans KR',sans-serif;min-height:1.5em;text-align:center;margin-top:8px"></div>
        <div data-pads style="display:flex;gap:10px;width:min(100%,460px)">${PARTS.map((p, i) => `<button type="button" data-p="${i}" disabled style="flex:1;aspect-ratio:3/4;border-radius:18px;border:3px solid #444;background:#1a1a1a;color:#fff;font:700 17px 'Noto Sans KR',sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;touch-action:manipulation;transition:transform .08s,background .08s"><span style="font-size:44px">${p.e}</span>${p.n}</button>`).join('')}</div>`;
      const msg = W.body.querySelector('[data-msg]'), pads = [...W.body.querySelectorAll('[data-p]')];
      const flash = (i, ms) => {
        const b = pads[i]; b.style.background = '#ff3d9a'; b.style.borderColor = '#ff3d9a'; b.style.transform = 'scale(1.06)'; F.beep(PARTS[i].f, Math.min(0.3, ms / 1000));
        setTimeout(() => { b.style.background = '#1a1a1a'; b.style.borderColor = '#444'; b.style.transform = ''; }, ms);
      };
      const seq = []; let best = 0, at = 0, input = false;
      for (let k = 0; k < 3; k++) seq.push(Math.floor(Math.random() * 3));
      pads.forEach((b, i) => b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!input) return;
        flash(i, 180);
        if (i !== seq[at]) { input = false; return over(); }
        at++;
        if (at === seq.length) { input = false; best = seq.length; msg.textContent = '좋아요! 👍'; seq.push(Math.floor(Math.random() * 3)); wait(700).then(show, () => {}); }
      }));
      show();
      async function show() {
        try {
          input = false; pads.forEach(b => { b.disabled = true; });
          W.note(`코스 ${seq.length}개`); msg.textContent = '잘 봐요 👀';
          await wait(700);
          const on = Math.max(260, 560 - seq.length * 25);
          for (const i of seq) { flash(i, on); await wait(on + 160); }
          msg.textContent = '이제 눌러요!'; at = 0; input = true; pads.forEach(b => { b.disabled = false; });
        } catch (e) {}
      }
      function over() {
        F.vib([40, 60, 40]); F.beep(180, 0.3);
        const r = F.best('crs', best, false);
        if (r.isNew && r.prev != null) F.cheer(`코스 ${best}개`, '🧠 코스 신기록!');
        wait(600).then(() => {
          W.note('');
          W.body.innerHTML = `<div class="fcard"><h3>${best >= 8 ? '기억력 대장!' : best >= 5 ? '잘했어요!' : '다시 해 봐요'}</h3>
            <p class="big">${best}<small style="font-size:20px">개</small></p>
            <p>${best ? `코스 ${best}개까지 외웠어요` : '첫 코스부터 다시 도전!'}</p>
            <p class="${r.isNew ? 'new' : 'dim'}">${r.isNew ? (r.prev != null ? '🎉 새 기록!' : '첫 기록!') : `내 최고 ${r.best}개`}</p>
            <div class="row"><button class="fbtn" type="button" data-a>한 판 더</button><button class="fbtn ghost" type="button" data-m>처음으로</button></div></div>`; F.hold(1000);
          W.body.querySelector('[data-a]').onclick = play;
          W.body.querySelector('[data-m]').onclick = menu;
        }, () => {});
      }
    }
  };
})();
