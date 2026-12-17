// 대세 날씨: 고른 경기장의 이번 주 훈련 시간(10시~17시) 날씨를 요일마다 그림 하나와 쉬운 말로 보여 줘요.
// 여러 나라 예보(유럽·유럽 AI·미국·독일·일본·영국·캐나다·중국·프랑스)를 따로 받아서, 뒤에서 서로 비교해 하나로 정해요.
// 화면에는 예보 이름이나 개수를 보여 주지 않아요. 무료 Open-Meteo(키 없음, 비상업 무료, CC BY 4.0)에서 받아요.
// 인터넷이 없거나 못 받으면 날씨 칸을 조용히 숨겨요. 받은 날씨는 1시간 동안 그 기기에 넣어 두고 다시 써요.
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
    <p class="wx-src">날씨 예보 모델 여러 개를 비교해서 정했어요 · 자료 <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></p>`;
  const daysEl = box.querySelector('.wx-days');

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
  function draw(days) {
    const today = seoulDate(Date.now()), tmr = seoulDate(Date.now() + 864e5);
    days = (days || []).filter(d => d.day >= today).slice(0, 7);
    if (!days.length) return false;
    daysEl.innerHTML = days.map(d => {
      const [ic, word] = LOOK[d.k] || LOOK.cloud;
      const wd = DAYS[new Date(d.day + 'T12:00:00Z').getUTCDay()];
      const label = d.day === today ? '오늘' : d.day === tmr ? '내일' : wd;
      const temp = d.lo === d.hi ? `${d.hi}°` : `${d.lo}~${d.hi}°`;
      return `<div class="wx-d${d.day === today ? ' now' : ''}" aria-label="${label} ${word}${d.wind ? ', 바람 셈' : ''}, ${temp}">
        <b>${label}</b><i aria-hidden="true">${ic}</i><span>${word}</span><em>${temp}</em>${d.wind ? '<small>💨 바람 셈</small>' : ''}</div>`;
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

  box.querySelector('.wx-chips').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]');
    if (!b || b.dataset.v === venue.id) return;
    venue = VENUES.find(v => v.id === b.dataset.v) || venue;
    ls.set(K_V, venue.id);
    box.querySelectorAll('.wx-chips button').forEach(x => x.setAttribute('aria-pressed', x === b));
    load();
  });
  window.addEventListener('online', () => { if (box.hidden) load(); });
  load();
})();
