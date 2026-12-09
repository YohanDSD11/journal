/* Moteur de gestion des comptes Prop Firms :
   100 % indépendant du journal de trades en R. Actualisation manuelle du solde total,
   compteurs TP/SL, payouts hors pertes de trading, suivi des phases et règles de drawdown. */
(function () {
  const JT = (window.JT = window.JT || {});
  const c = JT.calc;
  const firms = JT.firms;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const todayIso = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const nowTs = () => {
    const d = new Date();
    return todayIso() + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  /* Clé du jour de trading TraderScale (coupe à 21:00 UTC) :
     un horodatage local après 21:00 UTC appartient déjà au jour de trading UTC suivant. */
  function tradingUtcDay(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return String(ts || '').slice(0, 10);
    const shifted = new Date(d.getTime() + 3 * 3600 * 1000); // 21:00 UTC + 3 h = 00:00 jour suivant
    return shifted.toISOString().slice(0, 10);
  }

  function normEntry(e) {
    return {
      id: e.id || uid(),
      ts: e.ts || nowTs(),
      balance: c.num(e.balance),
      tp: Math.max(0, Math.round(c.num(e.tp) || 0)),
      sl: Math.max(0, Math.round(c.num(e.sl) || 0)),
      payout: e.payout && c.num(e.payout.amount) > 0 ? {
        amount: c.num(e.payout.amount),
        netEur: c.num(e.payout.netEur) !== null && c.num(e.payout.netEur) >= 0 ? c.num(e.payout.netEur) : null,
        date: e.payout.date || String(e.ts || '').slice(0, 10),
      } : null,
      milestone: e.milestone && e.milestone.type ? { type: e.milestone.type, label: e.milestone.label || '', date: e.milestone.date || String(e.ts || '').slice(0, 10) } : null,
      loss: e.loss && e.loss.reason ? { reason: e.loss.reason, detail: e.loss.detail || '', date: e.loss.date || String(e.ts || '').slice(0, 10) } : null,
      note: e.note || '',
    };
  }

  function normPhase(p, fallbackSize) {
    const sb = c.num(p.startBalance) || fallbackSize || 100000;
    return {
      key: p.key || 'step1',
      label: p.label || 'Phase',
      startedAt: p.startedAt || todayIso(),
      endedAt: p.endedAt || null,
      outcome: p.outcome || 'active',
      startBalance: sb,
      rules: Object.assign({ targetPct: null, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true, commonNotes: [] }, p.rules || {}),
      entries: Array.isArray(p.entries) ? p.entries.map(normEntry).filter((e) => e.balance !== null) : [],
      maxEquityHint: c.num(p.maxEquityHint),
    };
  }

  function normAccount(a) {
    const size = c.num(a.size) || 100000;
    const firm = firms.getFirm(a.firmId || 'traderscale');
    const plan = firms.getPlan(firm.id, a.planId || 'pro_2_0');
    const phases = Array.isArray(a.phases) && a.phases.length
      ? a.phases.map((p) => normPhase(p, size))
      : [normPhase({ key: plan.phases[0].key, label: plan.phases[0].label, startBalance: size, rules: firms.buildPhaseRules(firm.id, plan.id, plan.phases[0].key, a.addons) }, size)];
    let idx = typeof a.phaseIndex === 'number' ? a.phaseIndex : phases.length - 1;
    if (idx < 0 || idx >= phases.length) idx = phases.length - 1;
    return {
      id: a.id || uid(),
      ua: a.ua || 0,
      name: a.name || (firm.name + ' ' + plan.name),
      firmId: firm.id,
      firmName: a.firmName || firm.name,
      planId: plan.id,
      planName: a.planName || plan.name,
      size,
      currency: 'USD',
      addons: Object.assign({}, a.addons || {}),
      status: a.status || (phases[idx].key === 'funded' ? 'funded' : 'challenge'),
      phaseIndex: idx,
      phases,
      events: Array.isArray(a.events) ? a.events.slice() : [],
      notes: a.notes || '',
    };
  }

  function createAccount(opts) {
    const firm = firms.getFirm(opts.firmId || 'traderscale');
    const plan = firms.getPlan(firm.id, opts.planId || 'pro_2_0');
    const size = c.num(opts.size) || 100000;
    const addons = Object.assign({}, opts.addons || {});
    const startIdx = Math.max(0, Math.min(plan.phases.length - 1, opts.startPhaseIndex || 0));
    const ov = opts.overrides || {};
    const phases = [];
    const events = [];
    const today = todayIso();

    for (let i = 0; i <= startIdx; i++) {
      const tpl = plan.phases[i];
      const isCur = i === startIdx;
      const rules = firms.buildPhaseRules(firm.id, plan.id, tpl.key, addons, isCur ? ov : null);
      const ph = normPhase({
        key: tpl.key, label: tpl.label, startedAt: today,
        endedAt: isCur ? null : today,
        outcome: isCur ? 'active' : 'passed',
        startBalance: size, rules, entries: [],
      }, size);
      if (isCur && opts.initialBalance !== null && opts.initialBalance !== undefined && Math.abs(opts.initialBalance - size) > 1e-6) {
        const e = normEntry({ id: uid(), ts: nowTs(), balance: opts.initialBalance, tp: 0, sl: 0, note: 'Solde initial saisi à la création' });
        ph.entries.push(e);
      }
      phases.push(ph);
      if (!isCur) {
        events.push({ id: uid(), type: 'phase_change', date: today, ts: nowTs(), phaseKey: tpl.key, phaseLabel: tpl.label, label: tpl.label + ' validée (historique initial)' });
      }
    }

    const activeKey = phases[startIdx].key;
    return normAccount({
      id: uid(), ua: Date.now(),
      name: (opts.name || '').trim() || (firm.name + ' ' + plan.name + ' ' + Math.round(size / 1000) + 'k'),
      firmId: firm.id, firmName: firm.name, planId: plan.id, planName: plan.name,
      size, currency: 'USD', addons,
      status: activeKey === 'funded' ? 'funded' : 'challenge',
      phaseIndex: startIdx, phases, events, notes: (opts.notes || '').trim(),
    });
  }

  function sortEntries(entries) {
    return entries.slice().sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.id < b.id ? -1 : 1));
  }

  /* Enrichit chaque actualisation avec la variation vs précédente et le profit cumulé hors payouts */
  function enrichPhase(phase) {
    const raw = sortEntries(phase.entries || []);
    let prevBal = phase.startBalance;
    let cumPayout = 0, cumPayoutNet = 0, payoutNetCount = 0, cumTp = 0, cumSl = 0;
    const list = raw.map((e) => {
      const rawDelta = e.balance - prevBal;
      const payoutAmt = e.payout ? e.payout.amount : 0;
      const payoutNet = e.payout && e.payout.netEur !== null ? e.payout.netEur : 0;
      if (e.payout && e.payout.netEur !== null) payoutNetCount++;
      // Un retrait diminue le solde sans être une perte de trading
      const tradingDelta = rawDelta + payoutAmt;
      cumPayout += payoutAmt;
      cumPayoutNet += payoutNet;
      cumTp += e.tp;
      cumSl += e.sl;
      const cumProfit = (e.balance - phase.startBalance) + cumPayout;
      const cumPct = phase.startBalance > 0 ? (cumProfit / phase.startBalance) * 100 : 0;
      prevBal = e.balance;
      return Object.assign({}, e, { rawDelta, tradingDelta, payoutAmt, payoutNet, cumPayout, cumPayoutNet, cumProfit, cumPct });
    });
    const last = list[list.length - 1] || null;
    return {
      list,
      currentBalance: last ? last.balance : phase.startBalance,
      lastDelta: last ? last.tradingDelta : null,
      lastRawDelta: last ? last.rawDelta : null,
      totalProfit: last ? last.cumProfit : 0,
      profitPct: last ? last.cumPct : 0,
      cumPayout, cumPayoutNet, payoutNetCount, cumTp, cumSl,
      payouts: list.filter((e) => e.payout).map((e) => ({ date: e.payout.date, amount: e.payout.amount, netEur: e.payout.netEur, ts: e.ts, entryId: e.id })),
      milestones: list.filter((e) => e.milestone).map((e) => ({ type: e.milestone.type, label: e.milestone.label, date: e.milestone.date, ts: e.ts, entryId: e.id })),
      losses: list.filter((e) => e.loss).map((e) => ({ reason: e.loss.reason, detail: e.loss.detail, date: e.loss.date, ts: e.ts, entryId: e.id })),
    };
  }

  function matchesPeriod(dateStr, p) {
    if (!p || p.preset === 'all') return true;
    const bounds = JT.ana ? JT.ana.periodBounds(p) : { from: '', to: '' };
    if (!dateStr) return false;
    if (bounds.from && dateStr < bounds.from) return false;
    if (bounds.to && dateStr > bounds.to) return false;
    return true;
  }

  function phaseStats(phase, period) {
    const enr = enrichPhase(phase);
    const rules = phase.rules || {};
    const sb = phase.startBalance;
    const cur = enr.currentBalance;

    // Objectif de profit
    const targetPct = c.num(rules.targetPct);
    const hasTarget = targetPct !== null && targetPct > 0;
    const targetBalance = hasTarget ? sb * (1 + targetPct / 100) : null;
    const progressPct = hasTarget ? ((cur - sb) / (targetBalance - sb)) * 100 : null;
    const remainingToTarget = hasTarget ? Math.max(0, targetBalance - cur) : null;

    // Drawdown maximum (statique vs trailing bloqué au solde initial)
    const maxDdPct = c.num(rules.maxDdPct) || 0;
    const ddAllowance = sb * (maxDdPct / 100);
    let maxFloor = sb - ddAllowance;
    let peakObserved = sb;
    if (rules.ddType === 'trailing' && maxDdPct > 0) {
      enr.list.forEach((e) => { if (e.balance > peakObserved) peakObserved = e.balance; });
      if (phase.maxEquityHint && phase.maxEquityHint > peakObserved) peakObserved = phase.maxEquityHint;
      const rawTrail = peakObserved - ddAllowance;
      maxFloor = rules.lockAtStart !== false ? Math.min(sb, rawTrail) : rawTrail;
    }
    const distMax = maxDdPct > 0 ? cur - maxFloor : null;

    // Marge journalière (référence 21:00 UTC : dernier solde d'un jour UTC antérieur, ou solde initial le 1er jour)
    const dailyDdPct = c.num(rules.dailyDdPct) || 0;
    const dailyAllowance = sb * (dailyDdPct / 100);
    let dayRef = null, dailyFloor = null, dailyRoom = null, dailyIndicative = true;
    if (dailyDdPct > 0 && enr.list.length) {
      const lastDay = tradingUtcDay(enr.list[enr.list.length - 1].ts);
      const prevDayEntries = enr.list.filter((e) => tradingUtcDay(e.ts) < lastDay);
      if (prevDayEntries.length) {
        dayRef = prevDayEntries[prevDayEntries.length - 1].balance;
      } else {
        dayRef = sb; // 1er jour de la phase : référence = solde initial
      }
      dailyFloor = dayRef - dailyAllowance;
      dailyRoom = cur - dailyFloor;
    } else if (dailyDdPct > 0) {
      dayRef = sb;
      dailyFloor = sb - dailyAllowance;
      dailyRoom = sb - dailyFloor;
    }

    // Compteurs TP / SL sur la période demandée
    let pTp = 0, pSl = 0;
    enr.list.forEach((e) => {
      if (matchesPeriod(String(e.ts || '').slice(0, 10), period)) { pTp += e.tp; pSl += e.sl; }
    });

    return {
      startBalance: sb, currentBalance: cur,
      lastDelta: enr.lastDelta, lastRawDelta: enr.lastRawDelta,
      totalProfit: enr.totalProfit, profitPct: enr.profitPct,
      hasTarget, targetPct, targetBalance, progressPct, remainingToTarget,
      ddType: rules.ddType || 'static', maxDdPct, maxFloor, distMax, peakObserved,
      dailyDdPct, dailyAllowance, dayRef, dailyFloor, dailyRoom, dailyIndicative,
      tp: enr.cumTp, sl: enr.cumSl, ratio: enr.cumSl > 0 ? enr.cumTp / enr.cumSl : (enr.cumTp > 0 ? Infinity : null),
      periodTp: pTp, periodSl: pSl, periodRatio: pSl > 0 ? pTp / pSl : (pTp > 0 ? Infinity : null),
      payoutTotal: enr.cumPayout, payoutNetTotal: enr.cumPayoutNet, payoutNetCount: enr.payoutNetCount, payoutCount: enr.payouts.length,
      payouts: enr.payouts, milestones: enr.milestones, losses: enr.losses,
      entries: enr.list,
    };
  }

  function accountStats(acc, period) {
    const phStats = acc.phases.map((p) => phaseStats(p, period));
    const active = phStats[acc.phaseIndex] || phStats[phStats.length - 1];
    let totalTp = 0, totalSl = 0, periodTp = 0, periodSl = 0, totalPayout = 0, totalPayoutNet = 0, payoutNetCount = 0, payoutCount = 0;
    const allPayouts = [], allMilestones = [];
    phStats.forEach((ps, idx) => {
      const ph = acc.phases[idx];
      totalTp += ps.tp; totalSl += ps.sl;
      periodTp += ps.periodTp; periodSl += ps.periodSl;
      totalPayout += ps.payoutTotal; totalPayoutNet += ps.payoutNetTotal; payoutNetCount += ps.payoutNetCount; payoutCount += ps.payoutCount;
      ps.payouts.forEach((x) => allPayouts.push(Object.assign({ phaseIndex: idx, phaseLabel: ph.label }, x)));
      ps.milestones.forEach((x) => allMilestones.push(Object.assign({ phaseLabel: ph.label }, x)));
    });
    const events = (acc.events || []).slice().sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0));
    const passedPhases = acc.phases.filter((p) => p.outcome === 'passed').length;
    return {
      active, phStats,
      totalTp, totalSl, ratio: totalSl > 0 ? totalTp / totalSl : (totalTp > 0 ? Infinity : null),
      periodTp, periodSl, periodRatio: periodSl > 0 ? periodTp / periodSl : (periodTp > 0 ? Infinity : null),
      totalPayout, totalPayoutNet, payoutNetCount, payoutCount, allPayouts, allMilestones, events, passedPhases,
    };
  }

  function portfolioStats(accounts, period) {
    let activeCount = 0, challengeCount = 0, fundedCount = 0, lostCount = 0, passedCount = 0;
    let activeCapital = 0, fundedCapital = 0, totalProfitActive = 0;
    let totalPayout = 0, totalPayoutNet = 0, payoutNetCount = 0, payoutCount = 0, totalTp = 0, totalSl = 0, periodTp = 0, periodSl = 0;
    accounts.forEach((a) => {
      const st = accountStats(a, period);
      if (a.status === 'challenge') { activeCount++; challengeCount++; activeCapital += a.size; totalProfitActive += st.active.totalProfit; }
      else if (a.status === 'funded') { activeCount++; fundedCount++; activeCapital += a.size; fundedCapital += a.size; totalProfitActive += st.active.totalProfit; }
      else if (a.status === 'failed') lostCount++;
      else if (a.status === 'passed') passedCount++;
      totalPayout += st.totalPayout; totalPayoutNet += st.totalPayoutNet; payoutNetCount += st.payoutNetCount; payoutCount += st.payoutCount;
      totalTp += st.totalTp; totalSl += st.totalSl;
      periodTp += st.periodTp; periodSl += st.periodSl;
    });
    return {
      totalAccounts: accounts.length, activeCount, challengeCount, fundedCount, lostCount, passedCount,
      activeCapital, fundedCapital, totalProfitActive,
      totalPayout, totalPayoutNet, payoutNetCount, payoutCount,
      totalTp, totalSl, ratio: totalSl > 0 ? totalTp / totalSl : (totalTp > 0 ? Infinity : null),
      periodTp, periodSl, periodRatio: periodSl > 0 ? periodTp / periodSl : (periodTp > 0 ? Infinity : null),
    };
  }

  /* Ajoute une actualisation manuelle sur la phase active */
  function addEntry(acc, raw) {
    const a = normAccount(acc);
    const ph = a.phases[a.phaseIndex];
    const e = normEntry(Object.assign({ id: uid(), ts: nowTs() }, raw));
    if (e.balance === null) throw new Error('Solde invalide.');
    ph.entries.push(e);
    if (e.payout) {
      a.events.push({ id: uid(), entryId: e.id, type: 'payout', date: e.payout.date, ts: e.ts, phaseKey: ph.key, phaseLabel: ph.label, amount: e.payout.amount, netEur: e.payout.netEur, label: payoutLabel(e.payout) });
    }
    if (e.milestone) {
      a.events.push({ id: uid(), entryId: e.id, type: 'milestone', date: e.milestone.date, ts: e.ts, phaseKey: ph.key, phaseLabel: ph.label, milestoneType: e.milestone.type, label: e.milestone.label || milestoneTitle(e.milestone.type) });
    }
    if (e.loss) {
      a.events.push({ id: uid(), entryId: e.id, type: 'loss', date: e.loss.date, ts: e.ts, phaseKey: ph.key, phaseLabel: ph.label, reason: e.loss.reason, label: lossTitle(e.loss.reason) + (e.loss.detail ? ' — ' + e.loss.detail : '') });
    }
    a.ua = Date.now();
    return { account: a, entry: e };
  }

  function payoutLabel(p) {
    return 'Payout : ' + fmtUsd(p.amount, false) + ' brut' + (p.netEur !== null && p.netEur !== undefined ? ' → ' + fmtEur(p.netEur) + ' net' : '');
  }

  function updatePayoutNet(acc, phaseIndex, entryId, netEur) {
    const a = normAccount(acc);
    const ph = a.phases[phaseIndex];
    if (!ph) return a;
    const e = ph.entries.find((x) => x.id === entryId);
    if (!e || !e.payout) return a;
    const v = c.num(netEur);
    e.payout.netEur = v !== null && v >= 0 ? v : null;
    const ev = a.events.find((x) => x.entryId === entryId && x.type === 'payout');
    if (ev) { ev.netEur = e.payout.netEur; ev.label = payoutLabel(e.payout); }
    a.ua = Date.now();
    return a;
  }

  function removeEntry(acc, phaseIndex, entryId) {
    const a = normAccount(acc);
    const ph = a.phases[phaseIndex];
    if (!ph) return a;
    ph.entries = ph.entries.filter((e) => e.id !== entryId);
    a.events = a.events.filter((ev) => ev.entryId !== entryId);
    a.ua = Date.now();
    return a;
  }

  function advancePhase(acc, date) {
    const a = normAccount(acc);
    const cur = a.phases[a.phaseIndex];
    const plan = firms.getPlan(a.firmId, a.planId);
    const dt = date || todayIso();
    const planIdx = plan.phases.findIndex((p) => p.key === cur.key);
    const nextIdx = planIdx >= 0 ? planIdx + 1 : a.phaseIndex + 1;
    if (nextIdx >= plan.phases.length) {
      // Déjà en dernière phase (ex. passage en statut validé / clôturé)
      cur.outcome = 'passed'; cur.endedAt = dt;
      a.status = 'passed';
      a.events.push({ id: uid(), type: 'phase_change', date: dt, ts: nowTs(), phaseKey: cur.key, phaseLabel: cur.label, label: 'Phase ' + cur.label + ' clôturée (validée)' });
      a.ua = Date.now();
      return a;
    }
    cur.outcome = 'passed'; cur.endedAt = dt;
    const nextTpl = plan.phases[nextIdx];
    const nextPhase = normPhase({
      key: nextTpl.key, label: nextTpl.label, startedAt: dt, outcome: 'active',
      startBalance: a.size,
      rules: firms.buildPhaseRules(a.firmId, a.planId, nextTpl.key, a.addons),
      entries: [],
    }, a.size);
    a.phases.push(nextPhase);
    a.phaseIndex = a.phases.length - 1;
    a.status = nextTpl.key === 'funded' ? 'funded' : 'challenge';
    a.events.push({ id: uid(), type: 'phase_change', date: dt, ts: nowTs(), phaseKey: nextPhase.key, phaseLabel: nextPhase.label, label: cur.label + ' validée → Passage en ' + nextPhase.label });
    a.ua = Date.now();
    return a;
  }

  function markLost(acc, lossInfo) {
    const a = normAccount(acc);
    const ph = a.phases[a.phaseIndex];
    const dt = (lossInfo && lossInfo.date) || todayIso();
    ph.outcome = 'failed';
    ph.endedAt = dt;
    a.status = 'failed';
    a.ua = Date.now();
    return a;
  }

  function milestoneTitle(type) {
    return { step1: 'Objectif Step 1 atteint', step2: 'Objectif Step 2 atteint', funded: 'Passage en Funded', other: 'Objectif atteint' }[type] || 'Objectif atteint';
  }
  function lossTitle(reason) {
    return { daily_dd: 'Drawdown journalier dépassé', max_dd: 'Drawdown maximum dépassé', other: 'Compte perdu' }[reason] || 'Compte perdu';
  }
  function statusLabel(s) {
    return { challenge: 'Challenge', funded: 'Financé', paused: 'En pause', failed: 'Perdu', passed: 'Validé' }[s] || s;
  }

  function fmtCur(n, unit, signed) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    const abs = Math.abs(n);
    const d = Math.abs(abs - Math.round(abs)) < 0.005 ? 0 : 2;
    const parts = abs.toFixed(d).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const str = d ? parts.join(',') : parts[0];
    const sign = n < -0.005 ? '−' : (signed && n > 0.005 ? '+' : '');
    return sign + str + ' ' + unit;
  }
  const fmtUsd = (n, signed) => fmtCur(n, '$', signed);
  const fmtEur = (n, signed) => fmtCur(n, '€', signed);
  function fmtPct1(n, signed) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    const s = Math.abs(n).toFixed(2).replace('.', ',');
    const sign = n < -0.005 ? '−' : (signed && n > 0.005 ? '+' : '');
    return sign + s + ' %';
  }

  JT.accounts = {
    uid, todayIso, nowTs, tradingUtcDay,
    normEntry, normPhase, normAccount, createAccount,
    sortEntries, enrichPhase, phaseStats, accountStats, portfolioStats,
    addEntry, updatePayoutNet, removeEntry, advancePhase, markLost,
    milestoneTitle, lossTitle, statusLabel, fmtUsd, fmtEur, fmtPct1,
  };
})();
