/* Moteur de calcul : tout est exprimé en R. Aucune dépendance. */
(function () {
  const JT = (window.JT = window.JT || {});
  const EPS = 0.005;

  // Nombre depuis une saisie ("2 345,6" ou "2345.6"), null si vide / invalide
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  function valid(t) {
    const en = num(t.en), st = num(t.st);
    return en !== null && st !== null && en !== st;
  }
  function dir(t) { return num(t.en) > num(t.st) ? 1 : -1; }
  function rOf(t, price) {
    const en = num(t.en), st = num(t.st), p = num(price);
    if (p === null) return null;
    return ((p - en) * dir(t)) / Math.abs(en - st);
  }
  function partialsPct(t) {
    return (t.pt || []).reduce((a, q) => a + (num(q.p) || 0), 0);
  }

  /* Analyse complète d'un trade */
  function analyze(t) {
    const out = { valid: valid(t), closed: false, res: null, rReal: null };
    if (!out.valid) return out;
    out.dir = dir(t);
    const pts = (t.pt || []).filter((q) => num(q.p) !== null && num(q.x) !== null);
    const sum = pts.reduce((a, q) => a + num(q.p), 0);
    const rPart = pts.reduce((a, q) => a + (num(q.p) / 100) * rOf(t, q.x), 0);
    const rest = Math.max(0, 1 - sum / 100);
    const ex = num(t.ex);
    out.rPart = rPart;
    out.rest = rest;
    out.rTp = num(t.tp) !== null ? rOf(t, t.tp) : null;
    out.closed = ex !== null || sum >= 100 - 1e-9;
    out.rNow = rPart + (ex !== null ? rest * rOf(t, ex) : 0); // R déjà encaissé
    if (out.closed) {
      out.rReal = rPart + (ex !== null ? rest * rOf(t, ex) : 0);
      out.res = out.rReal > EPS ? 'win' : out.rReal < -EPS ? 'loss' : 'zero';
    }
    // Analyse BE
    out.be = null;
    if (t.be) {
      const be = { bo: t.bo || 'v', missed: 0, saved: 0, counted: false };
      if (out.closed) {
        if (be.bo === 'tp' && out.rTp !== null) {
          be.missed = rPart + rest * out.rTp - out.rReal;
          be.counted = true;
        } else if (be.bo === 'sl') {
          be.saved = out.rReal - (rPart - rest);
          be.counted = true;
        }
      }
      be.bilan = be.saved - be.missed;
      out.be = be;
    }
    return out;
  }

  function sortKey(t) { return (t.d || '') + ' ' + (t.h || '00:00') + ' ' + (t.id || ''); }
  function sorted(trades) { return trades.slice().sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1)); }

  /* Statistiques sur une liste de trades */
  function stats(trades) {
    const list = sorted(trades).map((t) => ({ t, a: analyze(t) })).filter((x) => x.a.valid);
    const closed = list.filter((x) => x.a.closed);
    const open = list.length - closed.length;
    let cum = 0, peak = 0, dd = 0;
    const curve = [];
    let gw = 0, gl = 0, wins = 0, losses = 0, best = null, worst = null;
    closed.forEach((x) => {
      const r = x.a.rReal;
      cum += r;
      peak = Math.max(peak, cum);
      dd = Math.max(dd, peak - cum);
      curve.push({ t: x.t, r, cum });
      if (x.a.res === 'win') { wins++; gw += r; }
      if (x.a.res === 'loss') { losses++; gl += -r; }
      if (best === null || r > best) best = r;
      if (worst === null || r < worst) worst = r;
    });
    const n = closed.length;
    const planned = closed.filter((x) => x.t.pl === true || x.t.pl === false);
    return {
      n, open, total: cum, curve, wins, losses, zeros: n - wins - losses,
      wr: n ? wins / n : null,
      pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : null,
      avg: n ? cum / n : null,
      avgWin: wins ? gw / wins : null,
      avgLoss: losses ? -gl / losses : null,
      dd, best, worst,
      plan: planned.length ? planned.filter((x) => x.t.pl === true).length / planned.length : null,
      planN: planned.length,
    };
  }

  /* Bilan global des BE */
  function beReport(trades) {
    const r = { n: 0, verif: 0, tp: 0, sl: 0, indet: 0, missed: 0, saved: 0, bilan: 0, incomplete: 0 };
    trades.forEach((t) => {
      const a = analyze(t);
      if (!a.valid || !a.closed || !a.be) return;
      r.n++;
      const bo = a.be.bo;
      if (bo === 'v') r.verif++;
      else if (bo === 'i') r.indet++;
      else if (bo === 'tp') { if (a.be.counted) { r.tp++; r.missed += a.be.missed; } else r.incomplete++; }
      else if (bo === 'sl') { r.sl++; r.saved += a.be.saved; }
    });
    r.bilan = r.saved - r.missed;
    return r;
  }

  /* Formatage français */
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return n.toFixed(d === undefined ? 2 : d).replace('.', ',');
  }
  function fmtR(n, signed = true) {
    if (n === null || n === undefined) return '—';
    if (!isFinite(n)) return '∞';
    const s = fmt(n, 2);
    return (signed && n > EPS ? '+' : '') + (Math.abs(n) < 0.005 ? '0,00' : s) + ' R';
  }
  function fmtPct(x) { return x === null || x === undefined ? '—' : Math.round(x * 100) + ' %'; }
  function fmtPrice(v) {
    const n = num(v);
    return n === null ? '—' : String(n).replace('.', ',');
  }

  JT.calc = { EPS, num, valid, dir, rOf, partialsPct, analyze, sorted, stats, beReport, fmt, fmtR, fmtPct, fmtPrice };
})();
