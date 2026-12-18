// 숨은 게임: 대세 퍼즐. 대세 화면 그림을 조각내서 섞고 돌려 놔요.
// 끌어서 놓으면 두 조각이 자리를 바꾸고, 톡 누르면 90도 돌아가요.
// 3×3부터 시작해서 맞추면 다음 크기가 열려요. 3×3·4×4는 조각이 안 돌아가고, 5×5부터 돌아가요.
// 제자리에 들어간 조각은 딱 붙어서 안 움직여요. 오늘의 퍼즐은 그날 모두 똑같은 문제(4×4)예요.
(function () {
  const F = window.Fun, PK = '#ff3d9a', YL = '#ffd23f', CY = '#40d9ff', GR = '#40ff8a';
  const HAN = '"Black Han Sans","Noto Sans KR",sans-serif', NUM = '"Barlow Condensed","Noto Sans KR",sans-serif', TXT = '"Noto Sans KR",sans-serif';

  // ---------- 그림 (실제 화면 사진 대신 가볍게 그려요. 600×600) ----------
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function t(g, s, x, y, font, color, align) { g.font = font; g.fillStyle = color; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }
  function bike(g, x, y, k, c) {
    g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = c || PK; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.arc(-34, 14, 20, 0, 7); g.moveTo(54, 14); g.arc(34, 14, 20, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(-34, 14); g.lineTo(-6, 14); g.lineTo(20, -16); g.lineTo(-14, -16); g.lineTo(-6, 14); g.moveTo(20, -16); g.lineTo(34, 14); g.moveTo(-14, -16); g.lineTo(-18, -26); g.moveTo(-26, -26); g.lineTo(-10, -26); g.moveTo(20, -16); g.lineTo(18, -32); g.lineTo(30, -34); g.stroke();
    g.restore();
  }
  function frame(g, hue, title, rnd) {
    const bg = g.createLinearGradient(0, 0, 600, 600);
    bg.addColorStop(0, `hsl(${hue},55%,16%)`); bg.addColorStop(0.55, '#0a0a0a'); bg.addColorStop(1, `hsl(${(hue + 60) % 360},45%,12%)`);
    g.fillStyle = bg; g.fillRect(0, 0, 600, 600);
    for (let i = 0; i < 70; i++) { g.fillStyle = `hsla(${(hue + rnd() * 120) | 0},80%,60%,${0.08 + rnd() * 0.18})`; g.beginPath(); g.arc(rnd() * 600, rnd() * 600, 2 + rnd() * 9, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
    for (let i = -600; i < 600; i += 28) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 600, 600); g.stroke(); }
    rr(g, 24, 22, 70, 70, 18); g.fillStyle = PK; g.fill(); bike(g, 59, 59, 0.55, '#000');
    t(g, title, 112, 58, `400 50px ${HAN}`, PK, 'left');
  }
  const PICS = [
    { name: '첫 화면', hue: 330, draw(g) {
      t(g, '대전BMX유소년팀 훈련 연구소', 300, 128, `700 24px ${TXT}`, '#bbb');
      const L = ['페달', '스타트힐', '게이트', '랩타임', '자세', '웨이트'], C = [YL, GR, CY, '#ff8a3d', '#b884ff', '#ff5c5c'];
      L.forEach((s, i) => { const x = 40 + (i % 3) * 180, y = 168 + ((i / 3) | 0) * 160; rr(g, x, y, 160, 140, 18); g.fillStyle = '#1c1c1c'; g.fill(); rr(g, x + 48, y + 16, 64, 64, 16); g.fillStyle = C[i]; g.fill(); t(g, s, x + 80, y + 108, `400 28px ${HAN}`, '#f4f4f4'); });
      rr(g, 40, 500, 520, 76, 20); g.fillStyle = '#3a0f24'; g.fill(); g.strokeStyle = PK; g.lineWidth = 4; g.stroke(); t(g, '훈련 기록 ›', 300, 538, `400 34px ${HAN}`, PK);
    } },
    { name: '대세 페달', hue: 45, draw(g) {
      t(g, '487', 260, 250, `800 210px ${NUM}`, YL); t(g, 'W', 470, 300, `800 70px ${NUM}`, '#f4f4f4');
      const cx = 300, cy = 520, R = 150, cols = [GR, '#c6ff3d', YL, '#ff8a3d', PK];
      cols.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 34; g.beginPath(); g.arc(cx, cy, R, Math.PI + i * Math.PI / 5 + 0.03, Math.PI + (i + 1) * Math.PI / 5 - 0.03); g.stroke(); });
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(-0.75) * 120, cy + Math.sin(-0.75) * 120); g.stroke();
      t(g, '케이던스 112', 300, 410, `700 30px ${TXT}`, CY);
      for (let i = 0; i < 10; i++) { const h = 30 + ((i * 37) % 70); g.fillStyle = i % 2 ? PK : '#7a2550'; g.fillRect(20 + i * 12, 560 - h, 9, h); g.fillRect(460 + i * 12, 560 - h * 0.8, 9, h * 0.8); }
    } },
    { name: '대세 스타트힐', hue: 120, draw(g) {
      const hill = g.createLinearGradient(0, 160, 0, 600); hill.addColorStop(0, '#4dbb5a'); hill.addColorStop(1, '#1d4d22');
      g.fillStyle = hill; g.beginPath(); g.moveTo(0, 190); g.lineTo(150, 190); g.quadraticCurveTo(260, 200, 420, 470); g.lineTo(600, 500); g.lineTo(600, 600); g.lineTo(0, 600); g.closePath(); g.fill();
      g.fillStyle = '#ccc'; g.fillRect(118, 118, 18, 74); g.fillStyle = '#888'; g.fillRect(60, 180, 80, 12);
      bike(g, 300, 300, 0.9, '#fff');
      g.setLineDash([14, 12]); g.strokeStyle = CY; g.lineWidth = 5; g.beginPath(); g.moveTo(470, 140); g.lineTo(470, 590); g.stroke(); g.setLineDash([]);
      t(g, '📷', 520, 150, '44px sans-serif', '#fff');
      rr(g, 300, 120, 150, 70, 16); g.fillStyle = 'rgba(0,0,0,.6)'; g.fill(); t(g, '2.143', 375, 157, `800 58px ${NUM}`, YL);
    } },
    { name: '대세 게이트', hue: 200, draw(g) {
      g.save(); g.translate(300, 470); g.rotate(-0.25); rr(g, -230, -20, 460, 40, 10); g.fillStyle = '#777'; g.fill(); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ddd' : PK; g.fillRect(-220 + i * 56, -14, 40, 28); } g.restore();
      rr(g, 90, 130, 420, 130, 65); g.fillStyle = '#111'; g.fill(); g.strokeStyle = '#444'; g.lineWidth = 4; g.stroke();
      ['#ff3b3b', YL, YL, GR].forEach((c, i) => { g.shadowColor = c; g.shadowBlur = i === 3 ? 40 : 10; g.fillStyle = c; g.beginPath(); g.arc(160 + i * 94, 195, 38, 0, 7); g.fill(); }); g.shadowBlur = 0;
      t(g, '반응 0.182초', 300, 320, `800 64px ${NUM}`, '#f4f4f4');
      g.strokeStyle = CY; g.lineWidth = 4; g.beginPath(); for (let x = 30; x < 570; x += 3) { const a = (x > 380 ? 40 : 14) * Math.sin(x * 0.4) * (x % 120 < 60 ? 1 : 0.2); x === 30 ? g.moveTo(x, 560 + a) : g.lineTo(x, 560 + a); } g.stroke();
    } },
    { name: '대세 랩타임', hue: 25, draw(g) {
      g.lineCap = 'round'; g.strokeStyle = '#8a5a2b'; g.lineWidth = 56; g.beginPath(); g.ellipse(210, 360, 150, 210, 0.15, 0, 7); g.stroke();
      g.strokeStyle = '#c48a4a'; g.lineWidth = 4; g.setLineDash([16, 12]); g.beginPath(); g.ellipse(210, 360, 150, 210, 0.15, 0, 7); g.stroke(); g.setLineDash([]);
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(330 + i * 10, 300, 10, 26); }
      [['1', '32.41'], ['2', '31.87'], ['3', '32.05'], ['4', '31.52']].forEach(([n, v], i) => { const y = 170 + i * 92; rr(g, 390, y, 190, 74, 16); g.fillStyle = i === 3 ? '#3a2a00' : '#1c1c1c'; g.fill(); t(g, n, 420, y + 37, `800 36px ${NUM}`, '#888'); t(g, v, 520, y + 37, `800 46px ${NUM}`, i === 3 ? YL : '#f4f4f4'); });
      t(g, '★ 최고', 485, 555, `700 28px ${TXT}`, YL);
    } },
    { name: '대세 자세', hue: 270, draw(g) {
      g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(110, 300); g.lineTo(170, 210); g.lineTo(250, 190); g.moveTo(170, 210); g.lineTo(150, 330); g.lineTo(190, 410); g.lineTo(160, 480); g.moveTo(150, 330); g.lineTo(220, 380); g.lineTo(200, 460); g.stroke();
      g.beginPath(); g.arc(98, 280, 26, 0, 7); g.stroke();
      [[170, 210], [250, 190], [150, 330], [190, 410], [220, 380], [160, 480], [200, 460]].forEach(([x, y]) => { g.fillStyle = PK; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); });
      const cx = 430, cy = 360; g.strokeStyle = '#444'; g.lineWidth = 2; [50, 100, 140].forEach(r => { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); });
      g.beginPath(); for (let i = 0; i <= 36; i++) { const a = i / 36 * 6.283, r = 60 + 70 * Math.max(0, Math.sin(a - 0.6)) + 12 * Math.sin(a * 3); i ? g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)) : g.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      g.closePath(); g.fillStyle = 'rgba(255,61,154,.45)'; g.fill(); g.strokeStyle = PK; g.lineWidth = 4; g.stroke();
      t(g, '360°', cx, 545, `800 50px ${NUM}`, YL);
    } },
    { name: '대세 웨이트', hue: 0, draw(g) {
      g.fillStyle = '#bbb'; g.fillRect(150, 170, 300, 22); [[110, 54, 90], [150, 34, 120], [430, 34, 120], [456, 54, 90]].forEach(([x, w, h]) => { rr(g, x, 181 - h / 2, w, h, 10); g.fillStyle = PK; g.fill(); });
      [['멀리뛰기', 0.82, YL], ['푸시업', 0.6, GR], ['플랭크', 0.95, CY], ['버피', 0.45, '#ff8a3d'], ['스쿼트', 0.7, '#b884ff']].forEach(([s, v, c], i) => {
        const y = 285 + i * 62; t(g, s, 40, y, `700 28px ${TXT}`, '#f4f4f4', 'left'); rr(g, 200, y - 18, 360, 36, 18); g.fillStyle = '#222'; g.fill(); rr(g, 200, y - 18, 360 * v, 36, 18); g.fillStyle = c; g.fill();
      });
    } },
    { name: '대세 보드', hue: 300, draw(g) {
      [['BMX', '9.82'], ['DSE', '9.95'], ['GO!', '10.11'], ['WIN', '10.40']].forEach(([n, v], i) => {
        const y = 140 + i * 82; rr(g, 30, y, 330, 68, 16); g.fillStyle = '#1c1c1c'; g.fill();
        g.fillStyle = ['#ffd23f', '#d6d6d6', '#d08a4a', '#555'][i]; g.beginPath(); g.arc(68, y + 34, 22, 0, 7); g.fill(); t(g, String(i + 1), 68, y + 35, `800 28px ${NUM}`, '#000');
        t(g, n, 110, y + 35, `800 40px ${NUM}`, CY, 'left'); t(g, v, 345, y + 35, `800 40px ${NUM}`, '#f4f4f4', 'right');
      });
      g.strokeStyle = PK; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); [[390, 300], [430, 260], [470, 280], [510, 200], [560, 150]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
      [[390, 300], [430, 260], [470, 280], [510, 200], [560, 150]].forEach(([x, y]) => { g.fillStyle = YL; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); });
      t(g, '🏆', 470, 420, '120px sans-serif', '#fff');
    } },
    { name: '대세 리포트', hue: 160, draw(g) {
      const d = ['일', '월', '화', '수', '목', '금', '토'];
      d.forEach((s, i) => t(g, s, 60 + i * 72, 140, `700 24px ${TXT}`, i === 0 ? '#ff6b6b' : '#aaa'));
      for (let i = 0; i < 28; i++) { const x = 30 + (i % 7) * 72, y = 166 + ((i / 7) | 0) * 62; rr(g, x, y, 60, 52, 10); g.fillStyle = '#1c1c1c'; g.fill(); t(g, String(i + 1), x + 16, y + 16, `700 16px ${TXT}`, '#777'); if ((i * 7) % 5 < 2 || i % 7 === 3) { g.fillStyle = [PK, GR, YL][i % 3]; g.beginPath(); g.arc(x + 38, y + 32, 11, 0, 7); g.fill(); } }
      [0.4, 0.7, 0.55, 0.9, 0.65, 1].forEach((v, i) => { g.fillStyle = i === 5 ? PK : '#7a2550'; g.fillRect(60 + i * 86, 590 - v * 70, 56, v * 70); });
    } },
    { name: '대세 랜덤게이트', hue: 190, draw(g) {
      g.fillStyle = '#ddd'; g.beginPath(); g.moveTo(90, 250); g.lineTo(150, 250); g.lineTo(240, 170); g.lineTo(240, 430); g.lineTo(150, 350); g.lineTo(90, 350); g.closePath(); g.fill();
      [1, 2, 3].forEach(i => { g.strokeStyle = [CY, GR, YL][i - 1]; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.arc(240, 300, 60 + i * 55, -0.7, 0.7); g.stroke(); });
      t(g, '삐 삐 삐 삐—', 300, 520, `400 64px ${HAN}`, PK);
      t(g, '?', 520, 160, `800 90px ${NUM}`, YL);
    } },
    { name: '단체 화면', hue: 220, draw(g) {
      ['BMX', 'DSE', 'GO!', 'WIN', 'TOP', 'ACE'].forEach((n, i) => {
        const x = 30 + (i % 3) * 186, y = 130 + ((i / 3) | 0) * 232, v = [92, 64, 110, 78, 101, 55][i];
        rr(g, x, y, 168, 212, 20); g.fillStyle = '#161616'; g.fill(); g.strokeStyle = ['#ff3b3b', GR, YL, CY, PK, '#b884ff'][i]; g.lineWidth = 5; g.stroke();
        t(g, n, x + 84, y + 34, `800 34px ${NUM}`, CY); t(g, String(200 + i * 57), x + 84, y + 100, `800 70px ${NUM}`, '#f4f4f4');
        g.strokeStyle = '#333'; g.lineWidth = 12; g.beginPath(); g.arc(x + 84, y + 168, 26, 0, 7); g.stroke();
        g.strokeStyle = v >= 100 ? GR : PK; g.beginPath(); g.arc(x + 84, y + 168, 26, -1.57, -1.57 + 6.283 * Math.min(1, v / 100)); g.stroke();
      });
    } },
    { name: '트랙 날씨', hue: 210, draw(g) {
      ['월', '화', '수', '목', '금', '토', '일'].forEach((s, i) => {
        const x = 18 + i * 82, y = 150; rr(g, x, y, 74, 300, 18); g.fillStyle = i === 2 ? '#3a0f24' : '#141414'; g.fill(); if (i === 2) { g.strokeStyle = PK; g.lineWidth = 4; g.stroke(); }
        t(g, s, x + 37, y + 34, `700 28px ${TXT}`, i === 2 ? PK : '#f4f4f4'); t(g, ['☀️', '⛅', '🌧️', '☁️', '☀️', '❄️', '🌤️'][i], x + 37, y + 110, '46px sans-serif', '#fff');
        t(g, `${[3, 5, 1, 2, 6, -2, 4][i]}°`, x + 37, y + 200, `800 40px ${NUM}`, '#bbb');
      });
      t(g, '바람 셈', 300, 520, `700 34px ${TXT}`, YL);
    } },
    { name: '사용법', hue: 340, draw(g) {
      rr(g, 180, 120, 240, 440, 36); g.fillStyle = '#111'; g.fill(); g.strokeStyle = '#555'; g.lineWidth = 8; g.stroke();
      rr(g, 200, 160, 200, 360, 14); g.fillStyle = '#2a0b19'; g.fill();
      g.fillStyle = PK; g.beginPath(); g.arc(300, 300, 56, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.moveTo(282, 270); g.lineTo(282, 330); g.lineTo(334, 300); g.closePath(); g.fill();
      [0, 1, 2].forEach(i => { rr(g, 220, 390 + i * 40, 160, 26, 8); g.fillStyle = ['#ff3d9a', '#555', '#555'][i]; g.fill(); });
      t(g, '👆', 470, 420, '110px sans-serif', '#fff');
    } }
  ];

  // ---------- 조각 모양 ----------
  const CUTS = ['퍼즐', '물결', '톱니', '섞어', '네모'];
  function edge(kind, rnd) {
    const e = rnd() < 0.5 ? 1 : -1, k = 0.9 + rnd() * 0.25, u0 = (rnd() - 0.5) * 0.1;
    let p;
    if (kind === '퍼즐') {
      const cx = 0.5 + u0, r = 0.11 * k, cy = 0.15 * k; p = [[0, 0], [cx - 0.14, 0], [cx - 0.08, 0.02 * k]];
      for (let a = 230; a >= -50; a -= 20) p.push([cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)]);
      p.push([cx + 0.08, 0.02 * k], [cx + 0.14, 0], [1, 0]);
    } else if (kind === '물결') { p = []; const n = rnd() < 0.5 ? 1 : 2; for (let i = 0; i <= 20; i++) p.push([i / 20, 0.08 * k * Math.sin(i / 20 * Math.PI * n)]); }
    else if (kind === '톱니') { const n = 2 + (rnd() * 2 | 0); p = [[0, 0]]; for (let i = 0; i < n; i++) p.push([(i + 0.5) / n, 0.1 * k], [(i + 1) / n, 0]); }
    else p = [[0, 0], [1, 0]];
    return p.map(([u, w]) => [u, w * e]);
  }
  function cutMap(n, cut, rnd) {
    const kinds = ['퍼즐', '물결', '톱니'], kind = () => cut === '섞어' ? F.pick(kinds, rnd) : cut;
    const H = [], V = [];
    for (let r = 0; r <= n; r++) { H[r] = []; for (let c = 0; c < n; c++) H[r][c] = r === 0 || r === n ? [[0, 0], [1, 0]] : edge(kind(), rnd); }
    for (let r = 0; r < n; r++) { V[r] = []; for (let c = 0; c <= n; c++) V[r][c] = c === 0 || c === n ? [[0, 0], [1, 0]] : edge(kind(), rnd); }
    return { H, V };
  }
  function piecePath(g, r, c, s, M) {
    g.beginPath(); g.moveTo(0, 0);
    M.H[r][c].forEach(([u, w]) => g.lineTo(u * s, w * s));
    M.V[r][c + 1].forEach(([u, w]) => g.lineTo(s + w * s, u * s));
    M.H[r + 1][c].slice().reverse().forEach(([u, w]) => g.lineTo(u * s, s + w * s));
    M.V[r][c].slice().reverse().forEach(([u, w]) => g.lineTo(w * s, u * s));
    g.closePath();
  }

  // ---------- 게임 ----------
  // 그림 주머니: 13장을 섞어 한 장씩 꺼내요. 다 보기 전에는 같은 그림이 다시 안 나오고, 새로 섞을 때도 방금 그림은 맨 처음에 안 나와요
  const KB = 'daese_puzzle_bag';
  function nextPic() {
    let st = null; try { st = JSON.parse(localStorage.getItem(KB) || 'null'); } catch (e) {}
    let bag = st && Array.isArray(st.bag) ? st.bag.filter(i => i >= 0 && i < PICS.length) : [];
    const last = st ? st.last : -1;
    if (!bag.length) {
      bag = PICS.map((_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    const k = bag.pop();
    try { localStorage.setItem(KB, JSON.stringify({ bag, last: k })); } catch (e) {}
    return k;
  }
  F.puzzle = function () {
    const W = F.open('대세 퍼즐'); F.egg('puzzle');
    let stop = () => {};
    W.onClose(() => stop());
    const unlocked = n => n === 3 || F.get('pz' + (n - 1)) != null;
    function menu() {
      stop(); W.note('');
      const best = k => { const v = F.get(k); return v != null ? `내 최고 ${F.sec(v, 1)}초` : '아직 기록 없음'; };
      const today = F.today();
      W.body.innerHTML = `<div class="fcard"><h3>🧩 대세 퍼즐</h3><p>대세 화면 그림이 조각나서 섞여 있어요.<br><b>끌어서</b> 자리를 바꿔요. 제자리에 들어가면 딱 붙어요.<br>5×5부터는 조각이 돌아가 있어서 <b>톡</b> 누르면 돌려요.</p></div>
        <button class="fbtn" data-d>📅 오늘의 퍼즐 (4×4)</button><p class="dim">오늘은 모두 똑같은 그림 · 아래 크기를 누르면 매번 다른 그림 · ${best('pzd' + today)}</p>
        <div class="row">${[3, 4, 5, 6].map(n => `<button class="fbtn ghost" data-n="${n}" ${unlocked(n) ? '' : 'disabled'}>${unlocked(n) ? '' : '🔒 '}${n}×${n}</button>`).join('')}</div>
        <p class="dim">${[3, 4, 5, 6].map(n => `${n}×${n}: ${unlocked(n) ? best('pz' + n) : `${n - 1}×${n - 1} 완성하면 열려요`}`).join('<br>')}</p>`;
      W.body.querySelector('[data-d]').onclick = () => play(4, today);
      W.body.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => play(+b.dataset.n); });
    }
    let wait = false;   // 글꼴 기다리는 동안 두 번 눌러도 한 판만
    async function play(n, day) {
      if (wait || !F.turn(W)) return;
      stop();
      const rnd = F.rng(day ? F.seed('daese-puzzle-' + day) : (Math.random() * 4294967296) >>> 0);
      const pic = day ? PICS[Math.floor(rnd() * PICS.length)] : PICS[nextPic()], cut = CUTS[Math.floor(rnd() * (CUTS.length - 0.6))];
      const M = cutMap(n, cut, rnd);
      wait = true;
      try { await Promise.race([Promise.all([`400 50px ${HAN}`, `800 50px ${NUM}`].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
      wait = false;
      if (!W.box.isConnected) return;   // 기다리는 동안 닫았으면 그만
      W.body.innerHTML = `<canvas style="touch-action:none;max-width:100%;border-radius:12px"></canvas>
        <div class="row"><button class="fbtn ghost" data-peek>👀 꾹 눌러 미리 보기 (+5초)</button><button class="fbtn ghost" data-back>처음으로</button></div>`;
      const cv = W.body.querySelector('canvas'), g = cv.getContext('2d');
      const dpr = Math.min(2, devicePixelRatio || 1), MG = 0.22;
      const B = Math.floor(Math.min(W.body.clientWidth - 28, W.body.clientHeight - 110, 640));
      const s = B / (n + 2 * MG), m = s * MG;
      cv.width = cv.height = Math.round(B * dpr); cv.style.width = cv.style.height = B + 'px';
      // 그림
      const P = document.createElement('canvas'); P.width = P.height = Math.round(n * s * dpr);
      const pg = P.getContext('2d'); pg.scale(P.width / 600, P.width / 600);
      const prnd = F.rng(F.seed(pic.name + (day || rnd())));
      frame(pg, pic.hue, pic.name, prnd); pic.draw(pg);
      // 조각
      const pieces = [];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const pc = document.createElement('canvas'); pc.width = pc.height = Math.ceil((s + 2 * m) * dpr);
        const q = pc.getContext('2d'); q.scale(dpr, dpr); q.translate(m, m);
        piecePath(q, r, c, s, M); q.save(); q.clip(); q.drawImage(P, -c * s, -r * s, n * s, n * s); q.restore();
        q.strokeStyle = 'rgba(255,255,255,.55)'; q.lineWidth = 1.2; piecePath(q, r, c, s, M); q.stroke();
        pieces.push(pc);
      }
      // 섞기: 제자리·바른 방향인 조각이 하나도 없게
      const N = n * n, slot = [...Array(N).keys()];
      const spin = n >= 5;   // 3×3·4×4는 안 돌아가요
      for (let t = 0; t < 50; t++) {
        for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [slot[i], slot[j]] = [slot[j], slot[i]]; }
        if (spin || slot.every((p, k) => p !== k)) break;
      }
      const rot = slot.map((p, k) => { if (!spin) return 0; let v = Math.floor(rnd() * 4); if (p === k && v === 0) v = 1 + Math.floor(rnd() * 3); return v; });
      const fixed = k => slot[k] === k && rot[k] === 0;   // 제자리에 바르게 들어간 조각은 딱 붙어요
      const anim = {};
      let drag = null, moves = 0, peeks = 0, peeking = false, done = false, t0 = performance.now(), raf = 0, timer = 0;
      const cell = k => [m + (k % n) * s, m + Math.floor(k / n) * s];
      function draw() {
        raf = 0; const now = performance.now(); let busy = false;
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, B, B);
        g.fillStyle = '#111'; g.fillRect(m, m, n * s, n * s); g.strokeStyle = '#262626'; g.lineWidth = 1;
        for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(m + i * s, m); g.lineTo(m + i * s, m + n * s); g.moveTo(m, m + i * s); g.lineTo(m + n * s, m + i * s); g.stroke(); }
        if (peeking || done) { g.drawImage(P, m, m, n * s, n * s); if (!done) { schedule(); return; } }
        const one = (k, x, y, lift) => {
          let a = rot[k] * 90; const an = anim[k];
          if (an) { const f = Math.min(1, (now - an) / 140); a -= 90 * (1 - f); if (f < 1) busy = true; else delete anim[k]; }
          g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(a * Math.PI / 180);
          if (lift) { g.shadowColor = PK; g.shadowBlur = 18; g.scale(1.08, 1.08); }
          g.drawImage(pieces[slot[k]], -s / 2 - m, -s / 2 - m, s + 2 * m, s + 2 * m); g.restore();
        };
        if (!done) for (let k = 0; k < N; k++) if (!drag || drag.k !== k || !drag.moved) { const [x, y] = cell(k); one(k, x, y); }
        if (!done && !peeking) { g.strokeStyle = 'rgba(255,61,154,.75)'; g.lineWidth = 2; for (let k = 0; k < N; k++) if (fixed(k) && !anim[k]) { const [x, y] = cell(k); g.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3); } }
        if (drag && drag.moved) { if (drag.over != null && drag.over !== drag.k) { const [x, y] = cell(drag.over); g.strokeStyle = fixed(drag.over) ? '#555' : PK; g.lineWidth = 3; g.strokeRect(x + 2, y + 2, s - 4, s - 4); } one(drag.k, drag.x - s / 2, drag.y - s / 2, true); }
        if (busy) schedule();
      }
      const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
      const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
      const slotAt = (x, y) => { const c = Math.floor((x - m) / s), r = Math.floor((y - m) / s); return c >= 0 && c < n && r >= 0 && r < n ? r * n + c : null; };
      cv.addEventListener('pointerdown', e => {
        if (done || peeking) return; const [x, y] = at(e), k = slotAt(x, y); if (k == null || fixed(k)) return;
        cv.setPointerCapture(e.pointerId); drag = { k, x, y, x0: x, y0: y, moved: false, over: k };
      });
      cv.addEventListener('pointermove', e => {
        if (!drag) return; const [x, y] = at(e); drag.x = x; drag.y = y;
        if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) > Math.min(10, s * 0.2)) drag.moved = true;
        drag.over = slotAt(x, y); if (drag.moved) schedule();
      });
      const up = e => {
        if (!drag) return; const d = drag; drag = null;
        if (e.type === 'pointercancel') { schedule(); return; }
        if (!d.moved) { if (!spin) { schedule(); return; } rot[d.k] = (rot[d.k] + 1) % 4; anim[d.k] = performance.now(); moves++; F.vib(8); }
        else if (d.over != null && d.over !== d.k && !fixed(d.over)) { const o = d.over; [slot[d.k], slot[o]] = [slot[o], slot[d.k]]; [rot[d.k], rot[o]] = [rot[o], rot[d.k]]; moves++; F.vib(fixed(o) || fixed(d.k) ? [12, 40, 25] : 12); }
        schedule(); check();
      };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      const pk = W.body.querySelector('[data-peek]');
      pk.addEventListener('pointerdown', () => { if (done) return; peeking = true; peeks++; schedule(); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => pk.addEventListener(k, () => { if (peeking) { peeking = false; schedule(); } }));
      pk.addEventListener('contextmenu', e => e.preventDefault());
      W.body.querySelector('[data-back]').onclick = menu;
      const tick = () => W.note(`${F.sec(performance.now() - t0 + peeks * 5000, 1)}초 · ${moves}번`);
      timer = setInterval(tick, 100); tick();
      stop = () => { clearInterval(timer); cancelAnimationFrame(raf); raf = 0; };
      schedule();
      function check() {
        for (let k = 0; k < N; k++) if (slot[k] !== k || rot[k] !== 0) return;
        done = true; clearInterval(timer);
        const ms = performance.now() - t0 + peeks * 5000, key = day ? 'pzd' + day : 'pz' + n, b = F.best(key, Math.round(ms), true);
        setTimeout(() => { draw(); finish(ms, b); }, 160);
      }
      function finish(ms, b) {
        W.note('');
        const box = document.createElement('div'); box.className = 'fcard';
        box.innerHTML = `<h3>완성! 🎉</h3><p>${pic.name} 그림이었어요 · ${cut === '섞어' ? '여러 모양' : cut} 조각</p><div class="big">${F.sec(ms, 1)}초</div>
          <p>${moves}번 움직임${peeks ? ` · 미리 보기 ${peeks}번 (+${peeks * 5}초)` : ''}</p>
          <p class="${b.isNew ? 'new' : 'dim'}">${b.isNew ? (b.prev != null ? `최고 기록! 전에는 ${F.sec(b.prev, 1)}초` : '첫 기록!') : `내 최고 ${F.sec(b.best, 1)}초`}</p>
          <div class="row"><button class="fbtn" data-a>${day ? '다른 그림' : '한 판 더'}</button>${!day && n < 6 ? `<button class="fbtn ghost" data-nx>${n + 1}×${n + 1} 도전</button>` : ''}<button class="fbtn ghost" data-h>처음으로</button></div>`;
        W.body.querySelector('.row').replaceWith(box); F.hold(1000);
        box.querySelector('[data-a]').onclick = () => play(day ? 4 : n);
        const nx = box.querySelector('[data-nx]'); if (nx) nx.onclick = () => play(n + 1);
        box.querySelector('[data-h]').onclick = menu;
        if (b.isNew && b.prev != null) F.cheer(`퍼즐 ${n}×${n} ${F.sec(ms, 1)}초`, '🧩 퍼즐 신기록!');
        if (n === 6) F.egg('puzzle6');
      }
    }
    menu();
  };
  F.puzzle.PICS = PICS; F.puzzle.frame = frame;
})();
