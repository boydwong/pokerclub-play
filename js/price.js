// 穩定價格單位 U（企劃 8_穩定價格.md 第 70、76 節）
// U ＝ 取整（max(100, Σbb × 30 × 起步係數)）：只看撲克桌的盲注，買新桌、升盲注才會變
// 價格 ＝ 取整（倍數 × U）。取整：100 以下四捨五入成整數；100 以上留前 2 位數（8,437 → 8,400）
// 取代原本的 M（P4.M()＝最近 5 分鐘收入，會跟著時段、大底池亂飄）；P4.M() 只留給除錯面板看
const Price = (() => {
  const C = () => CONFIG_PRICE;
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  // 取整（70-1）
  function nice(x) {
    if (!isNum(x) || x <= 0) return 0;
    if (x < 100) return Math.round(x);
    const keep = C().roundDigits;
    const p = Math.pow(10, Math.floor(Math.log10(x)) + 1 - keep);
    let v = Math.round(x / p) * p;
    if (p < 1) v = Math.round(v);
    return v;
  }
  // Σbb：每張撲克桌目前盲注的大盲加起來（和保險箱同一個算法）
  function sumBB(tables) {
    if (typeof Raid !== 'undefined' && Raid.sumBB) return Raid.sumBB(tables, CONFIG.tiers);
    return (Array.isArray(tables) ? tables : []).reduce((a, t) => { const tr = t && CONFIG.tiers[t.tierId - 1]; return a + (tr && isNum(tr.bb) ? tr.bb : 0); }, 0);
  }
  // 某一組牌桌的 U（讀檔時用新存檔的 tables；平常用 Game.S.tables）
  function unitOf(tables) {
    const n = Array.isArray(tables) ? tables.length : 0;
    const early = C().earlyMult[n] != null ? C().earlyMult[n] : 1;
    return nice(Math.max(C().minU, sumBB(tables) * C().perSumBB * early));
  }
  const unit = () => unitOf(typeof Game !== 'undefined' && Game.S ? Game.S.tables : []);
  // 倍數 → 實際金額；u 不給就用現在的 U
  const of = (mult, u) => nice((Number(mult) || 0) * (isNum(u) && u > 0 ? u : unit()));
  return { nice, sumBB, unitOf, unit, of };
})();
