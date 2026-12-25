/* 撲克俱樂部 背景音樂引擎 PCMusic（M3：遊戲版，只留老闆選的 4 首）
 * - 從 docs/音樂試聽/music-engine.js 搬過來：只留 爵士酒廊、波沙諾瓦、大樂團搖擺、Lo-fi 放鬆，
 *   其他 4 首與只有它們用到的樂器都拿掉（試聽頁那份不動）。
 * - 純 Web Audio 即時合成：不用音檔、不用外部函式庫、不需下載。
 * - 一般 <script> 載入，掛在 window.PCMusic。
 *     PCMusic.list            曲目清單 [{id,name,desc,use,bpm,key,bars,seconds}]
 *     PCMusic.play(id)        播放（會自動淡出前一首）。回傳 Promise。必須在使用者點擊時呼叫一次以解鎖聲音（iPhone）。
 *     PCMusic.stop()          淡出約 0.5 秒後停止
 *     PCMusic.setVolume(0~1)  總音量
 *     PCMusic.current()       目前播放的 id 或 null
 * - 排程：lookahead scheduler，每 60ms 檢查一次，只把未來 0.35 秒內要響的音排進 AudioContext，不會一次排整首。
 * - 主輸出：壓縮器 → 限幅器 → 軟削波保護 → 總音量。
 * - 切到背景分頁會自動暫停（autoPause），回來再接著放。
 */
