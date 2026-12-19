/* 대세 출발 신호 목소리 "Riders ready! Watch the gate!"
 * 폰의 읽어 주기 기능은 폰마다 목소리가 다르고, 아이폰에서는 안 나오는 때가 있어요.
 * 그래서 남자 목소리 소리 파일을 삐 소리와 같은 오디오 장치로 틀어요 (무음 모드에서도 나와요).
 * DaeseVoice.load() 미리 받아 두기, DaeseVoice.play(ctx, dest, onSrc) 다 말할 때까지 기다려요 (onSrc로 멈출 수 있는 소리를 줘요). 못 틀면 오류를 던져요. */
(() => {
  'use strict';
  const SRC = new URL('riders-ready.mp3', document.currentScript.src).href;
  let raw = null, buf = null;
  function load() {
    if (!raw) {
      const p = fetch(SRC).then(r => { if (!r.ok) throw new Error('목소리 파일 ' + r.status); return r.arrayBuffer(); });
      p.catch(() => { if (raw === p) raw = null; });
      raw = p;
    }
    return raw;
  }
  async function play(ctx, dest, onSrc) {
    if (!ctx) throw new Error('소리 장치 없음');
    if (!buf || buf.sampleRate !== ctx.sampleRate) {
      const ab = await load();
      buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(ab.slice(0), ok, no); if (p && p.catch) p.catch(no); });
    }
    const s = ctx.createBufferSource();
    s.buffer = buf; s.connect(dest || ctx.destination);
    s.start(ctx.currentTime + 0.05);
    if (onSrc) onSrc(s);
    await new Promise(res => { let t = 0; const fin = () => { clearTimeout(t); res(); }; s.onended = fin; t = setTimeout(fin, buf.duration * 1000 + 600); });
  }
  window.DaeseVoice = { load, play };
})();
