// 대세 월·연 결산 카드. 리포트의 '결산' 버튼이 보드를 board/#recap=이니셜&2026-11 (또는 #recap=team&2026) 으로 열면
// 보드가 이 파일을 받아서 window.DaeseRecap.open(api, 원하는 것)을 불러요. 보드가 받은 기록과 배지 계산을 그대로 써요.
// 숫자는 리포트와 같은 방법으로 세요: 훈련한 날, 기록 수, 개인 최고 기록(그 전 모든 기록보다 좋아진 항목).
(() => {
const TOOL = {   // 짧은 이름, 아이콘, 결산에서 보는 항목 (리포트와 같은 항목)
  '미터': ['페달', 'meter', ['최대 파워(W)', '평균 파워(W)']],
  '힐타임': ['스타트힐', 'hilltime', ['힐 타임(초)']],
  '게이트': ['게이트', 'gate', ['반응 시간(초)']],
  '랩타임': ['랩타임', 'laptime', ['가장 빠른 랩(초)']],
  '폼': ['자세', 'form', ['360도 힘 고르기(%)']],
  '웨이트': ['웨이트', 'weight', ['제자리 멀리뛰기(cm)', '점프 스쿼트(회)', '푸시업(회)', '플랭크(초)', '윗몸일으키기(회)', '벽 앉기(초)', '1분 버피(회)']],
};
const ORDER = Object.keys(TOOL);
let A = null, W = null, box = null, idx = 0, cards = [], seenAnim = new Set(), shotFn = null;

const CSS = `
.rcp{position:fixed;inset:0;z-index:35;background:#000;color:#f4f4f4;display:flex;flex-direction:column;font:15px/1.45 "Noto Sans KR",system-ui,sans-serif;word-break:keep-all;overflow-wrap:break-word}
.rcp *{box-sizing:border-box;min-width:0}
.rcpTop{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) 8px calc(10px + env(safe-area-inset-left))}
.rcpTop a{flex:none;display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border-radius:12px;background:#1f1f1f;color:#f4f4f4;text-decoration:none;font-weight:700;font-size:14px;white-space:nowrap}
.rcpTop b{flex:1;font:400 19px/1.2 "Black Han Sans","Noto Sans KR",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rcpTop span{flex:none;color:#a6a6a6;font:700 15px "Barlow Condensed","Noto Sans KR",sans-serif}
.rcpTrack{flex:1;display:flex;gap:14px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;padding:4px calc(50vw - var(--cw)/2) 6px;scrollbar-width:none;--cw:min(88vw,420px);outline:0}
.rcpTrack::-webkit-scrollbar{display:none}
.rc{flex:0 0 var(--cw);scroll-snap-align:center;scroll-snap-stop:always;height:100%;max-height:720px;align-self:center;border-radius:24px;background:linear-gradient(165deg,#1d1d1d,#0a0a0a 70%);border:1px solid #262626;padding:20px 20px 18px;display:flex;flex-direction:column;gap:12px;overflow-y:auto;transition:opacity .3s,transform .3s;opacity:.4;transform:scale(.96)}
.rc.on{opacity:1;transform:none}
.rc .eb{font:700 13px "Noto Sans KR",sans-serif;color:#a6a6a6;letter-spacing:.3px}
.rc h3.pk{color:#ff3d9a}
.rc h3{margin:0;font:400 27px/1.2 "Black Han Sans","Noto Sans KR",sans-serif}
.rc .big{color:#ff3d9a;font:800 104px/.9 "Barlow Condensed","Noto Sans KR",sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-1px}
.rc .big small{font:700 22px "Noto Sans KR",sans-serif;margin-left:4px;letter-spacing:0;color:#f4f4f4}
.rc .sub{color:#a6a6a6;font-size:14px;margin:0}
.rc .vs{font-weight:700;font-size:14px}
.rc .up{color:#f4f4f4}.rc .dn{color:#8f8f8f}
.rc .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rc .st{background:#161616;border-radius:14px;padding:10px 12px}
.rc .st span{display:block;color:#a6a6a6;font-size:12.5px}
.rc .st b{display:block;font:800 44px/1 "Barlow Condensed","Noto Sans KR",sans-serif;font-variant-numeric:tabular-nums}
.rc .st b small{font:700 14px "Noto Sans KR",sans-serif;margin-left:2px}
.rc var{font-style:normal}
.rc .st i{display:block;font-style:normal;font-size:12px;font-weight:700}
.rc .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:auto}
.rc .cal div{aspect-ratio:1;border-radius:7px;background:#0d0d0d;color:#555;display:flex;align-items:center;justify-content:center;font:700 13px "Barlow Condensed",sans-serif}
.rc .cal .w{background:none;color:#7a7a7a;font:400 11px "Noto Sans KR",sans-serif;aspect-ratio:auto}
.rc .cal .on{background:#e9e9e9;color:#000}
.rc .cal .of{box-shadow:inset 0 0 0 3px #40d9ff}
.rc .bars{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;align-items:end;height:120px;margin-top:auto}
.rc .bars div{height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:2px}
.rc .bars s{display:block;width:100%;border-radius:5px 5px 2px 2px;background:#5c5c5c;text-decoration:none;min-height:2px}
.rc .bars .hi s{background:#f4f4f4}
.rc .bars b{font:800 13px "Barlow Condensed",sans-serif}
.rc .bars span{font-size:10px;color:#a6a6a6}
.rc .tl{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:center}
.rc .tl img{width:34px;height:34px;border-radius:9px;background:#d5d5d5;padding:5px;filter:invert(1)}
.rc .tl .bar{height:12px;background:#0d0d0d;border-radius:5px;overflow:hidden;margin-top:4px}
.rc .tl .bar s{display:block;height:100%;background:#5c5c5c;text-decoration:none;border-radius:5px}
.rc .tl.top .bar s{background:#f4f4f4}
.rc .tl em{font-style:normal;font-weight:700}
.rc .tl b{font:800 26px "Barlow Condensed",sans-serif}
.rc .tl b small{font:700 13px "Noto Sans KR",sans-serif;color:#a6a6a6}
.rc .hero{display:flex;gap:12px;align-items:center}
.rc .hero h3.pk{color:#ff3d9a}
.rc .hero img{width:64px;height:64px;border-radius:16px;background:#d5d5d5;padding:9px;filter:invert(1);flex:none}
.rc .ft{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.rc .ft .a{font:800 40px "Barlow Condensed",sans-serif;color:#8f8f8f;text-decoration:line-through;text-decoration-thickness:2px}
.rc .ft .ar{color:#7a7a7a;font-size:22px}
.rc .ft .b{font:800 64px/1 "Barlow Condensed",sans-serif;color:#ff3d9a}
.rc .ft .b small{color:#a6a6a6}
.rc .ft small{font:700 16px "Noto Sans KR",sans-serif;color:#a6a6a6}
.rc .pill{align-self:flex-start;background:#2a2a2a;border-radius:999px;padding:5px 12px;font-weight:700;font-size:14px}
.rc .list{display:grid;gap:6px}
.rc .list div{display:flex;align-items:center;gap:10px;background:#141414;border-radius:12px;padding:8px 12px}
.rc .list .nm{flex:1;font-weight:700}
.rc .list .nm small{display:block;font-weight:400;font-size:12px;color:#a6a6a6}
.rc .list .ini{font:800 24px "Barlow Condensed",sans-serif;letter-spacing:.5px}
.rc .list .me .ini{color:#40d9ff}
.rc .list .v{font:800 26px "Barlow Condensed",sans-serif;white-space:nowrap}
.rc .list .v small{font:700 12px "Noto Sans KR",sans-serif;color:#a6a6a6;margin-left:2px}
.rc .tag{background:#40d9ff;color:#000;border-radius:6px;font:700 11px "Noto Sans KR",sans-serif;padding:1px 6px;margin-left:6px;vertical-align:2px}
.rc .bdg{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}
.rc .bdg span{background:#1f1533;border-radius:14px;padding:10px 6px;text-align:center;font-weight:700;font-size:13px;line-height:1.25}
.rc .bdg i{display:block;font-style:normal;font-size:34px;line-height:1.1;margin-bottom:4px}
.rc.cover{justify-content:center;text-align:center;gap:14px}
.rc.cover img{width:min(70%,240px);margin:0 auto}
.rc.cover .who{color:#ff3d9a;font:800 84px/.95 "Barlow Condensed","Black Han Sans",sans-serif;letter-spacing:1px}
.rc.cover .who.team{font:400 54px/1.1 "Black Han Sans","Noto Sans KR",sans-serif}
.rc.cover h3{font-size:30px}
.rc.cover .hint{color:#a6a6a6;font-size:14px;margin-top:6px}
.rc.end{gap:10px}
.rc.end .go{min-height:52px;border-radius:14px;border:0;background:#ff3d9a;color:#000;font:700 17px "Noto Sans KR",sans-serif;cursor:pointer}
.rc.end .sm{display:grid;gap:6px;background:#141414;border-radius:14px;padding:12px 14px;font-size:14.5px}
.rc.end .sm b{font:800 22px "Barlow Condensed",sans-serif}
.rcpNav{display:flex;align-items:center;justify-content:center;gap:10px;padding:6px 10px calc(10px + env(safe-area-inset-bottom))}
.rcpNav button{min-width:48px;min-height:44px;border-radius:12px;border:1px solid #444;background:#1f1f1f;color:#f4f4f4;font:700 16px sans-serif;cursor:pointer}
.rcpNav button:disabled{opacity:.3;cursor:default}
.rcpDots{display:flex;gap:6px}
.rcpDots i{width:8px;height:8px;border-radius:50%;background:#444}
.rcpDots i.on{background:#f4f4f4;width:20px;border-radius:4px}
.rcpMsg{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:20px;color:#a6a6a6}
@media (max-height:520px){.rc{padding:14px 16px;gap:8px}.rc .big{font-size:72px}.rc h3{font-size:22px}.rc .cal{display:none}.rc .bars{height:70px}.rc.cover img{display:none}.rc.cover .who{font-size:60px}.rcpTop{padding-top:calc(4px + env(safe-area-inset-top));padding-bottom:4px}.rcpNav{padding-bottom:calc(4px + env(safe-area-inset-bottom))}}
@media (max-width:360px){.rc{padding:16px 14px}.rc .big{font-size:88px}.rc .st b{font-size:38px}}
@media (prefers-reduced-motion:reduce){.rc{transition:none}}
`;

// ---------- 기간 ----------
const pad = n => String(n).padStart(2, '0');
const per = w => w.m == null ? [new Date(w.y, 0, 1), new Date(w.y + 1, 0, 1)] : [new Date(w.y, w.m, 1), new Date(w.y, w.m + 1, 1)];
const perName = w => w.m == null ? `${w.y}년` : `${w.m + 1}월`;
const perLong = w => w.m == null ? `${w.y}년` : `${w.y}년 ${w.m + 1}월`;
const prevWord = w => w.m == null ? '작년' : '지난달';
// 진행 중인 달·해는 지난달(작년)도 같은 날짜까지만 잘라 비교해요 (리포트와 같아요)
function prevOf(w, [s, e]) {
  const q = w.m == null ? [new Date(w.y - 1, 0, 1), new Date(w.y, 0, 1)] : [new Date(w.y, w.m - 1, 1), s];
  const now = new Date();
  if (e <= now) return q;
  const cut = w.m == null ? new Date(w.y - 1, now.getMonth(), now.getDate() + 1) : new Date(q[0].getFullYear(), q[0].getMonth(), now.getDate() + 1);
  return [q[0], cut < q[1] ? cut : q[1]];
}
const inR = (recs, [s, e]) => recs.filter(o => o.at >= s && o.at < e);
const num = v => typeof v === 'number' && isFinite(v) && v > 0;
const short = n => (TOOL[n] || [])[0] || ((A.META[n] || {}).label || n).replace(/^대세 /, '');
const icon = n => (TOOL[n] || [])[1] || 'board';
const keysOf = n => (TOOL[n] || [])[2] || [(A.META[n] || {}).main].filter(Boolean);
const low = (n, k) => A.lowBetter(n, k);
const fmt = (k, v) => A.fmt(k, v);
const uw = k => { const u = A.unit(k); return u === '초' || u === '회' || u === 'cm' || u === '%' || u === 'W' ? u : u ? ' ' + u : ''; };
const best = (n, k, recs) => { let b = null; for (const o of recs) { const v = o.v[k]; if (num(v) && (b == null || (low(n, k) ? v < b : v > b))) b = v; } return b; };
const bestWho = (n, k, recs) => { let b = null, who = []; for (const o of recs) { const v = o.v[k]; if (!num(v)) continue; if (b == null || (low(n, k) ? v < b : v > b)) { b = v; who = [o.rider]; } else if (v === b && !who.includes(o.rider)) who.push(o.rider); } return b == null ? null : { v: b, who }; };
const dayKey = d => A.dayKey(d);
const daysOf = recs => new Set(recs.map(o => dayKey(o.at)));
function longestRun(keys) {
  const d = [...keys].sort(); let run = 0, bestRun = 0, prev = null;
  for (const k of d) { const t = new Date(k + 'T12:00:00').getTime(); run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; bestRun = Math.max(bestRun, run); prev = t; }
  return bestRun;
}
const vsTxt = (a, b, u, w, sm) => { const d = a - b, st = sm ? ' style="font-size:12px;display:block"' : ''; return d === 0 ? `<span class="vs"${st}>${prevWord(w)}과 같아요</span>` : `<span class="vs ${d > 0 ? 'up' : 'dn'}"${st}>${prevWord(w)}보다 ${d > 0 ? '+' : '−'}${Math.abs(d)}${u}</span>`; };
const esc = s => A.esc(s);
const N = (n, u) => `<b><var data-n="${n}">${n}</var>${u ? `<small>${esc(u)}</small>` : ''}</b>`;
const bigN = (n, u) => `<div class="big"><span data-n="${n}">${n}</span><small>${esc(u)}</small></div>`;

// 대회 (races.json): 기간 안의 줄
function raceRows([s, e], r) {
  const j = A.races(); if (!j || !j.rows || A.demo()) return [];
  const h = j.headers, ix = k => h.indexOf(k);
  return j.rows.map(x => ({ at: new Date(x[0] + 'T12:00:00+09:00'), r: x[1], name: x[ix('대회')], place: x[ix('경기장')], rank: x[ix('순위(위)')] }))
    .filter(x => x.at >= s && x.at < e && (!r || x.r === r)).sort((a, b) => a.at - b.at);
}
const medal = k => ['', '🥇', '🥈', '🥉'][k] || '';

// ---------- 한 아이 ----------
function kid(r, w) {
  const P = per(w), Q = prevOf(w, P), apps = A.apps();
  const R = apps.map(a => ({ n: a.name, recs: a.recs.filter(o => o.rider === r) })).filter(x => x.recs.length);
  const pAll = R.flatMap(x => inR(x.recs, P)), qAll = R.flatMap(x => inR(x.recs, Q));
  const dP = daysOf(pAll), dQ = daysOf(qAll);
  const tools = R.map(x => ({ n: x.n, c: inR(x.recs, P).length, d: daysOf(inR(x.recs, P)).size })).filter(x => x.c).sort((a, b) => b.c - a.c || ORDER.indexOf(a.n) - ORDER.indexOf(b.n));
  // 개인 최고 기록: 이 기간 최고가 그 전 모든 기록보다 좋아진 항목. 그중 가장 많이 좋아진(%) 것이 '가장 좋아진 기록'
  let pbs = 0, top = null, firsts = 0;
  for (const x of R) {
    const before = x.recs.filter(o => o.at < P[0]), during = inR(x.recs, P);
    for (const k of keysOf(x.n)) {
      const a = best(x.n, k, during), b = best(x.n, k, before);
      if (a == null) continue;
      if (b == null) { firsts++; continue; }
      if (low(x.n, k) ? a < b : a > b) { pbs++; const pc = Math.abs(a - b) / b; if (fmt(k, a) !== fmt(k, b) && (!top || pc > top.pc)) top = { n: x.n, k, a, b, pc }; }   // 보이는 숫자가 같으면(0.00초 차이) 고르지 않아요
    }
  }
  const qPbs = (() => { let c = 0; for (const x of R) { const before = x.recs.filter(o => o.at < Q[0]), during = inR(x.recs, Q); for (const k of keysOf(x.n)) { const a = best(x.n, k, during), b = best(x.n, k, before); if (a != null && b != null && (low(x.n, k) ? a < b : a > b)) c++; } } return c; })();
  // 좋아진 기록이 없으면 가장 많이 한 도구의 이번 최고 기록을 보여 줘요
  let bestHere = null;
  if (!top && tools.length) { const n = tools[0].n, k = keysOf(n).find(k => best(n, k, inR(R.find(x => x.n === n).recs, P)) != null); if (k) bestHere = { n, k, v: best(n, k, inR(R.find(x => x.n === n).recs, P)) }; }
  // 배지: 그 폰의 우리 아이만 (관리 모드는 모두). 기간에 새로 받은 배지 = 끝날 때 − 시작할 때
  let badges = null, total = 0;
  if (A.badgeOk(r)) {
    const end = endT(P), b0 = A.badgesAt(P[0].getTime()).ever.get(r) || new Set(), b1 = A.badgesAt(end).ever.get(r) || new Set();
    badges = A.BADGES.filter(B => b1.has(B.n) && !b0.has(B.n)); total = b1.size;
  }
  return { r, w, P, Q, pAll, dP, dQ, qAll, tools, pbs, qPbs, top, firsts, bestHere, run: longestRun(dP), badges, total, races: raceRows(P, r) };
}
// 진행 중인 기간은 지금까지 (분 단위로 맞춰서 같은 계산을 여러 번 안 해요)
const endT = P => Math.min(P[1].getTime(), Math.floor(Date.now() / 6e4) * 6e4 + 6e4);

// ---------- 팀 전체 ----------
function team(w) {
  const P = per(w), Q = prevOf(w, P), apps = A.apps();
  const pAll = apps.flatMap(a => inR(a.recs, P)), qAll = apps.flatMap(a => inR(a.recs, Q));
  const riders = [...new Set(pAll.map(o => o.rider))], qRiders = new Set(qAll.map(o => o.rider));
  const per1 = riders.map(r => ({ r, d: daysOf(pAll.filter(o => o.rider === r)).size, c: pAll.filter(o => o.rider === r).length })).sort((a, b) => b.d - a.d || b.c - a.c || a.r.localeCompare(b.r));
  // 공식훈련 날 (수·토·일 3시간 안에 4명 이상): 보드의 개근상과 같은 계산
  const pres = A.badgesAt(endT(P)).present, s0 = dayKey(P[0]), e0 = dayKey(new Date(P[1] - 864e5));
  const off = [...pres.keys()].filter(k => k >= s0 && k <= e0).sort();
  const att = new Map(); off.forEach(k => pres.get(k).forEach(r => att.set(r, (att.get(r) || 0) + 1)));
  const perfect = off.length >= 2 ? [...att].filter(([, n]) => n === off.length).map(([r]) => r).sort() : [];
  const attTop = [...att].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  // 이번 기간 팀 최고 기록 (도구마다 대표 항목). 그 전 팀 기록보다 좋으면 '팀 신기록'
  const recs = [];
  for (const n of ORDER) {
    const a = apps.find(x => x.name === n); if (!a) continue;
    const k = (A.META[n] || {}).main || keysOf(n)[0], here = bestWho(n, k, inR(a.recs, P)); if (!here) continue;
    const before = best(n, k, a.recs.filter(o => o.at < P[0]));
    recs.push({ n, k, v: here.v, who: here.who, rec: before != null && (low(n, k) ? here.v < before : here.v > before) });
  }
  return { w, P, Q, pAll, qAll, riders, qRiders, per1, off, perfect, attTop, recs, days: daysOf(pAll), qDays: daysOf(qAll), races: raceRows(P) };
}

// ---------- 카드 ----------
const card = (cls, html) => `<section class="rc ${cls || ''}">${html}</section>`;
function calHtml(w, keys, mark) {
  if (w.m == null) {
    const c = Array.from({ length: 12 }, (_, i) => [...keys].filter(k => +k.slice(5, 7) === i + 1).length), mx = Math.max(1, ...c), hi = Math.max(...c);
    return '<div class="bars">' + c.map((v, i) => `<div class="${v && v === hi ? 'hi' : ''}"><b>${v || ''}</b><s style="height:${v ? Math.max(6, v / mx * 100) : 2}%"></s><span>${i + 1}</span></div>`).join('') + '</div>';
  }
  const first = new Date(w.y, w.m, 1).getDay(), last = new Date(w.y, w.m + 1, 0).getDate();
  let h = '일월화수목금토'.split('').map(x => `<div class="w">${x}</div>`).join('') + '<div></div>'.repeat(first);
  for (let d = 1; d <= last; d++) { const k = `${w.y}-${pad(w.m + 1)}-${pad(d)}`; h += `<div class="${keys.has(k) ? 'on' : ''}${mark && mark.has(k) ? ' of' : ''}">${d}</div>`; }
  return '<div class="cal">' + h + '</div>';
}
const coverHtml = (who, w, isTeam, cur) => card('cover', `<img src="../icons/logo-jump.webp" alt="">` +
  `<div class="eb">대세 연구소 결산</div><div class="who${isTeam ? ' team' : ''}">${esc(who)}</div><h3>${perLong(w)} 결산${cur ? ' <small style="font-size:15px;color:#a6a6a6">(지금까지)</small>' : ''}</h3>` +
  `<p class="hint">옆으로 넘겨 보세요 →</p>`);

function kidCards(K) {
  const w = K.w, out = [], cur = K.P[1] > new Date();
  out.push(coverHtml(K.r, w, false, cur));
  if (!K.pAll.length) { out.push(card('', `<div class="eb">${perLong(w)}</div><h3>이번엔 기록이 없어요</h3><p class="sub">다음 결산에서 만나요! 훈련하고 저장하면 여기에 쌓여요.</p>`)); return out; }
  out.push(card('', `<div class="eb">훈련한 날</div>${bigN(K.dP.size, '일')}${vsTxt(K.dP.size, K.dQ.size, '일', w)}` +
    `<div class="grid2"><div class="st"><span>기록</span>${N(K.pAll.length, '번')}${vsTxt(K.pAll.length, K.qAll.length, '번', w, 1)}</div><div class="st"><span>가장 길게 이어서</span>${N(K.run, '일')}<i style="color:#a6a6a6">연달아 훈련</i></div></div>` +
    calHtml(w, K.dP)));
  const mx = K.tools[0].c;
  out.push(card('', `<div class="eb">가장 많이 한 도구</div><div class="hero"><img src="../icons/${icon(K.tools[0].n)}.svg" alt=""><div><h3 class="pk">${esc(short(K.tools[0].n))}</h3><p class="sub">${K.tools[0].c}번 · ${K.tools[0].d}일</p></div></div>` +
    `<div style="display:grid;gap:10px;margin-top:6px">${K.tools.slice(0, 6).map((t, i) => `<div class="tl${i === 0 ? ' top' : ''}"><img src="../icons/${icon(t.n)}.svg" alt=""><div><em>${esc(short(t.n))}</em><div class="bar"><s style="width:${t.c / mx * 100}%"></s></div></div><b>${t.c}<small>번</small></b></div>`).join('')}</div>`));
  if (K.top) {
    const t = K.top, d = Math.abs(t.a - t.b), sec = A.unit(t.k) === '초' && low(t.n, t.k);
    out.push(card('', `<div class="eb">가장 좋아진 기록</div><div class="hero"><img src="../icons/${icon(t.n)}.svg" alt=""><div><h3>${esc(short(t.n))}</h3><p class="sub">${esc(A.bare(t.k))}${low(t.n, t.k) ? ' · 작을수록 좋아요' : ''}</p></div></div>` +
      `<div class="ft"><span class="a">${fmt(t.k, t.b)}</span><span class="ar">→</span><span class="b">${fmt(t.k, t.a)}<small>${esc(uw(t.k))}</small></span></div>` +
      `<span class="pill">${sec ? `${fmt(t.k, d)}초 빨라졌어요` : `${fmt(t.k, d)}${esc(uw(t.k))} 늘었어요`} 🎉</span>` +
      `<div class="grid2" style="margin-top:auto"><div class="st"><span>개인 최고 기록</span>${N(K.pbs, '개')}${vsTxt(K.pbs, K.qPbs, '개', w, 1)}</div><div class="st"><span>처음 해 본 항목</span>${N(K.firsts, '개')}</div></div>` +
      `<p class="sub">이 기간 최고 기록을 그 전까지의 모든 기록과 비교했어요.</p>`));
  } else if (K.bestHere) {
    const b = K.bestHere;
    out.push(card('', `<div class="eb">이번 최고 기록</div><div class="hero"><img src="../icons/${icon(b.n)}.svg" alt=""><div><h3>${esc(short(b.n))}</h3><p class="sub">${esc(A.bare(b.k))}</p></div></div>` +
      `<div class="ft"><span class="b">${fmt(b.k, b.v)}<small>${esc(uw(b.k))}</small></span></div>` +
      `<p class="sub">${K.firsts ? '처음 남긴 기록이 많아요. 다음 결산부터 얼마나 좋아졌는지 보여 줄게요.' : '이번엔 예전 최고 기록을 넘지 못했어요. 다음엔 넘어 봐요!'}</p>`));
  }
  if (K.badges || K.races.length) {
    const rs = K.races, med = rs.filter(x => x.rank >= 1 && x.rank <= 3);
    out.push(card('', `<div class="eb">${K.badges ? '새로 받은 배지' : '나간 대회'}</div>` +
      (K.badges ? (K.badges.length ? `${bigN(K.badges.length, '개')}<div class="bdg">${K.badges.slice(0, 9).map(B => `<span><i>${B.e}</i>${esc(B.n)}</span>`).join('')}</div>${K.badges.length > 9 ? `<p class="sub">외 ${K.badges.length - 9}개</p>` : ''}` : '<h3>이번엔 새 배지가 없어요</h3><p class="sub">다음 결산에서 만나요!</p>') + `<p class="sub">지금까지 모은 배지 ${K.total}개</p>` : '') +
      (rs.length ? `<div class="list" style="margin-top:auto">${rs.slice(0, 4).map(x => `<div><span class="nm">${esc(x.name || '대회')}<small>${x.at.getMonth() + 1}/${x.at.getDate()} · ${esc(x.place || '')}</small></span><span class="v">${typeof x.rank === 'number' ? medal(x.rank) + x.rank + '<small>위</small>' : '–'}</span></div>`).join('')}</div>${rs.length > 4 ? `<p class="sub">대회 ${rs.length}번${med.length ? ` · 메달 ${med.length}개` : ''}</p>` : ''}` : '')));
  }
  out.push(endCard(K, false));
  return out;
}
function teamCards(T) {
  const w = T.w, out = [], cur = T.P[1] > new Date(), mine = mineSet();
  out.push(coverHtml('대세 팀', w, true, cur));
  if (!T.pAll.length) { out.push(card('', `<div class="eb">${perLong(w)}</div><h3>이번엔 팀 기록이 없어요</h3>`)); return out; }
  out.push(card('', `<div class="eb">팀 훈련한 날</div>${bigN(T.days.size, '일')}${vsTxt(T.days.size, T.qDays.size, '일', w)}` +
    `<div class="grid2"><div class="st"><span>공식훈련</span>${N(T.off.length, '번')}<i style="color:#a6a6a6">수·토·일 4명 넘게</i></div><div class="st"><span>훈련한 선수</span>${N(T.riders.length, '명')}<i style="color:#a6a6a6">기록 ${T.pAll.length}번</i></div></div>` +
    calHtml(w, T.days, new Set(T.off)) + (w.m != null && T.off.length ? '<p class="sub">하늘색 테두리가 공식훈련 날이에요.</p>' : '')));
  const who = list => list.map(r => `<span${mine.has(r) ? ' style="color:#40d9ff"' : ''}>${esc(r)}</span>`).join(', ');
  out.push(card('', `<div class="eb">가장 열심히</div>` +
    (T.perfect.length ? `<h3 class="pk">🎓 개근 ${who(T.perfect)}</h3><p class="sub">공식훈련 ${T.off.length}번을 한 번도 안 빠졌어요.</p>` : T.off.length ? `<h3>공식훈련 많이 나온 아이</h3><p class="sub">${T.attTop.slice(0, 3).map(([r, n]) => `${esc(r)} ${n}번`).join(' · ')} (공식훈련 ${T.off.length}번)</p>` : '<h3>훈련한 날이 많은 아이</h3>') +
    `<div class="list">${T.per1.slice(0, 5).map(x => { const rk = 1 + T.per1.filter(y => y.d > x.d).length; return `<div class="${mine.has(x.r) ? 'me' : ''}"><span class="v" style="color:${rk === 1 ? '#f4f4f4' : '#7a7a7a'};min-width:22px">${rk}</span><span class="ini">${esc(x.r)}</span><span class="nm"><small>기록 ${x.c}번</small></span><span class="v"${rk === 1 ? ' style="color:#ff3d9a"' : ''}>${x.d}<small>일</small></span></div>`; }).join('')}</div>` + (T.per1.length > 1 ? '<p class="sub">같은 날수면 같은 순위예요.</p>' : '')));
  if (T.recs.length) out.push(card('', `<div class="eb">이번 팀 최고 기록</div><h3>도구마다 1등</h3>` +
    `<div class="list">${T.recs.map(x => `<div><img src="../icons/${icon(x.n)}.svg" alt="" style="width:28px;height:28px;border-radius:8px;background:#d5d5d5;padding:4px;filter:invert(1)"><span class="nm">${esc(short(x.n))}${x.rec ? '<span class="tag">팀 신기록</span>' : ''}<small>${esc(A.bare(x.k))} · ${who(x.who.slice(0, 3))}</small></span><span class="v">${fmt(x.k, x.v)}<small>${esc(uw(x.k))}</small></span></div>`).join('')}</div>` +
    `<p class="sub" style="margin-top:auto">팀 신기록은 이 기간 전까지 팀의 모든 기록보다 좋아진 거예요.</p>`));
  if (T.races.length) {
    const ev = new Map(); T.races.forEach(x => { const k = x.at.getTime() + '|' + x.name; if (!ev.has(k)) ev.set(k, { at: x.at, name: x.name, place: x.place, rs: [] }); ev.get(k).rs.push(x); });
    const med = T.races.filter(x => x.rank >= 1 && x.rank <= 3);
    out.push(card('', `<div class="eb">나간 대회</div>${bigN(ev.size, '번')}<p class="sub">메달 ${med.length}개 ${med.map(x => medal(x.rank)).join('')}</p>` +
      `<div class="list" style="margin-top:auto">${[...ev.values()].slice(-4).map(x => { const b = x.rs.filter(y => typeof y.rank === 'number').sort((a, c) => a.rank - c.rank)[0]; return `<div><span class="nm">${esc(x.name || '대회')}<small>${x.at.getMonth() + 1}/${x.at.getDate()} · ${esc(x.place || '')} · 우리 팀 ${x.rs.length}명</small></span><span class="v">${b ? medal(b.rank) + b.rank + `<small>위 ${esc(b.r)}</small>` : '–'}</span></div>`; }).join('')}</div>`));
  }
  out.push(endCard(T, true));
  return out;
}
function endCard(X, isTeam) {
  const w = X.w;
  const lines = isTeam
    ? [['팀 훈련한 날', X.days.size + '일'], ['공식훈련', X.off.length + '번'], ['훈련한 선수', X.riders.length + '명'], ['개근', X.perfect.length ? X.perfect.join(', ') : '–']]
    : [['훈련한 날', X.dP.size + '일'], ['기록', X.pAll.length + '번'], ['개인 최고 기록', X.pbs + '개'], X.badges ? ['새 배지', X.badges.length + '개'] : ['가장 많이 한 도구', short(X.tools[0].n)]];
  return card('end', `<div class="eb">${perLong(w)} 결산 한 장</div><h3>${isTeam ? '대세 팀' : esc(X.r)}, 수고했어요!</h3>` +
    `<div class="sm">${lines.map(([a, b]) => `<div style="display:flex;justify-content:space-between;gap:10px"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>` +
    `<p class="sub">한 장 그림으로 만들어서 사진으로 저장하거나 단톡방에 보낼 수 있어요. 이니셜과 숫자만 들어가요.</p>` +
    `<button class="go" type="button" data-shot>그림으로 만들기</button>`);
}
const mineSet = () => new Set((A.D.kids ? A.D.kids() : []).concat(A.D.rider() || []));

// ---------- 한 장 그림 (1080×1350) ----------
async function makeShot(X, isTeam) {
  const D = A.D, Wd = 1080, H = 1350, P0 = 70;
  try { await Promise.all(['400 40px "Black Han Sans"', '800 40px "Barlow Condensed"', '700 30px "Noto Sans KR"', '400 30px "Noto Sans KR"'].map(f => document.fonts.load(f))); } catch (e) {}
  const c = document.createElement('canvas'); c.width = Wd; c.height = H;
  const g = c.getContext('2d'), BH = '"Black Han Sans","Noto Sans KR",sans-serif', NUM = '"Barlow Condensed","Noto Sans KR",sans-serif', KR = '"Noto Sans KR",sans-serif';
  const fit = (t, font, size, maxW) => { let s = size; do { g.font = font.replace('#', s + 'px'); if (g.measureText(t).width <= maxW) break; s -= 2; } while (s > 14); return s; };
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#1d1d1d'); grd.addColorStop(.6, '#050505'); g.fillStyle = grd; g.fillRect(0, 0, Wd, H);
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#a6a6a6'; g.font = `700 30px ${KR}`; g.fillText('대전BMX유소년팀 · 대세 연구소', P0, 92);
  const title = isTeam ? '대세 팀' : X.r;
  g.fillStyle = '#ff3d9a'; fit(title, isTeam ? `400 # ${BH}` : `800 # ${NUM}`, isTeam ? 110 : 170, Wd - P0 * 2); g.fillText(title, P0, isTeam ? 220 : 240);
  g.fillStyle = '#f4f4f4'; g.font = `400 62px ${BH}`; g.fillText(`${perLong(X.w)} 결산${X.P[1] > new Date() ? ' (지금까지)' : ''}`, P0, isTeam ? 310 : 330);
  // 숫자 칸 4개
  const stats = isTeam
    ? [['팀 훈련한 날', X.days.size, '일'], ['공식훈련', X.off.length, '번'], ['훈련한 선수', X.riders.length, '명'], ['팀 기록', X.pAll.length, '번']]
    : [['훈련한 날', X.dP.size, '일'], ['기록', X.pAll.length, '번'], ['개인 최고 기록', X.pbs, '개'], X.badges ? ['새 배지', X.badges.length, '개'] : ['가장 길게 연달아', X.run, '일']];
  const bw = (Wd - P0 * 2 - 24) / 2, bh = 200; let y = 380;
  stats.forEach(([t, n, u], i) => {
    const x = P0 + (i % 2) * (bw + 24), yy = y + Math.floor(i / 2) * (bh + 24);
    g.fillStyle = '#161616'; A.rr(g, x, yy, bw, bh, 26); g.fill();
    g.fillStyle = '#a6a6a6'; g.font = `700 30px ${KR}`; g.fillText(t, x + 30, yy + 54);
    g.fillStyle = '#f4f4f4'; g.font = `800 120px ${NUM}`; g.fillText(String(n), x + 28, yy + 172);
    const nw = g.measureText(String(n)).width; g.fillStyle = '#a6a6a6'; g.font = `700 36px ${KR}`; g.fillText(u, x + 40 + nw, yy + 170);
  });
  y += bh * 2 + 24 + 70;
  const row = (label, text, sub, color) => {
    g.fillStyle = '#a6a6a6'; g.font = `700 30px ${KR}`; g.fillText(label, P0, y);
    g.fillStyle = color || '#f4f4f4'; fit(text, `400 # ${BH}`, 56, Wd - P0 * 2); g.fillText(text, P0, y + 70);
    if (sub) { g.fillStyle = '#8f8f8f'; fit(sub, `400 # ${KR}`, 30, Wd - P0 * 2); g.fillText(sub, P0, y + 118); }
    y += sub ? 180 : 135;
  };
  if (isTeam) {
    if (X.perfect.length) row('개근', `🎓 ${X.perfect.join(' · ')}`, `공식훈련 ${X.off.length}번 모두 나왔어요`);
    else if (X.per1.length) row('가장 많이 훈련한 선수', X.per1.slice(0, 3).map(x => `${x.r} ${x.d}일`).join(' · '));
    const r2 = X.recs.slice(0, 3);
    if (r2.length) { g.fillStyle = '#a6a6a6'; g.font = `700 30px ${KR}`; g.fillText('이번 팀 최고 기록', P0, y); y += 20;
      r2.forEach(x => { g.fillStyle = '#141414'; A.rr(g, P0, y, Wd - P0 * 2, 76, 18); g.fill();
        g.fillStyle = '#f4f4f4'; g.font = `400 36px ${BH}`; g.fillText(short(x.n), P0 + 26, y + 51);
        g.fillStyle = '#a6a6a6'; g.font = `800 38px ${NUM}`; g.fillText(x.who.slice(0, 2).join(' '), P0 + 260, y + 52);
        g.textAlign = 'right'; g.fillStyle = x.rec ? '#40d9ff' : '#f4f4f4'; g.font = `800 48px ${NUM}`; g.fillText(fmt(x.k, x.v) + uw(x.k), Wd - P0 - 26, y + 54); g.textAlign = 'left';
        y += 88; });
    }
  } else {
    if (X.tools.length) row('가장 많이 한 도구', `${short(X.tools[0].n)} ${X.tools[0].c}번`, X.tools.slice(1, 4).map(t => `${short(t.n)} ${t.c}번`).join(' · '));
    if (X.top) { const t = X.top, d = Math.abs(t.a - t.b), sec = A.unit(t.k) === '초' && low(t.n, t.k);
      row('가장 좋아진 기록', `${short(t.n)} ${fmt(t.k, t.b)} → ${fmt(t.k, t.a)}${uw(t.k)}`, `${A.bare(t.k)} ${sec ? fmt(t.k, d) + '초 빨라졌어요' : fmt(t.k, d) + uw(t.k) + ' 늘었어요'}`, '#40d9ff'); }
    if (X.badges && X.badges.length && y < H - 260) { g.fillStyle = '#a6a6a6'; g.font = `700 30px ${KR}`; g.fillText('새로 받은 배지', P0, y); g.font = `64px ${KR}`; g.fillStyle = '#fff'; g.fillText(X.badges.slice(0, 10).map(B => B.e).join(' '), P0, y + 82); }
  }
  // 아래: 로고
  const emb = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = '../icons/logo-jump.webp'; });
  g.fillStyle = '#2a2a2a'; g.fillRect(P0, H - 150, Wd - P0 * 2, 2);
  const ex = emb ? P0 + 150 : P0; if (emb) g.drawImage(emb, P0, H - 126, 134, 76);
  g.fillStyle = '#f4f4f4'; g.font = `400 36px ${BH}`; g.fillText('대세 연구소', ex, H - 74);
  g.fillStyle = '#7a7a7a'; g.font = `400 26px ${KR}`; g.textAlign = 'right'; g.fillText('대세 리포트 · 결산', Wd - P0, H - 76); g.textAlign = 'left';
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) { D.toast('그림을 만들지 못했어요.'); return; }
  const tag = X.w.m == null ? `${X.w.y}` : `${X.w.y}-${pad(X.w.m + 1)}`;
  A.shot(blob, `대세-결산-${isTeam ? '팀' : X.r}-${tag}.png`, '이니셜과 숫자만 들어가요. 단톡방에 올리기 좋아요.');
}

