/* 대세 · 영상 파일(MP4·MOV)에서 AAC 소리만 꺼내기
 * 휴대폰 브라우저가 영상 파일 소리를 바로 못 읽을 때 써요.
 * 소리 덩어리를 ADTS(.aac) 모양으로 이어 붙이면 브라우저가 읽을 수 있어요.
 * extract(ArrayBuffer) → { adts: Uint8Array, skip: 앞에서 버릴 초, sr, ch } 또는 null
 */
(function (root) {
  'use strict';
  const SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  const CONT = { moov: 1, trak: 1, mdia: 1, minf: 1, stbl: 1, edts: 1 };

  function extract(buf) {
    const u = new Uint8Array(buf), v = new DataView(buf), n = u.length;
    const u32 = i => v.getUint32(i), type = i => String.fromCharCode(u[i], u[i + 1], u[i + 2], u[i + 3]);
    const u64 = i => v.getUint32(i) * 4294967296 + v.getUint32(i + 4);
    /** 상자(atom) 목록: [{t, s(내용 시작), e(끝)}] */
    function boxes(s, e) {
      const out = [];
      let i = s;
      while (i + 8 <= e) {
        let sz = u32(i), h = 8;
        const t = type(i + 4);
        if (sz === 1) { sz = u64(i + 8); h = 16; } else if (sz === 0) sz = e - i;
        if (sz < h || i + sz > e) break;
        out.push({ t, s: i + h, e: i + sz });
        i += sz;
      }
      return out;
    }
    const find = (list, t) => list.find(b => b.t === t);
    const kids = b => boxes(b.s, b.e);
    const moov = find(boxes(0, n), 'moov');
    if (!moov) return null;
    for (const trak of kids(moov).filter(b => b.t === 'trak')) {
      const tk = kids(trak), mdia = find(tk, 'mdia'); if (!mdia) continue;
      const md = kids(mdia), hdlr = find(md, 'hdlr'), mdhd = find(md, 'mdhd');
      if (!hdlr || type(hdlr.s + 8) !== 'soun' || !mdhd) continue;
      const scale = u[mdhd.s] === 1 ? u32(mdhd.s + 20) : u32(mdhd.s + 12);
      const minf = find(md, 'minf'), stbl = minf && find(kids(minf), 'stbl'); if (!stbl) continue;
      const st = kids(stbl), stsd = find(st, 'stsd'); if (!stsd) continue;
      const entry = stsd.s + 8;
      if (type(entry + 4) !== 'mp4a') continue;
      // esds 안의 AudioSpecificConfig (태그 5)
      let cfg = null;
      for (let i = entry; i < stsd.e - 4; i++) {
        if (u[i] === 0x65 && type(i) === 'esds') {
          for (let j = i + 8; j < stsd.e - 2; j++) {
            if (u[j] !== 0x05) continue;
            let k = j + 1, len = 0, c = 0;
            do { c = u[k++]; len = (len << 7) | (c & 0x7f); } while (c & 0x80 && k < j + 5);
            if (len >= 2 && k + len <= stsd.e) { cfg = u.subarray(k, k + len); break; }
          }
          break;
        }
      }
      if (!cfg) continue;
      let obj = cfg[0] >> 3, fi = ((cfg[0] & 7) << 1) | (cfg[1] >> 7), ch = (cfg[1] >> 3) & 15;
      if (fi === 15) { ch = (cfg[4] >> 3) & 15; fi = -1; }
      if (obj === 5 || obj === 29 || obj > 4) obj = 2;          // HE-AAC는 기본(LC)으로 읽혀요
      if (fi < 0 || fi > 12 || !ch) continue;
      // 소리 덩어리 위치
      const stsz = find(st, 'stsz'), stsc = find(st, 'stsc'), stco = find(st, 'stco'), co64 = find(st, 'co64');
      if (!stsz || !stsc || !(stco || co64)) continue;
      const fixed = u32(stsz.s + 4), cnt = u32(stsz.s + 8);
      const size = i => fixed || u32(stsz.s + 12 + 4 * i);
      const co = stco || co64, nc = u32(co.s + 4);
      const off = i => stco ? u32(co.s + 8 + 4 * i) : u64(co.s + 8 + 8 * i);
      const ns = u32(stsc.s + 4), sc = [];
      for (let i = 0; i < ns; i++) sc.push([u32(stsc.s + 8 + 12 * i), u32(stsc.s + 12 + 12 * i)]);
      let total = 0; for (let i = 0; i < cnt; i++) total += size(i) + 7;
      const out = new Uint8Array(total);
      let w = 0, si = 0;
      for (let c = 0; c < nc && si < cnt; c++) {
        let e = 0; while (e + 1 < sc.length && sc[e + 1][0] <= c + 1) e++;
        let p = off(c);
        for (let k = 0; k < sc[e][1] && si < cnt; k++, si++) {
          const sz = size(si), L = sz + 7;
          if (p + sz > n) { si = cnt; break; }
          out[w] = 0xff; out[w + 1] = 0xf1;
          out[w + 2] = ((obj - 1) << 6) | (fi << 2) | (ch >> 2);
          out[w + 3] = ((ch & 3) << 6) | (L >> 11);
          out[w + 4] = (L >> 3) & 0xff;
          out[w + 5] = ((L & 7) << 5) | 0x1f;
          out[w + 6] = 0xfc;
          out.set(u.subarray(p, p + sz), w + 7);
          w += L; p += sz;
        }
      }
      // 편집 목록(elst)의 앞부분 건너뛰기 = 인코더가 앞에 넣은 빈 소리
      let skip = 0;
      const edts = find(tk, 'edts'), elst = edts && find(kids(edts), 'elst');
      if (elst && scale) {
        const ver = u[elst.s], ne = u32(elst.s + 4);
        for (let i = 0; i < ne; i++) {
          const mt = ver === 1 ? v.getInt32(elst.s + 8 + 20 * i + 8) * 4294967296 + v.getUint32(elst.s + 8 + 20 * i + 12) : v.getInt32(elst.s + 8 + 12 * i + 4);
          if (mt >= 0) { skip = mt / scale; break; }
        }
      }
      return { adts: out.subarray(0, w), skip, sr: SR[fi], ch };
    }
    return null;
  }
  const api = { extract };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Mp4Audio = api;
})(this);
