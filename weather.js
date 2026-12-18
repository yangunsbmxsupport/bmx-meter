// 대세 날씨: 고른 경기장의 이번 주 훈련 시간(10시~17시) 날씨를 요일마다 그림 하나와 쉬운 말로 보여 줘요.
// 여러 나라 예보(유럽·유럽 AI·미국·독일·일본·영국·캐나다·중국·프랑스)를 따로 받아서, 뒤에서 서로 비교해 하나로 정해요.
// 화면에는 예보 이름이나 개수를 보여 주지 않아요. 무료 Open-Meteo(키 없음, 비상업 무료, CC BY 4.0)에서 받아요.
// 인터넷이 없거나 못 받으면 날씨 칸을 조용히 숨겨요. 받은 날씨는 1시간 동안 그 기기에 넣어 두고 다시 써요.
// 숨은 비밀 두 개: 요일 칸을 빠르게 5번 누르면 날씨 요정, 경기장 4곳 날씨를 다 보면 트랙 투어.
// 숨은 게임: 세종·강화·양양 이름을 3초 꾹 누르면 라인 그리기 게임 (line/).
(() => {
  const box = document.getElementById('wx');
  if (!box || !window.fetch || !window.Promise) return;

  // 경기장 위치 (날씨 예보 칸이 몇 km 단위라 대략이면 충분해요)
  const VENUES = [
    { id: 'dj', name: '대전', lat: 36.2930, lon: 127.3440 }, // 갑천누리길 펌프트랙 (서구 괴곡동)
    { id: 'sj', name: '세종', lat: 36.5229, lon: 127.2677 }, // 원수산 MTB·BMX 공원
    { id: 'gh', name: '강화', lat: 37.7400, lon: 126.4850 }, // 강화읍 아시아드 BMX 경기장 근처
    { id: 'yy', name: '양양', lat: 38.0622, lon: 128.6558 }  // 양양 사이클 경기장
  ];
  // 예보마다 새 이름을 먼저 쓰고, 안 되면 예전 이름으로 한 번 더 물어봐요
  const MODELS = [
    ['ecmwf_ifs', 'ecmwf_ifs025'],          // 유럽 ECMWF
    ['ncep_gfs_seamless', 'gfs_seamless'],   // 미국 GFS
    ['dwd_icon_seamless', 'icon_seamless'],  // 독일 ICON
    ['jma_seamless'],                        // 일본 JMA
    ['ukmo_seamless'],                       // 영국 기상청
    ['cmc_gem_seamless', 'gem_seamless'],    // 캐나다 GEM
    ['ecmwf_aifs025_single', 'ecmwf_aifs025'], // 유럽 AI 예보 AIFS
    ['cma_grapes_global'],                   // 중국 CMA
    ['meteofrance_seamless']                 // 프랑스 (4일까지만 나와요)
  ];
  const H0 = 10, H1 = 17;           // 훈련 시간: 10시부터 17시까지
  const K_V = 'daese_wx_venue', K_C = 'daese_wx_v2_';
  const FRESH = 60 * 60e3, KEEP = 12 * 60 * 60e3;
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const seoulDate = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  let venue = VENUES.find(v => v.id === ls.get(K_V)) || VENUES[0];
  let busy = 0;

  box.innerHTML = `<div class="wx-top"><h2 class="wx-h">이번 주 트랙 날씨 <span>10~17시</span></h2>
    <div class="wx-chips" role="group" aria-label="경기장 고르기">${VENUES.map(v => `<button type="button" data-v="${v.id}" aria-pressed="${v === venue}">${v.name}</button>`).join('')}</div></div>
    <div class="wx-days" aria-live="polite"></div>
    <div class="wx-acc" hidden aria-live="polite"></div>
    <p class="wx-src"><button type="button" class="wx-accb">🎯 적중률</button><span>날씨 예보 모델 ${MODELS.length}개를 비교했어요<br>자료 <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></span></p>`;
  const daysEl = box.querySelector('.wx-days');
  const accEl = box.querySelector('.wx-acc'), accBtn = box.querySelector('.wx-accb');

  // ---------- 예보 받기 ----------
  async function one(ids) {
    for (const id of ids) {
      const q = new URLSearchParams({
        latitude: venue.lat, longitude: venue.lon, timezone: 'Asia/Seoul', forecast_days: 7,
        hourly: 'temperature_2m,precipitation,snowfall,cloud_cover,wind_speed_10m',
        wind_speed_unit: 'ms', models: id
      });
      const r = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
      if (r.status === 400) continue; // 이름이 바뀐 예보예요. 다음 이름으로
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).hourly;
    }
    throw new Error('no model');
  }
  // 한 예보의 시간별 값을 날짜별 훈련 시간 요약으로 바꿔요
  function perDay(h) {
    if (!h || !h.time) return {};
    const col = (k) => h[k] || h[Object.keys(h).find(x => x.indexOf(k + '_') === 0)] || []; // 예보 이름이 뒤에 붙어 올 때도 있어요
    const T = col('temperature_2m'), P = col('precipitation'), S = col('snowfall'), C = col('cloud_cover'), W = col('wind_speed_10m');
    const out = {};
    h.time.forEach((t, i) => {
      const hr = +t.slice(11, 13);
      if (hr < H0 || hr > H1 || T[i] == null) return;
      const d = out[t.slice(0, 10)] || (out[t.slice(0, 10)] = { p: 0, s: 0, lo: 99, hi: -99, c: [], w: 0, n: 0 });
      d.n++; d.p += P[i] || 0; d.s += S[i] || 0;
      d.lo = Math.min(d.lo, T[i]); d.hi = Math.max(d.hi, T[i]);
      if (C[i] != null) d.c.push(C[i]);
      d.w = Math.max(d.w, W[i] || 0);
    });
    return out;
  }
  // 여러 예보를 날짜마다 하나로 정해요
  function combine(list) {
    const dates = {};
    list.forEach(m => Object.entries(m).forEach(([day, d]) => { if (d.n >= 2) (dates[day] = dates[day] || []).push(d); }));
    return Object.keys(dates).sort().map(day => {
      const a = dates[day], n = a.length;
      const wet = a.filter(d => d.p >= 0.5), snowy = wet.filter(d => d.s >= 0.3 || d.hi <= 1);
      const share = wet.length / n, cloud = median(a.map(d => d.c.length ? d.c.reduce((x, y) => x + y, 0) / d.c.length : 50));
      let k;
      if (share >= 0.5) k = snowy.length * 2 >= wet.length ? 'snow' : 'rain';
      else if (share >= 0.3) k = snowy.length * 2 >= wet.length ? 'snowmaybe' : 'rainmaybe';
      else k = cloud < 35 ? 'sun' : cloud < 70 ? 'part' : 'cloud';
      return { day, k, lo: Math.round(median(a.map(d => d.lo))), hi: Math.round(median(a.map(d => d.hi))), wind: median(a.map(d => d.w)) >= 8 };
    });
  }
  const LOOK = {
    sun: ['☀️', '맑음'], part: ['⛅', '구름 조금'], cloud: ['☁️', '흐림'],
    rainmaybe: ['🌦️', '비 올 수도'], rain: ['🌧️', '비 올 듯'],
    snowmaybe: ['🌨️', '눈 올 수도'], snow: ['❄️', '눈 올 듯']
  };

  // ---------- 그리기 ----------
  // 팀 훈련하는 요일 (0 일, 3 수, 6 토). 방학에 수요일 훈련을 시작하면 3을 넣으면 돼요
  const TRAIN_DOW = [6, 0];
  function draw(days) {
    const today = seoulDate(Date.now()), tmr = seoulDate(Date.now() + 864e5);
    days = (days || []).filter(d => d.day >= today).slice(0, 7);
    if (!days.length) return false;
    daysEl.innerHTML = days.map(d => {
      const [ic, word] = LOOK[d.k] || LOOK.cloud;
      const dow = new Date(d.day + 'T12:00:00Z').getUTCDay(), wd = DAYS[dow], tr = TRAIN_DOW.includes(dow);
      const label = d.day === today ? '오늘' : d.day === tmr ? '내일' : wd;
      const temp = d.lo === d.hi ? `${d.hi}°` : `${d.lo}~${d.hi}°`;
      return `<div class="wx-d${d.day === today ? ' now' : ''}${tr ? ' tr' : ''}" data-k="${d.k}" data-w="${d.wind ? 1 : ''}" data-l="${label}" data-t="${temp}" aria-label="${label}${tr ? ' 훈련날' : ''} ${word}${d.wind ? ', 바람 셈' : ''}, ${temp}">
        ${tr ? '<u aria-hidden="true">훈련</u>' : ''}<b>${label}</b><i aria-hidden="true">${ic}</i><span>${word}</span><em>${temp}</em>${d.wind ? '<small>💨 바람 셈</small>' : ''}</div>`;
    }).join('');
    box.hidden = false;
    return true;
  }

  async function load() {
    const my = ++busy, v = venue;
    let cache = null;
    try { cache = JSON.parse(ls.get(K_C + v.id) || 'null'); } catch (e) {}
    const age = cache ? Date.now() - cache.t : Infinity;
    const shown = age < KEEP && draw(cache.days);
    if (age < FRESH && shown) return;
    if (!shown) {
      if (!navigator.onLine) { box.hidden = true; return; }
      daysEl.innerHTML = '<p class="wx-wait">날씨 불러오는 중…</p>';
      box.hidden = false;
    }
    if (!navigator.onLine) return;
    const got = await Promise.allSettled(MODELS.map(one));
    if (my !== busy) return; // 그새 다른 경기장을 골랐어요
    const ok = got.filter(g => g.status === 'fulfilled').map(g => perDay(g.value));
    const days = ok.length ? combine(ok) : [];
    if (days.length) {
      ls.set(K_C + v.id, JSON.stringify({ t: Date.now(), days }));
      draw(days);
    } else if (!shown) box.hidden = true; // 못 받았어요. 조용히 숨겨요
  }


  // ---------- 적중률 ----------
  // 🎯 를 누를 때만 받아요 (첫 화면은 그대로 가벼워요). 지난 30일 동안 1·3·5일 전에 낸 예보가
  // 그날 실제와 얼마나 맞았는지 봐요. 실제 날씨는 그날 바로 낸 예보(관측에 가장 가까워요)로 대신해요.
  const LEADS = [1, 3, 5], K_ACC = 'daese_wx_acc_';
  async function oneHist(ids) {
    const vars = ['precipitation', 'temperature_2m'];
    LEADS.forEach(n => vars.push('precipitation_previous_day' + n, 'temperature_2m_previous_day' + n));
    for (const id of ids) {
      const q = new URLSearchParams({
        latitude: venue.lat, longitude: venue.lon, timezone: 'Asia/Seoul', past_days: 31, forecast_days: 1,
        hourly: vars.join(','), models: id
      });
      const r = await fetch('https://previous-runs-api.open-meteo.com/v1/forecast?' + q);
      if (r.status === 400) continue;
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).hourly;
    }
    throw new Error('no model');
  }
  // 한 예보 → { 날짜: { 0: {p, hi}, 1: {...}, 3: {...}, 5: {...} } } (훈련 시간만)
  function histDays(h) {
    if (!h || !h.time) return {};
    const keys = Object.keys(h);
    const col = (k) => h[k] || h[keys.find(x => x.indexOf(k + '_') === 0 && (k.indexOf('_previous_day') > 0 || x.indexOf('_previous_day') < 0))] || [];
    const out = {};
    [0].concat(LEADS).forEach(L => {
      const sfx = L ? '_previous_day' + L : '', P = col('precipitation' + sfx), T = col('temperature_2m' + sfx);
      h.time.forEach((t, i) => {
        const hr = +t.slice(11, 13);
        if (hr < H0 || hr > H1 || T[i] == null) return;
        const day = t.slice(0, 10), o = out[day] || (out[day] = {}), d = o[L] || (o[L] = { p: 0, hi: -99, n: 0 });
        d.n++; d.p += P[i] || 0; d.hi = Math.max(d.hi, T[i]);
      });
    });
    return out;
  }
  function score(models) {
    const today = seoulDate(Date.now()), dates = {};
    models.forEach(m => Object.entries(m).forEach(([day, o]) => { if (day < today) (dates[day] = dates[day] || []).push(o); }));
    const res = {}, one = { hit: 0, n: 0 };
    LEADS.forEach(L => {
      let hit = 0, n = 0, err = 0, wetDays = 0;
      Object.values(dates).forEach(list => {
        const now = list.map(o => o[0]).filter(d => d && d.n >= 2), was = list.map(o => o[L]).filter(d => d && d.n >= 2);
        if (now.length < 2 || was.length < 2) return;
        const wet = now.filter(d => d.p >= 0.5).length * 2 >= now.length;
        const said = was.filter(d => d.p >= 0.5).length * 2 >= was.length;
        n++; if (wet === said) hit++; if (wet) wetDays++;
        err += Math.abs(median(was.map(d => d.hi)) - median(now.map(d => d.hi)));
        if (L === 3) list.forEach(o => { if (o[3] && o[3].n >= 2) { one.n++; if ((o[3].p >= 0.5) === wet) one.hit++; } });
      });
      res[L] = { n, wetDays, hit: n ? Math.round(hit / n * 100) : null, err: n ? Math.round(err / n * 10) / 10 : null };
    });
    res.one = one.n ? Math.round(one.hit / one.n * 100) : null;
    return res;
  }
  function drawAcc(r, v) {
    const L1 = r[1] || {};
    if (!L1.n || L1.n < 5) { accEl.innerHTML = `<p class="wx-wait">${v.name} 적중률은 아직 셀 날이 모자라요</p>`; return; }
    accEl.innerHTML = `<b>🎯 ${v.name} 최근 ${L1.n}일 적중률</b>
      <div class="wx-acc-row">${LEADS.filter(L => r[L] && r[L].n).map(L => `<div><small>${L}일 전 예보</small><em>${r[L].hit}%</em><span>기온 ±${r[L].err}°</span></div>`).join('')}</div>
      <p>비 오나 안 오나 맞힌 비율이에요. 이 기간 비·눈 온 날 ${L1.wetDays}일.${r.one != null && r[3] && r[3].hit != null ? ` 3일 전 예보를 한 모델만 봤다면 평균 ${r.one}%, 여러 모델 비교는 ${r[3].hit}%.` : ''}</p>
`;
  }
  async function loadAcc() {
    const v = venue;
    let c = null;
    try { c = JSON.parse(ls.get(K_ACC + v.id) || 'null'); } catch (e) {}
    accEl.hidden = false;
    if (c && Date.now() - c.t < KEEP && c.r) { drawAcc(c.r, v); return; }
    if (!navigator.onLine) { accEl.innerHTML = '<p class="wx-wait">인터넷이 연결되면 볼 수 있어요</p>'; return; }
    accEl.innerHTML = '<p class="wx-wait">지난 예보 맞춰 보는 중…</p>';
    const got = await Promise.allSettled(MODELS.map(oneHist));
    if (v !== venue || accEl.hidden) return;
    const ok = got.filter(g => g.status === 'fulfilled').map(g => histDays(g.value));
    if (!ok.length) { accEl.innerHTML = '<p class="wx-wait">지금은 지난 예보를 못 받았어요. 나중에 다시 눌러 주세요</p>'; return; }
    const r = score(ok);
    ls.set(K_ACC + v.id, JSON.stringify({ t: Date.now(), r }));
    drawAcc(r, v);
  }
  accBtn.addEventListener('click', () => {
    const open = accEl.hidden;
    accBtn.setAttribute('aria-pressed', open);
    if (open) loadAcc(); else accEl.hidden = true;
  });

  // ---------- 숨은 비밀 ----------
  // 트랙 투어: 경기장 4곳 날씨를 모두 보면 열려요
  function tour(id) {
    let seen = [];
    try { seen = JSON.parse(ls.get('daese_wx_tour') || '[]'); } catch (e) {}
    if (!Array.isArray(seen)) seen = [];
    if (!seen.includes(id)) { seen.push(id); ls.set('daese_wx_tour', JSON.stringify(seen)); }
    if (VENUES.every(v => seen.includes(v.id)) && window.Daese && Daese.egg) {
      setTimeout(() => Daese.egg('tour'), 600);
    }
  }
  tour(venue.id);

  // 날씨 요정: 요일 칸을 빠르게 5번 누르면 그날 날씨가 화면 가득 펼쳐져요
  const TIP = {
    sun: '햇살 가득! 신나게 달려요 😎', part: '구름 조금, 달리기 딱 좋은 날! 🚲', cloud: '흐려도 트랙은 우리 거예요 💪',
    rainmaybe: '우비 하나 챙겨요 ☔', rain: '오늘은 트랙 쉬고 집에서 대세 페달 돌려요 🚴',
    snowmaybe: '장갑 꼭 챙겨요 🧤', snow: '오늘은 트랙 쉬고 집에서 웨이트 해요 ⛄'
  };
  let tapEl = null, tapN = 0, tapAt = 0, fairyOn = false;
  daysEl.addEventListener('click', e => {
    const t = e.target.closest('.wx-d[data-k]');
    if (!t) return;
    const now = Date.now();
    tapN = (t === tapEl && now - tapAt < 1200) ? tapN + 1 : 1;
    tapEl = t; tapAt = now;
    if (tapN >= 5) { tapN = 0; fairy(t.dataset); }
  });
  function fairy(d) {
    if (fairyOn) return;
    fairyOn = true;
    const k = LOOK[d.k] ? d.k : 'cloud', wind = !!d.w;
    const [ic, word] = LOOK[k];
    const W = innerWidth, H = innerHeight, R = Math.min(devicePixelRatio || 1, 2);
    const cv = document.createElement('canvas');
    cv.className = 'wx-fx'; cv.width = W * R; cv.height = H * R;
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:56;pointer-events:none;transition:opacity .8s';
    const card = document.createElement('div');
    card.className = 'wx-fairy'; card.setAttribute('role', 'status');
    const home = k === 'rain' || k === 'snow'; // 비·눈 오는 날은 못 타니까 집콕 요정
    card.innerHTML = `<i>${home ? '🏠' : '🧚'}</i><b>${home ? '집콕 요정' : '날씨 요정'}</b><p>${d.l} ${venue.name} · ${ic} ${word} · ${d.t}${wind ? ' · 💨 바람 셈' : ''}</p><p>${TIP[k]}${wind && !home ? '<br>바람이 세요, 꽉 잡고 달려요!' : ''}</p>`;
    document.body.append(cv, card);
    const g = cv.getContext('2d'); g.scale(R, R);
    const rnd = (a, b) => a + Math.random() * (b - a);
    const rain = k === 'rain' ? 220 : k === 'rainmaybe' ? 90 : 0;
    const snow = k === 'snow' ? 160 : k === 'snowmaybe' ? 70 : 0;
    const clouds = k === 'cloud' ? 9 : (k === 'part' || k.endsWith('maybe')) ? 5 : k === 'sun' ? 0 : 6;
    const sun = k === 'sun' || k === 'part' || k === 'rainmaybe';
    const drop = Array.from({ length: rain }, () => ({ x: rnd(0, W), y: rnd(-H, H), v: rnd(9, 15) }));
    const flake = Array.from({ length: snow }, () => ({ x: rnd(0, W), y: rnd(-H, H), v: rnd(0.8, 2.2), r: rnd(1.5, 4), p: rnd(0, 7) }));
    const cl = Array.from({ length: clouds }, (_, i) => ({ x: rnd(-W * 0.3, W), y: rnd(H * 0.04, H * 0.45), s: rnd(50, 110), v: rnd(0.3, 0.9) * (wind ? 3 : 1) }));
    const spark = sun ? Array.from({ length: 40 }, () => ({ x: rnd(0, W), y: rnd(0, H), p: rnd(0, 7) })) : [];
    const leaf = wind ? Array.from({ length: 18 }, () => ({ x: rnd(-W, 0), y: rnd(0, H), v: rnd(6, 11), p: rnd(0, 7) })) : [];
    const splash = [];
    const sky = { sun: 'rgba(255,190,60,.22)', part: 'rgba(255,200,120,.16)', cloud: 'rgba(120,130,150,.32)', rainmaybe: 'rgba(90,120,170,.25)', rain: 'rgba(40,70,120,.42)', snowmaybe: 'rgba(170,200,240,.22)', snow: 'rgba(200,225,255,.3)' }[k];
    const slant = wind ? 6 : 1.5;
    const t0 = performance.now(), LIFE = 6000;
    let raf = 0;
    const end = () => { cancelAnimationFrame(raf); cv.style.opacity = 0; card.classList.add('out'); setTimeout(() => { cv.remove(); card.remove(); fairyOn = false; }, 800); };
    function frame(now) {
      const t = now - t0;
      g.clearRect(0, 0, W, H);
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (sun) {
        const sx = W * 0.82, sy = H * 0.14, sr = Math.min(W, H) * 0.09;
        g.save(); g.translate(sx, sy); g.rotate(t / 4000);
        g.strokeStyle = 'rgba(255,214,80,.55)'; g.lineWidth = 4;
        for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(sr * 1.3, 0); g.lineTo(sr * (1.8 + 0.2 * Math.sin(t / 300 + i)), 0); g.stroke(); }
        g.restore();
        const gr = g.createRadialGradient(sx, sy, 0, sx, sy, sr * 1.2); gr.addColorStop(0, '#fff6b0'); gr.addColorStop(0.6, '#ffcc33'); gr.addColorStop(1, 'rgba(255,170,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, sr * 1.2, 0, 7); g.fill();
        spark.forEach(s => { const a = 0.5 + 0.5 * Math.sin(t / 250 + s.p); g.fillStyle = `rgba(255,240,150,${a * 0.8})`; g.beginPath(); g.arc(s.x, s.y - (t / 40 % H), 2, 0, 7); g.fill(); if (s.y - (t / 40 % H) < 0) s.y += H; });
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      cl.forEach(c => { c.x += c.v; if (c.x - c.s > W) c.x = -c.s; g.font = `${c.s}px sans-serif`; g.globalAlpha = 0.9; g.fillText('☁️', c.x, c.y); g.globalAlpha = 1; });
      g.strokeStyle = 'rgba(170,210,255,.75)'; g.lineWidth = 1.6;
      drop.forEach(p => { p.y += p.v; p.x += slant; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - slant * 2, p.y - p.v * 1.4); g.stroke(); if (p.y > H) { if (splash.length < 60) splash.push({ x: p.x, l: 1 }); p.y = rnd(-80, 0); p.x = rnd(-W * 0.2, W); } });
      splash.forEach(s => { s.l -= 0.08; g.strokeStyle = `rgba(170,210,255,${s.l})`; g.beginPath(); g.ellipse(s.x, H - 4, (1 - s.l) * 10, (1 - s.l) * 3, 0, 0, 7); g.stroke(); });
      for (let i = splash.length - 1; i >= 0; i--) if (splash[i].l <= 0) splash.splice(i, 1);
      g.fillStyle = '#fff';
      flake.forEach(f => { f.y += f.v; f.x += Math.sin(t / 700 + f.p) * 0.6 + (wind ? 2.5 : 0); if (f.y > H) { f.y = -5; f.x = rnd(0, W); } if (f.x > W) f.x = 0; g.globalAlpha = 0.9; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.fill(); g.globalAlpha = 1; });
      leaf.forEach(l => { l.x += l.v; l.y += Math.sin(t / 200 + l.p) * 2; if (l.x > W + 30) { l.x = -30; l.y = rnd(0, H); } g.font = '26px sans-serif'; g.save(); g.translate(l.x, l.y); g.rotate(t / 150 + l.p); g.fillText('🍃', 0, 0); g.restore(); });
      if (t > LIFE) return end();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    card.addEventListener('click', end);
    if (window.Daese && Daese.egg) setTimeout(() => Daese.egg('fairy'), 1500);
  }

  // 숨은 게임: 세종·강화·양양 이름을 3초 꾹 누르면 그 경기장 라인 그리기 게임이 열려요. 짧게 누르면 지금처럼 날씨만 바뀌어요
  // 1초가 지나면 이름 칸이 분홍으로 조금씩 차올라서, 계속 누르면 뭔가 열린다는 걸 살짝 알려 줘요
  const chips = box.querySelector('.wx-chips');
  const HOLD = 3000, HINT = 1000;
  let holdT = 0, held = false, raf = 0, hb = null, hx = 0, hy = 0;
  const holdEnd = () => {
    clearTimeout(holdT); holdT = 0; cancelAnimationFrame(raf); raf = 0;
    if (hb) { hb.style.backgroundImage = ''; hb = null; }
  };
  chips.addEventListener('pointerdown', e => {
    const b = e.target.closest('button[data-v]'); held = false; holdEnd();
    if (!b || b.dataset.v === 'dj') return;
    hb = b; hx = e.clientX; hy = e.clientY;
    const t0 = performance.now();
    const fill = now => {
      const p = (now - t0 - HINT) / (HOLD - HINT);
      if (hb && p > 0) hb.style.backgroundImage = `linear-gradient(90deg,${hb.getAttribute('aria-pressed') === 'true' ? 'rgba(255,255,255,.5)' : 'rgba(255,61,154,.6)'} ${Math.min(100, p * 100)}%,transparent 0)`;
      raf = requestAnimationFrame(fill);
    };
    raf = requestAnimationFrame(fill);
    holdT = setTimeout(() => {
      held = true; holdEnd(); try { navigator.vibrate && navigator.vibrate(30); } catch (er) {}
      // 누가 하는지 고르고(아이가 2명 넘는 폰), 이미 찾은 아이는 대세 게임방(퀴즈 맞히기)으로 들어가요
      const room = window.DaeseGames;
      if (room && typeof room.open === 'function') room.open('line', b.dataset.v);
      else { try { sessionStorage.setItem('daese_line_pass', String(Date.now())); } catch (er) {} location.href = 'line/?t=' + b.dataset.v; }
    }, HOLD);
  });
  chips.addEventListener('pointermove', e => { if (hb && Math.hypot(e.clientX - hx, e.clientY - hy) > 14) holdEnd(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => chips.addEventListener(t, holdEnd));
  chips.addEventListener('contextmenu', e => { if (e.target.closest('button[data-v]')) e.preventDefault(); });
  chips.addEventListener('click', e => {
    if (held) { held = false; e.preventDefault(); return; }
    const b = e.target.closest('button[data-v]');
    if (!b || b.dataset.v === venue.id) return;
    venue = VENUES.find(v => v.id === b.dataset.v) || venue;
    ls.set(K_V, venue.id);
    tour(venue.id);
    if (!accEl.hidden) loadAcc();
    box.querySelectorAll('.wx-chips button').forEach(x => x.setAttribute('aria-pressed', x === b));
    load();
  });
  window.addEventListener('online', () => { if (box.hidden) load(); });
  load();
})();
