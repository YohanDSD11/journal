/* Analyses avancées : période, progression, BE par raison/R, matrice partiels sans biais,
   combinaisons LIT, sessions, comportement (tilt/overtrading), risque prop firm et observations. */
(function () {
  const JT = (window.JT = window.JT || {});
  const c = JT.calc;
  const { EPS, num, analyze, sorted, stats, statsFromR, fmt, fmtR, fmtPct } = c;

  const MONTHS_SHORT = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const PARTS = [0.25, 0.33, 0.5, 0.66, 0.75];
  const MFE_BUCKETS = [
    { label: '< 0,5 R', min: -Infinity, max: 0.5 },
    { label: '0,5–0,99 R', min: 0.5, max: 1 },
    { label: '1–1,49 R', min: 1, max: 1.5 },
    { label: '1,5–1,99 R', min: 1.5, max: 2 },
    { label: '2–2,99 R', min: 2, max: 3 },
    { label: '≥ 3 R', min: 3, max: Infinity },
  ];

  function isoLocal(dt) {
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }

  /* ---------- P1 : Filtres de période & progression ---------- */
  function periodBounds(p, refDate) {
    const now = refDate || new Date();
    const today = isoLocal(now);
    if (!p || p.preset === 'all') return { from: '', to: '' };
    if (p.preset === 'month') return { from: today.slice(0, 7) + '-01', to: today };
    if (p.preset === 'ytd') return { from: today.slice(0, 4) + '-01-01', to: today };
    if (p.preset === '30d' || p.preset === '90d') {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (p.preset === '30d' ? 29 : 89));
      return { from: isoLocal(d), to: today };
    }
    return { from: p.from || '', to: p.to || '' };
  }

  function filterPeriod(trades, p, refDate) {
    const { from, to } = periodBounds(p, refDate);
    if (!from && !to) return trades.slice();
    return trades.filter((t) => {
      if (!t.d) return false;
      if (from && t.d < from) return false;
      if (to && t.d > to) return false;
      return true;
    });
  }

  function rowStats(label, list) {
    const s = stats(list);
    return { label, n: s.n, wr: s.wr, total: s.total, avg: s.avg, pf: s.pf, dd: s.dd, plan: s.plan, planN: s.planN };
  }

  function monthly(trades) {
    const map = {};
    trades.forEach((t) => {
      const a = analyze(t);
      if (!a.valid || !a.closed || !t.d) return;
      const ym = t.d.slice(0, 7);
      (map[ym] = map[ym] || []).push(t);
    });
    return Object.keys(map).sort().reverse().map((ym) => {
      const [y, m] = ym.split('-');
      const r = rowStats(MONTHS_SHORT[+m - 1] + ' ' + y, map[ym]);
      r.ym = ym;
      return r;
    });
  }

  function recentTrend(trades) {
    const closed = sorted(trades).filter((t) => { const a = analyze(t); return a.valid && a.closed; });
    if (closed.length < 10) return null;
    const k = Math.min(20, Math.floor(closed.length / 2));
    const recent = stats(closed.slice(-k));
    const prev = stats(closed.slice(-2 * k, -k));
    return { k, recent, prev };
  }

  /* ---------- BE : Raison de mise à BE & R de mise à BE ---------- */
  function beByReason(trades) {
    const groups = {};
    trades.forEach((t) => {
      const a = analyze(t);
      if (!a.valid || !a.closed || !a.be) return;
      const key = t.mo || 'Non renseignée';
      (groups[key] = groups[key] || []).push({ t, a });
    });
    return Object.keys(groups).map((label) => {
      const items = groups[label];
      let closedBe = 0, hitTp = 0, sl = 0, tp = 0, verif = 0, indet = 0, saved = 0, missed = 0;
      const mfes = [], bers = [];
      items.forEach(({ a }) => {
        if (a.be.exitKind === 'tp') hitTp++;
        if (a.be.closedAtBe) closedBe++;
        if (a.be.boRelevant) {
          if (a.be.bo === 'sl') { sl++; saved += a.be.saved; }
          else if (a.be.bo === 'tp') { tp++; if (a.be.counted) missed += a.be.missed; }
          else if (a.be.bo === 'v') verif++;
          else if (a.be.bo === 'i') indet++;
        }
        if (a.mfe !== null) mfes.push(a.mfe);
        if (a.beR !== null) bers.push(a.beR);
      });
      const det = sl + tp;
      return {
        label, n: items.length, hitTp, closedBe, sl, tp, verif, indet,
        pctUseful: det ? sl / det : null,
        saved, missed, bilan: saved - missed,
        avgMfe: mfes.length ? mfes.reduce((s, v) => s + v, 0) / mfes.length : null,
        avgBeR: bers.length ? bers.reduce((s, v) => s + v, 0) / bers.length : null,
      };
    }).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }

  function beByR(trades) {
    const defs = [
      { label: '< +1,0 R', min: 0, max: 1 },
      { label: '+1,0 à +1,49 R', min: 1, max: 1.5 },
      { label: '+1,5 à +1,99 R', min: 1.5, max: 2 },
      { label: '≥ +2,0 R', min: 2, max: Infinity },
    ];
    const items = [];
    trades.forEach((t) => {
      const a = analyze(t);
      if (a.valid && a.closed && a.be && a.beR !== null) items.push({ t, a });
    });
    return defs.map((b) => {
      const sub = items.filter((x) => x.a.beR >= b.min - 1e-9 && x.a.beR < b.max - 1e-9);
      let closedBe = 0, hitTp = 0, sl = 0, tp = 0, saved = 0, missed = 0;
      sub.forEach(({ a }) => {
        if (a.be.exitKind === 'tp') hitTp++;
        if (a.be.closedAtBe) closedBe++;
        if (a.be.boRelevant) {
          if (a.be.bo === 'sl') { sl++; saved += a.be.saved; }
          else if (a.be.bo === 'tp') { tp++; if (a.be.counted) missed += a.be.missed; }
        }
      });
      const det = sl + tp;
      return { label: b.label, n: sub.length, hitTp, closedBe, sl, tp, pctUseful: det ? sl / det : null, saved, missed, bilan: saved - missed };
    }).filter((r) => r.n > 0);
  }

  /* ---------- Analyse objective des retournements & clôtures partielles ---------- */
  function mfeDistribution(trades) {
    const list = [];
    trades.forEach((t) => {
      const a = analyze(t);
      if (a.valid && a.closed && a.mfe !== null) list.push({ t, a });
    });
    return MFE_BUCKETS.map((b) => {
      const sub = list.filter((x) => x.a.mfe >= b.min - 1e-9 && x.a.mfe < b.max - 1e-9);
      return {
        label: b.label, n: sub.length,
        pct: list.length ? sub.length / list.length : null,
        be: sub.filter((x) => x.a.be && x.a.be.closedAtBe).length,
        loss: sub.filter((x) => x.a.res === 'loss').length,
        win: sub.filter((x) => x.a.res === 'win').length,
      };
    });
  }

  function simSample(trades, opts) {
    const o = opts || {};
    const allMfe = sorted(trades).map((t) => ({ t, a: analyze(t) }))
      .filter((x) => x.a.valid && x.a.closed && x.a.mfe !== null)
      .filter((x) => !o.asset || x.t.s === o.asset)
      .filter((x) => !o.minRR || (x.a.rTp !== null && x.a.rTp >= o.minRR - 1e-9));
    const sample = allMfe.filter((x) => (x.t.pt || []).filter((q) => num(q.p) !== null).length === 0);
    return { sample, excluded: allMfe.length - sample.length };
  }

  function evalPartialScenario(sample, realTotal, f, k) {
    let gainRev = 0, costWin = 0;
    const rs = [], deltas = [];
    sample.forEach((x) => {
      const rReal = x.a.rReal;
      const rSim = x.a.mfe >= k - 1e-9 ? f * k + (1 - f) * rReal : rReal;
      rs.push(rSim);
      const d = rSim - rReal;
      deltas.push(d);
      if (d > EPS) gainRev += d;
      else if (d < -EPS) costWin += -d;
    });
    const s = statsFromR(rs);
    const diff = s.total - realTotal;
    // Détecte si plus de 50 % du bénéfice d'un scénario provient de 1 ou 2 trades seulement
    let concentrated = false;
    if (sample.length >= 5 && Math.abs(diff) > EPS) {
      const sameSign = deltas.filter((d) => (diff > 0 ? d > 0 : d < 0)).map((d) => Math.abs(d)).sort((a, b) => b - a);
      const top2 = (sameSign[0] || 0) + (sameSign[1] || 0);
      if (top2 / Math.abs(diff) > 0.5) concentrated = true;
    }
    return { f, k, s, diff, gainRev, costWin, concentrated };
  }

  function partialMatrix(trades, opts) {
    const { sample, excluded } = simSample(trades, opts);
    const real = statsFromR(sample.map((x) => x.a.rReal));
    const cells = [];
    PARTS.forEach((f) => {
      c.SIM_LEVELS.forEach((k) => cells.push(evalPartialScenario(sample, real.total, f, k)));
    });
    const confidence = sample.length < 15 ? 'insuffisant' : sample.length < 30 ? 'indicatif' : 'fiable';
    let best = null;
    cells.forEach((cell) => {
      if (cell.diff > EPS && (!best || cell.diff > best.diff)) best = cell;
    });
    return { n: sample.length, excluded, real, cells, best, confidence };
  }

  /* Focus BE vs ensemble comparable : évite le biais de ne regarder que les trades finis en BE */
  function beReversalFocus(trades, f) {
    const frac = f || 0.5;
    const { sample } = simSample(trades);
    const realTotal = sample.reduce((s, x) => s + x.a.rReal, 0);
    return [1, 1.5, 2, 3].map((k) => {
      const beHit = sample.filter((x) => x.a.be && x.a.be.closedAtBe && x.a.mfe >= k - 1e-9);
      const allHit = sample.filter((x) => x.a.mfe >= k - 1e-9);
      const continued = allHit.filter((x) => x.a.rReal >= k - EPS).length;
      const reversed = allHit.length - continued;
      const sc = evalPartialScenario(sample, realTotal, frac, k);
      return {
        k, frac,
        beHit: beHit.length,
        beCaptured: beHit.reduce((s, x) => s + frac * (k - x.a.rReal), 0),
        allHit: allHit.length,
        continued, reversed,
        gainRev: sc.gainRev,
        costWin: sc.costWin,
        netAll: sc.diff,
      };
    });
  }

  /* ---------- P3 : Combinaisons de confluences LIT ---------- */
  function confCombos(trades) {
    const closed = trades.filter((t) => { const a = analyze(t); return a.valid && a.closed; });
    const countMap = { 0: [], 1: [], 2: [], '3+': [] };
    const exactMap = {}, pairMap = {};
    closed.forEach((t) => {
      const cs = Array.from(new Set(t.c || [])).sort((a, b) => a.localeCompare(b));
      const ck = cs.length >= 3 ? '3+' : cs.length;
      countMap[ck].push(t);
      if (cs.length) {
        const key = cs.join(' + ');
        (exactMap[key] = exactMap[key] || []).push(t);
      }
      for (let i = 0; i < cs.length; i++) {
        for (let j = i + 1; j < cs.length; j++) {
          const pk = cs[i] + ' + ' + cs[j];
          (pairMap[pk] = pairMap[pk] || []).push(t);
        }
      }
    });
    const byCount = [
      ['0 confluence', countMap[0]],
      ['1 confluence', countMap[1]],
      ['2 confluences', countMap[2]],
      ['3+ confluences', countMap['3+']],
    ].filter((x) => x[1].length).map((x) => rowStats(x[0], x[1]));
    const toRows = (m) => Object.keys(m).map((k) => rowStats(k, m[k])).sort((a, b) => b.total - a.total || b.n - a.n);
    return { byCount, exact: toRows(exactMap), pairs: toRows(pairMap) };
  }

  /* ---------- P4 : Sessions & Killzones ---------- */
  function parseMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    const h = +m[1], mn = +m[2];
    return h >= 0 && h < 24 && mn >= 0 && mn < 60 ? h * 60 + mn : null;
  }

  function sessionOf(h, sessions, tzShift) {
    const m0 = parseMin(h);
    if (m0 === null) return 'Heure manquante';
    const shift = Math.round((isFinite(+tzShift) ? +tzShift : 0) * 60);
    const m = (((m0 + shift) % 1440) + 1440) % 1440;
    for (let i = 0; i < (sessions || []).length; i++) {
      const s = sessions[i];
      const a = parseMin(s.start), b = parseMin(s.end);
      if (a === null || b === null) continue;
      if (a <= b ? (m >= a && m <= b) : (m >= a || m <= b)) return s.name;
    }
    return 'Hors session';
  }

  function bySession(trades, sessions, tzShift) {
    const map = {};
    trades.forEach((t) => {
      const a = analyze(t);
      if (!a.valid || !a.closed) return;
      const name = sessionOf(t.h, sessions, tzShift);
      (map[name] = map[name] || []).push(t);
    });
    const order = (sessions || []).map((s) => s.name).concat(['Hors session', 'Heure manquante']);
    return Object.keys(map)
      .sort((a, b) => {
        const ia = order.indexOf(a), ib = order.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      })
      .map((name) => {
        const r = rowStats(name, map[name]);
        const mfes = map[name].map((t) => analyze(t).mfe).filter((v) => v !== null);
        r.avgMfe = mfes.length ? mfes.reduce((s, v) => s + v, 0) / mfes.length : null;
        return r;
      });
  }

  /* ---------- P2 : Détecteur automatique de tilt & overtrading ---------- */
  function behavioral(trades) {
    const list = sorted(trades).map((t) => ({ t, a: analyze(t) })).filter((x) => x.a.valid && x.a.closed);
    const dayCounts = {};
    const g = { r1: [], r2: [], r3: [], after1L: [], after2L: [], quickL: [], afterWin2: [] };
    let lossStreak = 0, prev = null;

    list.forEach(({ t, a }) => {
      if (t.d) {
        dayCounts[t.d] = (dayCounts[t.d] || 0) + 1;
        const rk = dayCounts[t.d];
        if (rk === 1) g.r1.push(t);
        else if (rk === 2) g.r2.push(t);
        else g.r3.push(t);
      }
      if (prev) {
        if (prev.a.res === 'loss') {
          g.after1L.push(t);
          if (t.d && prev.t.d === t.d) {
            const m1 = parseMin(prev.t.h), m2 = parseMin(t.h);
            if (m1 !== null && m2 !== null && m2 >= m1 && m2 - m1 <= 30) g.quickL.push(t);
          }
        }
        if (lossStreak >= 2) g.after2L.push(t);
        if (prev.a.rReal >= 2 - EPS) g.afterWin2.push(t);
      }
      if (a.res === 'loss') lossStreak++;
      else if (a.res === 'win') lossStreak = 0;
      prev = { t, a };
    });

    return {
      dailyRank: [
        rowStats('1er trade du jour', g.r1),
        rowStats('2e trade du jour', g.r2),
        rowStats('3e trade et +', g.r3),
      ].filter((r) => r.n > 0),
      sequence: [
        rowStats('Après 1 perte', g.after1L),
        rowStats('Après 2+ pertes de suite', g.after2L),
        rowStats('Reprise ≤ 30 min après perte', g.quickL),
        rowStats('Après un gros gain (≥ +2 R)', g.afterWin2),
      ].filter((r) => r.n > 0),
    };
  }

  /* ---------- P9 : Séries & Calibrage risque Prop Firm ---------- */
  function propRisk(trades) {
    const list = sorted(trades).map((t) => ({ t, a: analyze(t) })).filter((x) => x.a.valid && x.a.closed);
    let maxWin = 0, maxLoss = 0, curW = 0, curL = 0;
    let negRR = 0, rrN = 0, rrSum = 0;
    list.forEach(({ a }) => {
      if (a.res === 'win') { curW++; curL = 0; maxWin = Math.max(maxWin, curW); }
      else if (a.res === 'loss') { curL++; curW = 0; maxLoss = Math.max(maxLoss, curL); }
      if (a.rTp !== null) {
        rrN++; rrSum += a.rTp;
        if (a.rTp < 1 - 1e-9) negRR++;
      }
    });
    const s = stats(trades);
    const risks = [0.25, 0.5, 0.75, 1, 1.5, 2].map((pct) => ({
      pct,
      worstStreakPct: maxLoss * pct,
      ddPct: s.dd * pct,
      to4: Math.floor(4 / pct),
      to8: Math.floor(8 / pct),
      to10: Math.floor(10 / pct),
    }));
    return {
      n: list.length, maxWin, maxLoss, dd: s.dd,
      negRR, rrN, negRRPct: rrN ? negRR / rrN : null,
      avgRR: rrN ? rrSum / rrN : null,
      risks,
    };
  }

  /* ---------- P5 : Moteur d'observations automatiques ---------- */
  function insights(trades, cfg) {
    const s = stats(trades);
    const out = [];
    if (s.n < 10) {
      return [{ kind: 'info', text: 'Encore peu de trades clôturés (' + s.n + ') : les constats automatiques apparaîtront à partir de 10 trades (et seront plus fiables dès 30 trades).' }];
    }

    // 1. Respect du plan
    const closed = trades.filter((t) => { const a = analyze(t); return a.valid && a.closed; });
    const inPlan = stats(closed.filter((t) => t.pl === true));
    const outPlan = stats(closed.filter((t) => t.pl === false));
    if (inPlan.n >= 5 && outPlan.n >= 5 && inPlan.avg - outPlan.avg >= 0.25) {
      out.push({
        kind: 'warn',
        text: 'Respect du plan décisif : tes trades conformes rapportent ' + fmtR(inPlan.avg) + '/trade (' + inPlan.n + ' trades), contre ' + fmtR(outPlan.avg) + '/trade hors plan (' + outPlan.n + ' trades, total ' + fmtR(outPlan.total) + ').',
      });
    }

    // 2. Overtrading / tilt
    const beh = behavioral(trades);
    const r1 = beh.dailyRank.find((x) => x.label.startsWith('1er'));
    const r3 = beh.dailyRank.find((x) => x.label.startsWith('3e'));
    if (r1 && r3 && r1.n >= 5 && r3.n >= 5 && r3.total < -1 && r1.avg - r3.avg >= 0.3) {
      out.push({
        kind: 'warn',
        text: 'Signe d\'overtrading : tes 1ers trades du jour font ' + fmtR(r1.total) + ' (' + r1.n + ' trades), alors qu\'à partir du 3e trade du jour tu es à ' + fmtR(r3.total) + ' (' + r3.n + ' trades).',
      });
    }
    const a2 = beh.sequence.find((x) => x.label.startsWith('Après 2+'));
    if (a2 && a2.n >= 5 && a2.avg < -0.3) {
      out.push({
        kind: 'warn',
        text: 'Attention après 2 pertes d\'affilée : sur ' + a2.n + ' trades, la réussite tombe à ' + fmtPct(a2.wr) + ' (' + fmtR(a2.total) + ').',
      });
    }

    // 3. Meilleure combinaison LIT
    const combos = confCombos(trades);
    const bestCombo = combos.exact.filter((x) => x.n >= 5 && x.total > 2).sort((a, b) => b.avg - a.avg)[0];
    if (bestCombo) {
      out.push({
        kind: 'good',
        text: 'Combinaison LIT la plus solide : « ' + bestCombo.label + ' » affiche ' + fmtR(bestCombo.total) + ' sur ' + bestCombo.n + ' trades (' + fmtPct(bestCombo.wr) + ' de réussite, ' + fmtR(bestCombo.avg) + '/trade).',
      });
    }

    // 4. Sessions
    const sess = bySession(trades, cfg.sessions, cfg.tzShift).filter((x) => x.n >= 5 && x.label !== 'Heure manquante');
    if (sess.length >= 2) {
      const bestS = sess.slice().sort((a, b) => b.total - a.total)[0];
      const worstS = sess.slice().sort((a, b) => a.total - b.total)[0];
      if (bestS.total > 1 && worstS.total < -1 && bestS.label !== worstS.label) {
        out.push({
          kind: 'info',
          text: 'Sessions contrastées : ' + bestS.label + ' génère ' + fmtR(bestS.total) + ' (' + bestS.n + ' trades), tandis que ' + worstS.label + ' perd ' + fmtR(worstS.total) + ' (' + worstS.n + ' trades).',
        });
      }
    }

    // 5. Raisons de mise à BE
    const reasons = beByReason(trades).filter((x) => x.sl + x.tp >= 5);
    const badReason = reasons.slice().sort((a, b) => a.bilan - b.bilan)[0];
    if (badReason && badReason.bilan < -1.5) {
      out.push({
        kind: 'warn',
        text: 'Mise à BE coûteuse pour « ' + badReason.label + ' » : bilan de ' + fmtR(badReason.bilan) + ' (' + badReason.tp + ' TP manqués vs ' + badReason.sl + ' SL sauvés).',
      });
    }

    // 6. Clôture partielle (uniquement si >= 30 trades simulés et non concentré)
    const mat = partialMatrix(trades);
    if (mat.n >= 30) {
      if (mat.best && mat.best.diff > 2 && !mat.best.concentrated) {
        out.push({
          kind: 'good',
          text: 'Sur ' + mat.n + ' trades analysés, un partiel de ' + Math.round(mat.best.f * 100) + ' % à +' + fmt(mat.best.k, 1).replace(',0', '') + ' R aurait amélioré le résultat de ' + fmtR(mat.best.diff) + ' (' + fmtR(mat.best.gainRev) + ' sécurisés vs ' + fmtR(-mat.best.costWin) + ' cédés sur gagnants).',
        });
      } else if (!mat.best) {
        out.push({
          kind: 'good',
          text: 'Sur ' + mat.n + ' trades avec R max, ta gestion sans partiel automatique surpasse tous les scénarios testés (aucun partiel ne ferait mieux au total).',
        });
      }
    }

    if (!out.length) {
      out.push({ kind: 'info', text: 'Aucun écart net détecté pour l\'instant sur ces ' + s.n + ' trades clôturés (seuil minimum : 5 trades par catégorie, 30 pour les partiels).' });
    }
    return out;
  }

  JT.ana = {
    PARTS, MFE_BUCKETS,
    periodBounds, filterPeriod, rowStats, monthly, recentTrend,
    beByReason, beByR,
    mfeDistribution, simSample, partialMatrix, beReversalFocus,
    confCombos, sessionOf, bySession, behavioral, propRisk, insights,
  };
})();