(function (global) {
  'use strict';

  const LOOKAHEAD = 0.35;   // 秒：提前排音的範圍
  const TICK_MS = 60;       // 排程器檢查間隔
  const FADE = 0.5;         // 停止／切歌淡出秒數
  const FADE_IN = 0.25;

  // ───────────── 小工具 ─────────────
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function nm(s) {
    const m = /^([A-G])([b#]?)(-?\d)$/.exec(s);
    if (!m) throw new Error('音名錯誤: ' + s);
    return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1);
  }
  const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const pcOf = s => (NOTE[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;
  const mod12 = n => ((n % 12) + 12) % 12;
  function hash(a, b, c) {
    let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul((c | 0) + 0x165667b1, 0x27d4eb2f);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

  // 和弦
  const QUAL = {
    '': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7], 'maj7': [0, 4, 7, 11], 'maj9': [0, 4, 7, 11, 14], '6': [0, 4, 7, 9], '69': [0, 4, 7, 9, 14],
    'm6': [0, 3, 7, 9], 'm7': [0, 3, 7, 10], 'm9': [0, 3, 7, 10, 14], 'm11': [0, 3, 7, 10, 14, 17], '7': [0, 4, 7, 10], '9': [0, 4, 7, 10, 14],
    '13': [0, 4, 7, 10, 14, 21], '7b9': [0, 4, 7, 10, 13], '7sus4': [0, 5, 7, 10], 'sus4': [0, 5, 7], 'm7b5': [0, 3, 6, 10], 'dim7': [0, 3, 6, 9],
    'add9': [0, 4, 7, 14], 'mMaj7': [0, 3, 7, 11],
  };
  const chordCache = {};
  function chord(sym) {
    if (chordCache[sym]) return chordCache[sym];
    const m = /^([A-G][b#]?)([^/]*)(?:\/([A-G][b#]?))?$/.exec(sym);
    if (!m || !QUAL[m[2]]) throw new Error('和弦錯誤: ' + sym);
    const r = pcOf(m[1]), iv = QUAL[m[2]];
    return (chordCache[sym] = { s: sym, r, iv, b: m[3] ? pcOf(m[3]) : r, pcs: iv.map(x => (r + x) % 12) });
  }
  function place(pc, near, lo, hi) {
    let best = null;
    for (let n = lo; n <= hi; n++) if (mod12(n) === pc && (best === null || Math.abs(n - near) < Math.abs(best - near))) best = n;
    return best === null ? clamp(near, lo, hi) : best;
  }
  function reduceIv(iv, max) {
    iv = iv.slice();
    if (iv.length > max) { const i = iv.indexOf(7); if (i >= 0) iv.splice(i, 1); }
    if (iv.length > max) { const j = iv.indexOf(0); if (j >= 0) iv.splice(j, 1); }
    while (iv.length > max) iv.splice(iv.length - 2, 1);
    return iv;
  }
  function voicings(c, lo, hi, opt) {
    let iv = c.iv.slice();
    if (opt.rootless && iv.length >= 4) iv = iv.filter(x => x !== 0);
    if (opt.max) iv = reduceIv(iv, opt.max);
    const pcs = [...new Set(iv.map(x => (c.r + x) % 12))].sort((a, b) => mod12(a - c.r) - mod12(b - c.r));
    const res = [];
    for (let k = 0; k < pcs.length; k++) {
      const rot = pcs.slice(k).concat(pcs.slice(0, k));
      for (let base = lo; base <= hi; base++) {
        if (mod12(base) !== rot[0]) continue;
        const v = [base];
        for (let j = 1; j < rot.length; j++) { let n = v[j - 1] + 1; while (mod12(n) !== rot[j]) n++; v.push(n); }
        if (v[v.length - 1] <= hi) res.push(v);
      }
    }
    return res;
  }
  function parseMel(str) {
    let t = 0; const out = [];
    str.trim().split(/\s+/).forEach(tok => {
      const p = tok.split(':'), d = +p[1];
      if (p[0] !== 'r') out.push({ t, d, n: nm(p[0]) });
      t += d;
    });
    out.len = t;
    return out;
  }
  function swingMap(t, s, unit) {
    if (s === 0.5) return t;
    const x = t / unit, k = Math.floor(x + 1e-9), f = x - k;
    const g = f < 0.5 ? (f / 0.5) * s : s + ((f - 0.5) / 0.5) * (1 - s);
    return (k + g) * unit;
  }

  // ───────────── 共用資源（依取樣率快取） ─────────────
  const RES = {};
  function res(ctx) {
    const sr = ctx.sampleRate;
    if (RES[sr]) return RES[sr];
    const R = (RES[sr] = { ks: {}, pw: {} });
    // 白噪音 3 秒
    let r = rng(12345);
    R.noise = ctx.createBuffer(1, sr * 3, sr);
    const nd = R.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1;
    // 殘響脈衝（立體聲，約 2.4 秒）
    const len = Math.floor(sr * 2.4);
    R.ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      r = rng(777 + ch * 99);
      const d = R.ir.getChannelData(ch);
      let lp = 0;
      const pre = Math.floor(sr * 0.012);
      for (let i = 0; i < len; i++) {
        if (i < pre) { d[i] = 0; continue; }
        const p = (i - pre) / (len - pre);
        const a = 0.55 - 0.45 * p; // 越後面越暗
        lp += a * ((r() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-p * 6.5) * (1 - p);
      }
    }
    return R;
  }
  // 黑膠底噪 4 秒（可循環）：只有 Lo-fi 用，第一次用到才產生（M3：手機省記憶體）
  function vinylBuf(ctx) {
    const R = res(ctx), sr = ctx.sampleRate;
    if (R.vinyl) return R.vinyl;
    let r = rng(4242);
    R.vinyl = ctx.createBuffer(2, sr * 4, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = R.vinyl.getChannelData(ch);
      let lp = 0, crack = 0;
      for (let i = 0; i < d.length; i++) {
        lp += 0.08 * ((r() * 2 - 1) - lp);
        if (r() < 7 / sr) crack = (0.25 + r() * 0.5) * (r() < 0.5 ? -1 : 1);
        crack *= 0.82;
        d[i] = lp * 0.35 + crack;
      }
    }
    return R.vinyl;
  }
  function ksBuf(ctx, n, bright, t60) {
    const R = res(ctx), key = n + '_' + bright + '_' + t60;
    if (R.ks[key]) return R.ks[key];
    const sr = ctx.sampleRate, f = mtof(n), dur = 1.8;   // M3：從 3.2 秒縮到 1.8 秒，手機省記憶體（撥弦本來就很快變小聲）
    const N = Math.max(2, Math.round(sr / f - 0.5));
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const r = rng(n * 7919 + 13);
    let p = 0, mean = 0;
    for (let i = 0; i < N; i++) { p += bright * ((r() * 2 - 1) - p); d[i] = p; mean += p; }
    mean /= N;
    let mx = 1e-9;
    for (let i = 0; i < N; i++) { d[i] -= mean; mx = Math.max(mx, Math.abs(d[i])); }
    for (let i = 0; i < N; i++) d[i] /= mx;
    const g = Math.pow(10, -3 / (t60 * f));
    for (let i = N; i < len; i++) d[i] = g * 0.5 * (d[i - N] + (i - N - 1 >= 0 ? d[i - N - 1] : 0));
    return (R.ks[key] = { buf, rate: f / (sr / (N + 0.5)), dur });
  }

  // ───────────── 樂器（每個音獨立的節點，結束後自動釋放） ─────────────
  function G(c, v) { const g = c.createGain(); g.gain.value = v; return g; }
  function O(c, type, f, t, stop) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(stop); return o; }
  function F(c, type, f, q) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q == null ? 0.7 : q; return b; }
  function vib(c, params, t, stop, rate, depth, delay) { // 一個 LFO 可同時接多個頻率參數
    const l = O(c, 'sine', rate, t, stop), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(depth, t + delay + 0.35);
    l.connect(g); [].concat(params).forEach(p => g.connect(p));
  }
  function noise(S, t, len) {
    const src = S.ctx.createBufferSource(); src.buffer = S.R.noise;
    const off = (t * 3.731) % (S.R.noise.duration - len - 0.05);
    src.start(t, Math.max(0, off), len);
    return src;
  }
  // 通用：起音 a 秒到 pk，接著衰減到 sus*pk（時間常數 dtc），結束時釋放（時間常數 rtc）
  function env(gp, t, end, a, pk, sus, dtc, rtc) {
    gp.setValueAtTime(0, t);
    gp.linearRampToValueAtTime(pk, t + a);
    if (end > t + a + 0.005) gp.setTargetAtTime(pk * sus, t + a, dtc);
    gp.setTargetAtTime(0, Math.max(end, t + a + 0.002), rtc);
  }

  // 自訂波形：一個振盪器就有多個泛音（比疊好幾個振盪器省 CPU）
  const WAVES = { piano: [0.81, 0.28, 0.09, 0, 0.032, 0, 0.017], bass: [1, 0.3, 0.12, 0.05], sub: [1, 0.15, 0.1], flute: [1, 0.12, 0.03], reed: [1, 0.45, 0.5, 0.25, 0.28, 0.12, 0.14, 0.06, 0.07] };
  function W(c, name, f, t, stop) {
    const R = res(c);
    if (!R.pw[name]) { const h = WAVES[name], re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((x, k) => (im[k + 1] = x)); R.pw[name] = c.createPeriodicWave(re, im); }
    const o = c.createOscillator(); o.setPeriodicWave(R.pw[name]); o.frequency.value = f; o.start(t); o.stop(stop); return o;
  }

  const I = {};
  I.piano = (S, out, t, d, n, v) => {
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.55, pk = v * 0.42;
    const a = c.createGain(), gp = a.gain;
    gp.setValueAtTime(0, t); gp.linearRampToValueAtTime(pk, t + 0.004);
    gp.setTargetAtTime(pk * 0.45, t + 0.004, 0.09);
    const e2 = t + 0.25, tc = clamp(2.2 - (n - 48) * 0.045, 0.45, 2.6);
    if (end > e2 + 0.01) gp.setTargetAtTime(0, e2, tc);
    gp.setTargetAtTime(0, Math.max(end, t + 0.01), 0.08);
    const lp = F(c, 'lowpass', Math.min(f * 9, 11000), 0.5);
    lp.frequency.setValueAtTime(Math.min(f * 9, 11000), t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(f * 3 + 300, 6000), t + 0.5); // 有終點的漸變：結束後濾波器不必每個樣本重算，省 CPU
    W(c, 'piano', f, t, stop).connect(lp); lp.connect(a); a.connect(out);
  };
  I.ep = (S, out, t, d, n, v) => { // FM 電鋼琴
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.7, pk = v * 0.4;
    const car = O(c, 'sine', f, t, stop), mod = O(c, 'sine', f, t, stop), mg = c.createGain();
    mg.gain.setValueAtTime(f * (0.5 + 1.4 * v), t); mg.gain.setTargetAtTime(f * 0.12, t, 0.28);
    mod.connect(mg); mg.connect(car.frequency);
    const tine = O(c, 'sine', f * 4.01, t, stop), tg = c.createGain();
    tg.gain.setValueAtTime(0, t); tg.gain.linearRampToValueAtTime(pk * 0.18, t + 0.002); tg.gain.setTargetAtTime(0, t + 0.002, 0.05);
    const a = c.createGain(), gp = a.gain;
    gp.setValueAtTime(0, t); gp.linearRampToValueAtTime(pk, t + 0.004); gp.setTargetAtTime(pk * 0.5, t + 0.004, 0.3);
    if (end > t + 0.6) gp.setTargetAtTime(0, t + 0.6, 1.6);
    gp.setTargetAtTime(0, Math.max(end, t + 0.01), 0.12);
    car.connect(a); tine.connect(tg); tg.connect(a); a.connect(out);
  };
  I.bass = (S, out, t, d, n, v) => { // 低音提琴撥弦
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.35, pk = v * 0.6;
    const a = c.createGain(), gp = a.gain;
    gp.setValueAtTime(0, t); gp.linearRampToValueAtTime(pk, t + 0.008); gp.setTargetAtTime(0, t + 0.008, 0.55);
    gp.setTargetAtTime(0, Math.max(end, t + 0.02), 0.045);
    const lp = F(c, 'lowpass', 520 + f * 2.5, 0.6);
    lp.frequency.setValueAtTime(900 + f * 4, t); lp.frequency.exponentialRampToValueAtTime(420 + f * 2, t + 0.2);
    W(c, 'bass', f, t, stop).connect(lp); lp.connect(a); a.connect(out);
  };
  I.sub = (S, out, t, d, n, v) => { // 溫暖低音（lo-fi）
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.4, pk = v * 0.62;
    const a = c.createGain(); env(a.gain, t, end, 0.012, pk, 0.7, 0.3, 0.06);
    W(c, 'sub', f, t, stop).connect(a); a.connect(out);
  };
  function pluck(S, out, t, d, n, v, bright, t60, lpf) {
    const c = S.ctx, kb = ksBuf(c, n, bright, t60);
    const src = c.createBufferSource(); src.buffer = kb.buf; src.playbackRate.value = kb.rate;
    const end = Math.min(t + d, t + kb.dur / kb.rate - 0.5);
    const a = c.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * 0.55, t + 0.002);
    a.gain.setTargetAtTime(0, Math.max(end, t + 0.01), 0.09);
    const lp = F(c, 'lowpass', lpf, 0.5);
    src.connect(lp); lp.connect(a); a.connect(out);
    src.start(t); src.stop(Math.max(end, t + 0.01) + 0.6);
  }
  I.nylon = (S, out, t, d, n, v, o) => pluck(S, out, t, d, n, v, 0.45, 2.6, o.lp || 3000);
  I.brass = (S, out, t, d, n, v) => {
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.4, pk = v * 0.3;
    const a = c.createGain(); env(a.gain, t, end, 0.03, pk, 0.75, 0.15, 0.06);
    const lp = F(c, 'lowpass', f * 3, 1.1);
    lp.frequency.setValueAtTime(f * 1.3, t); lp.frequency.linearRampToValueAtTime(Math.min(f * 5 + 800, 7000), t + 0.05);
    lp.frequency.exponentialRampToValueAtTime(Math.min(f * 3 + 400, 5000), t + 0.4);
    [0].forEach(dt => {
      const o = O(c, 'sawtooth', f, t, stop);
      o.frequency.setValueAtTime(f * (0.975 + dt), t); o.frequency.linearRampToValueAtTime(f * (1 + dt), t + 0.045);
      o.connect(lp);
    });
    lp.connect(a); a.connect(out);
  };
  I.sax = (S, out, t, d, n, v) => {
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.35, pk = v * 0.3;
    const a = c.createGain(); env(a.gain, t, end, 0.035, pk, 0.85, 0.2, 0.07);
    const lp = F(c, 'lowpass', Math.min(f * 3 + 300, 4500), 1.6);
    const o1 = W(c, 'reed', f, t, stop);
    vib(c, o1.frequency, t, stop, 5, f * 0.006, 0.22);
    o1.connect(lp); lp.connect(a); a.connect(out);
  };
  I.flute = (S, out, t, d, n, v) => {
    const c = S.ctx, f = mtof(n), end = t + d, stop = Math.max(end, t + 0.05) + 0.6, pk = v * 0.32;
    const a = c.createGain(); env(a.gain, t, end, 0.07, pk, 0.85, 0.3, 0.1);
    const o1 = W(c, 'flute', f, t, stop);
    vib(c, o1.frequency, t, stop, 5, f * 0.005, 0.25);
    const br = noise(S, t, 0.25), bf = F(c, 'bandpass', f * 1.5, 2), bg = c.createGain(); // 起音時一點氣音
    bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(0.15, t + 0.03); bg.gain.setTargetAtTime(0, t + 0.03, 0.04);
    br.connect(bf); bf.connect(bg); bg.connect(a);
    o1.connect(a); a.connect(out);
  };
  I.bell = (S, out, t, d, n, v) => {
    const c = S.ctx, f = mtof(n), stop = t + 3, pk = v * 0.25;
    const a = c.createGain(), gp = a.gain;
    gp.setValueAtTime(0, t); gp.linearRampToValueAtTime(pk, t + 0.002); gp.setTargetAtTime(0, t + 0.002, 0.6);
    const o1 = O(c, 'sine', f, t, stop), o2 = O(c, 'sine', f * 2.76, t, stop), g2 = c.createGain();
    g2.gain.setValueAtTime(0.3, t); g2.gain.setTargetAtTime(0, t, 0.12);
    o1.connect(a); o2.connect(g2); g2.connect(a); a.connect(out);
  };
  // 鼓組
  function drumNoise(S, out, t, v, type, freq, q, a, tc, len) {
    const c = S.ctx, src = noise(S, t, len), fl = F(c, type, freq, q), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, tc);
    src.connect(fl); fl.connect(g); g.connect(out);
    return g;
  }
  I.kick = (S, out, t, d, n, v, o) => {
    const c = S.ctx, tc = o.tc || 0.12, stop = t + tc * 9;
    const os = O(c, 'sine', o.f0 || 140, t, stop);
    os.frequency.setValueAtTime(o.f0 || 140, t); os.frequency.exponentialRampToValueAtTime(o.f1 || 45, t + 0.12);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.setTargetAtTime(0, t + 0.01, tc);
    os.connect(g); g.connect(out);
  };
  I.snare = (S, out, t, d, n, v, o) => {
    const c = S.ctx, tc = o.tc || 0.07;
    drumNoise(S, out, t, v * 0.8, 'bandpass', o.bp || 1900, 0.7, 0.002, tc, tc * 7);
    const os = O(c, 'triangle', 185, t, t + 0.4), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.5, t + 0.002); g.gain.setTargetAtTime(0, t + 0.003, 0.04);
    os.connect(g); g.connect(out);
  };
  I.brush = (S, out, t, d, n, v, o) => drumNoise(S, out, t, v * 0.5, 'bandpass', o.bp || 3200, 0.6, o.a || 0.01, o.tc || 0.08, Math.min(2.5, (o.a || 0.01) + (o.tc || 0.08) * 7));
  I.hat = (S, out, t, d, n, v, o) => drumNoise(S, out, t, v * 0.5, 'highpass', o.hp || 7500, 0.6, 0.001, o.tc || 0.03, (o.tc || 0.03) * 7);
  I.shaker = (S, out, t, d, n, v) => drumNoise(S, out, t, v * 0.45, 'highpass', 5500, 0.6, 0.012, 0.03, 0.3);
  I.ride = (S, out, t, d, n, v) => {
    const c = S.ctx;
    drumNoise(S, out, t, v * 0.35, 'bandpass', 6800, 1.2, 0.001, 0.26, 1.6);
    const os = O(c, 'sine', 3120, t, t + 1.5), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.07, t + 0.001); g.gain.setTargetAtTime(0, t + 0.001, 0.2);
    os.connect(g); g.connect(out);
  };
  I.crash = (S, out, t, d, n, v) => drumNoise(S, out, t, v * 0.4, 'highpass', 3800, 0.5, 0.002, 0.7, 2.9);
  I.rim = (S, out, t, d, n, v) => {
    const c = S.ctx, os = O(c, 'sine', 1750, t, t + 0.2), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.35, t + 0.001); g.gain.setTargetAtTime(0, t + 0.001, 0.014);
    os.connect(g); g.connect(out);
    drumNoise(S, out, t, v * 0.25, 'bandpass', 3000, 1, 0.001, 0.01, 0.12);
  };

  // ───────────── 編曲建構器 ─────────────
  function build(song) {
    if (song._bars) return song._bars;
    const bars = [];
    song.form.forEach(sn => {
      const sec = song.sec[sn];
      const chs = sec.ch || song.sec[sec.like].ch;
      const mel = sec.mel ? parseMel(sec.mel) : null;
      if (mel && Math.abs(mel.len - chs.length * 4) > 1e-6) throw new Error(song.id + ' ' + sn + ' 旋律長度 ' + mel.len + ' ≠ ' + chs.length * 4);
      chs.forEach((cs, bi) => {
        const toks = cs.trim().split(/\s+/), segD = 4 / toks.length;
        bars.push({
          i: bars.length, sec: sn, sb: bi, nb: chs.length,
          ch: toks.map((s, k) => ({ s, c: chord(s), t: k * segD, d: segD })),
          mel: mel ? mel.filter(e => e.t >= bi * 4 - 1e-9 && e.t < bi * 4 + 4 - 1e-9).map(e => ({ t: e.t - bi * 4, d: e.d, n: e.n })) : [],
          ev: [],
        });
      });
    });
    const seed = song.seed || 1;
    const H = {
      bars, song, mem: {}, scale: song.scale,
      r: (b, k) => hash(seed, b.i, Math.round(k * 64)),
      add(b, t, i, n, d, v, o) {
        o = o || {};
        let x = o.x || 0;
        if (song.human && !o.nh) x += (H.r(b, 5000 + t * 13 + (n || 0) * 0.37 + i.length) - 0.5) * 2 * song.human;
        b.ev.push({ t, i, n, d, v, o, c: o.c || i, x });
      },
      mel(b, inst, v, o, tr, dt) {
        b.mel.forEach(e => H.add(b, e.t + (dt || 0), inst, e.n + (tr || 0), e.d * 0.95, v * (0.88 + 0.2 * H.r(b, 700 + e.t)), o));
      },
      segAt(b, t) { let s = b.ch[0]; b.ch.forEach(x => { if (t >= x.t - 1e-9) s = x; }); return s; },
      vo(c, lo, hi, key, opt) {
        const vs = voicings(c, lo, hi, opt || {});
        if (!vs.length) return [place(c.r, (lo + hi) >> 1, lo, hi)];
        const prev = H.mem['vo_' + key];
        let best = vs[0], bc = 1e9;
        vs.forEach(v => {
          let cost;
          if (prev) { cost = 0; const L = Math.min(v.length, prev.length); for (let k = 0; k < L; k++) cost += Math.abs(v[k] - prev[k]); cost += Math.abs(v[v.length - 1] - prev[prev.length - 1]) * 0.5; }
          else cost = Math.abs((v[0] + v[v.length - 1]) / 2 - (lo + hi) / 2);
          cost += Math.abs((v[0] + v[v.length - 1]) / 2 - (lo + hi) / 2) * 0.35; // 別飄出範圍中心太遠
          if (cost < bc) { bc = cost; best = v; }
        });
        H.mem['vo_' + key] = best;
        return best;
      },
      under(c, top, k) { // 在旋律音下方排 k 個和弦音（樂團齊奏和聲）
        let iv = c.iv.length >= 4 ? c.iv.filter(x => x !== 0) : c.iv;
        const pcs = iv.map(x => (c.r + x) % 12), out = [top];
        let n = top - 1;
        while (out.length < k + 1 && n > top - 14) { if (pcs.indexOf(mod12(n)) >= 0 && mod12(n) !== mod12(top)) out.unshift(n); n--; }
        return out;
      },
      root(c, key, lo, hi) {
        const prev = H.mem['rt_' + key] == null ? (lo + hi) >> 1 : H.mem['rt_' + key];
        const n = place(c.b, prev, lo, hi);
        H.mem['rt_' + key] = n;
        return n;
      },
      walk(o) { // 走路貝斯：每拍一音，換和弦前用半音／五度接近
        const out = [], segs = [];
        bars.forEach(b => b.ch.forEach(s => segs.push({ b, s })));
        let prev = H.mem['wk'] == null ? (o.lo + o.hi) >> 1 : H.mem['wk'];
        segs.forEach((x, si) => {
          const s = x.s, nx = segs[(si + 1) % segs.length].s, arr = out[x.b.i] || (out[x.b.i] = []);
          const root = place(s.c.b, prev, o.lo, o.hi);
          let cur = root; const beats = Math.round(s.d);
          arr.push({ t: s.t, n: root });
          const target = place(nx.c.b, cur, o.lo, o.hi);
          for (let k = 1; k < beats; k++) {
            let n;
            const rr = H.r(x.b, 300 + s.t * 4 + k);
            if (k === beats - 1) {
              const ch = [target - 1, target + 1].filter(m => m >= o.lo && m <= o.hi && m !== cur);
              const fifth = place(mod12(nx.c.b + 7), target, o.lo, o.hi);
              if (rr < 0.72 && ch.length) n = ch.sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur))[rr < 0.5 ? 0 : ch.length - 1];
              else n = fifth !== cur ? fifth : (ch[0] || cur + 2);
            } else {
              const dir = target >= cur ? 1 : -1;
              const pool = k % 2 === 0 ? s.c.pcs : [...new Set(s.c.pcs.concat(H.scale))];
              let bc = 1e9; n = cur + dir * 2;
              for (let m = cur - 6; m <= cur + 6; m++) {
                if (m === cur || m < o.lo || m > o.hi || pool.indexOf(mod12(m)) < 0) continue;
                const cost = Math.abs(m - cur) + ((m - cur) * dir > 0 ? 0 : 3) + H.r(x.b, 400 + s.t * 4 + k * 7 + m) * 2.5;
                if (cost < bc) { bc = cost; n = m; }
              }
            }
            arr.push({ t: s.t + k, n }); cur = n;
          }
          prev = cur;
        });
        H.mem['wk'] = prev;
        return out;
      },
      improv(b, inst, o) { // 即興：拍點用和弦音、反拍用音階，兩小節一句
        const st = H.mem['im_' + o.key] || (H.mem['im_' + o.key] = { n: (o.lo + o.hi) >> 1, dir: 1 });
        const first = b.sb % 2 === 0, g = o.grid || 0.5;
        const start = first ? (H.r(b, 1) < 0.5 ? 0.5 : 1) : 0, stop = first ? 4 : 2 + (H.r(b, 2) < 0.5 ? 0 : 1);
        const notes = [];
        for (let t = start; t < stop - 1e-9; t += g) {
          if (H.r(b, 10 + t * 4) > o.dens) continue;
          const c = H.segAt(b, t).c, onBeat = Math.abs(t - Math.round(t)) < 1e-9;
          const pool = onBeat ? c.pcs : [...new Set((o.scale || H.scale).concat(o.scale ? [] : c.pcs))];
          let best = null, bd = 1e9;
          for (let m = st.n - 5; m <= st.n + 5; m++) {
            if (m === st.n || m < o.lo || m > o.hi || pool.indexOf(mod12(m)) < 0) continue;
            const cost = Math.abs(m - st.n) + ((m - st.n) * st.dir > 0 ? 0 : 4) + H.r(b, 50 + t * 4 + m) * 2;
            if (cost < bd) { bd = cost; best = m; }
          }
          if (best === null) continue;
          st.n = best;
          if (best >= o.hi - 2) st.dir = -1; else if (best <= o.lo + 2) st.dir = 1; else if (H.r(b, 90 + t * 2) < 0.22) st.dir *= -1;
          notes.push({ t, n: best });
        }
        notes.forEach((x, k) => {
          const nxT = k + 1 < notes.length ? notes[k + 1].t : stop;
          H.add(b, x.t, inst, x.n, Math.min(nxT - x.t, 1.5) * 0.92, o.v * (Math.abs(x.t % 1) < 1e-9 ? 1 : 0.82) * (0.85 + 0.3 * H.r(b, 70 + x.t)), { c: o.c });
        });
      },
      hit(b, t, inst, notes, d, v, o) { // 和弦一次彈下（可分散成刷弦）
        o = o || {};
        notes.forEach((n, k) => H.add(b, t, inst, n, d, v * (k === notes.length - 1 ? 1.05 : 0.88), Object.assign({}, o, { x: (o.x || 0) + k * (o.spread || 0) })));
      },
    };
    // 跑兩次：第一次只用來讓「和聲走向／貝斯／即興」的狀態接上循環尾巴，確保接縫自然
    song.arrange(H);
    bars.forEach(b => (b.ev = []));
    song.arrange(H);
    bars.forEach(b => b.ev.sort((a, c) => a.t - c.t));
    song._bars = bars;
    return bars;
  }

  // 爵士鼓（ride + 腳踏鈸 + 刷子或小鼓鬼音）
  const RIDE = [[0, 0.75], [1, 1], [1.5, 0.5], [2, 0.75], [3, 1], [3.5, 0.5]];
  function jazzKit(H, b, o) {
    const v = o.v || 1;
    RIDE.forEach(p => H.add(b, p[0], 'ride', 0, 0.5, p[1] * v * (0.88 + 0.2 * H.r(b, p[0] * 4 + 100))));
    H.add(b, 1, 'hat', 0, 0.1, 0.55 * v, { tc: 0.03, hp: 6000 }); H.add(b, 3, 'hat', 0, 0.1, 0.55 * v, { tc: 0.03, hp: 6000 });
    if (o.brush) {
      for (let k = 0; k < 4; k++) H.add(b, k, 'brush', 0, 1, (k % 2 ? 0.6 : 0.42) * v, { a: 0.07, tc: 0.15, bp: 2800 });
    } else {
      [0, 2].forEach(k => H.add(b, k, 'kick', 0, 0.3, 0.28 * v, { f0: 110, f1: 50, tc: 0.1 }));
      [0.5, 1.5, 2.5, 3.5].forEach(t => { if (H.r(b, 200 + t * 2) < 0.28) H.add(b, t, 'snare', 0, 0.2, (0.13 + 0.1 * H.r(b, 220 + t)) * v, { tc: 0.05 }); });
      if (o.fill && b.sb === b.nb - 1) [[2.5, 0.35], [3, 0.45], [3.5, 0.6]].forEach(p => H.add(b, p[0], 'snare', 0, 0.2, p[1] * v, { tc: 0.06 }));
    }
  }
  const COMP4 = [[[0, 1.2]], [[1.5, 0.5], [3, 0.8]], [[0, 0.5], [2.5, 1]], [[1.5, 1.4]], [[0, 0.9], [3.5, 0.4]], [[1, 0.6], [2.5, 0.5]]];
  const COMP2 = [[[0, 1]], [[0.5, 1]], [[1.5, 0.4]], [[0, 0.4], [1.5, 0.4]]];
  function comp(H, b, inst, lo, hi, key, v, o) {
    b.ch.forEach((seg, si) => {
      const vo = H.vo(seg.c, lo, hi, key, { rootless: true, max: 4 });
      const pats = seg.d >= 4 ? COMP4 : COMP2;
      const p = pats[Math.floor(H.r(b, si + 3 + (o && o.salt || 0)) * pats.length)];
      p.forEach(h => H.hit(b, seg.t + h[0], inst, vo, h[1], v * (0.85 + 0.3 * H.r(b, si * 7 + h[0] * 2)), { spread: 0.007, c: o && o.c }));
    });
  }

  // ───────────── 4 首曲子（旋律、和弦進行皆為本專案原創） ─────────────
  const SONGS = [
    {
      id: 'jazz', name: '爵士酒廊', desc: '慵懶鋼琴爵士，刷子鼓輕輕掃，搖擺節奏', use: '大廳日常營業',
      bpm: 100, swing: 0.64, key: 'F 大調', seed: 11, human: 0.01, gain: 1.08,
      scale: [5, 7, 9, 10, 0, 2, 4],
      mix: { piano: [0.5, -0.18, 0.2], lead: [0.58, 0.08, 0.24], bass: [0.95, 0.05, 0.04], ride: [0.2, 0.35, 0.12], brush: [0.32, -0.1, 0.1], hat: [0.16, 0.3, 0.08] },
      sec: {
        A: { ch: ['Fmaj7', 'Gm7 C7', 'Am7 D7b9', 'Gm7 C7', 'Fmaj7', 'Bbmaj7 Eb9', 'Am7 D7', 'Gm7 C7'],
          mel: 'r:1.5 C5:0.5 E5:0.5 F5:0.5 G5:1  E5:1.5 D5:0.5 Bb4:1 r:1  r:0.5 A4:0.5 C5:0.5 E5:0.5 D5:1 C5:1  Bb4:2 r:1 A4:0.5 Bb4:0.5  C5:1.5 A4:0.5 E5:2  D5:1 C5:0.5 Bb4:0.5 G5:1.5 F5:0.5  E5:1 C5:1 r:0.5 F#4:0.5 A4:0.5 C5:0.5  Bb4:1.5 A4:0.5 G4:1 r:1' },
        A2: { ch: ['Fmaj7', 'Gm7 C7', 'Am7 D7b9', 'Gm7 C7', 'Fmaj7', 'Bbmaj7 Eb9', 'Am7 D7', 'Fmaj7 F7'],
          mel: 'r:1.5 C5:0.5 E5:0.5 F5:0.5 G5:1  E5:1.5 D5:0.5 Bb4:1 r:1  r:0.5 A4:0.5 C5:0.5 E5:0.5 D5:1 C5:1  Bb4:2 r:1 A4:0.5 Bb4:0.5  C5:1.5 A4:0.5 E5:2  D5:1 C5:0.5 Bb4:0.5 G5:1.5 F5:0.5  E5:1 G5:0.5 E5:0.5 D5:1 C5:1  F5:2 r:1 Eb5:1' },
        B: { ch: ['Bbmaj7', 'Bbm6 Eb9', 'Am7', 'Abm7 Db9', 'Gm7', 'C7sus4 C7', 'Fmaj7 D7', 'Gm7 C7'],
          mel: 'D5:1.5 F5:0.5 A5:1 G5:1  F5:2 Db5:1 C5:1  C5:1.5 E5:0.5 G5:2  Gb5:1.5 Eb5:0.5 F5:1 Eb5:1  D5:2 r:0.5 Bb4:0.5 D5:0.5 F5:0.5  F5:2 E5:1 D5:1  C5:2 r:0.5 A4:0.5 F#4:1  G4:1.5 Bb4:0.5 E5:1 r:1' },
        S: { like: 'A' },
      },
      form: ['A', 'A2', 'B', 'A', 'S'],
      arrange(H) {
        const wb = H.walk({ lo: 31, hi: 50 });
        H.bars.forEach(b => {
          wb[b.i].forEach(x => H.add(b, x.t, 'bass', x.n, 0.92, x.t % 2 ? 0.78 : 0.9));
          jazzKit(H, b, { brush: true, v: b.sec === 'S' ? 1.1 : 1 });
          comp(H, b, 'piano', 51, 67, 'pc', b.mel.length ? 0.4 : 0.48);
          if (b.mel.length) H.mel(b, 'piano', 0.62, { c: 'lead' });
          else H.improv(b, 'piano', { lo: 63, hi: 81, dens: 0.7, v: 0.52, c: 'lead', key: 'solo' });
        });
      },
    },
    {
      id: 'bossa', name: '波沙諾瓦', desc: '尼龍吉他輕刷和弦，沙鈴與木框敲擊，輕鬆不搶戲', use: '大廳日常、下午時段',
      bpm: 132, swing: 0.5, key: 'A 小調', seed: 22, human: 0.008, gain: 1.07,
      scale: [9, 11, 0, 2, 4, 5, 7],
      mix: { nylon: [0.75, -0.15, 0.18], solo: [0.7, 0.2, 0.22], bass: [0.8, 0, 0.04], shaker: [0.2, 0.35, 0.04], rim: [0.3, -0.25, 0.1], kick: [0.32, 0, 0], lead: [0.5, 0.12, 0.28] },
      sec: {
        A: { ch: ['Am9', 'Am9', 'Dm9', 'G13', 'Cmaj9', 'Fmaj7', 'Bm7b5', 'E7b9'],
          mel: 'r:1 E5:0.5 G5:1 B5:1.5  A5:2 G5:1 E5:1  F5:1.5 E5:0.5 D5:1 C5:1  B4:3 r:1  r:0.5 C5:0.5 E5:0.5 G5:0.5 B5:2  A5:1.5 G5:0.5 E5:1 C5:1  D5:1.5 F5:0.5 A5:1 G5:0.5 F5:0.5  E5:1 G#4:1 B4:1 D5:1' },
        B: { ch: ['Fmaj7', 'Em7', 'Dm9', 'Cmaj7', 'Bbmaj7', 'A7sus4 A7', 'Dm9', 'E7b9'],
          mel: 'C5:1 A4:0.5 C5:0.5 E5:2  D5:1 B4:0.5 D5:0.5 G5:2  F5:1.5 E5:0.5 C5:1 A4:1  B4:3 r:1  D5:1 F5:0.5 A5:2.5  G5:1 D5:1 C#5:2  E5:1.5 F5:0.5 A5:2  G#5:1 F5:1 D5:1 B4:1' },
        C: { ch: ['Am9', 'Bm7b5 E7', 'Am9', 'Bm7b5 E7', 'Fmaj7', 'Fmaj7', 'Bm7b5', 'E7b9'] },
      },
      form: ['A', 'A', 'B', 'C', 'A', 'B'],
      arrange(H) {
        H.bars.forEach(b => {
          const even = b.i % 2 === 0;
          // 貝斯（拇指低音）：1、3 拍＋切分
          const r1 = H.root(b.ch[0].c, 'bb', 33, 47), s2 = b.ch[b.ch.length - 1], r2 = b.ch.length > 1 ? H.root(s2.c, 'bb', 33, 47) : r1;
          const f1 = r1 + 7 > 47 ? r1 - 5 : r1 + 7, f2 = r2 + 7 > 47 ? r2 - 5 : r2 + 7;
          H.add(b, 0, 'bass', r1, 1.4, 0.85); H.add(b, 1.5, 'bass', f1, 0.45, 0.42);
          H.add(b, 2, 'bass', b.ch.length > 1 ? r2 : f1, 1.4, 0.75); H.add(b, 3.5, 'bass', b.ch.length > 1 ? f2 : r1, 0.45, 0.42);
          // 吉他刷和弦
          const pat = even ? [[0, 1.3], [1.5, 1.3], [3, 0.9]] : [[0.5, 1.3], [2, 1.3], [3.5, 0.45]];
          pat.forEach(p => {
            const seg = H.segAt(b, p[0]);
            H.hit(b, p[0], 'nylon', H.vo(seg.c, 52, 67, 'g', { max: 4 }), p[1], 0.5 * (p[0] % 1 ? 0.85 : 1), { spread: 0.012 });
          });
          // 打擊
          for (let k = 0; k < 8; k++) H.add(b, k * 0.5, 'shaker', 0, 0.2, k % 2 ? 0.32 : 0.52);
          (even ? [0, 1.5, 3] : [1, 2.5]).forEach(t => H.add(b, t, 'rim', 0, 0.1, 0.5));
          [[0, 0.5], [1.5, 0.22], [2, 0.42], [3.5, 0.22]].forEach(p => H.add(b, p[0], 'kick', 0, 0.3, p[1], { f0: 100, f1: 50, tc: 0.12 }));
          if (b.mel.length) H.mel(b, 'flute', 0.55, { c: 'lead' });
          else H.improv(b, 'nylon', { lo: 64, hi: 79, dens: 0.55, v: 0.6, c: 'solo', key: 'imp' });
        });
      },
    },
    {
      id: 'swing', name: '大樂團搖擺', desc: '熱鬧的賭場大樂團，薩克斯風齊奏、銅管重音', use: '娛樂桌、熱門時段、活動',
      bpm: 160, swing: 0.66, key: 'Bb 藍調', seed: 33, human: 0.008, gain: 0.72,
      scale: [10, 0, 2, 3, 5, 7, 8],
      mix: { sax: [0.5, -0.2, 0.18], sax2: [0.4, -0.25, 0.15], brass: [0.42, 0.22, 0.2], piano: [0.42, -0.1, 0.16], lead: [0.5, 0.1, 0.2], bass: [0.95, 0, 0.04], ride: [0.22, 0.35, 0.12], hat: [0.17, 0.3, 0.08], snare: [0.25, 0, 0.12], kick: [0.35, 0, 0], crash: [0.14, 0.35, 0.2] },
      sec: {
        H: { ch: ['Bb7', 'Eb7', 'Bb7', 'Fm7 Bb7', 'Eb7', 'Edim7', 'Bb7', 'Dm7 G7', 'Cm7', 'F7', 'Bb7 G7', 'Cm7 F7'],
          mel: 'r:0.5 F4:0.5 Ab4:0.5 Bb4:1 r:1.5  r:1 G4:0.5 Bb4:0.5 Db5:1 r:1  r:0.5 F4:0.5 Ab4:0.5 Bb4:0.5 D5:1 Bb4:1  Ab4:1 r:3  r:0.5 G4:0.5 Bb4:0.5 Db5:1 r:1.5  r:1 G4:0.5 Bb4:0.5 Db5:1 r:1  D5:1.5 Bb4:0.5 F4:1 r:1  r:2 B4:0.5 D5:0.5 F5:1  Eb5:1.5 C5:0.5 G4:1 r:1  r:0.5 A4:0.5 C5:0.5 Eb5:1 r:1.5  D5:1 Bb4:1 B4:1 r:1  C5:1 r:1 A4:0.5 C5:0.5 Eb5:1' },
        S: { like: 'H', mel: 'r:0.5 F4:0.5 Ab4:0.5 Bb4:1 r:1.5  r:1 G4:0.5 Bb4:0.5 Db5:1 r:1  r:0.5 F4:0.5 Ab4:0.5 Bb4:0.5 D5:1 Bb4:1  Ab4:1 r:3  r:0.5 G4:0.5 Bb4:0.5 Db5:1 r:1.5  r:1 G4:0.5 Bb4:0.5 Db5:1 r:1  D5:1.5 Bb4:0.5 F4:1 r:1  r:2 B4:0.5 D5:0.5 F5:1  Eb5:1.5 C5:0.5 G4:1 r:1  r:0.5 A4:0.5 C5:0.5 Eb5:1 r:1.5  D5:1 Bb4:1 B4:1 r:1  C5:1 r:1 A4:0.5 C5:0.5 Eb5:1' },
        R: { like: 'H' }, D: { like: 'H' },
      },
      form: ['H', 'R', 'S', 'D', 'H'],
      arrange(H) {
        const wb = H.walk({ lo: 28, hi: 48 });
        H.bars.forEach(b => {
          const s = b.sec;
          wb[b.i].forEach(x => H.add(b, x.t, 'bass', x.n, 0.9, x.t % 2 ? 0.8 : 0.9));
          jazzKit(H, b, { v: s === 'S' ? 1.15 : s === 'D' ? 0.8 : 1, fill: true });
          if (b.sb === 0 && (s === 'S' || s === 'H')) H.add(b, 0, 'crash', 0, 2, 0.5);
          comp(H, b, 'piano', 52, 68, 'pc', s === 'S' ? 0.3 : 0.42);
          if (s === 'H') {
            H.mel(b, 'sax', 0.6, { c: 'sax' }); H.mel(b, 'sax', 0.5, { c: 'sax2' }, -12);
            // 銅管在旋律空檔回應
            const occ = []; b.mel.forEach(e => occ.push([e.t, e.t + e.d]));
            let gs = 0, best = [0, 0];
            occ.concat([[4, 4]]).forEach(o => { if (o[0] - gs > best[1] - best[0]) best = [gs, o[0]]; gs = Math.max(gs, o[1]); });
            if (best[1] - best[0] >= 1.5) {
              const seg = H.segAt(b, best[0] + 0.5), vo = H.vo(seg.c, 58, 72, 'br', { rootless: true, max: 4 });
              H.hit(b, best[0] + 0.5, 'brass', vo, 0.35, 0.5);
              if (best[0] + 1 < best[1] - 0.25) H.hit(b, best[0] + 1, 'brass', vo, 0.55, 0.55);
            }
          } else if (s === 'S') {
            b.mel.forEach(e => {
              const seg = H.segAt(b, e.t);
              H.hit(b, e.t, 'brass', H.under(seg.c, e.n, 3), Math.max(0.3, e.d * 0.9), 0.55);
              H.add(b, e.t, 'sax', e.n - 12, e.d * 0.92, 0.5, { c: 'sax2' });
            });
          } else if (s === 'R') {
            b.ch.forEach(seg => H.hit(b, seg.t, 'sax', H.vo(seg.c, 55, 67, 'sp', { rootless: true, max: 3 }), seg.d - 0.1, 0.32, { c: 'sax' }));
            H.improv(b, 'piano', { lo: 63, hi: 82, dens: 0.5, v: 0.5, c: 'lead', key: 'pi' });
          } else {
            H.improv(b, 'piano', { lo: 62, hi: 82, dens: 0.75, v: 0.55, c: 'lead', key: 'pi' });
          }
        });
      },
    },
    {
      id: 'lofi', name: 'Lo-fi 放鬆', desc: '慢慢的溫暖電鋼琴＋鬆鬆的鼓，帶一點黑膠底噪', use: '掛機、深夜、離線收益畫面',
      bpm: 72, swing: 0.5, swing16: 0.6, key: 'F 大調', seed: 44, human: 0.014, gain: 0.72, lp: 5200, vinyl: 0.05,
      scale: [5, 7, 9, 10, 0, 2, 4],
      mix: { ep: [0.62, 0, 0.24], keys: [0.42, 0.22, 0.32], bass: [0.85, 0, 0], kick: [0.58, 0, 0], snare: [0.3, 0.05, 0.14], hat: [0.16, 0.25, 0.05] },
      sec: {
        A: { ch: ['Bbmaj9', 'Am7', 'Gm9', 'C7sus4', 'Bbmaj9', 'Am7', 'Gm9', 'C7sus4'] },
        B: { ch: ['Dm9', 'Bbmaj9', 'Gm9', 'Cm9 F13', 'Bbmaj9', 'Am7 D7b9', 'Gm9', 'C7sus4'],
          mel: 'r:1.5 E5:0.5 F5:0.5 A5:1.5  G5:1 F5:0.5 D5:2.5  r:1 Bb4:0.5 C5:0.5 D5:0.5 F5:1.5  Eb5:2 D5:2  r:1.5 C5:0.5 D5:0.5 F5:1.5  E5:1.5 C5:0.5 Eb5:1 C5:1  D5:1 Bb4:0.5 A4:2.5  G4:1 r:3' },
        A2: { like: 'A' },
        C: { ch: ['Bbmaj9', 'Am7', 'Gm9', 'C7sus4'] },
      },
      form: ['A', 'B', 'A2', 'C'],
      arrange(H) {
        H.bars.forEach(b => {
          const brk = b.sec === 'C', alt = b.i % 2;
          b.ch.forEach(seg => {
            const vo = H.vo(seg.c, 50, 70, 'ep', { rootless: true, max: 4 });
            if (seg.d >= 4) {
              H.hit(b, seg.t, 'ep', vo, alt ? 2.3 : 3.8, 0.5, { spread: 0.022, x: 0.012 });
              if (alt) H.hit(b, seg.t + 2.5, 'ep', vo, 1.4, 0.38, { spread: 0.018, x: 0.01 });
            } else H.hit(b, seg.t, 'ep', vo, seg.d - 0.1, 0.5, { spread: 0.022, x: 0.012 });
            const r = H.root(seg.c, 'sb', 36, 48);
            H.add(b, seg.t, 'sub', r, 1.4, 0.9, { c: 'bass' });
            if (seg.d >= 4) { H.add(b, seg.t + 1.75, 'sub', r, 0.25, 0.5, { c: 'bass' }); H.add(b, seg.t + 2.5, 'sub', alt ? r + 7 : r, 1.2, 0.75, { c: 'bass' }); }
          });
          if (!brk) {
            H.add(b, 0, 'kick', 0, 0.3, 0.9, { f0: 120, f1: 45, tc: 0.13 });
            H.add(b, 2.5, 'kick', 0, 0.3, 0.72, { f0: 120, f1: 45, tc: 0.13 });
            if (alt) H.add(b, 1.75, 'kick', 0, 0.3, 0.45, { f0: 120, f1: 45, tc: 0.13 });
            [1, 3].forEach(t => H.add(b, t, 'snare', 0, 0.2, 0.7, { bp: 1500, tc: 0.09 }));
            for (let k = 0; k < 8; k++) H.add(b, k * 0.5, 'hat', 0, 0.1, k % 2 ? 0.35 : 0.55, { tc: 0.025, hp: 6500 });
            if (H.r(b, 9) < 0.4) H.add(b, 3.75, 'hat', 0, 0.1, 0.3, { tc: 0.02, hp: 6500 });
          }
          if (b.mel.length) H.mel(b, 'ep', 0.5, { c: 'keys' });
          else if (b.sec === 'A2') H.improv(b, 'bell', { lo: 72, hi: 86, dens: 0.28, v: 0.5, c: 'keys', key: 'bl' });
        });
      },
    },
    // 聖誕限定（老闆 2026-12-25）：Jingle Bells（1857 年 J. Pierpont 作曲，公有領域），自己重新編的簡單版：鐘聲＋鋼琴＋輕鼓＋雪橇鈴
    // 只在 CONFIG_XMAS（js/config.js）的日期內出現在選單（js/musicui.js 判斷），引擎這邊永遠都有這首
    {
      id: 'xmas', name: '聖誕鈴聲', desc: '叮叮噹的鐘聲＋鋼琴，雪橇鈴輕輕搖', use: '聖誕節期間（12/20～12/31）',
      bpm: 112, swing: 0.5, key: 'G 大調', seed: 25, human: 0.008, gain: 1.15,
      scale: [7, 9, 11, 0, 2, 4, 6],
      mix: { lead: [0.5, 0.06, 0.26], bell: [0.42, -0.12, 0.32], piano: [0.42, -0.16, 0.2], bass: [0.8, 0.04, 0.04], kick: [0.42, 0, 0], rim: [0.22, 0.12, 0.08], shaker: [0.2, 0.3, 0.08] },
      sec: {
        V: { ch: ['G', 'G', 'G', 'C', 'Am', 'D7', 'D7', 'G', 'G', 'G', 'G', 'C', 'Am', 'D7', 'Am7 D7', 'G'],
          mel: 'D4:1 B4:1 A4:1 G4:1  D4:3 D4:0.5 D4:0.5  D4:1 B4:1 A4:1 G4:1  E4:4  E4:1 C5:1 B4:1 A4:1  F#4:4  D5:1 D5:1 C5:1 A4:1  B4:4  ' +
            'D4:1 B4:1 A4:1 G4:1  D4:4  D4:1 B4:1 A4:1 G4:1  E4:3 E4:1  E4:1 C5:1 B4:1 A4:1  D5:1 D5:1 D5:1 D5:1  E5:1 D5:1 C5:1 A4:1  G4:2 D5:2' },
        C: { ch: ['G', 'G', 'G', 'G', 'C', 'G', 'A7', 'D7', 'G', 'G', 'G', 'G', 'C', 'G', 'D7', 'G'],
          mel: 'B4:1 B4:1 B4:2  B4:1 B4:1 B4:2  B4:1 D5:1 G4:1.5 A4:0.5  B4:4  C5:1 C5:1 C5:1.5 C5:0.5  C5:1 B4:1 B4:1 B4:0.5 B4:0.5  B4:1 A4:1 A4:1 B4:1  A4:2 D5:2  ' +
            'B4:1 B4:1 B4:2  B4:1 B4:1 B4:2  B4:1 D5:1 G4:1.5 A4:0.5  B4:4  C5:1 C5:1 C5:1.5 C5:0.5  C5:1 B4:1 B4:1 B4:0.5 B4:0.5  D5:1 D5:1 C5:1 A4:1  G4:4' },
        I: { ch: ['G', 'C', 'G', 'D7'] },
      },
      form: ['V', 'C', 'I'],
      arrange(H) {
        H.bars.forEach(b => {
          const chorus = b.sec === 'C', intro = b.sec === 'I';
          b.ch.forEach(seg => {
            // 鋼琴：每拍一下輕輕的和弦（第 1、3 拍重一點）
            const vo = H.vo(seg.c, 52, 67, 'pn', { max: 3 });
            for (let k = 0; k < seg.d; k++) H.hit(b, seg.t + k, 'piano', vo, 0.8, k % 2 ? 0.26 : 0.36, { spread: 0.012 });
            // 低音：根音＋五度
            const r = H.root(seg.c, 'bs', 36, 50);
            H.add(b, seg.t, 'bass', r, 1.6, 0.85, { c: 'bass' });
            if (seg.d >= 4) H.add(b, seg.t + 2, 'bass', r + 7 <= 52 ? r + 7 : r - 5, 1.6, 0.7, { c: 'bass' });
          });
          // 輕鼓：大鼓 1、3 拍，邊擊 2、4 拍，雪橇鈴八分音符
          H.add(b, 0, 'kick', 0, 0.3, 0.7, { f0: 110, f1: 48, tc: 0.12 });
          H.add(b, 2, 'kick', 0, 0.3, 0.55, { f0: 110, f1: 48, tc: 0.12 });
          if (!intro) [1, 3].forEach(t => H.add(b, t, 'rim', 0, 0.1, 0.5));
          for (let k = 0; k < 8; k++) H.add(b, k * 0.5, 'shaker', 0, 0.1, k % 2 ? 0.4 : 0.6);
          if (b.mel.length) {
            H.mel(b, 'piano', 0.5, { c: 'lead' });                    // 旋律：鋼琴
            H.mel(b, 'bell', chorus ? 0.55 : 0.35, { c: 'bell' }, 12);  // 高八度鐘聲疊上去（副歌亮一點）
          } else {
            // 間奏：鐘聲輕輕敲和弦音
            b.ch.forEach(seg => { const v = H.vo(seg.c, 74, 88, 'bl', { max: 3 }); v.forEach((n, k) => H.add(b, seg.t + k * 1.333, 'bell', n, 1, 0.4, { c: 'bell' })); });
          }
        });
      },
    },
  ];

  // ───────────── 播放工作階段 ─────────────
  function Session(ctx, dest, song) {
    this.ctx = ctx; this.song = song; this.R = res(ctx);
    this.bars = build(song);
    this.spb = 60 / song.bpm; this.barDur = 4 * this.spb;
    this.level = song.gain || 1;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    let post = this.out;
    if (song.lp) { const f = F(ctx, 'lowpass', song.lp, 0.5); f.connect(this.out); post = f; }
    this.bus = post;
    this.rev = ctx.createGain(); this.rev.gain.value = 1;
    const cv = ctx.createConvolver(); cv.buffer = this.R.ir; this.rev.connect(cv); cv.connect(post);
    this.ch = {};
    this.srcs = [];
    // 預先產生撥弦音色
    this.bars.forEach(b => b.ev.forEach(e => {
      if (e.i === 'nylon') ksBuf(ctx, e.n, 0.45, 2.6);
    }));
    this.q = [];
  }
  Session.prototype.chan = function (name) {
    if (this.ch[name]) return this.ch[name];
    const c = this.ctx, m = this.song.mix[name] || [0.5, 0, 0.15, 0];
    const g = G(c, m[0]);
    let node = g;
    if (c.createStereoPanner && m[1]) { const p = c.createStereoPanner(); p.pan.value = m[1]; g.connect(p); node = p; }
    node.connect(this.bus);
    if (m[2]) { const s = G(c, m[2]); node.connect(s); s.connect(this.rev); }
    return (this.ch[name] = g);
  };
  Session.prototype.timeOf = function (barT, t) {
    const s = this.song;
    const bt = s.swing16 ? swingMap(t, s.swing16, 0.5) : swingMap(t, s.swing || 0.5, 1);
    return barT + bt * this.spb;
  };
  Session.prototype.play = function (e, barT) {
    const t0 = this.timeOf(barT, e.t) + e.x, t1 = this.timeOf(barT, e.t + e.d) + e.x;
    const at = Math.max(t0, this.ctx.currentTime);
    I[e.i](this, this.chan(e.c), at, Math.max(0.03, t1 - at), e.n, e.v, e.o);
  };
  Session.prototype.ambient = function (t) {
    if (!this.song.vinyl) return;
    const src = this.ctx.createBufferSource(); src.buffer = vinylBuf(this.ctx); src.loop = true;
    const g = G(this.ctx, this.song.vinyl), hp = F(this.ctx, 'highpass', 300, 0.5);
    src.connect(hp); hp.connect(g); g.connect(this.out);
    src.start(t); this.srcs.push(src);
  };
  Session.prototype.queueBar = function () {
    const b = this.bars[this.barIdx], T = this.barT;
    const evs = b.ev.map(e => ({ e, T, at: this.timeOf(T, e.t) + e.x }));
    this.q = this.q.concat(evs).sort((a, c) => a.at - c.at);
    this.barIdx = (this.barIdx + 1) % this.bars.length;
    this.barT += this.barDur;
  };
  Session.prototype.tick = function () {
    if (this.dead) return;
    const now = this.ctx.currentTime, horizon = now + LOOKAHEAD;
    while (this.barT < horizon + 0.1) this.queueBar();
    while (this.q.length && this.q[0].at <= horizon) {
      const x = this.q.shift();
      if (x.at < now - 0.04) continue; // 太晚（分頁卡頓）就跳過，不要擠在一起爆音
      this.play(x.e, x.T);
    }
  };
  Session.prototype.start = function (when) {
    this.barIdx = 0; this.barT = when; this.q = [];
    const g = this.out.gain;
    g.cancelScheduledValues(0); g.setValueAtTime(0, when); g.linearRampToValueAtTime(this.level, when + FADE_IN);
    this.ambient(when);
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  };
  Session.prototype.stop = function (fade) {
    if (this.dead) return;
    this.dead = true;
    clearInterval(this.timer);
    const c = this.ctx, now = c.currentTime, g = this.out.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now); else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
    g.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => {
      this.srcs.forEach(s => { try { s.stop(); } catch (e) { } });
      try { this.out.disconnect(); } catch (e) { }
    }, (fade + 0.15) * 1000);
  };

  // ───────────── 主輸出 ─────────────
  function makeMaster(ctx, vol) {
    const input = G(ctx, 0.4);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    const shaper = ctx.createWaveShaper(); // 最後保護：超過 0.8 才柔和壓到 0.98 以內
    const N = 2049, curve = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, ax = Math.abs(x); curve[i] = Math.sign(x) * (ax <= 0.8 ? ax : 0.8 + 0.18 * Math.tanh((ax - 0.8) / 0.18)); }
    shaper.curve = curve;
    const volume = G(ctx, vol);
    input.connect(comp); comp.connect(lim); lim.connect(shaper); shaper.connect(volume); volume.connect(ctx.destination);
    return { input, volume };
  }

  // ───────────── 對外 API ─────────────
  const SONG_MAP = {};
  SONGS.forEach(s => (SONG_MAP[s.id] = s));
  function info(s) {
    const bars = build(s).length;
    return { id: s.id, name: s.name, desc: s.desc, use: s.use, bpm: s.bpm, key: s.key, bars, seconds: (bars * 4 * 60) / s.bpm };
  }

  const M = {
    ctx: null, master: null, cur: null, curId: null, vol: 0.7, autoPause: true, _sessions: 0,
    get list() { return this._list || (this._list = SONGS.map(info)); },   // 用到才編曲（M3：不拖慢開遊戲）
    info: id => info(SONG_MAP[id]),
    unlock() {
      if (this._idle) { clearTimeout(this._idle); this._idle = null; }   // 停止後等著省電暫停：又要播了就取消
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC({ latencyHint: 'playback' });
        this.master = makeMaster(this.ctx, this.vol);
        // iOS：在點擊當下播一個無聲音，解鎖輸出
        const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
        if (global.document) document.addEventListener('visibilitychange', () => {
          if (!this.autoPause || !this.ctx) return;
          if (document.hidden) { if (this.ctx.state === 'running') this.ctx.suspend(); }
          else if (this.cur) this.ctx.resume();
        });
      }
      if (this.ctx.state !== 'running') { try { this.ctx.resume(); } catch (e) { } }
      return this.ctx;
    },
    play(id) {
      const song = SONG_MAP[id];
      if (!song) return Promise.reject(new Error('沒有這首: ' + id));
      const ctx = this.unlock();
      if (!ctx) return Promise.reject(new Error('這個瀏覽器不支援 Web Audio'));
      if (this.cur) { this.cur.stop(FADE); this._sessions--; }
      const s = new Session(ctx, this.master.input, song);
      this.cur = s; this.curId = id; this._sessions++;
      s.start(ctx.currentTime + 0.08);
      return Promise.resolve(ctx.state === 'running' ? null : ctx.resume()).then(() => id);
    },
    stop() {
      if (this.cur) { this.cur.stop(FADE); this._sessions--; }
      this.cur = null; this.curId = null;
      // 省電：淡出完、而且沒有新歌在放，就把音訊暫停（手機音訊硬體才會關）。下次 play/unlock 會在點擊當下 resume
      if (this._idle) clearTimeout(this._idle);
      this._idle = setTimeout(() => {
        this._idle = null;
        if (!this.cur && this.ctx && this.ctx.state === 'running') { try { this.ctx.suspend(); } catch (e) { } }
      }, (FADE + 0.2) * 1000);
    },
    current() { return this.curId; },
    setVolume(v) {
      this.vol = clamp(+v || 0, 0, 1);
      if (this.master) { const g = this.master.volume.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(this.vol, t, 0.05); }
    },
    getVolume() { return this.vol; },
    // 目前輸出峰值（測試用）
    level() {
      if (!this.analyser && this.ctx && this.master) {   // 測試用：第一次量才建立並接上（正式遊戲不會多這個節點）；剛建立時先回 0，稍後再量
        const an = this.ctx.createAnalyser(); an.fftSize = 2048; this.master.volume.connect(an); this.analyser = an;
      }
      if (!this.analyser) return 0;
      const a = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(a);
      let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
      return m;
    },
    _songs: SONG_MAP,
  };
  global.PCMusic = M;
})(typeof window !== 'undefined' ? window : globalThis);
