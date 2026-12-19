/* 대세 랩타임 · BMX 트랙
 * 출발 폰(게이트 옆, 마이크로 마지막 긴 삐를 들어요)과 결승 폰(결승선 옆, 카메라로 띠를 지나는 순간을 봐요)
 * 두 대로 출발부터 결승까지 시간을 재요. 두 폰은 같은 팀 코드 + 같은 방 번호끼리 인터넷 중계 서버로 만나요.
 * 시계 맞추기: 결승 폰이 1초마다 출발 폰에 "지금 몇 시?"를 묻고(서버마다 따로), 출발 폰은 받은 시각·보낸 시각을 적어 같은 서버로 답해요.
 * 답 하나마다 "두 시계 차이는 이 범위 안"이 나오고, 모든 답이 겹치는 곳의 가운데를 써요. 오래 모은 답으로 시계가 벌어지는 빠르기도 구하고,
 * 겹치는 곳이 없어지면(화면 꺼짐·다른 앱) 앞 답을 버리고 다시 맞춰요. 출발 시각은 출발한 그 순간의 시계 차이로 바꿔요.
 * 이 파일은 BMX 트랙 탭을 처음 열 때만 불러요 (일반 트랙은 가볍게). 랩타임 본문 스크립트의 함수·값($, DS, load, store,
 * ensureCtx, ctxToPerf, blip, precision, fps, cur, keepAwake, addRider, drawRiders …)을 같이 써요.
 */
