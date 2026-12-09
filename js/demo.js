/* Données de démonstration (marquées demo:true, supprimables) */
(function () {
  const JT = (window.JT = window.JT || {});
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const BASE = { XAUUSD: 2650, NAS100: 21000, GER40: 19500, DOWJONES: 43500, EURUSD: 1.085, GBPUSD: 1.27, USDJPY: 150, BTCUSD: 95000 };
  const dp = (s) => (s === 'EURUSD' || s === 'GBPUSD' ? 5 : 2);

  function make(n) {
    const r = rng(42), out = [];
    const assets = JT.store.assets.filter((a) => BASE[a]);
    const confs = JT.store.confs;
    const day = new Date(); day.setDate(day.getDate() - 75);
    while (out.length < n) {
      day.setDate(day.getDate() + 1 + Math.floor(r() * 2));
      if (day > new Date()) break;
      if (day.getDay() === 0 || day.getDay() === 6) continue;
      const s = assets[Math.floor(r() * assets.length)] || 'XAUUSD';
      const base = BASE[s] || 1000, d = dp(s), risk = base * 0.0015;
      const dir = r() < 0.55 ? 1 : -1;
      const en = base * (1 + (r() - 0.5) * 0.01);
      const rr = [1.5, 2, 3][Math.floor(r() * 3)];
      const P = (x) => +x.toFixed(d);
      const px = (R) => P(en + dir * risk * R);
      const k = r();
      const t = {
        id: JT.store.uid(), d: day.toISOString().slice(0, 10),
        h: String(8 + Math.floor(r() * 10)).padStart(2, '0') + ':' + (r() < 0.5 ? '00' : '30'),
        s, en: P(en), st: px(-1), tp: px(rr), ex: null, pt: [], be: false, bo: null,
        c: confs.filter(() => r() < 0.5), pl: r() < 0.75, im: [], nt: '', demo: true,
      };
      if (!t.c.length) t.c = [confs[0]];
      if (k < 0.38) t.ex = t.tp;                                  // TP atteint
      else if (k < 0.62) t.ex = t.st;                              // SL
      else if (k < 0.8) { t.be = true; t.ex = t.en; t.bo = ['tp', 'sl', 'v', 'i'][Math.floor(r() * 4)]; }
      else if (k < 0.92) { t.pt = [{ p: 50, x: px(1) }]; t.ex = r() < 0.5 ? t.tp : t.en; }
      else if (k < 0.96) { t.ex = px(0.4 + r()); }
      else { t.ex = null; }                                         // trade encore ouvert
      // Potentiel (R max atteint) : toujours >= au R réalisé
      const an = JT.calc.analyze(t);
      if (an.closed) {
        const R2 = (x) => +x.toFixed(2);
        if (t.be) { t.mfe = R2(Math.max(an.rReal, 0.3 + r() * 3.2)); t.mo = JT.store.motifs[Math.floor(r() * JT.store.motifs.length)]; t.pp = r() < 0.5 ? 'oui' : 'non'; if (r() < 0.6) t.rp = R2(Math.min(t.mfe, 1 + r() * 1.5)); }
        else if (an.res === 'win') t.mfe = R2(an.rReal + r() * 0.8);
        else t.mfe = R2(Math.max(an.rReal, r() * 2.2));
      }
      out.push(t);
    }
    return out;
  }
  JT.demo = {
    add() { make(30).forEach((t) => JT.store.saveTrade(t)); },
    remove() { JT.store.trades.filter((t) => t.demo).forEach((t) => JT.store.deleteTrade(t.id)); },
    has() { return JT.store.trades.some((t) => t.demo); },
  };
})();
