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
    const pts = (t.pt || []).filter((q) => num(q.p) !== null && num(q.x) !== null && num(q.p) > 0);
    let usedPct = 0;
    let rPart = 0;
    const parts = [];
    pts.forEach((q) => {
      const rawP = num(q.p);
      // Plafonne le volume cumulé à 100 % pour éviter tout double comptage
      const p = Math.max(0, Math.min(rawP, 100 - usedPct));
      usedPct += p;
      const x = num(q.x);
      const rPrice = rOf(t, x);
      const rWeighted = (p / 100) * rPrice;
      rPart += rWeighted;
      parts.push({ p, rawP, x, rPrice, rWeighted });
    });
    const sum = usedPct;
    const rest = sum >= 100 - 1e-9 ? 0 : Math.max(0, 1 - sum / 100);
    const ex = num(t.ex);
    out.hasPartials = parts.length > 0;
    out.parts = parts;
    out.sumPct = sum;
    out.rest = rest;
    out.restPct = Math.round(rest * 10000) / 100;
    out.rPart = rPart;
    // R théorique du TP initial (100 % de la position initiale jusqu'au TP)
    out.rTp = num(t.tp) !== null ? rOf(t, t.tp) : null;
    // R potentiel restant (ce que la part restante peut rapporter au TP / total projeté)
    out.rTpRest = out.rTp !== null ? rest * out.rTp : null;
    out.rTpProjected = out.rTp !== null ? rPart + out.rTpRest : null;
    out.rExitPrice = ex !== null ? rOf(t, ex) : null;
    out.rExitWeighted = ex !== null ? rest * out.rExitPrice : null;
    out.closed = ex !== null || sum >= 100 - 1e-9;
    // R réellement réalisé = somme pondérée des partiels + clôture finale pondérée
    out.rNow = rPart + (out.rExitWeighted !== null ? out.rExitWeighted : 0);
    if (out.closed) {
      out.rReal = out.rNow;
      out.res = out.rReal > EPS ? 'win' : out.rReal < -EPS ? 'loss' : 'zero';
    }
    // Potentiel non réalisé (jamais ajouté au R réalisé)
    out.mfe = num(t.mfe);
    out.beR = t.be ? num(t.beR) : null;
    // R manqué au pic = R max − gain encaissé (une perte ne compte pas : base 0)
    out.missedPeak = out.closed && out.mfe !== null ? Math.max(0, out.mfe - Math.max(0, out.rReal)) : null;
    // Potentiel max attribuable à la partie restante seule
    out.rRestMfe = out.mfe !== null ? rest * out.mfe : null;
    out.rTotalMfeWithPartials = out.mfe !== null ? rPart + out.rRestMfe : null;
    // Analyse BE : sépare le déplacement à BE (t.be), le toucher réel (hitBe) et l'issue finale (exitKind)
    out.be = null;
    if (t.be) {
      let exitKind = 'open';
      if (out.closed) {
        const restAtBe = rest > 1e-9 && ex !== null && Math.abs(out.rExitPrice) <= EPS;
        const restAtTp = out.rTp !== null && rest > 1e-9 && ex !== null && out.rExitPrice >= out.rTp - EPS;
        const restAtSl = rest > 1e-9 && ex !== null && (out.rExitPrice <= -1 + EPS || out.rExitPrice < -0.25);
        const partialHitTp = rest <= 1e-9 && out.rTp !== null && parts.some((q) => q.rPrice >= out.rTp - EPS);
        if (restAtBe) exitKind = 'be';
        else if (restAtTp || partialHitTp) exitKind = 'tp';
        else if (rest <= 1e-9) exitKind = 'partial_full';
        else if (restAtSl) exitKind = 'sl';
        else exitKind = 'other';
      }
      const hitBe = exitKind === 'be' || (exitKind === 'other' && t.beHit === true);
      const boRelevant = out.closed && hitBe;
      const outcome = !out.closed ? 'open' : hitBe ? (pts.length ? 'be_partial' : 'be_pure') : 'continued';
      const be = {
        moved: true,
        exitKind,
        hitBe,
        boRelevant,
        bo: boRelevant ? (t.bo || 'v') : null,
        missed: 0,
        saved: 0,
        counted: false,
        beR: out.beR,
        outcome,
        closedAtBe: hitBe,
      };
      if (boRelevant) {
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
    const r = { n: 0, closedBe: 0, pureBe: 0, partBe: 0, adjBe: 0, contBe: 0, hitTp: 0, closedSl: 0, closedOther: 0, verif: 0, tp: 0, sl: 0, indet: 0, missed: 0, saved: 0, bilan: 0, incomplete: 0 };
    trades.forEach((t) => {
      const a = analyze(t);
      if (!a.valid || !a.closed || !a.be) return;
      r.n++;
      if (a.be.exitKind === 'tp') r.hitTp++;
      else if (a.be.exitKind === 'sl') r.closedSl++;
      else if (!a.be.hitBe) r.closedOther++;
      if (a.be.hitBe) {
        r.closedBe++;
        if (a.be.outcome === 'be_partial') r.partBe++;
        else if (a.be.exitKind === 'be') r.pureBe++;
        else r.adjBe++;
      } else {
        r.contBe++;
      }
      if (a.be.boRelevant) {
        const bo = a.be.bo;
        if (bo === 'v') r.verif++;
        else if (bo === 'i') r.indet++;
        else if (bo === 'tp') { if (a.be.counted) { r.tp++; r.missed += a.be.missed; } else r.incomplete++; }
        else if (bo === 'sl') { r.sl++; r.saved += a.be.saved; }
      }
    });
    r.bilan = r.saved - r.missed;
    return r;
  }

  /* ---------- Potentiel non réalisé (MFE) ---------- */
  const LEVELS = [1, 1.5, 2, 2.5, 3, 4, 5];
  const SIM_LEVELS = [1, 1.5, 2, 2.5, 3, 4];

  // Trades clôturés dont le R max (MFE) est renseigné
  function withMfe(trades) {
    return sorted(trades).map((t) => ({ t, a: analyze(t) })).filter((x) => x.a.valid && x.a.closed && x.a.mfe !== null);
  }
  function potential(trades) {
    const rows = withMfe(trades);
    const be = rows.filter((x) => x.t.be);
    const sum = (l) => l.reduce((s, x) => s + x.a.missedPeak, 0);
    return {
      n: rows.length, missed: sum(rows), nBE: be.length, missedBE: sum(be),
      avgMfe: rows.length ? rows.reduce((s, x) => s + x.a.mfe, 0) / rows.length : null,
      rows,
    };
  }
  // Pour chaque seuil : combien de trades l'ont atteint, et combien ont fini à 0 R ou moins
  function thresholds(trades) {
    const rows = withMfe(trades);
    return LEVELS.map((k) => {
      const hit = rows.filter((x) => x.a.mfe >= k - 1e-9);
      return {
        k, n: hit.length, pct: rows.length ? hit.length / rows.length : null,
        back: hit.filter((x) => x.a.rReal <= EPS).length,
        backBE: hit.filter((x) => x.t.be && x.a.rReal <= EPS).length,
      };
    });
  }
  function statsFromR(rs) {
    let cum = 0, peak = 0, dd = 0, gw = 0, gl = 0, wins = 0;
    rs.forEach((r) => {
      cum += r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum);
      if (r > EPS) { wins++; gw += r; } else if (r < -EPS) gl += -r;
    });
    const n = rs.length;
    return { n, total: cum, avg: n ? cum / n : null, wr: n ? wins / n : null, pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : null, dd };
  }
  /* Simulation : « partiel de f (0-1) de la position à +k R » quand le prix y est allé.
     Hypothèse : le reste de la position finit comme le trade réel.
     Les trades qui ont déjà un vrai partiel sont exclus (sinon double comptage). */
  function simulate(trades, f) {
    const all = withMfe(trades);
    const sample = all.filter((x) => (x.t.pt || []).filter((q) => num(q.p) !== null).length === 0);
    const real = sample.map((x) => x.a.rReal);
    const rows = [{ label: 'Gestion réelle (sans partiel)', k: null, s: statsFromR(real) }];
    SIM_LEVELS.forEach((k) => {
      const rs = sample.map((x) => (x.a.mfe >= k - 1e-9 ? f * k + (1 - f) * x.a.rReal : x.a.rReal));
      rows.push({ label: 'Partiel ' + Math.round(f * 100) + ' % à +' + String(k).replace('.', ',') + ' R', k, s: statsFromR(rs) });
    });
    return { rows, n: sample.length, excluded: all.length - sample.length };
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

  JT.calc = { EPS, num, valid, dir, rOf, partialsPct, analyze, sorted, stats, beReport, potential, thresholds, simulate, statsFromR, LEVELS, SIM_LEVELS, fmt, fmtR, fmtPct, fmtPrice };
})();