(() => {
'use strict';
const APP_T = 'BMX 트랙';
const VEN = ['대전', '세종', '강화', '양양', '기타'];
const KEY = v => `${v} 기록(초)`;
const K_T = 'daese_track', K_TR = 'daese_track_runs', K_TS = 'daese_track_starts';
const TD = { role: '', room: 1, venue: '', kind: 'beep', voice: 'en', thr: -45, dist: 0, minRun: 8 };
const T = load(K_T, TD);
const saveT = () => store(K_T, T);
const SOUND = 343, GATE_FALL = 310;           // 소리 빠르기(m/s), 게이트가 넘어져 땅에 닿기까지(ms)
const T0 = performance.timeOrigin || (Date.now() - performance.now());
const now = () => T0 + performance.now();     // 이 폰의 시계 (밀리초)
const me = Math.random().toString(36).slice(2, 10);
const L = window.DaeseLive;
const tday = new Date().toDateString();
const sec2 = ms => (Math.max(0, ms) / 1000).toFixed(2);

// ---------- 연결 ----------
let link = null, relays = 0, linking = false, msgN = 0;
const peers = new Map();   // id → { role, seen, e(결승 폰이 알려 준 시계 오차) }
const seen = new Map();    // 같은 소식이 서버 여러 곳에서 오면 한 번만
const mid = () => me + (++msgN).toString(36);
function alive(role) { const t = performance.now(); return [...peers.entries()].filter(([, p]) => p.role === role && t - p.seen < 6000).map(([id, p]) => Object.assign({ id }, p)); }
async function connect() {
  if (link || linking || !T.role) return;
  if (!DS.code()) { drawConn(); return; }
  linking = true;
  try { link = await L.pair(DS.code(), T.room, onData, n => { relays = n; drawConn(); if (n) hello(); }); }
  catch (e) { link = null; }
  linking = false; drawConn();
}
function disconnect() { if (link) link.stop(); link = null; relays = 0; peers.clear(); }
const send = (o, b) => link ? link.send(Object.assign({ f: me, ro: T.role, m: mid() }, o), b) : Promise.resolve(0);
function hello() { const c = clock(); send({ k: 'hi', e: c ? Math.round(c.err) : -1 }); }

function onData(d, b, at) {
  if (!d || d.f === me || typeof d.k !== 'string') return;
  if (d.ro === 'start' || d.ro === 'fin') { const p = peers.get(d.f) || {}; p.role = d.ro; p.seen = performance.now(); if (d.k === 'hi') p.e = d.e; peers.set(d.f, p); }
  // 시계 묻기·답하기는 서버마다 따로라 거르지 않아요
  if (d.k === 'pi') { if (T.role === 'start' && d.to === me) { const got = T0 + at; send({ k: 'po', to: d.f, n: d.n, a: d.a, b: got, c: now() }, b); } return; }
  if (d.k === 'po') { if (T.role === 'fin' && d.to === me) onPong(d, T0 + at); return; }
  if (d.m) { if (seen.has(d.m)) return; seen.set(d.m, 1); if (seen.size > 400) seen.delete(seen.keys().next().value); }
  if (T.role === 'fin') {
    if (d.k === 'go') onGo(d);
    else if (d.k === 'x') onCancel(d.g);
    else if (d.k === 'rd') onRider(d.g, d.r);
  } else if (T.role === 'start') {
    if (d.k === 'ok') onAck(d.g);
    else if (d.k === 'res') onRes(d);
  }
  drawConn();
}

// ---------- 시계 맞추기 (결승 폰이 해요) ----------
// 답 하나하나가 "두 시계 차이는 off ± d/2 안에 꼭 있다"는 범위를 줘요 (보낸 시각은 보내기 전에, 받은 시각은 받은 뒤에 적으니까).
// 여러 답의 범위가 겹치는 곳이 답이고, 생길 수 있는 오차는 겹친 폭의 절반이에요. 서버 세 곳 답을 다 쓰면 더 좁아져요.
// 폰 시계는 1초에 0.00001초쯤씩 서로 벌어져서, 오래 모은 답으로 벌어지는 빠르기도 구해요.
// 겹치는 곳이 없어지면 한쪽 시계가 건너뛴 거예요 (화면이 꺼졌거나 다른 앱에 다녀옴). 그 앞 답은 버리고 다시 모아요.
const samp = [];    // { t: 받은 시각(내 시계), off: 출발 시계 - 내 시계, d: 왕복에서 상대가 붙잡은 시간을 뺀 것 }
let pingN = 0, startId = '', jumpMsg = 0, fastUntil = 0;
const U0 = 50e-6;   // 빠르기를 모를 때 두 시계가 1밀리초에 벌어질 수 있는 양
function ping() {
  if (T.role !== 'fin' || !link) return;
  const st = alive('start')[0]; if (!st) return;
  for (let b = 0; b < L.BROKERS.length; b++) if (link.ok(b)) { const n = ++pingN; send({ k: 'pi', to: st.id, n, a: now() }, b); }
}
function onPong(d, t4) {
  const t1 = +d.a, t2 = +d.b, t3 = +d.c;
  if (!(t1 > 0 && t2 > 0 && t3 > 0)) return;
  const dl = (t4 - t1) - (t3 - t2);
  if (!(dl >= 0 && dl < 3000)) return;
  if (d.f !== startId) {   // 다른 출발 폰이거나 출발 폰을 새로 열었어요: 처음부터
    samp.length = 0; startId = d.f; fastUntil = performance.now() + 12000;
  }
  samp.push({ t: t4, off: ((t2 - t1) + (t3 - t4)) / 2, d: dl });
  while (samp.length && (t4 - samp[0].t > 600e3 || samp.length > 1200)) samp.shift();
  jumpCheck();
}
/** 왕복이 짧은 답들로 두 시계가 벌어지는 빠르기(k)와 그 불확실함(u) */
function drift() {
  const no = { k: 0, u: U0 };
  if (samp.length < 20) return no;
  const md = Math.min(...samp.map(s => s.d)), g = samp.filter(s => s.d <= md + Math.max(10, md * 0.3));
  const n = g.length; if (n < 15 || g[n - 1].t - g[0].t < 120e3) return no;
  let tm = 0, om = 0; for (const s of g) { tm += s.t; om += s.off; } tm /= n; om /= n;
  let sxx = 0, sxy = 0; for (const s of g) { const x = s.t - tm; sxx += x * x; sxy += x * (s.off - om); }
  const k = sxy / sxx; let rss = 0;
  for (const s of g) { const r = s.off - om - k * (s.t - tm); rss += r * r; }
  const se = Math.sqrt(rss / (n - 2) / sxx);
  if (!(se < 20e-6) || Math.abs(k) > 2e-4) return no;
  return { k, u: Math.max(3e-6, 2 * se) };
}
/** 모든 답이 겹치는 범위 (at 시각 기준) */
function overlap(at, dr) {
  let lo = -Infinity, hi = Infinity;
  for (const s of samp) {
    const age = Math.abs(at - s.t), c = s.off + dr.k * (at - s.t), w = s.d / 2 + age * dr.u + 1;
    if (c - w > lo) lo = c - w; if (c + w < hi) hi = c + w;
  }
  return { lo, hi };
}
function jumpCheck() {
  if (samp.length < 3) return;
  const dr = drift(), at = samp[samp.length - 1].t;
  let lo = -Infinity, hi = Infinity;
  for (let i = samp.length - 1; i >= 0; i--) {
    const s = samp[i], c = s.off + dr.k * (at - s.t), w = s.d / 2 + Math.abs(at - s.t) * dr.u + 1;
    lo = Math.max(lo, c - w); hi = Math.min(hi, c + w);
    if (lo - hi > 15) {    // 15밀리초 넘게 어긋나면 시계가 건너뛴 거예요
      samp.splice(0, i + 1);
      fastUntil = performance.now() + 12000;
      jumpMsg = performance.now() + 20000;
      return;
    }
  }
}
/** at(이 폰 시계) 때의 시계 차이와 생길 수 있는 오차(ms). 답이 없으면 null */
function netClock(at) {
  if (!samp.length) return null;
  const t = now(); at = at == null ? t : at;
  const dr = drift(), o = overlap(at, dr);
  const md = Math.min(...samp.map(s => s.d));
  const ok = o.lo <= o.hi;
  return { off: (o.lo + o.hi) / 2, err: Math.abs(o.hi - o.lo) / 2 + (ok ? 2 : 5), n: samp.length, rt: md, dr };
}
const clock = netClock;

// ---------- 출발 폰: 출발 순간 보내기 ----------
let starts = (() => { const r = load(K_TS, { day: '', list: [] }); return r.day === tday ? r.list : []; })();
const saveStarts = () => store(K_TS, { day: tday, list: starts.slice(0, 60) });
let lastFire = -1e9;
function fire(p, how, quiet) {
  if (T.role !== 'start') return;
  if (p - lastFire < 3000) return;   // 같은 출발을 두 번 세지 않아요
  lastFire = p;
  const g = me.slice(0, 4) + Date.now().toString(36);
  const ev = { g, t: T0 + p, w: Date.now() - (performance.now() - p), r: cur || '', h: how, got: false, res: null, x: false, n: 0 };
  starts.unshift(ev); saveStarts();
  ensureCtx(); if (!quiet) blip(1200, 120);
  if (navigator.vibrate) navigator.vibrate(80);
  goSend(ev); drawStarts();
}
const goMsg = ev => ({ k: 'go', g: ev.g, t: ev.t, w: ev.w, r: ev.r, h: ev.h });
function goSend(ev) { if (!ev.got && !ev.x) { ev.n++; send(goMsg(ev)); } }
function onAck(g) { const ev = starts.find(s => s.g === g); if (ev && !ev.got) { ev.got = true; saveStarts(); drawStarts(); } }
function onRes(d) { const ev = starts.find(s => s.g === d.g); if (ev) { ev.got = true; ev.res = +d.s; saveStarts(); drawStarts(); } }

// ---------- 결승 폰: 기다리는 출발, 지나간 순간, 기록 ----------
let pend = (() => { const r = load(K_TR, { day: '', list: [], pend: [] }); return r.day === tday ? (r.pend || []) : []; })();
let truns = (() => { const r = load(K_TR, { day: '', list: [] }); return r.day === tday ? r.list : []; })();
truns.forEach(s => { if (s.sv === 'saving') s.sv = 'err'; });
const saveRuns2 = () => store(K_TR, { day: tday, list: truns.slice(0, 80).map(s => { const c = Object.assign({}, s); delete c.q; return c; }), pend });
const crosses = [];   // { t: performance.now 기준, used }
let lastUsed = -1e9, lastRes = null;
function onGo(d) {
  if (!d.g || !(+d.t > 0)) return;
  send({ k: 'ok', g: d.g });
  if (pend.some(p => p.g === d.g) || truns.some(s => s.g === d.g)) return;
  pend.push({ g: d.g, t: +d.t, w: +d.w, r: typeof d.r === 'string' ? d.r : '', h: d.h || '', got: Date.now() });
  pend.sort((a, b) => a.t - b.t);
  saveRuns2(); blip(900, 60); match(); drawFin();
}
function onCancel(g) { const i = pend.findIndex(p => p.g === g); if (i >= 0) { pend.splice(i, 1); saveRuns2(); drawFin(); } }
function onRider(g, r) {
  const p = pend.find(x => x.g === g); if (p) { p.r = r; saveRuns2(); drawFin(); return; }
  const s = truns.find(x => x.g === g); if (s && s.rider !== r) { s.rider = r; saveRuns2(); saveRun(s); drawFin(); }
}
/** 출발 시각(출발 폰 시계)을 이 폰의 performance.now 기준으로 */
function startHere(p) {
  const c0 = clock(); if (!c0) return null;
  const c = clock(p.t - c0.off) || c0;   // 출발한 그 순간의 시계 차이 (조금씩 벌어지는 것까지)
  return { at: p.t - c.off - T0, c };
}
function cross(t) {
  if (T.role !== 'fin') return;
  if (t - lastUsed < 1500) return;    // 방금 들어온 라이더의 몸·그림자는 다시 안 세요
  crosses.push({ t, used: false });
  while (crosses.length && performance.now() - crosses[0].t > 300e3) crosses.shift();
  match();
}
function handFinish(t) { if (T.role !== 'fin') return; if (!pend.length) { DS.toast('기다리는 출발이 없어요'); return; } crosses.push({ t, used: false, hand: true }); match(true); }
function match(hand) {
  let changed = false;
  for (const p of pend.slice()) {
    const s = startHere(p); if (!s) continue;
    const c = crosses.find(x => !x.used && x.t - s.at >= (hand && x.hand ? 0 : T.minRun * 1000) && x.t - s.at <= 300e3);
    if (!c) continue;
    c.used = true; lastUsed = c.t; changed = true;
    pend.splice(pend.indexOf(p), 1);
    done(p, c, s);
  }
  // 오래된 출발(5분 넘게 아무도 안 들어옴)은 버려요
  const old = pend.filter(p => Date.now() - p.got > 300e3);
  if (old.length) { pend = pend.filter(p => !old.includes(p)); changed = true; }
  if (changed) { saveRuns2(); drawFin(); }
}
/** 이 기록에 생길 수 있는 오차 나누기 (ms) */
function errParts(cerr, hand, how) {
  const cam = precision();
  return {
    clock: cerr,
    cam: hand ? 100 : (cam == null ? 20 : cam * 1000),
    start: how === '손' ? 100 : how === '신호' ? 15 : 10    // 신호: 스피커가 늦게 나오는 시간을 폰이 조금 틀리게 알려 주는 몫
  };
}
function done(p, c, s) {
  const e = errParts(s.c.err, c.hand, p.h);
  const ms = c.t - s.at, cam = precision();
  const err = e.clock + e.cam + e.start;
  const run = { id: 'trk-' + p.g, g: p.g, rider: p.r, venue: T.venue, s: Math.round(ms) / 1000, err: Math.round(err), at: new Date(p.w || Date.now()).toISOString(), h: p.h, hand: !!c.hand,
    meas: `시계 ±${sec2(s.c.err)} · ${c.hand ? '결승 손' : `카메라 ${fps || '?'}fps ±${cam == null ? '?' : cam.toFixed(2)}`} · 출발 ${p.h || '?'}`, sv: '' };
  truns.unshift(run); lastRes = { id: run.id, until: performance.now() + 15000 };
  blip(1500, 90); blip(1900, 140, 0.11);
  if (navigator.vibrate) navigator.vibrate(120);
  send({ k: 'res', g: p.g, s: run.s });
  saveRuns2(); saveRun(run);
}
async function saveRun(s) {
  if (!s.rider || s.rider === '-' || !s.venue) { drawFin(); return; }
  if (!DS.configured) { s.sv = 'err'; s.msg = '기록장 연결 전'; saveRuns2(); drawFin(); return; }
  if (s.q) { s.q.again = true; return; }
  s.q = { again: false }; s.sv = 'saving'; drawFin();
  do {
    s.q.again = false;
    const keep = DS.rider();
    DS.setRider(s.rider);
    const p = DS.save(APP_T, { [KEY(s.venue)]: r2(s.s), '출발': s.h === '손' ? '손' : s.h === '쾅' ? '쾅 소리' : '삐 소리', '측정': s.meas }, s.id);
    DS.setRider(keep);
    try {
      const res = await p; s.sv = res && res.queued ? 'wait' : 'ok'; s.msg = '';
      DS.best(APP_T, KEY(s.venue), s.rider, s.id, r2(s.s), { label: `${s.rider} ${s.venue} 트랙 ${s.s.toFixed(2)}초` });
    } catch (e) { s.sv = 'err'; s.msg = e.message; }
  } while (s.q.again);
  s.q = null; saveRuns2(); drawFin();
}
window.addEventListener('daese-sent', e => {
  let ch = false;
  for (const it of e.detail.items) for (const r of truns) if (it.app === APP_T && r.id === it.id && r.sv === 'wait') { r.sv = 'ok'; ch = true; }
  if (ch) { saveRuns2(); drawFin(); }
});
window.addEventListener('daese-moved', e => {
  const d = e.detail || {}; if (d.app !== APP_T) return;
  const run = truns.find(x => x.id === d.id); if (run) { run.rider = d.to; saveRuns2(); drawFin(); }
});

// ---------- 출발 폰: 마이크 (진짜 게이트 소리) ----------
const loadJs = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
/** 마이크를 켜고 출발 소리 감지기에 이어요. 버튼을 누른 순간에 불러야 아이폰에서 켜져요 */
async function openMic(onMsg) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { const e = new Error('이 브라우저는 마이크를 못 써요. 크롬이나 사파리로 열어 주세요.'); e.name = 'NoMic'; throw e; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
  const c = ensureCtx(true);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  if (c.state !== 'running') await c.resume().catch(() => {});
  const src = c.createMediaStreamSource(stream);
  const mute = c.createGain(); mute.gain.value = 0; mute.connect(c.destination);
  let nd = null, fbk = null, sp = null;
  try {
    if (!c.audioWorklet || typeof AudioWorkletNode === 'undefined') throw new Error('no worklet');
    await c.audioWorklet.addModule('../hilltime/gate-onset.js');
    nd = new AudioWorkletNode(c, 'gate-onset', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
    nd.port.onmessage = e => onMsg(e.data);
    src.connect(nd); nd.connect(mute);
  } catch (e) {
    // 오디오 워클릿이 없으면 화면 스레드에서 들어요 (조금 덜 정확)
    nd = null;
    if (typeof GateOnset === 'undefined') await loadJs('../hilltime/gate-onset.js');
    fbk = new GateOnset(c.sampleRate);
    sp = c.createScriptProcessor(1024, 1, 1); let n = 0;
    sp.onaudioprocess = ev => {
      const x = ev.inputBuffer.getChannelData(0);
      const on = fbk.process(x, ev.playbackTime - x.length / c.sampleRate);
      if (on !== null) onMsg({ type: 'onset', t: on });
      if (++n % 2 === 0) onMsg(Object.assign({ type: 'lvl' }, fbk.levels()));
    };
    src.connect(sp); sp.connect(mute);
  }
  return {
    stream,
    set(o) { if (nd) nd.port.postMessage(o); else if (fbk) fbk.set(o); },
    stop() {
      stream.getTracks().forEach(t => t.stop());
      try { if (nd) nd.disconnect(); if (sp) sp.disconnect(); src.disconnect(); mute.disconnect(); } catch (e) {}
      nd = fbk = sp = null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    }
  };
}
const micErrTxt = e => e && e.name === 'NotAllowedError' ? '마이크를 허락하지 않았어요. 주소창 옆 설정에서 허용하고 다시 눌러 주세요.'
  : e && e.name === 'NoMic' ? e.message : '마이크를 켜지 못했어요: ' + (e && e.message || e && e.name || '');

let mic = null, micDb = -100, rearm = 0;
const micCfg = () => ({ mode: T.kind === 'slam' ? 'slam' : 'beep', hz: 632, thrDb: T.kind === 'slam' ? -28 : T.thr, jumpDb: 12, hp: true });
const micSet = o => { if (mic) mic.set(o); };
function onMic(m) {
  if (m.type === 'lvl') { micDb = Math.max(m.db, micDb - 4); return; }
  if (m.type !== 'onset') return;
  if (sig) return;   // 이 폰이 소리를 내는 중이면 자기 소리는 안 들어요
  const p = ctxToPerf(m.t) - T.dist / SOUND * 1000 - (T.kind === 'slam' ? GATE_FALL : 0);
  fire(p, T.kind === 'slam' ? '쾅' : '삐');
  clearTimeout(rearm); rearm = setTimeout(() => { if (mic) micSet({ arm: true }); }, 4000);   // 4초 뒤 다음 출발을 들어요
}
async function micOn() {
  $('tMicErr').textContent = '';
  $('tMicBtn').disabled = true;
  try {
    mic = await openMic(onMic);
    micSet(Object.assign(micCfg(), { arm: true }));
    mic.stream.getAudioTracks().forEach(t => { t.onended = () => { micOff(); $('tMicErr').textContent = '마이크가 꺼졌어요. 다시 켜 주세요.'; }; });
    keepAwake();
  } catch (e) { $('tMicErr').textContent = micErrTxt(e); micOff(); }
  $('tMicBtn').disabled = false; drawStart();
}
function micOff() {
  clearTimeout(rearm);
  if (mic) mic.stop();
  mic = null; micDb = -100;
  drawStart();
}

// 예상 오차 한 줄 (결승 폰): 지금 기록 한 번에 생길 수 있는 오차와, 그중 가장 큰 것을 줄이는 방법
function drawAcc() {
  const el = $('tAcc'); if (!el || T.role !== 'fin') return;
  const c = clock();
  if (!c) { el.innerHTML = ''; return; }
  const e = errParts(c.err, false, '신호'), tot = e.clock + e.cam + e.start;
  let hint;
  if (performance.now() < jumpMsg) hint = '한쪽 폰 화면이 꺼졌거나 다른 앱에 다녀와서 시계를 다시 맞추고 있어요. 출발 폰 화면은 켜 둬요.';
  else if (e.cam >= e.clock) hint = fps && fps < 50 ? `카메라가 1초에 ${fps}장이에요. 밝은 쪽을 향하면 더 많이 찍어요.` : !fps ? '카메라를 켜면 이 값이 맞게 나와요.' : '';
  else hint = e.clock > 40 ? '시계가 가장 커요. 연결이 오래 이어질수록 조금씩 줄어요. 두 폰 화면은 켜 둬요.' : '';
  el.innerHTML = `예상 오차 ±${sec2(tot)}초${hint ? `<small>${esc(hint)}</small>` : ''}`;
}

// ---------- 출발 폰: 랜덤게이트 출발 신호를 이 폰이 직접 틀기 ----------
// 랜덤게이트·게이트와 같은 신호: 말소리 → 0.1~2.7초 무작위 → 632Hz 짧은 삐 0.06초 3번(0.12초 간격) → 긴 삐 2.25초.
// 긴 삐가 스피커에서 나오는 순간을 이 폰이 미리 알아서, 마이크 없이 그 순간을 출발로 보내요.
const HZ = 632, SHORT = 0.06, GAPS = 0.12, LONG = 2.25, R_MIN = 0.1, R_MAX = 2.7;
const VOICE = { en: ['Riders ready. Watch the gate.', 'en-US'], ko: ['라이더 준비. 게이트를 보세요.', 'ko-KR'], off: ['', ''] };
let sig = 0, sigTimers = [];
const sigLater = (fn, ms) => sigTimers.push(setTimeout(fn, Math.max(0, ms)));
function lights(n) { document.querySelectorAll('#tLights i').forEach((el, i) => el.classList.toggle('on', i < n)); }
function sigTxt(t, big) { const el = $('tSigTxt'); if (el) { el.textContent = t; el.classList.toggle('big', !!big); } }
function speakT(text, lang) {
  return new Promise(res => {
    if (!text || !('speechSynthesis' in window)) { setTimeout(res, text ? 1800 : 500); return; }
    let ok = false;
    const fin = () => { if (ok) return; ok = true; clearTimeout(to); res(); };
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.95; u.volume = 1;
    const v = speechSynthesis.getVoices().find(x => (x.lang || '').replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;
    u.onend = fin; u.onerror = fin;
    const to = setTimeout(fin, 1500 + text.length * 110);   // 끝났다는 알림이 안 오는 폰도 있어요
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { fin(); }
  });
}
/** 영어 말소리는 남자 목소리 소리 파일로 (../voice/voice.js). 삐와 같은 소리 장치라 무음 모드에서도 나요. 못 틀면 폰이 읽어 줘요 */
let voiceJs = null;
const voiceLoad = () => { if (!voiceJs) { voiceJs = loadJs('../voice/voice.js?v=1').then(() => window.DaeseVoice.load()); voiceJs.catch(() => { voiceJs = null; }); } return voiceJs; };
async function sayT(c, text, lang) {
  if (T.voice === 'en') { try { await voiceLoad(); await window.DaeseVoice.play(c, master, s => playing.push(s)); return; } catch (e) {} }
  await speakT(text, lang);
}
function sigStop(msg) {
  const was = sig; sig = 0;
  sigTimers.forEach(clearTimeout); sigTimers = [];
  if (was) { try { hush(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} }
  lights(0);
  if (window.Daese && Daese.sound && !mic) Daese.sound.off();
  sigTxt(msg || '이 폰이 랜덤게이트 소리를 내고, 마지막 긴 삐 순간에 저절로 출발해요');
  drawSig();
}
function drawSig() { const b = $('tSig'); if (!b) return; b.textContent = sig ? '멈추기' : '출발 신호 틀기'; b.classList.toggle('stop', !!sig); }
async function sigRun() {
  if (sig) { sigStop('멈췄어요'); return; }
  if (mic) { micOff(); DS.toast('신호를 트는 동안은 마이크를 껐어요'); }
  // 소리 장치는 버튼을 누른 순간에 깨워야 아이폰에서 켜져요
  if (window.Daese && Daese.sound) Daese.sound.on('playback'); else { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} }
  const c = ensureCtx(true);
  if (!c) { sigTxt('이 브라우저는 소리를 못 내요. 크롬이나 사파리로 열어 주세요.'); return; }
  keepAwake();
  const g = sig = Date.now(); drawSig(); lights(0);
  const [text, lang] = VOICE[T.voice] || VOICE.en;
  sigTxt(T.voice === 'ko' ? '라이더 준비…' : T.voice === 'off' ? '곧 삐가 나요…' : 'Riders ready…', true);
  const ok = window.Daese && Daese.sound ? await Daese.sound.ready(c) : c.state === 'running';
  if (sig !== g) return;
  if (!ok) { sigStop('소리가 안 나요. 한 번 더 눌러 주세요. 그래도 안 나면 음량을 올려 주세요.'); return; }
  await sayT(c, text, lang);
  if (sig !== g) return;
  sigTxt(T.voice === 'ko' ? '게이트를 보세요…' : T.voice === 'off' ? '삐…' : 'Watch the gate…', true);
  const wait = R_MIN + Math.random() * (R_MAX - R_MIN);
  const t0 = c.currentTime + 0.15 + wait, tg = t0 + 3 * GAPS;
  for (let i = 0; i < 3; i++) tone(HZ, t0 + i * GAPS, SHORT, 0.5);
  tone(HZ, tg, LONG, 0.5);
  const now = performance.now();
  for (let i = 0; i < 4; i++) sigLater(() => { if (sig === g) lights(i + 1); }, outAt(t0 + i * GAPS) - now);
  const goAt = outAt(tg);   // 긴 삐가 스피커에서 나오는 순간 (이 폰 시계)
  sigLater(() => { if (sig !== g) return; sigTxt('출발!', true); fire(goAt, '신호', true); }, goAt - now);
  sigLater(() => { if (sig === g) sigStop('다음 라이더가 서면 또 눌러요'); }, outAt(tg + LONG) - now + 300);
}

// ---------- 그리기 ----------
const clockTxt = ms => { const c = Math.round(ms / 10); if (c < 6000) return (c / 100).toFixed(2); const m = Math.floor(c / 6000); return m + ':' + ((c % 6000) / 100).toFixed(2).padStart(5, '0'); };
const hm = iso => new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
function drawConn() {
  const el = $('tConn'); if (!el) return;
  const other = T.role === 'start' ? alive('fin') : alive('start');
  let msg, cls = '';
  if (!DS.code()) { msg = '두 폰이 만나려면 팀 코드가 필요해요'; cls = 'bad'; $('tCode').hidden = false; }
  else {
    $('tCode').hidden = true;
    if (!relays) { msg = linking || link ? '중계 서버에 붙는 중…' : '인터넷이 없어요'; cls = 'bad'; }
    else if (!other.length) { msg = T.role === 'start' ? '결승 폰을 기다려요 · 같은 팀 코드, 같은 방 번호' : '출발 폰을 기다려요 · 같은 팀 코드, 같은 방 번호'; }
    else if (T.role === 'fin') {
      const c = clock();
      msg = c ? `출발 폰과 연결됨 · 시계 맞춤 ±${sec2(c.err)}초` : '출발 폰과 연결됨 · 시계 맞추는 중…'; cls = c ? 'ok' : '';
      if (alive('start').length > 1) { msg = '출발 폰이 두 대예요. 한 대는 방 번호를 바꿔 주세요'; cls = 'bad'; }
    } else {
      const e = other.map(p => p.e).filter(x => x >= 0);
      msg = e.length ? `결승 폰과 연결됨 · 시계 맞춤 ±${sec2(Math.max(...e))}초` : '결승 폰과 연결됨 · 시계 맞추는 중…'; cls = e.length ? 'ok' : '';
    }
  }
  el.textContent = msg; el.className = 'tconn ' + cls;
  $('tRoleName').textContent = T.role === 'start' ? '출발 폰' : '결승 폰';
  $('tRoom').textContent = T.room > 1 ? `방 ${T.room}` : '';
}
function drawStart() {
  if (T.role !== 'start' || !$('tMicBtn')) return;
  drawSig();
  $('tMicBtn').hidden = !!mic; $('tMicStop').hidden = !mic; $('tLvl').hidden = !mic;
  $('tMicState').textContent = mic ? (T.kind === 'slam' ? '듣는 중 · 게이트가 쾅 떨어지는 소리를 기다려요' : '듣는 중 · 마지막 긴 삐를 기다려요') : '진짜 게이트 기계를 쓰면 마이크로 그 소리를 들어요';
  drawStarts();
}
// 5분이 지나도 결승 기록이 안 오면 그 출발은 끝난 걸로 봐요 (결승 폰도 5분 뒤 기다리기를 그만둬요)
const START_GONE = 300e3;
const startOpen = s => !s.x && s.res == null && Date.now() - s.w < START_GONE;
function drawStarts() {
  const ul = $('tStarts'); if (!ul || T.role !== 'start') return;
  $('tStartsEmpty').hidden = starts.length > 0;
  $('tStartsClear').hidden = !starts.length;
  ul.innerHTML = starts.slice(0, 30).map((s, i) => {
    const who = s.r === '-' ? '연습' : (s.r || '누구?');
    const open = startOpen(s);
    const st = s.x ? '취소함' : s.res != null ? `<b class="res">${clockTxt(s.res * 1000)}초</b>` : !open ? '기록 없음' : s.got ? '결승 폰이 받았어요 · 달리는 중' : '보내는 중…';
    return `<li data-i="${i}"><button class="who${s.r && s.r !== '-' ? '' : ' none'}" data-act="who">${esc(who)}</button>`
      + `<span class="info">${hm(s.w)} 출발 · ${esc(s.h)}<span class="sv">${st}</span></span>`
      + (open ? '<button class="x" data-act="x">취소</button>' : '') + '</li>';
  }).join('');
}
let startsOpenN = -1;   // 5분이 지나 '기록 없음'으로 바뀌는 순간에 다시 그려요
function tickStarts() { if (T.role !== 'start') return; const n = starts.filter(startOpen).length; if (n !== startsOpenN) { startsOpenN = n; drawStarts(); } }
function drawFin() {
  if (T.role !== 'fin' || !$('tVen')) return;
  $('tVen').innerHTML = VEN.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === T.venue}">${v}</button>`).join('');
  $('tVenNote').textContent = T.venue ? `${T.venue} 기록으로 저장해요` : '경기장을 고르면 저장해요';
  const ul = $('tRuns');
  $('tRunsEmpty').hidden = truns.length > 0;
  ul.innerHTML = truns.slice(0, 40).map((s, i) => {
    const who = s.rider === '-' ? '연습' : (s.rider || '누구?');
    const sv = s.rider === '-' ? '저장 안 함' : !s.rider ? '라이더를 고르면 저장해요' : !s.venue ? '경기장을 고르면 저장해요'
      : s.sv === 'ok' ? '저장됨' : s.sv === 'wait' ? '폰에 보관 · 신호 오면 보내요' : s.sv === 'saving' ? '저장하는 중…' : s.sv === 'err' ? `${s.msg || '저장 못 함'} · 다시` : '';
    return `<li data-i="${i}"><button class="who${s.rider && s.rider !== '-' ? '' : ' none'}" data-act="who">${esc(who)}</button>`
      + `<span class="t">${clockTxt(s.s * 1000)}</span>`
      + `<span class="info">${esc(s.venue || '경기장?')} · ${hm(s.at)} 출발 · ±${sec2(s.err)}초`
      + `<span class="sv ${s.sv === 'ok' ? 'ok' : s.sv === 'err' ? 'err' : ''}"${s.sv === 'err' ? ' data-act="retry" role="button" tabindex="0"' : ''}>${esc(sv)}</span></span>`
      + `<button class="x" data-act="del">지우기</button></li>`;
  }).join('');
  $('tHand').disabled = !pend.length;
}
// 큰 숫자: 달리는 중이면 가장 먼저 출발한 라이더의 시간, 방금 들어왔으면 그 기록 (핑크)
function tickT() {
  if (!$('tBig')) return;
  if (T.role === 'fin') {
    const p = pend[0], s = p && startHere(p), last = lastRes && performance.now() < lastRes.until && truns.find(r => r.id === lastRes.id);
    const big = $('tBig'), sub = $('tBigSub');
    if (p && s && !last) { big.textContent = clockTxt(performance.now() - s.at); big.className = 'run'; sub.textContent = `${p.r && p.r !== '-' ? p.r : '누구?'} 달리는 중${pend.length > 1 ? ` · 기다리는 출발 ${pend.length}개` : ''}`; }
    else if (p && !s) { big.textContent = '…'; big.className = ''; sub.textContent = '출발을 받았어요 · 시계 맞추는 중'; }
    else if (last) { big.textContent = clockTxt(last.s * 1000); big.className = 'res'; sub.textContent = `${last.rider && last.rider !== '-' ? last.rider : '누구?'} 들어왔어요`; }
    else { const r = truns[0]; big.textContent = r ? clockTxt(r.s * 1000) : '0.00'; big.className = r ? 'done' : ''; sub.textContent = r ? '방금 기록' : '출발 폰에서 출발하면 시계가 가요'; }
  } else if (T.role === 'start' && mic) {
    const thr = T.kind === 'slam' ? -28 : T.thr, pct = v => Math.max(0, Math.min(100, (v + 90) / 90 * 100));
    $('tLvlBar').style.width = pct(micDb) + '%'; $('tLvlBar').className = micDb > thr ? 'hot' : '';
    $('tLvlThr').style.left = pct(thr) + '%';
  }
}

// ---------- 버튼 ----------
function wire() {
  $('tRolePick').addEventListener('click', e => { const b = e.target.closest('button[data-role]'); if (b) setRole(b.dataset.role); });
  $('tRoleChange').addEventListener('click', () => {
    if (busy()) { DS.toast('재는 중이에요. 끝난 뒤 바꿔 주세요'); return; }
    setRole('');
  });
  $('tCode').addEventListener('click', async () => { await addRider(); disconnect(); connect(); });
  $('tSig').addEventListener('click', sigRun);
  $('tVoice').addEventListener('change', () => { T.voice = $('tVoice').value; saveT(); });
  $('tMicBtn').addEventListener('click', () => { if (sig) sigStop(); micOn(); });
  $('tMicStop').addEventListener('click', micOff);
  // 지금 출발: 손가락이 닿는 순간을 써요. 키보드로 누르면 click으로 와요
  $('tGo').addEventListener('pointerdown', e => fire(e.timeStamp && e.timeStamp > 1e3 ? e.timeStamp : performance.now(), '손'));
  $('tGo').addEventListener('click', e => { if (e.detail === 0) fire(performance.now(), '손'); });
  $('tHand').addEventListener('pointerdown', e => handFinish(e.timeStamp && e.timeStamp > 1e3 ? e.timeStamp : performance.now()));
  $('tHand').addEventListener('click', e => { if (e.detail === 0) handFinish(performance.now()); });
  $('tVen').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    T.venue = b.dataset.v; saveT();
    // 경기장을 안 고르고 들어온 기록은 이 경기장으로
    truns.filter(s => !s.venue).forEach(s => { s.venue = T.venue; saveRun(s); });
    saveRuns2(); drawFin();
  });
  $('tStartsClear').addEventListener('click', () => {
    const run = starts.filter(startOpen).length;
    if (!confirm(run ? `아직 달리는 중인 출발이 ${run}개 있어요. 그래도 이 폰의 오늘 출발 목록을 비울까요? 결승 폰 기록과 보드 기록은 그대로 있어요.` : '이 폰의 오늘 출발 목록을 비울까요? 결승 폰 기록과 보드 기록은 그대로 있어요.')) return;
    starts = []; saveStarts(); drawStarts();
  });
  $('tStarts').addEventListener('click', async e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const s = starts[+el.closest('li').dataset.i]; if (!s) return;
    if (el.dataset.act === 'x') { s.x = true; saveStarts(); drawStarts(); for (const w of [0, 700, 2000]) setTimeout(() => send({ k: 'x', g: s.g }), w); return; }
    if (el.dataset.act === 'who') {
      const keep = DS.rider();
      const r = await DS.pick({ title: '누가 출발했어요?', skipLabel: '연습으로 (저장 안 함)', remember: false });
      DS.setRider(keep); if (r === null) return;
      s.r = r === '' ? '-' : r; saveStarts(); drawStarts();
      for (const w of [0, 700, 2000]) setTimeout(() => send({ k: 'rd', g: s.g, r: s.r }), w);
    }
  });
  $('tRuns').addEventListener('click', async e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const s = truns[+el.closest('li').dataset.i]; if (!s) return;
    const act = el.dataset.act;
    if (act === 'retry') { saveRun(s); return; }
    if (act === 'who') {
      const keep = DS.rider();
      const r = await DS.pick({ title: '누구 기록이에요?', skipLabel: '연습으로 (저장 안 함)', remember: false });
      DS.setRider(keep); if (r === null) return;
      if (r === '') { if (s.sv === 'ok') { DS.toast('이미 저장된 기록은 보드의 관리에서 지울 수 있어요.'); return; } s.rider = '-'; saveRuns2(); drawFin(); return; }
      s.rider = r; saveRun(s); drawFin(); return;
    }
    if (act === 'del') {
      if (s.sv === 'ok') {
        if (!DS.admin()) { DS.toast('저장된 기록은 보드 맨 아래 관리에서 지울 수 있어요.'); return; }
        try { await DS.del(APP_T, s.id); } catch (err) { DS.toast(err.message, 'bad'); return; }
      }
      truns.splice(truns.indexOf(s), 1); saveRuns2(); drawFin(); DS.toast('지웠어요.');
    }
  });
  // 설정
  $('tRoomIn').addEventListener('change', () => { const v = Math.max(1, Math.min(99, Math.round(+$('tRoomIn').value) || 1)); T.room = v; saveT(); fillT(); disconnect(); connect(); });
  document.querySelectorAll('input[name=tKind]').forEach(r => r.addEventListener('change', () => { T.kind = r.value; saveT(); micSet(micCfg()); fillT(); drawStart(); }));
  $('tThr').addEventListener('input', () => { T.thr = +$('tThr').value; saveT(); micSet({ thrDb: micCfg().thrDb }); fillT(); });
  $('tDist').addEventListener('input', () => { T.dist = +$('tDist').value; saveT(); fillT(); });
  $('tMin').addEventListener('input', () => { T.minRun = +$('tMin').value; saveT(); fillT(); });
}
function fillT() {
  $('tRoomIn').value = T.room; $('tVoice').value = VOICE[T.voice] ? T.voice : 'en';
  document.querySelectorAll('input[name=tKind]').forEach(r => { r.checked = r.value === T.kind; });
  $('tThr').value = T.thr; $('tThrLbl').textContent = T.kind === 'slam' ? '쾅 소리는 따로 맞추지 않아도 돼요' : `${T.thr} dB`;
  $('tThr').disabled = T.kind === 'slam';
  $('tDist').value = T.dist; $('tDistLbl').textContent = T.dist ? `${T.dist}m (소리가 ${(T.dist / SOUND).toFixed(3)}초 늦게 와요)` : '바로 옆 (0m)';
  $('tMin').value = T.minRun; $('tMinLbl').textContent = `${T.minRun}초`;
}
function busy() { return T.role === 'fin' ? pend.length > 0 : false; }

