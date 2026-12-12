// 數字格式：全遊戲只用這裡的函式顯示數字（老闆決定用 萬／億／兆）
// 1 萬以下：整數加千分位（1,500）
// 1 萬以上：萬／億／兆，保留 1～2 位小數（12.4 萬、3.05 億、1.2 兆），尾巴的 0 去掉
const Fmt = (() => {
  const UNITS = [[1e12, '兆'], [1e8, '億'], [1e4, '萬']];

  // 加千分位的整數（無條件捨去，避免顯示比實際多的錢）
  function int(n) {
    return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 主要格式函式
  function num(n) {
    if (!isFinite(n)) return '0';
    const neg = n < 0;
    n = Math.abs(n);
    let s;
    if (n < 1e4) {
      s = int(n);
    } else {
      const [u, name] = UNITS.find(([u]) => n >= u);
      const v = n / u;
      const d = v < 10 ? 2 : v < 100 ? 1 : 0;           // 小數位數：個位數 2 位、十位數 1 位、百位以上 0 位
      const p = Math.pow(10, d);
      const t = Math.floor(v * p + 1e-9) / p;           // 無條件捨去
      const body = d ? t.toFixed(d).replace(/\.?0+$/, '') : int(t);
      s = body + ' ' + name;
    }
    return (neg ? '-' : '') + s;
  }

  // 跳字用：四捨五入（17.5 → 18）
  function round(n) { return num(Math.round(n)); }

  // 每秒收入：100 以下顯示 1 位小數
  function rate(n) {
    if (n < 100) return (Math.floor(n * 10) / 10).toFixed(1);
    return num(n);
  }

  // 時間長度：「2 天 3 小時」「5 小時 12 分」「12 分」「30 秒」
  function duration(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h >= 24) return Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小時';   // 超過一天：「2 天 3 小時」
    if (h > 0) return h + ' 小時 ' + m + ' 分';
    if (m > 0) return m + ' 分';
    return sec + ' 秒';
  }

  // 遊戲內時鐘「21:40」
  function clock(totalMin) {
    const m = Math.floor(totalMin) % 1440;
    const hh = Math.floor(m / 60), mm = m % 60;
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  return { num, round, rate, duration, clock, int };
})();
