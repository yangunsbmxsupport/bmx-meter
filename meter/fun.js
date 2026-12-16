// 대세 페달 신나는 화면
// 라이더 그림(index.html의 drawRider) 뒤와 앞에 가볍게 덧그려요. 그림자·이미지 없이 선과 도형만 써서 폰에서도 가벼워요.
//  - 뒤: 멀리 언덕과 트랙 깃발이 속도만큼 흘러가요
//  - 앞: 케이던스 단계 게이지(보통·빠르게·전력 질주·불꽃까지 몇 rpm 남았는지), 빠르면 바람줄·타이어 불티,
//        단계가 오르면 테두리가 번쩍, 내 최고 케이던스를 넘으면 "신기록!", 기록 중 350m마다 "트랙 N바퀴!"
// 내 최고 케이던스는 이 폰에 아이 이니셜별로 남아요 (체험 모드는 저장 안 함).
window.PedalFun = (() => {
  const ACC = '#ff3d9a', CAD = '#40d9ff', FIRE = '#ff520d', GOLD = '#ffd933';
  const STEPS = [[60, '보통'], [95, '빠르게 단계'], [130, '전력 질주'], [200, '불꽃']]; // 위쪽 단계 이름(보통·빠르게!·전력 질주!·불꽃 질주!)과 같은 기준
  const TOP = 230;     // 게이지 끝 rpm
  const LAP = 350;     // BMX 트랙 한 바퀴 (m, 어림값)
  const MAX_PARTS = 110;
  const F = { key: null, best: 0, savedBest: 0, onRec: false, lvl: 0, flash: 0, lastUp: -9, banner: null, parts: [], lap: -1, time: 0, wind: 0, spark: 0 };
  const geo = (w, h) => ({ s: Math.min(w / 380, h / 290), gy: h * 0.86 }); // drawRider와 같은 비율
  const lvlOf = r => STEPS.filter(([t]) => r >= t).length;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const load = k => { try { return +JSON.parse(localStorage.getItem('bmxpc_best_' + k)) || 0; } catch (e) { return 0; } };
  const save = (k, v) => { try { localStorage.setItem('bmxpc_best_' + k, JSON.stringify(v)); } catch (e) {} };
  const add = p => { if (F.parts.length < MAX_PARTS) F.parts.push(p); };

  function show(text, col, w, h) {
    F.banner = { text, col, t: 0 };
    for (let i = 0; i < 34; i++) add({ k: 'c', x: w / 2, y: h * 0.3, vx: rnd(-320, 320), vy: rnd(-330, -60), life: rnd(1.1, 1.7), age: 0, rot: rnd(0, 6), vr: rnd(-12, 12), col: [ACC, CAD, '#fff', GOLD][i % 4] });
  }

  // 멀리 보이는 언덕과 트랙 깃발 (라이더보다 먼저 그려요)
  function back(ctx, w, h, wheelAng, time) {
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
  }

  // 게이지·효과·축하 (라이더 다음에 그려요)
  // o = { dt, rpm(부드럽게 바뀐 케이던스), live, rider, demo, dist(m, 기록 중 쌓인 거리) }
  function front(ctx, w, h, o) {
    const { s, gy } = geo(w, h), dt = o.dt, r = o.live ? o.rpm : 0;
    F.time += dt;

    // 내 최고 케이던스 (아이가 바뀌면 그 아이 기록을 읽어요)
    const key = o.demo ? '#체험' : (o.rider || '#나');
    if (key !== F.key) { F.key = key; F.best = o.demo ? 0 : load(key); F.savedBest = F.best; F.onRec = false; }
    if (r > F.best + 0.5) {
      if (!F.onRec && F.best >= 40) show('신기록!', GOLD, w, h);
      F.onRec = true; F.best = r;
      if (!o.demo && Math.round(F.best) > F.savedBest) { F.savedBest = Math.round(F.best); save(key, F.savedBest); }
    } else if (F.onRec && r < F.best - 15) F.onRec = false;

    // 단계가 오르면 테두리 번쩍
    const lvl = lvlOf(r);
    if (lvl > F.lvl && lvl >= 2 && F.time - F.lastUp > 1.2) { F.flash = 1; F.lastUp = F.time; }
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
      const cx = w / 2 - 100 * s, cy = gy - 3 * s;
      for (; F.spark >= 1; F.spark--) add({ k: 's', x: cx + rnd(-6, 6) * s, y: cy, vx: -rnd(150, 420) * s, vy: -rnd(60, 260) * s, g: 900 * s, life: rnd(0.25, 0.55), age: 0, col: Math.random() < 0.5 ? GOLD : (r >= 200 ? FIRE : ACC) });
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
        p.rot += p.vr * dt; const c = Math.cos(p.rot) * 5, d = Math.sin(p.rot) * 2.5;
        ctx.beginPath(); ctx.moveTo(p.x - c, p.y - d); ctx.lineTo(p.x + c, p.y + d); ctx.strokeStyle = p.col; ctx.lineWidth = 4; ctx.stroke();
      } else {
        const sp = Math.hypot(p.vx, p.vy) || 1, l = p.len || 9 * s;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / sp * l, p.y - p.vy / sp * l);
        ctx.strokeStyle = p.col; ctx.lineWidth = p.k === 'w' ? Math.max(1.5, 2.5 * s) : Math.max(1.5, 3 * s); ctx.stroke();
      }
      return true;
    });
    ctx.globalAlpha = 1;

    // 테두리: 단계가 오를 때 분홍 번쩍, 불꽃이면 계속 일렁
    const fireGlow = r >= 200 ? 0.35 + 0.25 * Math.sin(F.time * 14) : 0;
    if (F.flash > 0 || fireGlow > 0) {
      ctx.lineWidth = 8;
      if (fireGlow > 0) { ctx.strokeStyle = `rgba(255,82,13,${fireGlow})`; ctx.strokeRect(4, 4, w - 8, h - 8); }
      if (F.flash > 0) { ctx.strokeStyle = `rgba(255,61,154,${F.flash})`; ctx.strokeRect(4, 4, w - 8, h - 8); }
    }

    // 단계 게이지 (위 왼쪽, 단계 이름 아래)
    const gx = 8, gyy = 40, gw = Math.max(96, Math.min(180, w * 0.36)), gh = 9, ty = gyy + gh + 3;
    const next = STEPS.find(([t]) => r < t);
    const say = !o.live || r < 1 ? '페달을 굴려요!' : next ? `${next[1]}까지 +${Math.ceil(next[0] - r)}` : '불꽃 질주 중!';
    const mine = F.best >= 40 ? '내 최고 ' + Math.round(F.best) : '';
    ctx.font = '700 12px "Noto Sans KR",sans-serif'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    const sw = ctx.measureText(say).width, mx = gx + Math.max(sw + 10, gw * 0.55), mw = mine ? ctx.measureText(mine).width : 0;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(gx - 4, gyy - 7, Math.max(gw, mine ? mx + mw - gx : sw) + 8, gh + 25);
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(gx, gyy, gw, gh);
    ctx.fillStyle = r >= 200 ? (Math.sin(F.time * 20) > 0 ? FIRE : GOLD) : r >= 95 ? ACC : r >= 60 ? '#c8c8c8' : '#777';
    ctx.fillRect(gx, gyy, gw * Math.min(1, r / TOP), gh);
    ctx.fillStyle = '#000';
    for (const [t] of STEPS) ctx.fillRect(gx + gw * t / TOP - 1, gyy, 2, gh);
    if (mine) {
      const bx = gx + gw * Math.min(1, F.best / TOP);
      ctx.beginPath(); ctx.moveTo(bx - 5, gyy - 6); ctx.lineTo(bx + 5, gyy - 6); ctx.lineTo(bx, gyy); ctx.closePath(); ctx.fillStyle = CAD; ctx.fill();
      ctx.fillText(mine, mx, ty);
    }
    ctx.fillStyle = '#fff'; ctx.fillText(say, gx, ty);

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
      if (b.t > 1.8) F.banner = null;
      else {
        const k = b.t < 0.15 ? 0.5 + b.t / 0.15 * 0.7 : Math.max(1, 1.2 - (b.t - 0.15) * 1.5);
        const size = Math.round(Math.min(w * 0.11, h * 0.26, 54) * k);
        ctx.globalAlpha = b.t > 1.4 ? (1.8 - b.t) / 0.4 : 1;
        ctx.font = `400 ${size}px "Black Han Sans","Noto Sans KR",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size * 0.16); ctx.strokeStyle = '#000';
        ctx.strokeText(b.text, w / 2, h * 0.32); ctx.fillStyle = b.col; ctx.fillText(b.text, w / 2, h * 0.32);
        ctx.globalAlpha = 1; ctx.textAlign = 'left';
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  return { back, front };
})();