function setRole(r) {
  if (r && r !== 'start' && r !== 'fin') r = '';
  if (r !== 'start') { micOff(); sigStop(); }
  if (r) keepAwake();
  if (r === 'start' && T.voice === 'en') voiceLoad().catch(() => {});   // 출발 신호 목소리를 미리 받아 둬요   // 화면이 꺼지면 시계가 건너뛰어요
  T.role = r; saveT();
  document.body.classList.toggle('r-start', r === 'start');
  document.body.classList.toggle('r-fin', r === 'fin');
  const u = new URL(location.href);
  if (r) u.searchParams.set('r', r); else u.searchParams.delete('r');
  history.replaceState(history.state, '', u);
  disconnect(); peers.clear();
  if (r) connect();
  if (r === 'start') { drawRiders(); drawStart(); }
  drawConn(); drawFin(); drawStarts(); drawAcc();
}

let timers = [];
function enter() {
  const u = new URL(location.href), q = u.searchParams.get('r');
  setRole(q === 'start' || q === 'fin' ? q : T.role);
  fillT();
  timers.forEach(clearInterval);
  timers = [
    setInterval(hello, 2000),
    setInterval(() => { ping(); drawConn(); drawAcc(); match(); }, 1000),
    setInterval(() => { if (performance.now() < fastUntil) ping(); }, 250),   // 처음 12초는 자주 물어서 빨리 맞춰요
    setInterval(() => { for (const s of starts) if (!s.got && !s.x && Date.now() - s.w < 180e3) goSend(s); tickStarts(); }, 1500),
    setInterval(tickT, 100)
  ];
  setTimeout(ping, 300); setTimeout(ping, 700);
}
function leave() {
  timers.forEach(clearInterval); timers = [];
  micOff(); sigStop(); disconnect();
  document.body.classList.remove('r-start', 'r-fin');
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { if (sig) sigStop('다른 화면에 다녀와서 멈췄어요'); return; }
  if (!document.body.classList.contains('bmx')) return;
  if (mic && mic.stream.getAudioTracks().some(t => t.readyState === 'ended')) { micOff(); $('tMicErr').textContent = '다른 앱에 다녀오면 마이크가 꺼져요. 다시 켜 주세요.'; }
  if (!link) connect();
  hello();
});
window.addEventListener('daese-rider', () => { if (T.role === 'start') drawRiders(); });

wire();
window.Track = { enter, leave, cross, busy };
})();