// ---------- 화면 ----------
function reportUrl(want) {
  const p = new URLSearchParams(); p.set('r', want.r === 'team' ? 'team' : want.r);
  if (want.m == null) p.set('y', want.y); else p.set('m', `${want.y}-${pad(want.m + 1)}`);
  return '../report/?' + p + (A.demo() ? '&demo' : '');
}
function shell(want) {
  if (!document.getElementById('rcpCss')) { const st = document.createElement('style'); st.id = 'rcpCss'; st.textContent = CSS; document.head.appendChild(st); }
  if (!box) {
    box = document.createElement('div'); box.className = 'rcp'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '결산');
    box.innerHTML = '<div class="rcpTop"><a id="rcpBack" href="../report/">← 리포트</a><b id="rcpTitle"></b><span id="rcpN"></span></div><div class="rcpTrack" id="rcpTrack" tabindex="0"></div><div class="rcpNav"><button id="rcpPrev" aria-label="이전 카드">◀</button><div class="rcpDots" id="rcpDots"></div><button id="rcpNext" aria-label="다음 카드">▶</button></div>';
    document.body.appendChild(box);
    const tr = box.querySelector('#rcpTrack');
    tr.addEventListener('scroll', () => { const i = Math.round(tr.scrollLeft / (cards[0] ? cards[0].offsetWidth + 14 : 1)); if (i !== idx) setIdx(i, false); }, { passive: true });
    // 화면 크기가 바뀌면(폰 돌리기, 창 크기) 보던 카드로 다시 맞춰요
    let rz = 0, k = 0; const keep = () => { if (!rz) k = idx; clearTimeout(rz); rz = setTimeout(() => { rz = 0; if (!box.hidden && cards[0]) { tr.scrollTo({ left: k * (cards[0].offsetWidth + 14), behavior: 'auto' }); setIdx(k, false); } }, 120); };
    addEventListener('resize', keep); addEventListener('orientationchange', keep);
    box.querySelector('#rcpPrev').onclick = () => setIdx(idx - 1, true);
    box.querySelector('#rcpNext').onclick = () => setIdx(idx + 1, true);
    tr.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); setIdx(idx + 1, true); } if (e.key === 'ArrowLeft') { e.preventDefault(); setIdx(idx - 1, true); } });
    tr.addEventListener('click', e => { const b = e.target.closest('[data-shot]'); if (b && shotFn) { b.disabled = true; b.textContent = '만드는 중…'; Promise.resolve(shotFn()).finally(() => { b.disabled = false; b.textContent = '그림으로 만들기'; }); } });
    box.querySelector('#rcpBack').addEventListener('click', e => {
      // 리포트에서 들어왔으면 뒤로 가기 (리포트 자리 그대로)
      if (/\/report\//.test(document.referrer) && history.length > 1) { e.preventDefault(); history.back(); }
    });
  }
  box.hidden = false; document.documentElement.style.overflow = 'hidden';
  box.querySelector('#rcpBack').href = reportUrl(want);
  box.querySelector('#rcpTitle').textContent = `${want.r === 'team' ? '팀 전체' : want.r} ${perName(want)} 결산`;
}
function setIdx(i, scroll) {
  i = Math.max(0, Math.min(cards.length - 1, i)); idx = i;
  cards.forEach((c, j) => c.classList.toggle('on', j === i));
  box.querySelector('#rcpN').textContent = cards.length ? `${i + 1}/${cards.length}` : '';
  box.querySelector('#rcpDots').innerHTML = cards.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
  box.querySelector('#rcpPrev').disabled = i === 0; box.querySelector('#rcpNext').disabled = i >= cards.length - 1;
  if (scroll) { const tr = box.querySelector('#rcpTrack'); tr.scrollTo({ left: i * (cards[0].offsetWidth + 14), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  if (cards[i] && !seenAnim.has(i)) { seenAnim.add(i); countUp(cards[i]); }
}
function countUp(el) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.querySelectorAll('[data-n]').forEach(n => {
    const to = +n.dataset.n; if (!(to > 1)) return;
    let t0 = null; const dur = 700;
    const step = t => { if (t0 == null) t0 = t; const p = Math.min(1, Math.max(0, (t - t0) / dur)); n.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
    n.textContent = '0'; requestAnimationFrame(step);
  });
}
function message(html) {
  const tr = box.querySelector('#rcpTrack'); cards = [];
  tr.innerHTML = `<div class="rcpMsg" style="min-width:100%">${html}</div>`;
  box.querySelector('#rcpN').textContent = ''; box.querySelector('#rcpDots').innerHTML = '';
  box.querySelector('#rcpPrev').disabled = box.querySelector('#rcpNext').disabled = true;
}
let lastKey = '';
function open(api, want) {
  A = api; shell(want);
  if (!A.ready()) { message(A.D.code && !A.D.code() && !A.demo() ? '<p><b>팀 코드를 넣어야 결산이 보여요.</b></p><p>리포트에서 팀 코드를 넣어 주세요.</p>' : '<p><b>기록 불러오는 중…</b></p><p>기록장이 한동안 쉬었으면 깨어나는 데 몇 초 걸려요.</p>'); lastKey = ''; return; }
  const key = JSON.stringify(want) + '|' + A.apps().reduce((s, a) => s + a.recs.length, 0);
  if (key === lastKey && cards.length) return;   // 같은 결산이면 넘겨 보던 자리를 그대로 둬요
  lastKey = key;
  let html;
  try {
    if (want.r === 'team') { const T = team(want); html = teamCards(T); shotFn = () => makeShot(T, true); }
    else { const K = kid(want.r, want); html = kidCards(K); shotFn = () => makeShot(K, false); }
  } catch (e) { console.error(e); message('<p><b>결산을 만들지 못했어요.</b></p><p>리포트로 돌아가서 다시 열어 주세요.</p>'); return; }
  const tr = box.querySelector('#rcpTrack');
  tr.innerHTML = html.join(''); cards = [...tr.querySelectorAll('.rc')]; seenAnim = new Set();
  tr.scrollLeft = 0; setIdx(0, false); tr.focus({ preventScroll: true });
}
function close() { if (box) { box.hidden = true; document.documentElement.style.overflow = ''; lastKey = ''; } }
// ---------- 예시 데이터 (보드 ?demo 로 결산을 열 때) ----------
function demoData() {   // 리포트 ?demo 와 같은 예시 기록
  const now = new Date();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const riders = ['HGD', 'KMS', 'LJH', 'PSY', 'CDW'], out = { 미터: [], 힐타임: [], 게이트: [], 랩타임: [], 웨이트: [] };
  const start = new Date(now.getFullYear() - 1, 9, 1);
  riders.forEach((r, ri) => {
    for (let d = new Date(start); d <= now; d.setDate(d.getDate() + 1)) {
      if (rnd() > [.32, .22, .28, .14, .18][ri]) continue;
      const f = (d - start) / (now - start), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 17 + Math.floor(rnd() * 3)), id = () => r + at.getTime() + rnd();
      const p = Math.round(260 + 140 * f + rnd() * 50 - ri * 30);
      out.미터.push([at.toISOString(), r, id(), Math.round(10 + rnd() * 15), Math.round(95 + rnd() * 20), Math.round(150 + 30 * f + rnd() * 20), p, Math.round(p * 2.4), Math.round((34 + 8 * f) * 10) / 10, Math.round((4 + rnd() * 5) * 100) / 100]);
      if (rnd() < .5) for (let k = 0; k < 3; k++) out.힐타임.push([at.toISOString(), r, id(), Math.round((2.9 - .35 * f + rnd() * .3 + ri * .1) * 100) / 100]);
      if (rnd() < .4) for (let k = 0; k < 4; k++) out.게이트.push([at.toISOString(), r, id(), Math.round((.42 - .09 * f + rnd() * .12) * 1000) / 1000]);
      if (rnd() < .3) { const b = Math.round((41 - 3 * f + rnd() * 2 + ri) * 100) / 100; out.랩타임.push([at.toISOString(), r, id(), b, Math.round((b + .15 + rnd() * 1.4) * 100) / 100, 4 + Math.floor(rnd() * 5)]); }
      if (rnd() < .15) out.웨이트.push([at.toISOString(), r, id(), Math.round(150 + 25 * f + rnd() * 10), Math.round(20 + 12 * f + rnd() * 5), Math.round(12 + 10 * f + rnd() * 4), Math.round(50 + 40 * f + rnd() * 10)]);
    }
  });
  const H = { 미터: ['탄 시간(분)', '평균 케이던스(rpm)', '최대 케이던스(rpm)', '평균 파워(W)', '최대 파워(W)', '최고 속도(km/h)', '거리(km)'], 힐타임: ['힐 타임(초)'], 게이트: ['반응 시간(초)'], 랩타임: ['가장 빠른 랩(초)', '두 번째 랩(초)', '랩 수(바퀴)'], 웨이트: ['제자리 멀리뛰기(cm)', '점프 스쿼트(회)', '푸시업(회)', '플랭크(초)'] };
  return Object.keys(out).map(n => ({ name: n, headers: ['날짜시간', '이니셜', '기록ID', ...H[n]], rows: out[n], total: out[n].length }));
}
window.DaeseRecap = { open, close, demoData };
})();
