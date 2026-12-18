// 대세 페달 신나는 화면
// 라이더 그림(index.html의 drawRider) 뒤와 앞에 가볍게 덧그려요. 그림자·이미지 없이 선과 도형만 써서 폰에서도 가벼워요.
//  - 뒤: 멀리 언덕과 트랙 깃발이 속도만큼 흘러가요
//  - 앞: 케이던스 단계 게이지(보통·빠르게·전력 질주·불꽃까지 몇 rpm 남았는지), 빠르면 바람줄·타이어 불티,
//        단계가 오르면 테두리가 번쩍, 내 최고 케이던스를 넘으면 "신기록!", 기록 중 350m마다 "트랙 N바퀴!"
// 내 최고 케이던스는 이 폰에 아이 이니셜별로 남아요 (체험 모드는 저장 안 함).
// 아이 화면(그림을 누르면 커지는 화면, big): 축하 글자·꽃가루·테두리가 더 크고, 단계 이름이 크게 뜨고,
//   바퀴 뒤 길에 불길이 이어지고(빨리 밟을수록 길게), 내 최고를 넘으면 불길·테두리·게이지가 금색으로 바뀌어요.
window.PedalFun = (() => {
  const ACC = '#ff3d9a', CAD = '#40d9ff', FIRE = '#ff520d', GOLD = '#ffd933';
  const STEPS = [[60, '보통'], [95, '빠르게 단계'], [130, '전력 질주'], [200, '불꽃']]; // 위쪽 단계 이름(보통·빠르게!·전력 질주!·불꽃 질주!)과 같은 기준
  const TOP = 230;     // 게이지 끝 rpm
  const LAP = 350;     // BMX 트랙 한 바퀴 (m, 어림값)
  const MAX_PARTS = 160;
  const F = { big: false, ox: 0, gold: false, key: null, best: 0, savedBest: 0, onRec: false, lvl: 0, flash: 0, lastUp: -9, banner: null, parts: [], lap: -1, time: 0, wind: 0, spark: 0 };
  const geo = (w, h) => ({ s: Math.min(w / 380, h / 290), gy: h * 0.86 }); // drawRider와 같은 비율
  const lvlOf = r => STEPS.filter(([t]) => r >= t).length;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const load = k => { try { return +JSON.parse(localStorage.getItem('bmxpc_best_' + k)) || 0; } catch (e) { return 0; } };
  const save = (k, v) => { try { localStorage.setItem('bmxpc_best_' + k, JSON.stringify(v)); } catch (e) {} };
  const add = p => { if (F.parts.length < MAX_PARTS) F.parts.push(p); };

  function show(text, col, w, h) {
    F.banner = { text, col, t: 0 };
    const k = F.big ? 1.8 : 1;   // 아이 화면(큰 그림)에서는 꽃가루도 더 많이, 더 멀리
    for (let i = 0; i < (F.big ? 70 : 34); i++) add({ k: 'c', x: w / 2, y: h * 0.3, vx: rnd(-320, 320) * k, vy: rnd(-330, -60) * k, life: rnd(1.1, 1.7), age: 0, rot: rnd(0, 6), vr: rnd(-12, 12), col: [ACC, CAD, '#fff', GOLD][i % 4] });
  }

  // 멀리 보이는 언덕과 트랙 깃발 (라이더보다 먼저 그려요)
  function back(ctx, w, h, wheelAng, time, o) {
    F.ox = (o && o.ox) || 0;
    const { s, gy } = geo(w, h), travel = -wheelAng * 50 * s;
    const far = travel * 0.08;
    ctx.beginPath(); ctx.moveTo(0, gy);
    for (let x = 0; x <= w + 12; x += 12) {
      const u = (x + far) / s;
      ctx.lineTo(x, gy - s * (44 + 24 * Math.sin(u * 0.012) + 10 * Math.sin(u * 0.031 + 1)));
    }
    ctx.lineTo(w, gy); ctx.closePath(); ctx.fillStyle = '#151515'; ctx.fill();
    const gap = 170 * s, mid = travel * 0.35, top = gy - 128 * s;
    let x = -(((mid % gap) + gap) % gap);
    ctx.lineWidth = Math.max(1.5, 2.5 * s); ctx.lineCap = 'round';
    for (; x < w + gap; x += gap) {
      const i = Math.round((x + mid) / gap), wave = Math.sin(time * 9 + i * 1.3) * 5 * s;
      ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, top); ctx.strokeStyle = '#2c2c2c'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + 34 * s, top + 9 * s + wave); ctx.lineTo(x, top + 20 * s); ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(255,61,154,.38)' : 'rgba(64,217,255,.3)'; ctx.fill();
    }
    if (o && o.big && o.live) road(ctx, w, h, travel, time, o.rpm);
  }

  // 아이 화면: 뒷바퀴 뒤 길에 불길이 이어져요. 빨리 밟을수록 길고 높아지고, 내 최고를 넘으면(신기록 중) 금색이 돼요
  function road(ctx, w, h, travel, time, r) {
    const t = Math.min(1, (r - 100) / 110); if (t <= 0) return;
    const { s, gy } = geo(w, h), gold = F.gold;
    const x0 = w / 2 + F.ox - 82 * s, L = Math.min(x0 + 20, (60 + 320 * t) * s), H = (18 + 70 * t) * s * (gold ? 1.2 : 1);
    const step = 18 * s, first = x0 - ((((x0 + travel) % step) + step) % step);
    const fade = (c0, c1) => { const g = ctx.createLinearGradient(x0, 0, x0 - L, 0); g.addColorStop(0, c0); g.addColorStop(0.65, c0); g.addColorStop(1, c1); return g; };
    const layers = gold ? [[fade(GOLD, 'rgba(255,217,51,0)'), 1], [fade('#fff6cf', 'rgba(255,246,207,0)'), 0.5]]
                        : [[fade(FIRE, 'rgba(255,82,13,0)'), 1], [fade(GOLD, 'rgba(255,217,51,0)'), 0.45]];
    for (const [fill, k] of layers) {
      ctx.beginPath(); ctx.moveTo(x0 + 6 * s, gy);
      for (let x = first; x > x0 - L; x -= step) {
        const id = Math.round((x + travel) / step), f = 1 - (x0 - x) / L;
        const hh = H * k * f * (0.6 + 0.4 * Math.sin(time * 22 + id * 2.3));
        ctx.lineTo(x + step * 0.5, gy);
        ctx.quadraticCurveTo(x + step * 0.25, gy - hh * 0.65, x - step * 0.35, gy - hh);
        ctx.quadraticCurveTo(x - step * 0.2, gy - hh * 0.35, x - step * 0.5, gy);
      }
      ctx.lineTo(x0 - L, gy); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    ctx.fillStyle = fade(gold ? GOLD : FIRE, 'rgba(255,82,13,0)'); ctx.fillRect(x0 - L, gy - 1.5 * s, L + 6 * s, 4 * s);   // 달궈진 길
  }

  // 게이지·효과·축하 (라이더 다음에 그려요)
  // o = { dt, rpm(부드럽게 바뀐 케이던스), live, rider, demo, dist(m, 기록 중 쌓인 거리), big(아이 화면) }
  function front(ctx, w, h, o) {
    const { s, gy } = geo(w, h), dt = o.dt, r = o.live ? o.rpm : 0;
    F.big = !!o.big; const K = F.big ? 1.6 : 1;   // 아이 화면: 글자·게이지·테두리를 크게
    F.time += dt;

    // 내 최고 케이던스 (아이가 바뀌면 그 아이 기록을 읽어요)
    const key = o.demo ? '#체험' : (o.rider || '#나');
    if (key !== F.key) { F.key = key; F.best = o.demo ? 0 : load(key); F.savedBest = F.best; F.onRec = false; F.gold = false; }
    if (r > F.best + 0.5) {
      if (!F.onRec && F.best >= 40) { show('신기록!', GOLD, w, h); F.gold = true; }
      F.onRec = true; F.best = r;
      if (!o.demo && Math.round(F.best) > F.savedBest) { F.savedBest = Math.round(F.best); save(key, F.savedBest); }
    } else if (F.onRec && r < F.best - 15) { F.onRec = false; F.gold = false; }
    if (!o.live || r < 30) F.gold = false;

    // 단계가 오르면 테두리 번쩍
    const lvl = lvlOf(r);
    if (lvl > F.lvl && lvl >= 2 && F.time - F.lastUp > 1.2) {
      F.flash = 1; F.lastUp = F.time;
      if (F.big && (!F.banner || F.banner.st)) F.banner = { text: ['', '', '빠르게!', '전력 질주!', '불꽃 질주!'][lvl], col: ['', '', CAD, '#fff', FIRE][lvl], t: 0, st: 1 };   // 아이 화면: 단계가 오르면 이름도 크게
    }
    F.lvl = lvl; F.flash = Math.max(0, F.flash - dt * 2.5);

    // 트랙 바퀴
    const laps = Math.floor((o.dist || 0) / LAP);
    if (F.lap >= 0 && laps > F.lap) show('트랙 ' + laps + '바퀴!', '#fff', w, h);
    F.lap = laps;

    // 빠르게(95~): 바람줄, 전력 질주(130~): 뒷바퀴 불티
    if (r >= 95) {
      F.wind += dt * Math.min(30, (r - 95) * 0.35 + 4);
      for (; F.wind >= 1; F.wind--) add({ k: 'w', x: w + 40 * s, y: gy - rnd(20, 230) * s, vx: -rnd(900, 1400) * s * (r / 150), vy: 0, len: rnd(30, 70) * s, life: 1.5, age: 0, col: Math.random() < 0.3 ? ACC : '#fff' });
    } else F.wind = 0;
    if (r >= 130) {
      F.spark += dt * Math.min(70, (r - 130) * 1.1 + 10);
      const cx = w / 2 + F.ox - 100 * s, cy = gy - 3 * s;
      for (; F.spark >= 1; F.spark--) add({ k: 's', x: cx + rnd(-6, 6) * s, y: cy, vx: -rnd(150, 420) * s, vy: -rnd(60, 260) * s, g: 900 * s, life: rnd(0.25, 0.55), age: 0, col: F.gold ? (Math.random() < 0.5 ? GOLD : '#fff') : Math.random() < 0.5 ? GOLD : (r >= 200 ? FIRE : ACC) });
    } else F.spark = 0;

    // 조각들 움직이고 그리기
    ctx.lineCap = 'round';
    F.parts = F.parts.filter(p => {
      p.age += dt; if (p.age >= p.life) return false;
      p.vy += (p.g || (p.k === 'c' ? 520 : 0)) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < -100 || p.x > w + 120 || p.y > h + 20) return false;
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = p.k === 'w' ? 0.35 : a;
      if (p.k === 'c') {
        p.rot += p.vr * dt; const c = Math.cos(p.rot) * 5 * K, d = Math.sin(p.rot) * 2.5 * K;
        ctx.beginPath(); ctx.moveTo(p.x - c, p.y - d); ctx.lineTo(p.x + c, p.y + d); ctx.strokeStyle = p.col; ctx.lineWidth = 4 * K; ctx.stroke();
      } else {
        const sp = Math.hypot(p.vx, p.vy) || 1, l = p.len || 9 * s;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / sp * l, p.y - p.vy / sp * l);
        ctx.strokeStyle = p.col; ctx.lineWidth = p.k === 'w' ? Math.max(1.5, 2.5 * s) : Math.max(1.5, 3 * s); ctx.stroke();
      }
      return true;
    });
    ctx.globalAlpha = 1;

    // 테두리: 단계가 오를 때 분홍 번쩍, 불꽃이면 계속 일렁
    // 아이 화면: 분홍 대신 흰색으로 번쩍, 신기록 중에는 금색 테두리가 계속 빛나요 (분홍 바탕에서도 잘 보이게)
    const fireGlow = r >= 200 ? 0.35 + 0.25 * Math.sin(F.time * 14) : 0, goldGlow = F.big && F.gold ? 0.6 + 0.35 * Math.sin(F.time * 9) : 0;
    if (F.flash > 0 || fireGlow > 0 || goldGlow > 0) {
      const lw = (goldGlow > 0 ? 11 : 8) * K, e = lw / 2; ctx.lineWidth = lw;
      if (fireGlow > 0 && !goldGlow) { ctx.strokeStyle = `rgba(255,82,13,${fireGlow})`; ctx.strokeRect(e, e, w - lw, h - lw); }
      if (goldGlow > 0) { ctx.strokeStyle = `rgba(255,217,51,${goldGlow})`; ctx.strokeRect(e, e, w - lw, h - lw); }
      if (F.flash > 0) { ctx.strokeStyle = F.big ? `rgba(255,255,255,${F.flash * 0.8})` : `rgba(255,61,154,${F.flash})`; ctx.strokeRect(e, e, w - lw, h - lw); }
    }

    // 단계 게이지 (위 왼쪽, 단계 이름 아래)
    const gx = 8, gyy = 40 * K, gw = Math.max(96, Math.min(180 * K, w * 0.36)), gh = 9 * K, ty = gyy + gh + 3;
    const next = STEPS.find(([t]) => r < t);
    const near = F.big && F.best >= 40 && !F.onRec && r >= F.best - 15 && r < F.best;   // 아이 화면: 내 최고가 코앞이면 그걸 보여 줘요
    const say = !o.live || r < 1 ? '페달을 굴려요!' : F.big && F.gold ? '신기록 달리는 중!' : near ? `신기록까지 +${Math.ceil(F.best - r)}` : next ? `${next[1]}까지 +${Math.ceil(next[0] - r)}` : '불꽃 질주 중!';
    const mine = F.best >= 40 ? '내 최고 ' + Math.round(F.best) : '';
    ctx.font = `700 ${Math.round(12 * K)}px "Noto Sans KR",sans-serif`; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    const sw = ctx.measureText(say).width, mx = gx + Math.max(sw + 10, gw * 0.55), mw = mine ? ctx.measureText(mine).width : 0;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(gx - 4, gyy - 7, Math.max(gw, mine ? mx + mw - gx : sw) + 8, gh + 25 * K);
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(gx, gyy, gw, gh);
    ctx.fillStyle = F.big && F.gold ? GOLD : r >= 200 ? (Math.sin(F.time * 20) > 0 ? FIRE : GOLD) : r >= 95 ? ACC : r >= 60 ? '#c8c8c8' : '#777';
    ctx.fillRect(gx, gyy, gw * Math.min(1, r / TOP), gh);
    ctx.fillStyle = '#000';
    for (const [t] of STEPS) ctx.fillRect(gx + gw * t / TOP - 1, gyy, 2, gh);
    if (mine) {
      const bx = gx + gw * Math.min(1, F.best / TOP);
      ctx.beginPath(); ctx.moveTo(bx - 5, gyy - 6); ctx.lineTo(bx + 5, gyy - 6); ctx.lineTo(bx, gyy); ctx.closePath(); ctx.fillStyle = CAD; ctx.fill();
      ctx.fillText(mine, mx, ty);
    }
    ctx.fillStyle = F.big && (F.gold || near) ? GOLD : '#fff'; ctx.fillText(say, gx, ty);

    // 트랙 바퀴 (위 오른쪽, 기록 중에만)
    if (o.dist > 0) {
      const frac = (o.dist % LAP) / LAP, bw = 74, bx = w - bw - 10, by = 32;
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(bx - 6, by - 3, bw + 12, 30);
      ctx.font = '400 15px "Black Han Sans","Noto Sans KR",sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
      ctx.fillText('트랙 ' + laps + '바퀴', bx + bw, by);
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(bx, by + 19, bw, 5);
      ctx.fillStyle = CAD; ctx.fillRect(bx, by + 19, bw * frac, 5);
      ctx.textAlign = 'left';
    }

    // 축하 글자 (신기록!, 트랙 N바퀴!)
    const b = F.banner;
    if (b) {
      b.t += dt;
      const end = b.st ? 1.3 : F.big ? 2.6 : 1.8;   // 아이 화면에서는 축하 글자를 더 크게, 더 오래
      if (b.t > end) F.banner = null;
      else {
        const k = b.t < 0.15 ? 0.5 + b.t / 0.15 * 0.7 : Math.max(1, 1.2 - (b.t - 0.15) * 1.5);
        let size = Math.round((F.big ? Math.min(w * 0.2, h * 0.22, 130) : Math.min(w * 0.11, h * 0.26, 54)) * k);
        ctx.font = `400 ${size}px "Black Han Sans","Noto Sans KR",sans-serif`;
        const tw = ctx.measureText(b.text).width; if (tw > w * 0.92) size = Math.floor(size * w * 0.92 / tw);   // 긴 글자도 화면 안에
        ctx.globalAlpha = b.t > end - 0.4 ? (end - b.t) / 0.4 : 1;
        ctx.font = `400 ${size}px "Black Han Sans","Noto Sans KR",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size * 0.16); ctx.strokeStyle = '#000';
        const by = h * (F.big ? 0.24 : 0.32);   // 아이 화면: 머리를 가리지 않게 조금 위에
        ctx.strokeText(b.text, w / 2, by); ctx.fillStyle = b.col; ctx.fillText(b.text, w / 2, by);
        ctx.globalAlpha = 1; ctx.textAlign = 'left';
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  return { back, front };
})();
