/* Interface de la rubrique « Mes comptes » (Prop Firms) :
   Vue globale, création/configuration, actualisation rapide iPhone (solde, TP/SL, payout, objectif, perte),
   fiche détaillée, graphique SVG, historique des phases & événements. */
(function () {
  const JT = (window.JT = window.JT || {});
  const { calc, store, firms, accounts: A, ana, fold } = JT;
  const { num, fmt } = calc;
  const { fmtUsd, fmtEur, fmtPct1 } = A;

  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clsUsd = (n) => (n === null || n === undefined || !isFinite(n) ? '' : n > 0.005 ? 'gain' : n < -0.005 ? 'loss' : '');
  const fmtRatio = (tp, sl) => (sl > 0 ? fmt(tp / sl, 2) : tp > 0 ? '∞' : '—');
  const PERIODS = [['all', 'Tout'], ['month', 'Ce mois'], ['30d', '30 j'], ['90d', '90 j']];

  const st = {
    mode: 'list',          // 'list' | 'create' | 'detail' | 'update'
    filter: 'active',      // 'active' | 'funded' | 'closed' | 'all'
    period: 'all',         // pour compteurs TP / SL
    accId: null,
    viewPhase: null,       // index de phase consulté dans la fiche
    histTab: 'entries',    // 'entries' | 'events'
    pendingAdvance: null,  // { accId, label } proposition de passage de phase après validation d'objectif
    draft: null,           // brouillon création compte
    upd: null,             // brouillon actualisation
    err: [],
  };

  function payoutKpiSummary(netEur, netCount, grossUsd, count, extra) {
    const val = netCount > 0 ? fmtEur(netEur) + ' net' : fmtUsd(grossUsd);
    const missing = count - netCount;
    const sub = (netCount > 0 ? fmtUsd(grossUsd) + ' brut · ' : '') + count + ' retrait' + (count > 1 ? 's' : '') + (extra || '') + (netCount > 0 && missing > 0 ? ' · ' + missing + ' sans net €' : '');
    return { val, sub };
  }

  function getAcc(id) { return store.getAccount(id || st.accId); }

  /* ---------- Graphique SVG du solde ---------- */
  function balanceChart(phase, ps) {
    const W = 600, H = 200, L = 58, R = 12, T = 14, B = 22;
    const ptsRaw = [{ bal: phase.startBalance }].concat(ps.entries.map((e) => ({ bal: e.balance, payout: e.payout })));
    if (ptsRaw.length <= 1) return '<div class="empty muted" style="padding:18px">Ajoute une première actualisation pour tracer la courbe d\'évolution du solde.</div>';
    const vals = ptsRaw.map((p) => p.bal);
    if (ps.hasTarget) vals.push(ps.targetBalance);
    if (ps.maxDdPct > 0) vals.push(ps.maxFloor);
    let mn = Math.min(...vals), mx = Math.max(...vals);
    const pad = Math.max(50, (mx - mn) * 0.08);
    mn -= pad; mx += pad;
    const n = ptsRaw.length - 1;
    const X = (i) => L + (i / n) * (W - L - R);
    const Y = (v) => T + ((mx - v) / (mx - mn)) * (H - T - B);
    const pts = ptsRaw.map((p, i) => X(i).toFixed(1) + ',' + Y(p.bal).toFixed(1));
    const shortK = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1).replace('.', ',') + 'k' : String(Math.round(v)));

    let lines = '<line class="zero" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(phase.startBalance).toFixed(1) + '" y2="' + Y(phase.startBalance).toFixed(1) + '"/>';
    if (ps.hasTarget) {
      const yt = Y(ps.targetBalance).toFixed(1);
      lines += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yt + '" y2="' + yt + '" stroke="var(--gain)" stroke-dasharray="5 4" stroke-width="1.3"/>';
    }
    if (ps.maxDdPct > 0) {
      const ym = Y(ps.maxFloor).toFixed(1);
      lines += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + ym + '" y2="' + ym + '" stroke="var(--loss)" stroke-dasharray="5 4" stroke-width="1.3"/>';
    }
    const dots = ptsRaw.map((p, i) => p.payout ? '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.bal).toFixed(1) + '" r="4" fill="var(--gain)"/>' : '').join('');
    return '<svg class="curve" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Courbe d\'évolution du solde">' +
      lines + '<polyline class="line" points="' + pts.join(' ') + '"/>' + dots +
      '<text x="' + (L - 6) + '" y="' + (T + 4) + '" text-anchor="end">' + shortK(mx) + ' $</text>' +
      '<text x="' + (L - 6) + '" y="' + (H - B) + '" text-anchor="end">' + shortK(mn) + ' $</text>' +
      '<text x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">' + ps.entries.length + ' maj</text></svg>';
  }

  /* ---------- Vue globale : Liste & KPIs portefeuille ---------- */
  function renderList() {
    const all = store.accounts.slice().sort((a, b) => (b.ua || 0) - (a.ua || 0));
    if (!all.length) {
      return '<div class="card empty"><div class="script">Mes comptes</div>' +
        '<p>Centralise tes comptes Prop Firms (TraderScale et bientôt d\'autres), actualise ton solde en fin de journée et suis tes objectifs, TP/SL, payouts et drawdowns sans toucher à ton journal en R.</p>' +
        '<div class="btns" style="justify-content:center"><button class="btn" data-acc="new">+ Nouveau compte</button></div></div>';
    }
    const pObj = { preset: st.period };
    const pf = A.portfolioStats(all, pObj);
    const list = all.filter((a) => {
      if (st.filter === 'active') return a.status === 'challenge' || a.status === 'funded' || a.status === 'paused';
      if (st.filter === 'funded') return a.status === 'funded';
      if (st.filter === 'closed') return a.status === 'failed' || a.status === 'passed';
      return true;
    });

    const kpi = (k, v, c, sub) => '<div class="kpi"><div class="k">' + k + '</div><div class="v ' + (c || '') + '">' + v + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div>';
    const fChip = (id, l) => '<button class="chip' + (st.filter === id ? ' on' : '') + '" data-acc="filter" data-v="' + id + '">' + l + '</button>';
    const pChip = (id, l) => '<button class="chip' + (st.period === id ? ' on' : '') + '" data-acc="period" data-v="' + id + '">' + l + '</button>';

    const fLbl = { active: 'Actifs', funded: 'Financés', closed: 'Perdus / Validés', all: 'Tous' }[st.filter] || 'Actifs';
    const pLbl = (PERIODS.find((x) => x[0] === st.period) || ['', 'Tout'])[1];
    const filtHead = '<div class="fold-title" style="font-size:15px">Filtres comptes & TP/SL</div>' +
      '<div class="fold-sub">' + esc(fLbl) + ' (' + list.length + '/' + all.length + ') · TP/SL : ' + esc(pLbl) + '</div>';
    const filtBody = '<div class="chips">' + fChip('active', 'Actifs') + fChip('funded', 'Financés') + fChip('closed', 'Perdus / Validés') + fChip('all', 'Tous (' + all.length + ')') + '</div>' +
      '<div class="pbar" style="margin-top:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="hint" style="margin-right:4px">TP / SL :</span>' +
      '<div class="chips">' + PERIODS.map(([id, l]) => pChip(id, l)).join('') + '</div></div>';

    const pfHead = '<div class="fold-title" style="font-size:15px">Vue portefeuille (' + pf.activeCount + ' actif' + (pf.activeCount > 1 ? 's' : '') + ')</div>';
    const pfCompact = 'Capital <b>' + fmtUsd(pf.activeCapital) + '</b> · Profit <b class="' + clsUsd(pf.totalProfitActive) + '">' + fmtUsd(pf.totalProfitActive, true) + '</b>' +
      (pf.totalPayoutNet > 0 || pf.totalPayout > 0 ? ' · Payouts <b>' + (pf.payoutNetCount > 0 ? fmtEur(pf.totalPayoutNet) + ' net' : fmtUsd(pf.totalPayout)) + '</b>' : '') +
      ' · TP/SL <b>' + pf.periodTp + '/' + pf.periodSl + '</b>';
    const pfBody = '<div class="grid g5">' +
      kpi('Comptes actifs', String(pf.activeCount), '', pf.challengeCount + ' éval · ' + pf.fundedCount + ' financé' + (pf.fundedCount > 1 ? 's' : '') + (pf.lostCount ? ' · ' + pf.lostCount + ' perdu' + (pf.lostCount > 1 ? 's' : '') : '')) +
      kpi('Capital actif', fmtUsd(pf.activeCapital), '', pf.fundedCapital ? 'dont ' + fmtUsd(pf.fundedCapital) + ' financé' : 'en évaluation') +
      kpi('Profit / Perte', fmtUsd(pf.totalProfitActive, true), clsUsd(pf.totalProfitActive), 'phases actives') +
      (() => { const p = payoutKpiSummary(pf.totalPayoutNet, pf.payoutNetCount, pf.totalPayout, pf.payoutCount, ' (tous comptes)'); return kpi('Payouts cumulés', p.val, (pf.totalPayoutNet > 0 || pf.totalPayout > 0) ? 'gain' : '', p.sub); })() +
      kpi('TP / SL', pf.periodTp + ' / ' + pf.periodSl, '', 'Ratio : ' + fmtRatio(pf.periodTp, pf.periodSl)) +
      '</div>';

    let h = '<div class="acc-top" style="margin-bottom:12px"><button class="btn sm" data-acc="new">+ Nouveau compte</button>' +
      (list.length ? '<div class="btns" style="gap:6px"><button type="button" class="btn ghost xs" data-acc="fold-all" data-v="1">Tout déplier</button><button type="button" class="btn ghost xs" data-acc="fold-all" data-v="0">Tout réduire</button></div>' : '') + '</div>' +
      fold.wrap('s:acc-filt', filtHead, '', filtBody, 'card', true, false) +
      fold.wrap('s:acc-pf', pfHead, pfCompact, pfBody, 'card', true, false);

    if (!list.length) {
      return h + '<div class="card empty">Aucun compte dans ce filtre.</div>';
    }

    h += list.map((acc) => {
      const s = A.accountStats(acc, pObj);
      const act = s.active;
      const ph = acc.phases[acc.phaseIndex];
      const stCls = acc.status === 'funded' || acc.status === 'passed' ? 'gain' : acc.status === 'failed' ? 'loss' : '';
      const activeAcc = acc.status === 'challenge' || acc.status === 'funded';
      const maxAllowance = act.maxDdPct > 0 ? act.startBalance * (act.maxDdPct / 100) : 0;
      const ddLeftPct = maxAllowance > 0 ? Math.max(0, Math.min(100, (act.distMax / maxAllowance) * 100)) : null;
      const ddBarCls = ddLeftPct !== null ? (ddLeftPct < 25 ? ' loss' : ddLeftPct < 50 ? ' warn' : '') : '';
      const goalHit = activeAcc && act.hasTarget && act.remainingToTarget <= 0.01;
      const ddAlert = activeAcc && ddLeftPct !== null && ddLeftPct < 30;
      const deltaSub = act.lastDelta !== null
        ? 'Dern. maj : <span class="' + clsUsd(act.lastDelta) + '">' + fmtUsd(act.lastDelta, true) + '</span>'
        : 'Départ : ' + fmtUsd(act.startBalance);
      const profSub = fmtPct1(act.profitPct, true) + (act.hasTarget ? ' / +' + fmt(act.targetPct, 0) + ' %' : '');
      const paySub = s.payoutNetCount > 0
        ? 'Payout : ' + fmtEur(s.totalPayoutNet) + ' net'
        : s.totalPayout > 0
          ? 'Payout : ' + fmtUsd(s.totalPayout)
          : 'Ratio : ' + fmtRatio(s.periodTp, s.periodSl);

      let bars = '';
      if (act.hasTarget) {
        const pct = Math.max(0, Math.min(100, act.progressPct || 0));
        bars += '<div class="prog-meta"><span>Objectif +' + fmt(act.targetPct, 0) + ' % (' + fmtUsd(act.targetBalance) + ')</span><b>' + fmt(act.progressPct, 2) + ' % · reste ' + fmtUsd(act.remainingToTarget) + '</b></div>' +
          '<div class="prog"><div class="prog-fill" style="width:' + pct.toFixed(1) + '%"></div></div>';
      }
      if (act.maxDdPct > 0) {
        bars += '<div class="prog-meta"><span>Sécurité DD max (' + fmt(act.maxDdPct, 0) + ' % ' + (act.ddType === 'trailing' ? 'trailing' : 'statique') + ' · plancher ' + fmtUsd(act.maxFloor) + ')</span>' +
          '<b class="' + (ddLeftPct < 25 ? 'loss' : '') + '">' + fmtUsd(act.distMax) + ' (' + fmt(ddLeftPct, 0) + ' %)</b></div>' +
          '<div class="prog"><div class="prog-fill' + ddBarCls + '" style="width:' + ddLeftPct.toFixed(1) + '%"></div></div>';
      }
      const dailyHint = act.dailyDdPct > 0
        ? '<div class="hint" style="margin-top:8px">DD journalier max : ' + fmt(act.dailyDdPct, 1) + ' % (' + fmtUsd(act.dailyAllowance) + ') · ' + act.entries.length + ' actualisation' + (act.entries.length > 1 ? 's' : '') + '</div>'
        : '<div class="hint" style="margin-top:8px">' + act.entries.length + ' actualisation' + (act.entries.length > 1 ? 's' : '') + ' sur cette phase</div>';

      const recentEntries = act.entries.slice(-3).reverse();
      const recentHtml = recentEntries.length
        ? '<div class="acc-hist-preview"><div class="k">Dernières actualisations & événements (' + esc(ph.label) + ')</div>' +
          recentEntries.map((e) => {
            const evs = [];
            if (e.payout && e.payout.amount > 0) evs.push('Payout ' + (e.payout.netEur > 0 ? fmtEur(e.payout.netEur) + ' net' : fmtUsd(e.payout.amount)));
            if (e.milestone) evs.push(A.MILESTONES[e.milestone.kind] || 'Objectif');
            if (e.loss) evs.push('Perte (' + (A.LOSS_REASONS[e.loss.reason] || 'DD') + ')');
            return '<div class="acc-hist-row"><span>' + esc(String(e.ts || '').slice(0, 10).split('-').reverse().join('/')) + ' · <b>' + fmtUsd(e.balance) + '</b></span>' +
              '<span><span class="' + clsUsd(e.tradingDelta) + '">' + fmtUsd(e.tradingDelta, true) + '</span>' +
              (e.tp || e.sl ? ' · ' + e.tp + 'TP/' + e.sl + 'SL' : '') +
              (evs.length ? ' · ' + esc(evs.join(', ')) : '') + '</span></div>';
          }).join('') + '</div>'
        : '';

      const headHtml = '<div class="trade-h"><div><div class="t1">' + esc(acc.name) + '</div>' +
        '<div class="t2">' + esc(acc.firmName) + ' · ' + esc(acc.planName) + ' · ' + fmtUsd(acc.size) + '</div></div>' +
        '<div class="chips" style="gap:6px">' +
        (goalHit ? '<span class="tag gain">Objectif atteint</span>' : '') +
        (ddAlert ? '<span class="tag ' + (ddLeftPct < 15 ? 'loss' : 'warn') + '">DD proche</span>' : '') +
        '<span class="tag">' + esc(ph.label) + '</span><span class="tag ' + stCls + '">' + esc(A.statusLabel(acc.status)) + '</span></div></div>';

      const miniPct = act.hasTarget ? Math.max(0, Math.min(100, act.progressPct || 0)) : (ddLeftPct !== null ? ddLeftPct : 0);
      const miniCls = act.hasTarget ? '' : ddBarCls;
      const compactHtml = '<div class="fold-line"><span>Solde <b>' + fmtUsd(act.currentBalance) + '</b> (<span class="' + clsUsd(act.totalProfit) + '">' + fmtUsd(act.totalProfit, true) + ' · ' + fmtPct1(act.profitPct, true) + '</span>)</span>' +
        (act.hasTarget ? '<span>Objectif <b>' + fmt(act.progressPct, 1) + ' %</b> · reste ' + fmtUsd(act.remainingToTarget) + '</span>'
          : (act.maxDdPct > 0 ? '<span>Marge DD <b>' + fmtUsd(act.distMax) + '</b>' + (s.totalPayout > 0 ? ' · ' + (s.payoutNetCount > 0 ? fmtEur(s.totalPayoutNet) + ' net' : fmtUsd(s.totalPayout)) : '') + '</span>' : '')) + '</div>' +
        (act.hasTarget || act.maxDdPct > 0 ? '<div class="prog mini"><div class="prog-fill' + miniCls + '" style="width:' + miniPct.toFixed(1) + '%"></div></div>' : '');

      const bodyHtml = '<div class="acc-stats">' +
        '<div class="acc-box"><div class="k">Solde actuel</div><div class="v">' + fmtUsd(act.currentBalance) + '</div><div class="s">' + deltaSub + '</div></div>' +
        '<div class="acc-box"><div class="k">Profit / Perte</div><div class="v ' + clsUsd(act.totalProfit) + '">' + fmtUsd(act.totalProfit, true) + '</div><div class="s">' + profSub + '</div></div>' +
        '<div class="acc-box"><div class="k">Marge DD max</div><div class="v ' + (ddLeftPct !== null && ddLeftPct < 25 ? 'loss' : '') + '">' + (act.maxDdPct > 0 ? fmtUsd(act.distMax) : 'Sans plafond') + '</div><div class="s">' + (act.maxDdPct > 0 ? 'Plancher ' + fmtUsd(act.maxFloor) : '—') + '</div></div>' +
        '<div class="acc-box"><div class="k">TP / SL</div><div class="v">' + s.periodTp + ' / ' + s.periodSl + '</div><div class="s">' + paySub + '</div></div></div>' +
        '<div class="acc-bars">' + bars + dailyHint + '</div>' +
        recentHtml +
        '<div class="btns" style="margin-top:14px">' +
        (acc.status !== 'failed' && acc.status !== 'passed' ? '<button class="btn sm" data-acc="open-upd" data-id="' + esc(acc.id) + '">Actualiser</button>' : '') +
        '<button class="btn ghost sm" data-acc="open" data-id="' + esc(acc.id) + '">Fiche complète, historique & règles</button></div>';

      return fold.wrap('a:' + acc.id, headHtml, compactHtml, bodyHtml, 'trade', true, false, 'data-aid="' + esc(acc.id) + '"');
    }).join('');
    return h;
  }

  /* ---------- Création d'un compte ---------- */
  function newCreateDraft() {
    const firm = firms.firms()[0];
    const plan = firms.getPlan(firm.id, 'pro_2_0');
    const tpl = plan.phases[0];
    return {
      firmId: firm.id, planId: plan.id, size: 100000, customSize: '',
      startPhaseIndex: 0, initialBalance: '', name: '', notes: '',
      addons: { share90: false, payout14: false, weekend: false, sl5m: false },
      ovTarget: tpl.targetPct === null ? '' : String(tpl.targetPct),
      ovDaily: String(tpl.dailyDdPct), ovMax: String(tpl.maxDdPct), ddType: tpl.ddType,
    };
  }

  function renderCreate() {
    if (!st.draft) st.draft = newCreateDraft();
    const d = st.draft;
    const firm = firms.getFirm(d.firmId);
    const plan = firms.getPlan(firm.id, d.planId);
    const tpl = plan.phases[Math.min(d.startPhaseIndex, plan.phases.length - 1)];
    const curSize = d.customSize.trim() ? (num(d.customSize) || 0) : d.size;
    const previewRules = firms.buildPhaseRules(firm.id, plan.id, tpl.key, d.addons, {
      targetPct: d.ovTarget.trim() === '' ? null : num(d.ovTarget),
      dailyDdPct: num(d.ovDaily) !== null ? num(d.ovDaily) : tpl.dailyDdPct,
      maxDdPct: num(d.ovMax) !== null ? num(d.ovMax) : tpl.maxDdPct,
      ddType: d.ddType,
    });

    return '<div class="card"><div class="acc-top"><h3>Nouveau compte Prop Firm</h3><button class="btn ghost sm" data-acc="back">Annuler</button></div>' +
      (st.err.length ? '<div class="err">' + st.err.map(esc).join('<br>') + '</div>' : '') +
      '<div class="row r2"><div class="field"><label class="f">Prop Firm</label><select data-accd="firmId">' +
      firms.firms().map((f) => '<option value="' + esc(f.id) + '"' + (f.id === d.firmId ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') +
      '</select></div><div class="field"><label class="f">Offre / Type de compte</label><select data-accd="planId">' +
      firm.plans.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === d.planId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') +
      '</select></div></div>' +
      '<div class="field"><label class="f">Taille initiale du compte (USD)</label><div class="chips" style="margin-bottom:10px">' +
      plan.sizes.map((sz) => '<button type="button" class="chip' + (!d.customSize.trim() && d.size === sz ? ' on' : '') + '" data-acc="pick-size" data-v="' + sz + '">' + fmtUsd(sz) + '</button>').join('') +
      '</div><input type="text" inputmode="decimal" data-accd="customSize" value="' + esc(d.customSize) + '" placeholder="Ou taille personnalisée en $ (ex. 150 000)"></div>' +
      '<div class="row r2"><div class="field"><label class="f">Phase actuelle au démarrage</label><select data-accd="startPhaseIndex">' +
      plan.phases.map((p, i) => '<option value="' + i + '"' + (i === d.startPhaseIndex ? ' selected' : '') + '>' + esc(p.label) + (p.targetPct ? ' (+' + p.targetPct + ' %)' : '') + '</option>').join('') +
      '</select></div><div class="field"><label class="f">Solde actuel (si déjà entamé)</label><input type="text" inputmode="decimal" data-accd="initialBalance" value="' + esc(d.initialBalance) + '" placeholder="' + fmtUsd(curSize) + ' par défaut"></div></div>' +
      '<div class="field"><label class="f">Nom du compte (facultatif)</label><input type="text" data-accd="name" value="' + esc(d.name) + '" placeholder="ex. ' + esc(firm.name + ' ' + plan.name + ' ' + Math.round(curSize / 1000) + 'k') + '"></div>' +
      (plan.addons.length ? '<div class="field"><label class="f">Options / Add-ons du compte</label><div class="chips">' +
        plan.addons.map((ad) => '<button type="button" class="chip' + (d.addons[ad.id] ? ' on' : '') + '" data-acc="toggle-addon" data-v="' + esc(ad.id) + '">' + esc(ad.label) + '</button>').join('') +
        '</div></div>' : '') +
      '<div class="preview"><b>Grandes règles (' + esc(plan.name) + ' · ' + esc(tpl.label) + ')</b><br>' +
      (previewRules.targetPct ? 'Objectif : <b>+' + fmt(previewRules.targetPct, 1).replace(',0', '') + ' %</b> (' + fmtUsd(curSize * (1 + previewRules.targetPct / 100)) + ') · ' : 'Aucun objectif (Financé) · ') +
      'DD jour : <b>' + fmt(previewRules.dailyDdPct, 1).replace(',0', '') + ' %</b> · DD max : <b>' + fmt(previewRules.maxDdPct, 1).replace(',0', '') + ' % ' + (previewRules.ddType === 'trailing' ? 'trailing' : 'statique') + '</b>' +
      (previewRules.consistency ? '<br>Cohérence : ' + esc(previewRules.consistency) : '') +
      (previewRules.minDays ? ' · Jours min : ' + esc(previewRules.minDays) : '') + '</div>' +
      '<details style="margin:12px 0"><summary>Ajuster les pourcentages (facultatif)</summary>' +
      '<div class="row r4" style="margin-top:10px">' +
      '<div class="field"><label class="f">Objectif (%)</label><input type="text" inputmode="decimal" data-accd="ovTarget" value="' + esc(d.ovTarget) + '" placeholder="aucun"></div>' +
      '<div class="field"><label class="f">DD jour (%)</label><input type="text" inputmode="decimal" data-accd="ovDaily" value="' + esc(d.ovDaily) + '"></div>' +
      '<div class="field"><label class="f">DD max (%)</label><input type="text" inputmode="decimal" data-accd="ovMax" value="' + esc(d.ovMax) + '"></div>' +
      '<div class="field"><label class="f">Type DD max</label><select data-accd="ddType"><option value="static"' + (d.ddType === 'static' ? ' selected' : '') + '>Statique</option><option value="trailing"' + (d.ddType === 'trailing' ? ' selected' : '') + '>Trailing</option></select></div>' +
      '</div></details>' +
      '<div class="btns" style="margin-top:14px"><button class="btn" data-acc="create-save">Créer le compte</button><button class="btn ghost" data-acc="back">Annuler</button></div></div>';
  }

  /* ---------- Actualisation rapide (iPhone-friendly) ---------- */
  function newUpdateDraft(acc) {
    const s = A.accountStats(acc);
    const ph = acc.phases[acc.phaseIndex];
    const defMs = ph.key === 'step1' ? 'step1' : ph.key === 'step2' ? 'step2' : ph.key === 'funded' ? 'funded' : 'other';
    return {
      accId: acc.id,
      balance: String(s.active.currentBalance),
      tp: 0, sl: 0,
      hasPayout: false, payoutAmt: '', payoutNet: '', payoutDate: A.todayIso(),
      hasMilestone: false, milestoneType: defMs, milestoneLabel: '', milestoneDate: A.todayIso(),
      hasLoss: false, lossReason: 'daily_dd', lossDetail: '', lossDate: A.todayIso(),
      note: '', ts: A.nowTs(),
    };
  }

  function updPreviewHtml(acc, u) {
    const s = A.accountStats(acc).active;
    const bal = num(u.balance);
    if (bal === null) return 'Saisis le solde total actuel affiché sur ton espace Prop Firm.';
    const pay = u.hasPayout ? (num(u.payoutAmt) || 0) : 0;
    const payNet = u.hasPayout ? num(u.payoutNet) : null;
    const varTrading = (bal - s.currentBalance) + pay;
    const profitPhase = (bal - s.startBalance) + s.payoutTotal + pay;
    let h = 'Variation trading : <b class="' + clsUsd(varTrading) + '">' + fmtUsd(varTrading, true) + '</b>' +
      (pay > 0 ? ' (après retrait ' + fmtUsd(pay) + (payNet !== null ? ' / ' + fmtEur(payNet) + ' net' : '') + ')' : '') +
      ' · Profit phase : <b class="' + clsUsd(profitPhase) + '">' + fmtUsd(profitPhase, true) + '</b>';
    if (s.hasTarget) {
      const pct = ((bal - s.startBalance) / (s.targetBalance - s.startBalance)) * 100;
      const rem = Math.max(0, s.targetBalance - bal);
      h += '<br>Objectif : <b>' + fmt(pct, 2) + ' %</b> · reste <b>' + fmtUsd(rem) + '</b>';
    }
    return h;
  }

  function renderUpdate() {
    const acc = getAcc();
    if (!acc) { st.mode = 'list'; return renderList(); }
    if (!st.upd || st.upd.accId !== acc.id) st.upd = newUpdateDraft(acc);
    const u = st.upd;
    const s = A.accountStats(acc).active;
    const ph = acc.phases[acc.phaseIndex];
    const toggle = (flag, val, lbl) => '<button type="button" class="chip' + (u[flag] === val ? ' on' : '') + '" data-acc="upd-tog" data-f="' + flag + '" data-v="' + (val ? '1' : '0') + '">' + lbl + '</button>';

    return '<div class="card"><div class="acc-top"><div><h3>Actualiser le compte</h3><div class="sub">' + esc(acc.name) + ' · ' + esc(ph.label) + ' · Solde précédent : ' + fmtUsd(s.currentBalance) + '</div></div>' +
      '<button class="btn ghost sm" data-acc="open" data-id="' + esc(acc.id) + '">Retour fiche</button></div>' +
      (st.err.length ? '<div class="err">' + st.err.map(esc).join('<br>') + '</div>' : '') +
      '<div class="field"><label class="f">Nouveau solde TOTAL actuel ($)</label>' +
      '<input type="text" inputmode="decimal" autocomplete="off" data-accu="balance" value="' + esc(u.balance) + '" style="font-size:20px;font-weight:700"></div>' +
      '<div class="preview" id="accPreview">' + updPreviewHtml(acc, u) + '</div>' +
      '<div class="row r2" style="margin-bottom:16px">' +
      '<div class="field" style="margin:0"><label class="f">TP réalisés depuis la dernière maj</label><div class="counter">' +
      '<button type="button" class="btn ghost sm" data-acc="cnt" data-f="tp" data-d="-1">−</button>' +
      '<input type="text" inputmode="numeric" data-accu="tp" value="' + u.tp + '">' +
      '<button type="button" class="btn ghost sm" data-acc="cnt" data-f="tp" data-d="1">+</button></div></div>' +
      '<div class="field" style="margin:0"><label class="f">SL subis depuis la dernière maj</label><div class="counter">' +
      '<button type="button" class="btn ghost sm" data-acc="cnt" data-f="sl" data-d="-1">−</button>' +
      '<input type="text" inputmode="numeric" data-accu="sl" value="' + u.sl + '">' +
      '<button type="button" class="btn ghost sm" data-acc="cnt" data-f="sl" data-d="1">+</button></div></div></div>' +

      '<div class="field"><label class="f">Un payout a-t-il été effectué depuis la dernière actualisation ?</label><div class="chips">' + toggle('hasPayout', false, 'Non') + toggle('hasPayout', true, 'Oui') + '</div></div>' +
      (u.hasPayout ? '<div class="row r3"><div class="field"><label class="f">Payout brut ($)</label><input type="text" inputmode="decimal" data-accu="payoutAmt" value="' + esc(u.payoutAmt) + '" placeholder="ex. 250"></div>' +
        '<div class="field"><label class="f">Payout Net (€)</label><input type="text" inputmode="decimal" data-accu="payoutNet" value="' + esc(u.payoutNet) + '" placeholder="ex. 140 (banque)"></div>' +
        '<div class="field"><label class="f">Date du payout</label><input type="date" data-accu="payoutDate" value="' + esc(u.payoutDate) + '"></div></div>' : '') +

      '<div class="field"><label class="f">Un objectif ou une étape a-t-il été validé ?</label><div class="chips">' + toggle('hasMilestone', false, 'Non') + toggle('hasMilestone', true, 'Oui') + '</div></div>' +
      (u.hasMilestone ? '<div class="row r2"><div class="field"><label class="f">Objectif / étape</label><select data-accu="milestoneType">' +
        '<option value="step1"' + (u.milestoneType === 'step1' ? ' selected' : '') + '>Objectif Step 1 atteint</option>' +
        '<option value="step2"' + (u.milestoneType === 'step2' ? ' selected' : '') + '>Objectif Step 2 atteint</option>' +
        '<option value="funded"' + (u.milestoneType === 'funded' ? ' selected' : '') + '>Passage en Funded</option>' +
        '<option value="other"' + (u.milestoneType === 'other' ? ' selected' : '') + '>Autre objectif ou étape</option></select></div>' +
        '<div class="field"><label class="f">Date de validation</label><input type="date" data-accu="milestoneDate" value="' + esc(u.milestoneDate) + '"></div></div>' +
        (u.milestoneType === 'other' ? '<div class="field"><label class="f">Précision (facultatif)</label><input type="text" data-accu="milestoneLabel" value="' + esc(u.milestoneLabel) + '" placeholder="ex. Premier palier atteint"></div>' : '') : '') +

      '<div class="field"><label class="f">Le compte a-t-il été perdu depuis la dernière actualisation ?</label><div class="chips">' + toggle('hasLoss', false, 'Non') + toggle('hasLoss', true, 'Oui') + '</div></div>' +
      (u.hasLoss ? '<div class="row r2"><div class="field"><label class="f">Raison de la perte</label><select data-accu="lossReason">' +
        '<option value="daily_dd"' + (u.lossReason === 'daily_dd' ? ' selected' : '') + '>Drawdown journalier dépassé</option>' +
        '<option value="max_dd"' + (u.lossReason === 'max_dd' ? ' selected' : '') + '>Drawdown maximum dépassé</option>' +
        '<option value="other"' + (u.lossReason === 'other' ? ' selected' : '') + '>Autre raison</option></select></div>' +
        '<div class="field"><label class="f">Date de perte</label><input type="date" data-accu="lossDate" value="' + esc(u.lossDate) + '"></div></div>' +
        '<div class="field"><label class="f">Détail (facultatif)</label><input type="text" data-accu="lossDetail" value="' + esc(u.lossDetail) + '" placeholder="ex. Slippage sur news"></div>' : '') +

      '<details style="margin:10px 0 14px"><summary>Date / heure & note facultative</summary>' +
      '<div class="row r2" style="margin-top:10px"><div class="field"><label class="f">Date et heure</label><input type="datetime-local" data-accu="ts" value="' + esc(u.ts) + '"></div>' +
      '<div class="field"><label class="f">Note</label><input type="text" data-accu="note" value="' + esc(u.note) + '" placeholder="Session calme, respect du plan…"></div></div></details>' +
      '<div class="btns">' +
      (u.hasLoss
        ? '<button class="btn danger" data-acc="upd-save" data-confirm="1" data-cl="Confirmer : compte perdu ?">Enregistrer et passer en Perdu</button>'
        : '<button class="btn" data-acc="upd-save">Enregistrer l\'actualisation</button>') +
      '<button class="btn ghost" data-acc="open" data-id="' + esc(acc.id) + '">Annuler</button></div></div>';
  }

  /* ---------- Fiche détaillée d'un compte ---------- */
  function renderDetail() {
    const acc = getAcc();
    if (!acc) { st.mode = 'list'; return renderList(); }
    const pObj = { preset: st.period };
    const full = A.accountStats(acc, pObj);
    const vIdx = st.viewPhase !== null && acc.phases[st.viewPhase] ? st.viewPhase : acc.phaseIndex;
    const ph = acc.phases[vIdx];
    const ps = full.phStats[vIdx];
    const isAct = vIdx === acc.phaseIndex;
    const stCls = acc.status === 'funded' || acc.status === 'passed' ? 'gain' : acc.status === 'failed' ? 'loss' : '';
    const plan = firms.getPlan(acc.firmId, acc.planId);
    const hasNextPhase = acc.status !== 'failed' && acc.status !== 'passed' && (() => {
      const curPh = acc.phases[acc.phaseIndex];
      const pi = plan.phases.findIndex((x) => x.key === curPh.key);
      return pi >= 0 && pi + 1 < plan.phases.length;
    })();
    const nextPhaseObj = hasNextPhase ? plan.phases[plan.phases.findIndex((x) => x.key === acc.phases[acc.phaseIndex].key) + 1] : null;

    let h = '<div class="card"><div class="acc-top"><button class="btn ghost sm" data-acc="back">‹ Mes comptes</button>' +
      '<div class="chips" style="gap:6px"><span class="tag">' + esc(acc.phases[acc.phaseIndex].label) + '</span><span class="tag ' + stCls + '">' + esc(A.statusLabel(acc.status)) + '</span></div></div>' +
      '<h3 style="margin-top:12px">' + esc(acc.name) + '</h3>' +
      '<div class="sub">' + esc(acc.firmName) + ' · ' + esc(acc.planName) + ' · Taille initiale : ' + fmtUsd(acc.size) + '</div>' +
      '<div class="btns">' +
      (acc.status !== 'failed' && acc.status !== 'passed' ? '<button class="btn" data-acc="open-upd" data-id="' + esc(acc.id) + '">Actualiser le solde</button>' : '') +
      (nextPhaseObj ? '<button class="btn ghost sm" data-acc="advance" data-confirm="1" data-cl="Passer en ' + esc(nextPhaseObj.label) + ' ?">Passer en ' + esc(nextPhaseObj.label) + '</button>' : '') +
      '</div></div>' +
      (st.err.length ? '<div class="err">' + st.err.map(esc).join('<br>') + '</div>' : '');
    st.err = [];

    if (st.pendingAdvance && st.pendingAdvance.accId === acc.id && nextPhaseObj) {
      h += '<div class="ok" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">' +
        '<span><b>Objectif validé !</b> Veux-tu passer le compte en <b>' + esc(nextPhaseObj.label) + '</b> ? (L\'objectif repart à zéro et l\'historique de ' + esc(acc.phases[acc.phaseIndex].label) + ' reste conservé.)</span>' +
        '<div class="btns"><button class="btn sm" data-acc="advance">Confirmer le passage</button><button class="btn ghost sm" data-acc="dismiss-adv">Plus tard</button></div></div>';
    }

    // Onglets des phases si > 1
    if (acc.phases.length > 1) {
      h += '<div class="card" style="padding:12px 16px"><div class="chips">' +
        acc.phases.map((p, i) => '<button class="chip' + (vIdx === i ? ' on' : '') + '" data-acc="view-phase" data-i="' + i + '">' + esc(p.label) + (p.outcome === 'passed' ? ' ✓' : p.outcome === 'failed' ? ' ✗' : '') + '</button>').join('') +
        '</div></div>';
    }

    const kpi = (k, v, c, sub) => '<div class="kpi"><div class="k">' + k + '</div><div class="v ' + (c || '') + '">' + v + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div>';
    h += '<div class="card">' + balanceChart(ph, ps) + '</div>';

    h += '<div class="grid g5" style="margin-bottom:18px">' +
      kpi('Solde ' + (isAct ? 'actuel' : 'final'), fmtUsd(ps.currentBalance), '', 'Initial : ' + fmtUsd(ps.startBalance)) +
      kpi('Profit / Perte', fmtUsd(ps.totalProfit, true), clsUsd(ps.totalProfit), fmtPct1(ps.profitPct, true) + (ps.lastDelta !== null ? ' · Dern. maj : ' + fmtUsd(ps.lastDelta, true) : '')) +
      (ps.hasTarget
        ? kpi('Objectif +' + fmt(ps.targetPct, 0) + ' %', fmt(ps.progressPct, 2) + ' %', ps.progressPct >= 100 ? 'gain' : '', 'Reste : ' + fmtUsd(ps.remainingToTarget) + ' (cible ' + fmtUsd(ps.targetBalance) + ')')
        : (() => { const p = payoutKpiSummary(ps.payoutNetTotal, ps.payoutNetCount, ps.payoutTotal, ps.payoutCount); return kpi('Payouts phase', p.val, (ps.payoutNetTotal > 0 || ps.payoutTotal > 0) ? 'gain' : '', p.sub); })()) +
      kpi('Marge DD max', fmtUsd(ps.distMax), ps.distMax <= 0 ? 'loss' : '', 'Plancher ' + (ps.ddType === 'trailing' ? 'estimé ' : '') + fmtUsd(ps.maxFloor)) +
      kpi('Marge jour (indic.)', ps.dailyRoom !== null ? fmtUsd(ps.dailyRoom) : '—', '', ps.dailyFloor !== null ? 'Plancher ≈ ' + fmtUsd(ps.dailyFloor) + ' (21h UTC)' : 'Actualise chaque soir') +
      '</div>';

    // Compteurs TP/SL + cumul global du compte + filtre période
    h += '<div class="card"><div class="acc-top"><h3>Statistiques du compte</h3><div class="chips">' +
      PERIODS.map(([id, l]) => '<button class="chip' + (st.period === id ? ' on' : '') + '" data-acc="period" data-v="' + id + '">' + l + '</button>').join('') +
      '</div></div>' +
      '<div class="grid g3">' +
      kpi('TP / SL (période)', full.periodTp + ' / ' + full.periodSl, '', 'Ratio : ' + fmtRatio(full.periodTp, full.periodSl)) +
      kpi('TP / SL (total compte)', full.totalTp + ' / ' + full.totalSl, '', 'Ratio global : ' + fmtRatio(full.totalTp, full.totalSl)) +
      (() => { const p = payoutKpiSummary(full.totalPayoutNet, full.payoutNetCount, full.totalPayout, full.payoutCount, ' · ' + full.passedPhases + ' phase' + (full.passedPhases > 1 ? 's' : '') + ' validée' + (full.passedPhases > 1 ? 's' : '')); return kpi('Payouts totaux', p.val, (full.totalPayoutNet > 0 || full.totalPayout > 0) ? 'gain' : '', p.sub); })() +
      '</div></div>';

    // Grandes règles (repliable)
    const r = ph.rules || {};
    const rulesHead = '<div class="fold-title" style="font-size:15px">Grandes règles du compte (' + esc(ph.label) + ')</div>';
    const rulesCompact = (r.targetPct ? 'Obj. +' + fmt(r.targetPct, 1).replace(',0', '') + ' % · ' : 'Financé · ') +
      'DD jour ' + fmt(r.dailyDdPct, 1).replace(',0', '') + ' % · DD max ' + fmt(r.maxDdPct, 1).replace(',0', '') + ' % (' + (r.ddType === 'trailing' ? 'trailing' : 'statique') + ')';
    const rulesBody = '<div class="nums" style="margin-top:0">' +
      '<div>Objectif<b>' + (r.targetPct ? '+' + fmt(r.targetPct, 1).replace(',0', '') + ' % (' + fmtUsd(ph.startBalance * (1 + r.targetPct / 100)) + ')' : 'Aucun (Financé)') + '</b></div>' +
      '<div>DD journalier<b>' + fmt(r.dailyDdPct, 1).replace(',0', '') + ' % (' + fmtUsd(ph.startBalance * r.dailyDdPct / 100) + ')</b></div>' +
      '<div>DD maximum<b>' + fmt(r.maxDdPct, 1).replace(',0', '') + ' % ' + (r.ddType === 'trailing' ? 'trailing' : 'statique') + '</b></div>' +
      '<div>Levier<b>' + esc(r.leverage || '—') + '</b></div></div>' +
      '<ul class="rules-list">' +
      (r.minDays ? '<li><b>Jours requis :</b> ' + esc(r.minDays) + '</li>' : '') +
      (r.consistency ? '<li><b>Cohérence :</b> ' + esc(r.consistency) + '</li>' : '') +
      (r.profitShare ? '<li><b>Partage & retrait :</b> ' + esc(r.profitShare) + (r.payoutDelay ? ' · ' + esc(r.payoutDelay) : '') + '</li>' : '') +
      (r.stopLoss ? '<li><b>Stop loss :</b> ' + esc(r.stopLoss) + '</li>' : '') +
      (r.news ? '<li><b>News :</b> ' + esc(r.news) + '</li>' : '') +
      (r.weekend ? '<li><b>Week-end :</b> ' + esc(r.weekend) + '</li>' : '') +
      (r.maxAssetRisk ? '<li><b>Risque max / actif :</b> ' + esc(r.maxAssetRisk) + '</li>' : '') +
      (r.inactivity ? '<li><b>Inactivité :</b> ' + esc(r.inactivity) + '</li>' : '') +
      (r.extra ? '<li><b>Spécifique :</b> ' + esc(r.extra) + '</li>' : '') +
      (r.commonNotes || []).map((x) => '<li>' + esc(x) + '</li>').join('') +
      '</ul>' +
      (r.ddType === 'trailing' && isAct ? '<form data-form="acc-peak" class="btns" style="margin-top:12px;align-items:end"><div style="max-width:240px"><label class="f">Pic d\'equity connu ($) — optionnel</label><input type="text" inputmode="decimal" name="peak" value="' + esc(ph.maxEquityHint ? String(ph.maxEquityHint) : '') + '" placeholder="' + fmtUsd(ps.peakObserved) + '"></div><button class="btn ghost sm">Mettre à jour le plancher</button></form>' : '');
    h += fold.wrap('s:acc-rules', rulesHead, rulesCompact, rulesBody, 'card', false, false);

    // Historique actualisations vs événements
    h += '<div class="card"><div class="acc-top"><h3>Historique (' + esc(ph.label) + ')</h3><div class="chips">' +
      '<button class="chip' + (st.histTab === 'entries' ? ' on' : '') + '" data-acc="htab" data-v="entries">Actualisations (' + ps.entries.length + ')</button>' +
      '<button class="chip' + (st.histTab === 'events' ? ' on' : '') + '" data-acc="htab" data-v="events">Événements & Payouts (' + full.events.length + ')</button>' +
      '</div></div>';

    if (st.histTab === 'entries') {
      const rev = ps.entries.slice().reverse();
      h += rev.length ? '<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Solde</th><th>Var. trading</th><th>TP</th><th>SL</th><th>Événement</th><th></th></tr></thead><tbody>' +
        rev.map((e) => {
          const evs = [];
          if (e.payout) evs.push('Payout ' + fmtUsd(e.payout.amount) + ' brut' + (e.payout.netEur !== null ? ' (' + fmtEur(e.payout.netEur) + ' net)' : ''));
          if (e.milestone) evs.push(e.milestone.label || A.milestoneTitle(e.milestone.type));
          if (e.loss) evs.push(A.lossTitle(e.loss.reason));
          if (e.note) evs.push(e.note);
          return '<tr><td>' + esc(e.ts.replace('T', ' ')) + '</td><td><b>' + fmtUsd(e.balance) + '</b></td><td class="' + clsUsd(e.tradingDelta) + '">' + fmtUsd(e.tradingDelta, true) + '</td><td>' + e.tp + '</td><td>' + e.sl + '</td><td style="white-space:normal;min-width:140px">' + esc(evs.join(' · ') || '—') + '</td>' +
            '<td><button class="btn danger sm" data-acc="del-entry" data-p="' + vIdx + '" data-id="' + esc(e.id) + '" data-confirm="1" data-cl="Suppr. ?">✕</button></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="empty muted" style="padding:14px">Aucune actualisation enregistrée sur cette phase.</div>';
    } else {
      if (full.allPayouts.length) {
        h += '<h3 class="h3" style="margin-top:6px">Historique des payouts</h3>' +
          '<div class="tbl-wrap" style="margin-bottom:16px"><table><thead><tr><th>Date</th><th>Phase</th><th>Brut ($)</th><th>Payout Net (€)</th><th></th></tr></thead><tbody>' +
          full.allPayouts.slice().reverse().map((p) => '<tr><td>' + esc(p.date) + '</td><td>' + esc(p.phaseLabel) + '</td><td>' + fmtUsd(p.amount) + '</td>' +
            '<td colspan="2"><form data-form="payout-net" data-p="' + p.phaseIndex + '" data-id="' + esc(p.entryId) + '" class="btns" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px">' +
            '<input type="text" inputmode="decimal" name="net" value="' + esc(p.netEur !== null && p.netEur !== undefined ? String(p.netEur) : '') + '" placeholder="€ net" style="width:96px;min-height:34px;padding:4px 8px">' +
            '<button class="btn ghost sm">OK</button></form></td></tr>').join('') +
          '</tbody></table></div>';
      }
      h += '<h3 class="h3">Journal des événements</h3>' + (full.events.length ? '<ul class="rules-list" style="margin-top:4px">' +
        full.events.map((ev) => '<li><b>' + esc(ev.date || String(ev.ts || '').slice(0, 10)) + '</b> <span class="tag">' + esc(ev.phaseLabel || '') + '</span> — ' + esc(ev.label) + '</li>').join('') +
        '</ul>' : '<div class="empty muted" style="padding:14px">Aucun événement (payout, objectif, passage de phase, perte) enregistré pour le moment.</div>');
    }
    h += '</div>';

    // Statut et suppression
    h += '<div class="card"><h3>Gestion du compte</h3><div class="row r2" style="align-items:end">' +
      '<div class="field" style="margin:0"><label class="f">Statut manuel</label><select data-accstatus="' + esc(acc.id) + '">' +
      ['challenge', 'funded', 'paused', 'passed', 'failed'].map((k) => '<option value="' + k + '"' + (acc.status === k ? ' selected' : '') + '>' + esc(A.statusLabel(k)) + '</option>').join('') +
      '</select></div>' +
      '<div class="btns"><button class="btn danger sm" data-acc="del-acc" data-id="' + esc(acc.id) + '" data-confirm="1" data-cl="Supprimer ce compte ?">Supprimer le compte</button></div></div></div>';

    return h;
  }

  /* ---------- Actions & événements ---------- */
  function saveCreate() {
    const d = st.draft;
    const size = d.customSize.trim() ? num(d.customSize) : d.size;
    const initBal = d.initialBalance.trim() ? num(d.initialBalance) : null;
    const ovT = d.ovTarget.trim() === '' ? null : num(d.ovTarget);
    const ovD = num(d.ovDaily), ovM = num(d.ovMax);
    const e = [];
    if (size === null || size <= 0) e.push('Taille initiale invalide.');
    if (d.initialBalance.trim() !== '' && (initBal === null || initBal <= 0)) e.push('Solde initial invalide.');
    if (d.ovTarget.trim() !== '' && (ovT === null || ovT < 0)) e.push('Objectif (%) invalide.');
    if (ovD === null || ovD <= 0) e.push('Drawdown journalier (%) invalide.');
    if (ovM === null || ovM <= 0) e.push('Drawdown maximum (%) invalide.');
    if (e.length) { st.err = e; return false; }

    const acc = A.createAccount({
      firmId: d.firmId, planId: d.planId, size, startPhaseIndex: d.startPhaseIndex,
      initialBalance: initBal, name: d.name, addons: d.addons,
      overrides: { targetPct: ovT, dailyDdPct: ovD, maxDdPct: ovM, ddType: d.ddType },
    });
    store.saveAccount(acc);
    st.draft = null; st.err = [];
    st.accId = acc.id; st.viewPhase = null; st.mode = 'detail';
    return true;
  }

  function saveUpdate() {
    const acc = getAcc();
    const u = st.upd;
    const bal = num(u.balance);
    const tp = Math.round(num(u.tp) || 0), sl = Math.round(num(u.sl) || 0);
    const payAmt = u.hasPayout ? num(u.payoutAmt) : null;
    const payNet = u.hasPayout && u.payoutNet.trim() !== '' ? num(u.payoutNet) : null;
    const e = [];
    if (bal === null || bal < 0) e.push('Solde actuel invalide.');
    if (tp < 0 || sl < 0) e.push('Les compteurs TP et SL ne peuvent pas être négatifs.');
    if (u.hasPayout && (payAmt === null || payAmt <= 0)) e.push('Indique un montant de payout brut supérieur à 0.');
    if (u.hasPayout && u.payoutNet.trim() !== '' && (payNet === null || payNet < 0)) e.push('Payout Net (€) invalide.');
    if (u.hasPayout && !u.payoutDate) e.push('La date du payout est obligatoire.');
    if (e.length) { st.err = e; return false; }

    const res = A.addEntry(acc, {
      ts: u.ts || A.nowTs(), balance: bal, tp, sl, note: u.note.trim(),
      payout: u.hasPayout ? { amount: payAmt, netEur: payNet, date: u.payoutDate } : null,
      milestone: u.hasMilestone ? { type: u.milestoneType, label: u.milestoneLabel.trim(), date: u.milestoneDate } : null,
      loss: u.hasLoss ? { reason: u.lossReason, detail: u.lossDetail.trim(), date: u.lossDate } : null,
    });
    let updated = res.account;
    if (u.hasLoss) {
      updated = A.markLost(updated, { date: u.lossDate });
    } else if (u.hasMilestone && (u.milestoneType === 'step1' || u.milestoneType === 'step2' || u.milestoneType === 'funded')) {
      st.pendingAdvance = { accId: updated.id, date: u.milestoneDate };
    }
    store.saveAccount(updated);
    st.upd = null; st.err = [];
    st.mode = 'detail'; st.viewPhase = updated.phaseIndex;
    return true;
  }

  function render() {
    if (st.mode === 'create') return renderCreate();
    if (st.mode === 'update') return renderUpdate();
    if (st.mode === 'detail') return renderDetail();
    return renderList();
  }

  function onAction(el, rerender) {
    const a = el.dataset.acc;
    switch (a) {
      case 'new': st.draft = newCreateDraft(); st.err = []; st.mode = 'create'; return rerender();
      case 'back': st.mode = 'list'; st.accId = null; st.err = []; st.upd = null; return rerender();
      case 'fold-all': {
        const keys = Array.from(document.querySelectorAll('.fold-card[data-aid]')).map((x) => 'a:' + x.dataset.aid);
        fold.setAll('.fold-card[data-aid]', keys, el.dataset.v === '1');
        return;
      }
      case 'filter': st.filter = el.dataset.v; return rerender();
      case 'period': st.period = el.dataset.v; return rerender();
      case 'open': st.accId = el.dataset.id; st.viewPhase = null; st.err = []; st.upd = null; st.mode = 'detail'; return rerender();
      case 'open-upd': st.accId = el.dataset.id; st.upd = null; st.err = []; st.mode = 'update'; return rerender();
      case 'pick-size': st.draft.size = +el.dataset.v; st.draft.customSize = ''; return rerender();
      case 'toggle-addon': { const k = el.dataset.v; st.draft.addons[k] = !st.draft.addons[k]; return rerender(); }
      case 'create-save': saveCreate(); return rerender();
      case 'upd-tog': st.upd[el.dataset.f] = el.dataset.v === '1'; return rerender();
      case 'cnt': { const f = el.dataset.f; st.upd[f] = Math.max(0, (parseInt(st.upd[f], 10) || 0) + (+el.dataset.d)); return rerender(); }
      case 'upd-save': saveUpdate(); return rerender();
      case 'view-phase': st.viewPhase = +el.dataset.i; return rerender();
      case 'htab': st.histTab = el.dataset.v; return rerender();
      case 'advance': {
        const acc = getAcc(); if (!acc) return;
        const dt = st.pendingAdvance && st.pendingAdvance.accId === acc.id ? st.pendingAdvance.date : A.todayIso();
        const next = A.advancePhase(acc, dt);
        store.saveAccount(next);
        st.pendingAdvance = null; st.viewPhase = next.phaseIndex;
        return rerender();
      }
      case 'dismiss-adv': st.pendingAdvance = null; return rerender();
      case 'del-entry': {
        const acc = getAcc(); if (!acc) return;
        store.saveAccount(A.removeEntry(acc, +el.dataset.p, el.dataset.id));
        return rerender();
      }
      case 'del-acc': store.deleteAccount(el.dataset.id); st.mode = 'list'; st.accId = null; return rerender();
    }
  }

  function onInput(t, previewEl) {
    if (t.dataset.accd && st.draft) {
      st.draft[t.dataset.accd] = t.value;
      return false;
    }
    if (t.dataset.accu && st.upd) {
      st.upd[t.dataset.accu] = t.dataset.accu === 'tp' || t.dataset.accu === 'sl' ? Math.max(0, parseInt(t.value, 10) || 0) : t.value;
      if (previewEl) {
        const acc = getAcc();
        if (acc) previewEl.innerHTML = updPreviewHtml(acc, st.upd);
      }
      return false;
    }
    return false;
  }

  function onChange(t, rerender) {
    if (t.dataset.accd && st.draft) {
      const k = t.dataset.accd;
      st.draft[k] = k === 'startPhaseIndex' ? +t.value : t.value;
      if (k === 'firmId' || k === 'planId' || k === 'startPhaseIndex' || k === 'customSize' || k === 'ovTarget' || k === 'ovDaily' || k === 'ovMax' || k === 'ddType') {
        const firm = firms.getFirm(st.draft.firmId);
        if (k === 'firmId') st.draft.planId = firm.plans[0].id;
        const plan = firms.getPlan(firm.id, st.draft.planId);
        if (k === 'firmId' || k === 'planId') st.draft.startPhaseIndex = 0;
        if (k === 'firmId' || k === 'planId' || k === 'startPhaseIndex') {
          const tpl = plan.phases[Math.min(st.draft.startPhaseIndex, plan.phases.length - 1)];
          if (!plan.sizes.includes(st.draft.size)) st.draft.size = plan.sizes[Math.min(2, plan.sizes.length - 1)];
          st.draft.ovTarget = tpl.targetPct === null ? '' : String(tpl.targetPct);
          st.draft.ovDaily = String(tpl.dailyDdPct);
          st.draft.ovMax = String(tpl.maxDdPct);
          st.draft.ddType = tpl.ddType;
        }
        return rerender();
      }
    }
    if (t.dataset.accu && st.upd) {
      st.upd[t.dataset.accu] = t.value;
      if (t.dataset.accu === 'milestoneType') return rerender();
      return;
    }
    if (t.dataset.accstatus) {
      const acc = getAcc(t.dataset.accstatus);
      if (acc) { acc.status = t.value; store.saveAccount(acc); return rerender(); }
    }
  }

  function onSubmit(f, fd, rerender) {
    if (f.dataset.form === 'acc-peak') {
      const acc = getAcc(); if (!acc) return false;
      const v = num(fd.get('peak'));
      acc.phases[acc.phaseIndex].maxEquityHint = v && v > acc.size ? v : null;
      store.saveAccount(acc);
      rerender();
      return true;
    }
    if (f.dataset.form === 'payout-net') {
      const acc = getAcc(); if (!acc) return false;
      const raw = String(fd.get('net') || '').trim();
      const v = raw === '' ? null : num(raw);
      if (raw !== '' && (v === null || v < 0)) { st.err = ['Payout Net (€) invalide.']; rerender(); return true; }
      store.saveAccount(A.updatePayoutNet(acc, +f.dataset.p, f.dataset.id, v));
      rerender();
      return true;
    }
    return false;
  }

  JT.accUI = { render, onAction, onInput, onChange, onSubmit, openList: () => { st.mode = 'list'; st.accId = null; }, isEditing: () => st.mode === 'create' || st.mode === 'update' };
})();
