/* Interface : 5 vues (Tableau de bord, Historique, Ajouter, Analyses, Configuration) */
(function () {
  const JT = window.JT;
  const { calc, store, sync, ana, fold } = JT;
  const { num, fmt, fmtR, fmtPct, fmtPrice, analyze, EPS } = calc;

  const APP_VERSION = '1.4.0';
  const THEMES = [
    { id: 'taupe', short: 'Taupe', name: 'Taupe & Crème', desc: 'Style d\'origine · chaleureux & éditorial', meta: '#f1eeeb', sw: ['#74655c', '#f1eeeb', '#cdeccf'] },
    { id: 'apple', short: 'Apple', name: 'Apple iOS', desc: 'Verre clair, bleu iOS & contraste net', meta: '#ffffff', sw: ['#f2f2f7', '#ffffff', '#007aff'] },
    { id: 'apple_dark', short: 'Apple Sombre', name: 'Apple Sombre', desc: 'Noir OLED iOS · verre sombre & bleu vif', meta: '#1c1c1e', sw: ['#000000', '#1c1c1e', '#0a84ff'] },
    { id: 'obsidian', short: 'Obsidian', name: 'Obsidian Pro', desc: 'Sombre terminal · or, menthe & zéro fatigue', meta: '#080a0f', sw: ['#0b0e14', '#151a24', '#e5b869'] },
    { id: 'nordic', short: 'Nordic', name: 'Fintech Émeraude', desc: 'En-tête sapin & cartes blanches structurées', meta: '#11221d', sw: ['#f3f6f4', '#11221d', '#0f766e'] },
    { id: 'clair', short: 'Clair', name: 'Crème Clair', desc: 'Variante claire du style d\'origine', meta: '#e8e3de', sw: ['#f1eeeb', '#faf8f6', '#74655c'] },
  ];
  const themeObj = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cls = (n) => (n === null || n === undefined || !isFinite(n) ? '' : n > EPS ? 'gain' : n < -EPS ? 'loss' : '');
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const BO = { v: 'À vérifier', tp: 'TP serait passé', sl: 'SL initial aurait été touché', i: 'Indéterminé' };
  const PRESETS = [['all', 'Tout'], ['month', 'Ce mois'], ['30d', '30 j'], ['90d', '90 j'], ['ytd', 'Année'], ['custom', 'Perso']];

  const ico = (p) => '<svg viewBox="0 0 24 24">' + p + '</svg>';
  const VIEWS = [
    { id: 'dash', label: 'Tableau de bord', tab: 'Bord', script: 'Vue d\'ensemble', icon: ico('<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>') },
    { id: 'hist', label: 'Historique', tab: 'Trades', script: 'Tous mes trades', icon: ico('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>') },
    { id: 'add', label: 'Ajouter un trade', tab: 'Ajouter', script: 'Nouveau trade', icon: ico('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'), plus: true },
    { id: 'ana', label: 'Analyses', tab: 'Analyses', script: 'Ce qui fonctionne', icon: ico('<path d="M5 20V11M11 20V4M17 20v-6M2 20h20"/>') },
    { id: 'acc', label: 'Mes comptes', tab: 'Comptes', script: 'Prop Firms', icon: ico('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>') },
    { id: 'cfg', label: 'Configuration', tab: 'Réglages', script: 'Mon espace', icon: ico('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>') },
  ];
  const ANA_TABS = [
    ['syn', 'Synthèse'],
    ['lit', 'LIT & Marchés'],
    ['be', 'BE & Partiels'],
    ['beh', 'Comportement'],
    ['all', 'Tout'],
  ];

  const today = new Date();
  const ui = {
    view: 'dash',
    cal: { y: today.getFullYear(), m: today.getMonth() },
    period: { preset: 'all', from: '', to: '' },
    anaTab: 'syn',
    simOpt: { asset: '', minRR: 0, focusFrac: 0.5 },
    filt: { s: '', res: '', c: [] },
    sort: { conf: { k: 'total', d: -1 }, combo: { k: 'total', d: -1 }, asset: { k: 'total', d: -1 } },
    draft: null, newImgs: [], errors: [], flash: null, cfgMsg: null, authMsg: null,
  };

  /* ---------- Outils ---------- */
  const fmtDate = (d) => {
    if (!d) return '';
    const dt = new Date(d + 'T12:00:00');
    return DAYS[(dt.getDay() + 6) % 7].slice(0, 3) + ' ' + d.split('-').reverse().join('/');
  };
  const resBadge = (a) => {
    if (!a.valid) return '<span class="res open">INVALIDE</span>';
    if (!a.closed) return '<span class="res open">OUVERT' + (a.hasPartials || Math.abs(a.rNow) > EPS ? ' · encaissé ' + fmtR(a.rNow) : '') + '</span>';
    return '<span class="res ' + a.res + '">' + fmtR(a.rReal) + '</span>';
  };

  function periodBar(totalCount, scopedCount) {
    const p = ui.period;
    return '<div class="pbar"><div class="chips">' +
      PRESETS.map(([id, l]) => '<button class="chip' + (p.preset === id ? ' on' : '') + '" data-a="period" data-p="' + id + '">' + l + '</button>').join('') +
      '</div>' +
      (p.preset === 'custom' ? '<div class="row r2" style="margin-top:10px"><div class="field" style="margin:0"><label class="f">Du</label><input type="date" data-pdate="from" value="' + esc(p.from) + '"></div><div class="field" style="margin:0"><label class="f">Au</label><input type="date" data-pdate="to" value="' + esc(p.to) + '"></div></div>' : '') +
      (p.preset !== 'all' ? '<div class="hint" style="margin-top:6px">Période sélectionnée : ' + scopedCount + ' trade' + (scopedCount > 1 ? 's' : '') + ' sur ' + totalCount + '.</div>' : '') +
      '</div>';
  }

  /* ---------- Tableau de bord ---------- */
  function curveSvg(curve) {
    const W = 600, H = 190, L = 40, R = 10, T = 12, B = 22;
    if (!curve.length) return '<div class="empty muted">Aucun trade clôturé sur cette période.</div>';
    const vals = [0].concat(curve.map((c) => c.cum));
    let mn = Math.min(...vals), mx = Math.max(...vals);
    if (mx - mn < 1) { mx += 0.5; mn -= 0.5; }
    const n = vals.length - 1;
    const X = (i) => L + (i / n) * (W - L - R);
    const Y = (v) => T + ((mx - v) / (mx - mn)) * (H - T - B);
    const pts = vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1));
    const area = 'M' + X(0) + ',' + Y(0) + ' L' + pts.join(' L') + ' L' + X(n) + ',' + Y(0) + ' Z';
    return '<svg class="curve" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Courbe de R cumulé">' +
      '<line class="zero" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>' +
      '<path class="area" d="' + area + '"/><polyline class="line" points="' + pts.join(' ') + '"/>' +
      (Y(0) - Y(mx) > 14 ? '<text x="' + (L - 6) + '" y="' + (T + 4) + '" text-anchor="end">' + fmt(mx, 1) + '</text>' : '') +
      (Y(mn) - Y(0) > 14 ? '<text x="' + (L - 6) + '" y="' + (H - B) + '" text-anchor="end">' + fmt(mn, 1) + '</text>' : '') +
      '<text x="' + (L - 6) + '" y="' + (Y(0) + 4) + '" text-anchor="end">0</text>' +
      '<text x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">' + n + ' trade' + (n > 1 ? 's' : '') + '</text></svg>';
  }

  function calendar() {
    const { y, m } = ui.cal;
    const byDay = {};
    store.trades.forEach((t) => {
      const a = analyze(t);
      if (a.valid && a.closed && t.d) { const o = byDay[t.d] || (byDay[t.d] = { r: 0, n: 0 }); o.r += a.rReal; o.n++; }
    });
    const first = (new Date(y, m, 1).getDay() + 6) % 7;
    const dim = new Date(y, m + 1, 0).getDate();
    let cells = DAYS.map((d) => '<div class="dow">' + d.slice(0, 3) + '</div>').join('');
    for (let i = 0; i < first; i++) cells += '<div></div>';
    let tot = 0, cnt = 0;
    for (let d = 1; d <= dim; d++) {
      const key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const o = byDay[key];
      if (o) { tot += o.r; cnt += o.n; }
      const c = o ? (o.r > EPS ? 'w' : o.r < -EPS ? 'l' : 'z') : '';
      cells += '<div class="day ' + c + '"><span>' + d + '</span>' + (o ? '<span class="r">' + fmtR(o.r) + '</span><span class="n">' + o.n + ' trade' + (o.n > 1 ? 's' : '') + '</span>' : '') + '</div>';
    }
    const calHead = '<div class="fold-title" style="font-size:16px">Calendrier · ' + MONTHS[m] + ' ' + y + '</div>' +
      '<div class="fold-sub ' + cls(tot) + '">' + (cnt ? fmtR(tot) + ' · ' + cnt + ' trade' + (cnt > 1 ? 's' : '') : 'Aucun trade clôturé') + '</div>';
    const calBody = '<div class="cal-head" style="margin-top:0;padding-top:8px"><button class="btn ghost sm" data-a="cal-prev" aria-label="Mois précédent">‹</button>' +
      '<div class="m">' + MONTHS[m] + ' ' + y + '<div class="hint ' + cls(tot) + '" style="font-family:var(--f-text);letter-spacing:0;text-transform:none">' + (cnt ? fmtR(tot) + ' · ' + cnt + ' trade' + (cnt > 1 ? 's' : '') : 'Aucun trade clôturé') + '</div></div>' +
      '<button class="btn ghost sm" data-a="cal-next" aria-label="Mois suivant">›</button></div><div class="cal">' + cells + '</div>';
    return fold.wrap('s:dash-cal', calHead, '', calBody, 'card', true, false);
  }

  function vDash() {
    if (!store.trades.length) return emptyState();
    const scoped = ana.filterPeriod(store.trades, ui.period);
    const s = calc.stats(scoped);
    const kpi = (k, v, c, sub) => '<div class="kpi"><div class="k">' + k + '</div><div class="v ' + (c || '') + '">' + v + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div>';
    return '<div class="card" style="padding:14px 18px">' + periodBar(store.trades.length, scoped.length) + '</div>' +
      '<div class="card hero"><div><div class="k muted" style="font-family:var(--f-title);letter-spacing:.12em;text-transform:uppercase;font-size:12px">R cumulé</div>' +
      '<div class="big-r ' + cls(s.total) + '">' + fmtR(s.total) + '</div><div class="hint">' + s.n + ' trade' + (s.n > 1 ? 's' : '') + ' clôturé' + (s.n > 1 ? 's' : '') + '</div></div>' +
      '<div>' + curveSvg(s.curve) + '</div></div>' +
      '<div class="grid g5" style="margin-bottom:18px">' +
      kpi('Taux de réussite', fmtPct(s.wr), '', s.wins + ' G · ' + s.losses + ' P · ' + s.zeros + ' à zéro') +
      kpi('Profit factor', s.pf === null ? '—' : s.pf === Infinity ? '∞' : fmt(s.pf), s.pf !== null && s.pf >= 1 ? 'gain' : s.pf !== null ? 'loss' : '') +
      kpi('R moyen', fmtR(s.avg), cls(s.avg), 'par trade') +
      kpi('Gain moyen', fmtR(s.avgWin), 'gain') +
      kpi('Perte moyenne', fmtR(s.avgLoss), 'loss') +
      kpi('Drawdown max', s.n ? (s.dd > EPS ? '−' : '') + fmt(s.dd) + ' R' : '—', s.dd > EPS ? 'loss' : '', 'depuis le plus haut') +
      kpi('Meilleur trade', fmtR(s.best), 'gain') +
      kpi('Pire trade', fmtR(s.worst), 'loss') +
      kpi('Respect du plan', fmtPct(s.plan), '', s.planN ? 'sur ' + s.planN + ' trade' + (s.planN > 1 ? 's' : '') : 'non renseigné') +
      kpi('Trades ouverts', String(s.open)) +
      '</div>' + calendar();
  }

  function emptyState() {
    return '<div class="card empty"><div class="script">Bienvenue</div><p>Aucun trade pour l\'instant. Ajoute ton premier trade, ou charge des données de démonstration pour explorer l\'application.</p>' +
      '<div class="btns" style="justify-content:center"><button class="btn" data-go="add">Ajouter un trade</button><button class="btn ghost" data-a="demo-add">Charger la démo</button></div></div>';
  }

  /* ---------- Historique ---------- */
  function filteredTrades() {
    const f = ui.filt;
    return calc.sorted(store.trades).reverse().filter((t) => {
      if (f.s && t.s !== f.s) return false;
      if (f.c.length && !f.c.every((c) => (t.c || []).includes(c))) return false;
      const a = analyze(t);
      if (f.res === 'win') return a.res === 'win';
      if (f.res === 'loss') return a.res === 'loss';
      if (f.res === 'zero') return a.res === 'zero';
      if (f.res === 'open') return a.valid && !a.closed;
      if (f.res === 'be') return !!(a.valid && a.closed && a.be && a.be.boRelevant && a.be.bo === 'v');
      if (f.res === 'mfe') return a.closed && t.be && a.mfe === null;
      return true;
    });
  }

  function tradeCard(t) {
    const a = analyze(t);
    const pt = a.valid && a.hasPartials
      ? a.parts.map((q) => fmt(q.p) + ' % à ' + fmtPrice(q.x) + ' → <b>' + fmtR(q.rWeighted) + '</b> <span class="muted">(niveau ' + fmtR(q.rPrice) + ')</span>').join(' · ')
      : (t.pt || []).map((q) => (num(q.p) || 0) + ' % à ' + fmtPrice(q.x) + (a.valid ? ' (' + fmtR(calc.rOf(t, q.x)) + ')' : '')).join(' · ');
    let ptSum = '';
    if (a.valid && a.hasPartials) {
      const bits = [];
      if (a.closed) {
        bits.push('R réellement réalisé : <b class="' + cls(a.rReal) + '">' + fmtR(a.rReal) + '</b>');
      } else {
        bits.push('R encaissé : <b class="' + cls(a.rNow) + '">' + fmtR(a.rNow) + '</b> (' + fmt(a.restPct) + ' % restants)');
      }
      if (a.rTp !== null) {
        bits.push('R théorique TP initial (100 %) : ' + fmtR(a.rTp));
        if (a.rest > 1e-9) {
          bits.push('R potentiel restant (' + fmt(a.restPct) + ' % au TP) : <b>' + fmtR(a.rTpRest) + '</b>' + (!a.closed ? ' (projeté : ' + fmtR(a.rTpProjected) + ')' : ''));
        }
      }
      ptSum = '<div class="note"><b>Synthèse partiels</b> — ' + bits.join(' · ') + '</div>';
    }
    let be = '';
    if (t.be && a.be) {
      const b = a.be;
      const head = '<b>SL mis à BE</b>' + (a.beR !== null ? ' à <b>' + fmtR(a.beR) + '</b>' : '');
      if (b.exitKind === 'open') {
        be = '<div class="note">' + head + ' · trade ouvert (BE non encore évalué)</div>';
      } else if (b.exitKind === 'tp') {
        be = '<div class="note">' + head + ' · <b>TP atteint</b> (BE non touché)</div>';
      } else if (b.exitKind === 'sl') {
        be = '<div class="note">' + head + ' · clôturé en perte / SL (BE non touché)</div>';
      } else if (b.exitKind === 'partial_full') {
        be = '<div class="note">' + head + ' · 100 % clôturés en partiels avant TP (BE non touché)</div>';
      } else if (!b.hitBe) {
        be = '<div class="note">' + head + ' · autre clôture (' + fmtR(a.rReal) + ', BE non touché)</div>';
      } else {
        const bo = b.bo || 'v';
        const issue = b.outcome === 'be_partial' ? 'reste sorti à BE' : b.exitKind === 'other' ? 'BE ajusté touché (' + fmtR(a.rReal) + ')' : 'sorti à 0 R';
        let extra = '';
        if (b.counted) extra = bo === 'tp' ? ' · <span class="loss">R raté ' + fmtR(b.missed, false) + '</span>' : ' · <span class="gain">R sauvé ' + fmtR(b.saved) + '</span>';
        else if (bo === 'tp') extra = ' · <span class="loss">TP manquant : calcul impossible</span>';
        be = '<div class="note">' + head + ' (' + issue + ') — après retour au BE : ' + BO[bo] + extra + '</div>';
      }
      if (t.mo || t.an) {
        be += '<div class="note">' + (t.mo ? '<b>Raison de la mise à BE</b> : ' + esc(t.mo) : '') + (t.an ? (t.mo ? ' · ' : '') + esc(t.an) : '') + '</div>';
      }
    }
    let pot = '';
    if (a.valid && a.mfe !== null) {
      pot = '<div class="note pot"><b>Potentiel</b> (non réalisé, pas une perte) — pic <b>' + fmtR(a.mfe) + '</b>' +
        (a.closed ? ' · réalisé ' + fmtR(a.rReal) + ' · <b>manqué ' + fmtR(a.missedPeak, false) + '</b>' : '') +
        (a.hasPartials && a.rest > 1e-9 ? ' · potentiel restant au pic (' + fmt(a.restPct) + ' %) : <b>' + fmtR(a.rRestMfe) + '</b>' : '') + '</div>';
    }
    const dirLabel = a.valid ? (a.dir > 0 ? 'BUY · LONG' : 'SELL · SHORT') : '?';
    let stLabel = 'Ouvert', stCls = '';
    if (!a.valid) { stLabel = 'Invalide'; }
    else if (a.closed) {
      if (a.be && a.be.closedAtBe) { stLabel = a.be.outcome === 'be_partial' ? 'BE partiel' : 'BE'; stCls = 'be'; }
      else if (a.res === 'win') { stLabel = 'Gagnant'; stCls = 'win'; }
      else if (a.res === 'loss') { stLabel = 'Perdant'; stCls = 'loss'; }
      else { stLabel = 'À zéro'; stCls = 'be'; }
    }
    const cBits = [];
    if (a.valid && a.hasPartials) {
      cBits.push('Partiels <b>' + fmtR(a.rPart) + '</b>');
      if (a.closed && a.rest > 1e-9 && a.rExitWeighted !== null) cBits.push('Finale <b>' + fmtR(a.rExitWeighted) + '</b>');
      else if (!a.closed && a.rTpRest !== null) cBits.push('Restant TP <b>' + fmtR(a.rTpRest) + '</b>');
      if (a.rTp !== null) cBits.push('TP ' + fmtR(a.rTp));
    } else if (a.valid && a.closed) {
      cBits.push(fmtPrice(t.en) + ' → ' + fmtPrice(t.ex));
      if (a.be && a.be.counted) cBits.push(a.be.bo === 'tp' ? 'R raté ' + fmtR(a.be.missed, false) : 'R sauvé ' + fmtR(a.be.saved));
      else if (a.rTp !== null) cBits.push('TP ' + fmtR(a.rTp));
    } else if (a.valid) {
      cBits.push('Entrée ' + fmtPrice(t.en));
      if (a.rTp !== null) cBits.push('TP ' + fmtR(a.rTp));
      if (t.be) cBits.push('SL à BE');
    }
    if ((t.im || []).length) cBits.push(t.im.length + ' capture' + (t.im.length > 1 ? 's' : ''));

    const headHtml = '<div class="trade-h"><div><div class="t1">' + esc(t.s || '?') +
      ' <span class="tag">' + dirLabel + '</span>' +
      ' <span class="tag ' + stCls + '">' + stLabel + '</span>' +
      (t.demo ? ' <span class="tag">démo</span>' : '') + '</div>' +
      '<div class="t2">' + fmtDate(t.d) + (t.h ? ' · ' + esc(t.h) : '') + '</div></div>' + resBadge(a) + '</div>';
    const compactHtml = cBits.join(' · ');
    const bodyHtml = '<div class="nums" style="margin-top:0"><div>Entrée<b>' + fmtPrice(t.en) + '</b></div><div>Stop initial<b>' + fmtPrice(t.st) + '</b></div>' +
      '<div>' + (a.hasPartials ? 'TP initial (100 %)' : 'TP') + '<b>' + fmtPrice(t.tp) + (a.rTp !== null && a.rTp !== undefined ? ' <span class="muted" style="font-weight:400">(' + (a.hasPartials ? 'théor. ' : '') + fmtR(a.rTp) + ')</span>' : '') + '</b></div>' +
      '<div>Sortie finale<b>' + fmtPrice(t.ex) + (a.valid && num(t.ex) !== null ? ' <span class="muted" style="font-weight:400">(' + (a.hasPartials ? (a.rest > 1e-9 ? fmt(a.restPct) + ' % : ' + fmtR(a.rExitWeighted) + ' · prix ' + fmtR(a.rExitPrice) : '0 % restant') : fmtR(a.rExitPrice)) + ')</span>' : '') + '</b></div></div>' +
      (pt ? '<div class="note"><b>Partiels' + (a.valid && a.hasPartials ? ' (' + fmt(a.sumPct) + ' % → ' + fmtR(a.rPart) + ')' : '') + '</b> — ' + pt + '</div>' : '') + ptSum + be + pot +
      '<div class="chips" style="margin-top:10px">' + (t.c || []).map((c) => '<span class="chip static">' + esc(c) + '</span>').join('') +
      (t.pl === true ? '<span class="chip static">✓ conforme au plan</span>' : t.pl === false ? '<span class="chip static">✗ hors plan</span>' : '') + '</div>' +
      (t.nt ? '<div class="note">' + esc(t.nt) + '</div>' : '') +
      ((t.im || []).length ? '<div class="thumbs">' + t.im.map((id) => '<div class="thumb" data-a="open-img" data-id="' + esc(id) + '"><img data-img="' + esc(id) + '" alt="Capture"></div>').join('') + '</div>' : '') +
      '<div class="btns" style="margin-top:14px"><button class="btn ghost sm" data-a="edit" data-id="' + esc(t.id) + '">Modifier</button>' +
      '<button class="btn danger sm" data-a="del" data-id="' + esc(t.id) + '" data-confirm="1">Supprimer</button></div>';

    return fold.wrap('t:' + t.id, headHtml, compactHtml, bodyHtml, 'trade', true, false, 'data-tid="' + esc(t.id) + '"');
  }

  function vHist() {
    const f = ui.filt;
    const list = filteredTrades();
    const s = calc.stats(list);
    const assets = Array.from(new Set(store.assets.concat(store.trades.map((t) => t.s).filter(Boolean))));
    const confs = Array.from(new Set(store.confs.concat(store.trades.flatMap((t) => t.c || []))));
    const opt = (v, l, cur) => '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(l) + '</option>';
    const resNames = { win: 'Gagnants', loss: 'Perdants', zero: 'À zéro', open: 'Ouverts', be: 'BE à vérifier', mfe: 'BE : R max à renseigner' };
    const activeBits = [f.s || 'Tous les actifs', resNames[f.res] || 'Tous résultats'].concat(f.c.length ? [f.c.length + ' conf.'] : []);
    const filtHead = '<div class="fold-title" style="font-size:15px">Filtres</div><div class="fold-sub">' + esc(activeBits.join(' · ')) + '</div>';
    const filtBody = '<div class="filters" style="margin-top:0"><div><label class="f">Actif</label><select data-filter="s">' + opt('', 'Tous les actifs', f.s) + assets.map((a) => opt(a, a, f.s)).join('') + '</select></div>' +
      '<div><label class="f">Résultat</label><select data-filter="res">' + opt('', 'Tous', f.res) + opt('win', 'Gagnants', f.res) + opt('loss', 'Perdants', f.res) + opt('zero', 'À zéro', f.res) + opt('open', 'Ouverts', f.res) + opt('be', 'BE à vérifier', f.res) + opt('mfe', 'BE : R max à renseigner', f.res) + '</select></div></div>' +
      '<label class="f">Confluences (toutes doivent être présentes)</label><div class="chips">' + confs.map((c) => '<button class="chip' + (f.c.includes(c) ? ' on' : '') + '" data-a="filt-conf" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
      (f.s || f.res || f.c.length ? '<div style="margin-top:12px"><button class="btn ghost sm" data-a="filt-reset">Réinitialiser les filtres</button></div>' : '');
    const tools = list.length ? '<div class="fold-tools"><button type="button" class="btn ghost xs" data-a="fold-trades" data-v="1">Tout déplier</button><button type="button" class="btn ghost xs" data-a="fold-trades" data-v="0">Tout réduire</button></div>' : '';
    return fold.wrap('s:hist-filt', filtHead, '', filtBody, 'card', true, false) +
      '<div class="summary"><span><b>' + list.length + '</b> trade' + (list.length > 1 ? 's' : '') + '</span><span>R total <b class="' + cls(s.total) + '">' + fmtR(s.total) + '</b></span><span>Réussite <b>' + fmtPct(s.wr) + '</b></span><span>R moyen <b class="' + cls(s.avg) + '">' + fmtR(s.avg) + '</b></span><span>Ouverts <b>' + s.open + '</b></span></div>' +
      tools +
      (list.length ? list.map(tradeCard).join('') : '<div class="card empty">Aucun trade ne correspond à la sélection.</div>');
  }

  /* ---------- Ajouter / modifier ---------- */
  function newDraft(t) {
    const d = new Date();
    if (t) {
      const s = (v) => (v === null || v === undefined ? '' : String(v));
      return { id: t.id, d: t.d, h: t.h, s: t.s, en: s(t.en), st: s(t.st), tp: s(t.tp), ex: s(t.ex), pt: (t.pt || []).map((q) => ({ p: s(q.p), x: s(q.x) })), be: !!t.be, beHit: t.beHit === true ? 'oui' : t.beHit === false ? 'non' : '', bo: t.bo || 'v', beR: s(t.beR), mo: t.mo || '', an: t.an || '', c: (t.c || []).slice(), pl: t.pl === true ? 'oui' : t.pl === false ? 'non' : '', im: (t.im || []).slice(), nt: t.nt || '', mfe: s(t.mfe), _orig: t };
    }
    return { id: null, d: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), h: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), s: store.assets[0] || '', en: '', st: '', tp: '', ex: '', pt: [], be: false, beHit: '', bo: 'v', beR: '', mo: '', an: '', c: [], pl: '', im: [], nt: '', mfe: '' };
  }
  const draftTrade = (d) => ({ en: d.en, st: d.st, tp: d.tp, ex: d.ex, be: d.be, beHit: d.beHit === 'oui' ? true : d.beHit === 'non' ? false : null, bo: d.bo, beR: d.beR, pt: d.pt, mfe: d.mfe });

  function bePostHtml() {
    const d = ui.draft;
    if (!d || !d.be) return '';
    const a = analyze(draftTrade(d));
    if (!a.valid) return '<div class="hint" style="margin-bottom:10px">Renseigne l\'entrée et le stop pour adapter la suite selon l\'issue du trade.</div>';
    const b = a.be;
    if (!b || b.exitKind === 'open') {
      return '<div class="hint" style="margin-bottom:10px"><b>Trade encore ouvert</b> : la question sur la suite après BE apparaîtra si le trade clôture au BE (et sera masquée s\'il atteint le TP).</div>';
    }
    if (b.exitKind === 'tp') {
      return '<div class="note" style="margin-bottom:10px"><b>TP atteint</b> — le prix n\'est pas revenu toucher le BE : aucune vérification post-BE requise.</div>';
    }
    if (b.exitKind === 'sl') {
      return '<div class="note" style="margin-bottom:10px"><b>Clôturé en perte / SL (' + fmtR(a.rReal) + ')</b> — le BE n\'a pas protégé cette sortie : la question post-BE est sans objet.</div>';
    }
    if (b.exitKind === 'partial_full') {
      return '<div class="note" style="margin-bottom:10px"><b>100 % clôturés en partiels (avant TP)</b> — aucune part restante exposée au BE.</div>';
    }
    let h = '';
    if (b.exitKind === 'be') {
      h += '<div class="note" style="margin-bottom:10px"><b>Clôturé au BE</b> — le prix est bien revenu toucher le SL déplacé à BE (' + (b.outcome === 'be_partial' ? 'reste après partiels à 0,00 R' : 'sortie à 0,00 R') + ').</div>';
    } else if (b.exitKind === 'other') {
      h += '<div class="field"><label class="f">Sortie à ' + fmtR(a.rExitPrice) + ' (hors TP et hors 0,00 R exact) — le SL déplacé à BE a-t-il été touché ?</label>' +
        '<select data-f="beHit"><option value="non"' + (d.beHit !== 'oui' ? ' selected' : '') + '>Non — sortie manuelle / autre clôture (BE non touché)</option>' +
        '<option value="oui"' + (d.beHit === 'oui' ? ' selected' : '') + '>Oui — le prix a touché un BE ajusté (spread / BE+)</option></select></div>';
      if (!b.hitBe) {
        h += '<div class="hint" style="margin-bottom:10px">Le BE n\'ayant pas été touché sur cette sortie, aucune question post-BE n\'est demandée (renseigne le MFE ci-dessous si besoin).</div>';
      }
    }
    if (b.boRelevant) {
      h += '<div class="field"><label class="f">Après le retour au BE, qu\'a fait le prix ensuite ?</label><select data-f="bo">' +
        Object.keys(BO).map((k) => '<option value="' + k + '"' + (d.bo === k ? ' selected' : '') + '>' + BO[k] + '</option>').join('') +
        '</select><div class="hint">« TP serait passé » exige un TP et mesure le R potentiel raté. « SL initial aurait été touché » mesure le R sauvé. « À vérifier » et « Indéterminé » sont exclus du bilan.</div></div>';
    }
    return h;
  }

  function previewHtml() {
    const d = ui.draft, a = analyze(draftTrade(d));
    if (!a.valid) return 'Renseigne l\'entrée et le stop (différents) pour voir le calcul en direct.';
    const rawSum = calc.partialsPct(draftTrade(d));
    let h = 'Sens : <b>' + (a.dir > 0 ? 'LONG' : 'SHORT') + '</b>';
    if (a.hasPartials) {
      if (rawSum > 100 + 1e-9) h += ' · <b class="loss">Attention : total partiels ' + fmt(rawSum) + ' % (> 100 %)</b>';
      if (a.rTp !== null) h += '<br>R théorique TP initial (100 %) : <b class="' + cls(a.rTp) + '">' + fmtR(a.rTp) + '</b>';
      if (a.closed) {
        h += '<br>R réellement réalisé : <b class="' + cls(a.rReal) + '">' + fmtR(a.rReal) + '</b> (' + (a.res === 'win' ? 'gagnant' : a.res === 'loss' ? 'perdant' : 'à zéro') + ' · partiels ' + fmtR(a.rPart) + (a.rExitWeighted !== null && a.rest > 1e-9 ? ' + sortie sur ' + fmt(a.restPct) + ' % : ' + fmtR(a.rExitWeighted) : '') + ')';
        if (a.rTpRest !== null && a.rest > 1e-9) h += '<br>R potentiel restant (' + fmt(a.restPct) + ' % au TP) : <b>' + fmtR(a.rTpRest) + '</b> (total avec partiels si TP : ' + fmtR(a.rTpProjected) + ')';
      } else {
        h += '<br>R réellement réalisé (encaissé sur ' + fmt(a.sumPct) + ' %) : <b class="' + cls(a.rNow) + '">' + fmtR(a.rNow) + '</b> · <b>Trade ouvert</b> (' + fmt(a.restPct) + ' % restants)';
        if (a.rTpRest !== null) h += '<br>R potentiel restant (' + fmt(a.restPct) + ' % au TP) : <b class="' + cls(a.rTpRest) + '">' + fmtR(a.rTpRest) + '</b> (total projeté au TP : ' + fmtR(a.rTpProjected) + ')';
      }
    } else {
      if (a.rTp !== null) h += ' · R théorique TP (100 %) : <b class="' + cls(a.rTp) + '">' + fmtR(a.rTp) + '</b>';
      if (a.closed) h += ' · R réalisé : <b class="' + cls(a.rReal) + '">' + fmtR(a.rReal) + '</b> (' + (a.res === 'win' ? 'gagnant' : a.res === 'loss' ? 'perdant' : 'à zéro') + ')';
      else h += ' · <b>Trade ouvert</b>';
    }
    if (a.be && a.be.counted) h += '<br>' + (a.be.bo === 'tp' ? 'R raté par le BE : <b class="loss">' + fmtR(a.be.missed, false) + '</b>' : 'R sauvé par le BE : <b class="gain">' + fmtR(a.be.saved) + '</b>');
    if (a.closed && a.missedPeak !== null) h += '<br>Potentiel non réalisé (au pic) : <b>' + fmtR(a.missedPeak, false) + '</b>' + (a.hasPartials && a.rest > 1e-9 ? ' (part restante au pic : ' + fmtR(a.rRestMfe) + ')' : '') + ' <span class="hint">— ce n\'est pas une perte</span>';
    return h;
  }

  function vAdd() {
    if (!ui.draft) ui.draft = newDraft();
    const d = ui.draft;
    const assets = store.assets.includes(d.s) || !d.s ? store.assets : store.assets.concat([d.s]);
    const confs = Array.from(new Set(store.confs.concat(d.c)));
    const motifs = Array.from(new Set(store.motifs.concat(d.mo ? [d.mo] : [])));
    const inp = (f, label, ph) => '<div class="field"><label class="f">' + label + '</label><input type="text" inputmode="decimal" autocomplete="off" data-f="' + f + '" value="' + esc(d[f]) + '" placeholder="' + (ph || '') + '"></div>';
    return '<div class="card"><h3>' + (d.id ? 'Modifier le trade' : 'Nouveau trade') + '</h3>' +
      (ui.errors.length ? '<div class="err">' + ui.errors.map(esc).join('<br>') + '</div>' : '') +
      '<div class="row r3"><div class="field"><label class="f">Date</label><input type="date" data-f="d" value="' + esc(d.d) + '"></div>' +
      '<div class="field"><label class="f">Heure</label><input type="time" data-f="h" value="' + esc(d.h) + '"></div>' +
      '<div class="field"><label class="f">Actif</label><select data-f="s">' + assets.map((a) => '<option' + (a === d.s ? ' selected' : '') + '>' + esc(a) + '</option>').join('') + '</select></div></div>' +
      '<div class="row r4">' + inp('en', 'Entrée') + inp('st', 'Stop initial') + inp('tp', 'TP') + inp('ex', 'Sortie finale', 'vide si ouvert') + '</div>' +
      '<div class="preview" id="preview">' + previewHtml() + '</div>' +
      '<h3 class="h3" style="margin-top:6px">Clôtures partielles</h3>' +
      (d.pt.length ? '<div class="hint" style="margin-bottom:8px">Chaque % porte sur la position initiale (ex. 50 % puis 25 % = 75 % clôturés, 25 % restants à la sortie finale).</div>' +
        d.pt.map((q, i) => '<div class="pt-row"><div><label class="f">% de la position initiale</label><input type="text" inputmode="decimal" data-pt="' + i + '" data-k="p" value="' + esc(q.p) + '" placeholder="50"></div>' +
        '<div><label class="f">Prix</label><input type="text" inputmode="decimal" data-pt="' + i + '" data-k="x" value="' + esc(q.x) + '"></div>' +
        '<button class="btn ghost sm" style="min-height:44px" data-a="rm-pt" data-i="' + i + '" aria-label="Retirer">✕</button></div>').join('') : '<div class="hint" style="margin-bottom:8px">Aucun partiel. Le reste de la position sort au prix de sortie finale.</div>') +
      '<button class="btn ghost sm" data-a="add-pt">+ Ajouter un partiel</button>' +
      '<h3 class="h3" style="margin-top:22px">Break-even (décision de sécurisation)</h3>' +
      '<label class="chip' + (d.be ? ' on' : '') + '" style="cursor:pointer"><input type="checkbox" data-f="be" ' + (d.be ? 'checked' : '') + ' style="display:none">SL déplacé à BE sur ce trade</label>' +
      (d.be ? '<div class="row r2" style="margin-top:12px"><div class="field"><label class="f">Raison de la mise à BE</label><select data-f="mo"><option value="">Non renseignée</option>' + motifs.map((m) => '<option' + (d.mo === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></div>' +
        inp('beR', 'À quel R as-tu mis à BE ? (facultatif)', 'ex. 1,5') + '</div>' +
        '<div id="bePost">' + bePostHtml() + '</div>' +
        '<div class="field"><label class="f">Commentaire sur la mise à BE (facultatif)</label><textarea data-f="an" placeholder="Contexte de la sécurisation…">' + esc(d.an) + '</textarea></div>' : '') +
      '<h3 class="h3" style="margin-top:22px">Potentiel maximum observé</h3><div class="hint" style="margin-bottom:10px">Mesure objective sur le graphique : sert à l\'analyse des retournements et des partiels. Jamais compté dans ton R réel.</div>' +
      '<div class="row r2">' + inp('mfe', 'R maximum atteint avant la sortie (MFE)', 'ex. 3') + '</div>' +
      '<h3 class="h3" style="margin-top:22px">Confluences</h3><div class="chips">' + (confs.length ? confs.map((c) => '<button type="button" class="chip' + (d.c.includes(c) ? ' on' : '') + '" data-a="toggle-conf" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') : '<span class="hint">Ajoute des confluences dans Configuration.</span>') + '</div>' +
      '<div class="row r2" style="margin-top:22px"><div class="field"><label class="f">Conforme à mon plan ?</label><select data-f="pl"><option value=""' + (d.pl === '' ? ' selected' : '') + '>Non renseigné</option><option value="oui"' + (d.pl === 'oui' ? ' selected' : '') + '>Oui, conforme</option><option value="non"' + (d.pl === 'non' ? ' selected' : '') + '>Non, hors plan</option></select></div></div>' +
      '<h3 class="h3">Captures d\'écran</h3><label class="btn ghost sm" style="display:inline-flex;align-items:center;cursor:pointer">+ Ajouter des captures<input type="file" id="fileIn" accept="image/*" multiple style="display:none"></label>' +
      '<span class="hint" id="imgBusy"></span>' +
      (d.im.length ? '<div class="thumbs">' + d.im.map((id) => '<div class="thumb" data-a="open-img" data-id="' + esc(id) + '"><img data-img="' + esc(id) + '" alt="Capture"><button type="button" class="rm" data-a="rm-img" data-id="' + esc(id) + '" aria-label="Retirer">✕</button></div>').join('') + '</div>' : '') +
      '<div class="field" style="margin-top:22px"><label class="f">Notes</label><textarea data-f="nt" placeholder="Contexte, ressenti, erreur éventuelle…">' + esc(d.nt) + '</textarea></div>' +
      '<div class="btns"><button class="btn" data-a="save">' + (d.id ? 'Enregistrer les modifications' : 'Enregistrer le trade') + '</button><button class="btn ghost" data-a="cancel">Annuler</button></div></div>';
  }

  function validateDraft() {
    const d = ui.draft, e = [];
    if (!d.d) e.push('La date est obligatoire.');
    if (!d.s) e.push('Choisis un actif (ajoute-en dans Configuration si la liste est vide).');
    const en = num(d.en), st = num(d.st), tp = num(d.tp), ex = num(d.ex);
    if (en === null) e.push('Entrée invalide.');
    if (st === null) e.push('Stop initial invalide.');
    if (en !== null && st !== null && en === st) e.push('L\'entrée et le stop doivent être différents.');
    if (d.tp.trim() !== '' && tp === null) e.push('TP invalide.');
    if (d.ex.trim() !== '' && ex === null) e.push('Sortie finale invalide.');
    if (en !== null && st !== null && en !== st && tp !== null && (tp - en) * (en > st ? 1 : -1) <= 0) e.push('Le TP doit se trouver du côté du profit (au-dessus de l\'entrée pour un long, en dessous pour un short).');
    let sum = 0;
    d.pt.forEach((q, i) => {
      if (q.p.trim() === '' && q.x.trim() === '') return;
      const p = num(q.p), x = num(q.x);
      if (p === null || x === null || p <= 0 || p > 100) e.push('Partiel ' + (i + 1) + ' : indique un % entre 0 et 100 et un prix.');
      else sum += p;
    });
    if (sum > 100 + 1e-9) e.push('Les partiels dépassent 100 % de la position.');
    const an = analyze(draftTrade(d));
    if (an.be && an.be.boRelevant && d.bo === 'tp' && tp === null) e.push('Le TP est obligatoire quand « TP serait passé » est choisi.');
    const mfe = num(d.mfe), beR = num(d.beR);
    if (d.mfe.trim() !== '' && mfe === null) e.push('R maximum atteint invalide.');
    if (mfe !== null && mfe < 0) e.push('Le R maximum atteint ne peut pas être négatif (0 = le prix n\'est jamais allé en ta faveur).');
    if (d.be && d.beR.trim() !== '' && beR === null) e.push('R au moment de la mise à BE invalide.');
    if (d.be && beR !== null && beR < 0) e.push('Le R au moment de la mise à BE ne peut pas être négatif.');
    if (d.be && beR !== null && mfe !== null && mfe >= 0 && beR > mfe + EPS) e.push('Le R au moment de la mise à BE (' + fmt(beR) + ') ne peut pas dépasser le R maximum atteint (' + fmt(mfe) + ').');
    if (mfe !== null && mfe >= 0 && an.valid && an.closed && mfe < an.rReal - EPS) e.push('Le R maximum atteint (' + fmt(mfe) + ') ne peut pas être inférieur au R réalisé (' + fmt(an.rReal) + ').');
    return e;
  }

  function saveDraft() {
    ui.errors = validateDraft();
    if (ui.errors.length) { render(); window.scrollTo(0, 0); return; }
    const d = ui.draft;
    const an = analyze(draftTrade(d));
    const t = {
      id: d.id || store.uid(), d: d.d, h: d.h, s: d.s, en: num(d.en), st: num(d.st), tp: num(d.tp), ex: num(d.ex),
      pt: d.pt.filter((q) => num(q.p) !== null && num(q.x) !== null).map((q) => ({ p: num(q.p), x: num(q.x) })),
      be: d.be,
      beHit: d.be && an.be && an.be.exitKind === 'other' ? (d.beHit === 'oui') : null,
      bo: d.be && an.be && an.be.boRelevant ? (d.bo || 'v') : null,
      beR: d.be ? num(d.beR) : null, mo: d.be ? d.mo : '', an: d.be ? d.an.trim() : '',
      c: d.c.slice(), pl: d.pl === 'oui' ? true : d.pl === 'non' ? false : null,
      im: d.im.slice(), nt: d.nt.trim(), demo: d._orig ? !!d._orig.demo : false,
      mfe: num(d.mfe),
    };
    if (d._orig) (d._orig.im || []).filter((id) => !t.im.includes(id)).forEach((id) => store.img.remove(id));
    store.saveTrade(t);
    ui.draft = null; ui.newImgs = []; ui.errors = [];
    ui.flash = d.id ? 'Trade modifié.' : 'Trade enregistré.';
    go('hist');
  }

  function cancelDraft() {
    ui.newImgs.forEach((id) => store.img.remove(id));
    ui.draft = null; ui.newImgs = []; ui.errors = [];
    go(store.trades.length ? 'hist' : 'dash');
  }

  /* ---------- Analyses ---------- */
  const rowOf = (label, list) => ana.rowStats(label, list);
  const fmtPf = (pf) => (pf === null ? '—' : pf === Infinity ? '∞' : fmt(pf));

  function tbl(id, rows, firstCol, sortable) {
    const cols = [['n', 'Trades'], ['wr', 'Réussite'], ['total', 'R total'], ['avg', 'R moyen'], ['pf', 'PF']];
    if (sortable) {
      const s = ui.sort[id];
      const v = (x) => (x === null || x === undefined ? -Infinity : x);
      rows = rows.slice().sort((a, b) => (s.k === 'label' ? a.label.localeCompare(b.label) * s.d : (v(a[s.k]) - v(b[s.k])) * s.d || a.label.localeCompare(b.label)));
    }
    const arrow = (k) => (sortable && ui.sort[id].k === k ? (ui.sort[id].d > 0 ? ' ▲' : ' ▼') : '');
    const th = (k, l) => '<th' + (sortable ? ' class="sort" data-a="sort" data-t="' + id + '" data-k="' + k + '"' : '') + '>' + l + arrow(k) + '</th>';
    return '<div class="tbl-wrap"><table><thead><tr>' + th('label', firstCol) + cols.map((c) => th(c[0], c[1])).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + esc(r.label) + '</td><td>' + r.n + '</td><td>' + fmtPct(r.wr) + '</td><td class="' + cls(r.total) + '">' + (r.n ? fmtR(r.total) : '—') + '</td><td class="' + cls(r.avg) + '">' + fmtR(r.avg) + '</td><td>' + fmtPf(r.pf) + '</td></tr>').join('') : '<tr><td colspan="6" class="muted" style="text-align:center">Pas encore de données.</td></tr>') + '</tbody></table></div>';
  }

  const anaFold = (key, title, sub, body, defMobile) => fold.wrap(key, '<div class="fold-title">' + title + '</div>' + (sub ? '<div class="fold-sub">' + sub + '</div>' : ''), '', body, 'card', true, !!defMobile);

  function anaSynth(scoped) {
    const closed = scoped.filter((t) => analyze(t).closed);
    const ins = ana.insights(scoped, { sessions: store.sessions, tzShift: store.tzShift });
    const insHtml = anaFold('s:ana-ins', 'Ce que tes chiffres disent', 'Observations automatiques fondées uniquement sur ton historique réel.',
      '<div>' + ins.map((x) => '<div class="insight ' + x.kind + '">' + esc(x.text) + '</div>').join('') + '</div>', true);

    const tr = ana.recentTrend(scoped);
    let trHtml = '';
    if (tr) {
      const dAvg = tr.recent.avg - tr.prev.avg, dWr = tr.recent.wr - tr.prev.wr;
      trHtml = anaFold('s:ana-prog', 'Progression récente', tr.k + ' derniers trades clôturés comparés aux ' + tr.k + ' précédents.',
        '<div class="tbl-wrap" style="margin-top:0;padding-top:10px"><table><thead><tr><th>Période</th><th>Trades</th><th>Réussite</th><th>R total</th><th>R moyen</th><th>PF</th><th>Drawdown</th></tr></thead><tbody>' +
        '<tr><td>' + tr.k + ' précédents</td><td>' + tr.prev.n + '</td><td>' + fmtPct(tr.prev.wr) + '</td><td class="' + cls(tr.prev.total) + '">' + fmtR(tr.prev.total) + '</td><td class="' + cls(tr.prev.avg) + '">' + fmtR(tr.prev.avg) + '</td><td>' + fmtPf(tr.prev.pf) + '</td><td>' + (tr.prev.dd > EPS ? '−' + fmt(tr.prev.dd) + ' R' : '0,00 R') + '</td></tr>' +
        '<tr><td><b>' + tr.k + ' derniers</b></td><td>' + tr.recent.n + '</td><td><b>' + fmtPct(tr.recent.wr) + '</b></td><td class="' + cls(tr.recent.total) + '"><b>' + fmtR(tr.recent.total) + '</b></td><td class="' + cls(tr.recent.avg) + '"><b>' + fmtR(tr.recent.avg) + '</b></td><td>' + fmtPf(tr.recent.pf) + '</td><td>' + (tr.recent.dd > EPS ? '−' + fmt(tr.recent.dd) + ' R' : '0,00 R') + '</td></tr>' +
        '</tbody></table></div>' +
        '<div class="bilan hint">Évolution R moyen : <b class="' + cls(dAvg) + '">' + fmtR(dAvg) + '</b> · Réussite : <b>' + (dWr >= 0 ? '+' : '') + Math.round(dWr * 100) + ' pts</b></div>', false);
    }

    const mo = ana.monthly(scoped);
    const moHtml = anaFold('s:ana-mo', 'Évolution mois par mois', mo.length ? mo.length + ' mois enregistrés' : '',
      '<div class="tbl-wrap" style="margin-top:0;padding-top:10px"><table><thead><tr><th>Mois</th><th>Trades</th><th>Réussite</th><th>R total</th><th>R moyen</th><th>PF</th><th>Drawdown</th><th>Plan</th></tr></thead><tbody>' +
      (mo.length ? mo.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + esc(r.label) + '</td><td>' + r.n + '</td><td>' + fmtPct(r.wr) + '</td><td class="' + cls(r.total) + '">' + fmtR(r.total) + '</td><td class="' + cls(r.avg) + '">' + fmtR(r.avg) + '</td><td>' + fmtPf(r.pf) + '</td><td>' + (r.dd > EPS ? '−' + fmt(r.dd) + ' R' : '0,00 R') + '</td><td>' + fmtPct(r.plan) + '</td></tr>').join('') : '<tr><td colspan="8" class="muted" style="text-align:center">Pas encore de données.</td></tr>') +
      '</tbody></table></div>', false);

    const hasPt = (t) => (t.pt || []).length > 0;
    const pair = (k, title, a, b, la, lb) => anaFold('s:ana-' + k, title, '', tbl('cmp', [rowOf(la, closed.filter(a)), rowOf(lb, closed.filter(b))], 'Groupe', false), false);
    return insHtml + trHtml + moHtml +
      pair('cmp-be', 'Avec BE / sans BE', (t) => t.be, (t) => !t.be, 'Avec mise à BE', 'Sans BE') +
      pair('cmp-pt', 'Avec partiel / sans partiel', hasPt, (t) => !hasPt(t), 'Avec partiel', 'Sans partiel') +
      pair('cmp-pl', 'Conforme / hors plan', (t) => t.pl === true, (t) => t.pl === false, 'Conforme au plan', 'Hors plan');
  }

  function anaLit(scoped) {
    const closed = scoped.filter((t) => analyze(t).closed);
    const confs = Array.from(new Set(store.confs.concat(scoped.flatMap((t) => t.c || []))));
    const assets = Array.from(new Set(scoped.map((t) => t.s).filter(Boolean)));
    const combos = ana.confCombos(scoped);
    const sess = ana.bySession(scoped, store.sessions, store.tzShift);
    const dow = DAYS.map((d, i) => rowOf(d, closed.filter((t) => t.d && (new Date(t.d + 'T12:00:00').getDay() + 6) % 7 === i))).filter((r) => r.n);
    const hrs = Array.from(new Set(closed.map((t) => (t.h || '').slice(0, 2)).filter(Boolean))).sort();
    const hours = hrs.map((h) => rowOf(h + ' h', closed.filter((t) => (t.h || '').slice(0, 2) === h)));

    return anaFold('s:ana-conf', 'Par confluence', 'Un trade compte dans chacune de ses confluences.', tbl('conf', confs.map((c) => rowOf(c, closed.filter((t) => (t.c || []).includes(c)))), 'Confluence', true), true) +
      anaFold('s:ana-combo', 'Combinaisons de confluences (LIT)', 'Alignement exact, duos et nombre de confluences.',
        '<div>' + tbl('combo', combos.exact, 'Combinaison exacte', true) +
        (combos.pairs.length ? '<h3 class="h3" style="margin-top:18px">Par duo de confluences</h3><div class="sub">Un trade avec 3 confluences compte dans chacun de ses duos.</div>' + tbl('pair', combos.pairs, 'Duo', false) : '') +
        '<h3 class="h3" style="margin-top:18px">Par nombre de confluences</h3>' + tbl('cnt', combos.byCount, 'Nombre', false) + '</div>', false) +
      anaFold('s:ana-asset', 'Par actif', assets.length + ' actif' + (assets.length > 1 ? 's' : ''), tbl('asset', assets.map((a) => rowOf(a, closed.filter((t) => t.s === a))), 'Actif', true), false) +
      anaFold('s:ana-sess', 'Par session', store.tzShift ? 'Décalage appliqué : ' + (store.tzShift > 0 ? '+' : '') + store.tzShift + ' h' : 'Plages réglables dans Configuration',
        '<div class="tbl-wrap" style="margin-top:0;padding-top:10px"><table><thead><tr><th>Session</th><th>Trades</th><th>Réussite</th><th>R total</th><th>R moyen</th><th>PF</th><th>MFE moy.</th></tr></thead><tbody>' +
        (sess.length ? sess.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + esc(r.label) + '</td><td>' + r.n + '</td><td>' + fmtPct(r.wr) + '</td><td class="' + cls(r.total) + '">' + fmtR(r.total) + '</td><td class="' + cls(r.avg) + '">' + fmtR(r.avg) + '</td><td>' + fmtPf(r.pf) + '</td><td>' + (r.avgMfe !== null ? fmt(r.avgMfe) + ' R' : '—') + '</td></tr>').join('') : '<tr><td colspan="7" class="muted" style="text-align:center">Pas encore de données.</td></tr>') + '</tbody></table></div>', false) +
      anaFold('s:ana-dow', 'Par jour et par heure', 'Répartition hebdomadaire et horaire',
        '<div class="grid g2" style="margin-top:0;padding-top:10px"><div><h3 class="h3">Par jour de la semaine</h3>' + tbl('dow', dow, 'Jour', false) + '</div>' +
        '<div><h3 class="h3">Par heure</h3>' + tbl('hour', hours, 'Heure', false) + '</div></div>', false);
  }

  function anaBeAndPartials(scoped) {
    const be = calc.beReport(scoped);
    const net = be.bilan;
    const reasons = ana.beByReason(scoped);
    const byR = ana.beByR(scoped);

    let beBody = '<div class="grid g3" style="margin-top:0;padding-top:10px"><div class="kpi"><div class="k">TP serait passé</div><div class="v loss">' + fmtR(be.missed, false) + '</div><div class="s">' + be.tp + ' trade' + (be.tp > 1 ? 's' : '') + ' touché' + (be.tp > 1 ? 's' : '') + ' BE · R raté</div></div>' +
      '<div class="kpi"><div class="k">SL aurait été touché</div><div class="v gain">' + fmtR(be.saved) + '</div><div class="s">' + be.sl + ' trade' + (be.sl > 1 ? 's' : '') + ' touché' + (be.sl > 1 ? 's' : '') + ' BE · R sauvé</div></div>' +
      '<div class="kpi"><div class="k">Bilan net (sur BE touchés)</div><div class="v ' + cls(net) + '">' + fmtR(net) + '</div><div class="s">sauvé − raté</div></div></div>' +
      '<div class="bilan">' + (be.tp + be.sl === 0 ? 'Pas encore assez de BE analysés pour établir un bilan.' : net > EPS ? 'Tes mises à BE t\'ont fait gagner <b class="gain">' + fmtR(net) + '</b> au total.' : net < -EPS ? 'Tes mises à BE t\'ont coûté <b class="loss">' + fmtR(-net, false) + '</b> au total.' : 'Tes mises à BE s\'équilibrent.') +
      '<br><span class="hint">Exclus du calcul (sur BE touchés) : ' + be.verif + ' à vérifier, ' + be.indet + ' indéterminé' + (be.indet > 1 ? 's' : '') + (be.incomplete ? ', ' + be.incomplete + ' sans TP' : '') + '.</span>' +
      (be.verif ? ' <button class="btn ghost sm" data-a="check-be">Voir les BE à vérifier</button>' : '') + '</div>';

    if (reasons.length) {
      beBody += '<h3 class="h3" style="margin-top:20px">Par raison de la mise à BE</h3>' +
        '<div class="tbl-wrap"><table><thead><tr><th>Raison</th><th>Mis à BE</th><th>TP atteint</th><th>Touchés BE</th><th>SL sauvé</th><th>TP manqué</th><th>% utile</th><th>Bilan net</th><th>MFE moy.</th><th>BE posé à</th></tr></thead><tbody>' +
        reasons.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + esc(r.label) + '</td><td>' + r.n + '</td><td>' + r.hitTp + '</td><td>' + r.closedBe + '</td><td>' + r.sl + '</td><td>' + r.tp + '</td><td>' + fmtPct(r.pctUseful) + '</td><td class="' + cls(r.bilan) + '">' + (r.sl + r.tp ? fmtR(r.bilan) : '—') + '</td><td>' + (r.avgMfe !== null ? fmt(r.avgMfe) + ' R' : '—') + '</td><td>' + (r.avgBeR !== null ? '+' + fmt(r.avgBeR) + ' R' : '—') + '</td></tr>').join('') +
        '</tbody></table></div>';
    }
    if (byR.length) {
      beBody += '<h3 class="h3" style="margin-top:20px">Par niveau de R lors de la mise à BE</h3>' +
        '<div class="tbl-wrap"><table><thead><tr><th>R au BE</th><th>Mis à BE</th><th>TP atteint</th><th>Touchés BE</th><th>SL sauvé</th><th>TP manqué</th><th>% utile</th><th>Bilan net</th></tr></thead><tbody>' +
        byR.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + esc(r.label) + '</td><td>' + r.n + '</td><td>' + r.hitTp + '</td><td>' + r.closedBe + '</td><td>' + r.sl + '</td><td>' + r.tp + '</td><td>' + fmtPct(r.pctUseful) + '</td><td class="' + cls(r.bilan) + '">' + (r.sl + r.tp ? fmtR(r.bilan) : '—') + '</td></tr>').join('') +
        '</tbody></table></div>';
    }
    const beSub = 'SL déplacé à BE : ' + be.n + ' trade' + (be.n > 1 ? 's' : '') + ' → ' + be.closedBe + ' touché' + (be.closedBe > 1 ? 's' : '') + ' BE (' + be.pureBe + ' à 0 R, ' + be.partBe + ' partiel) · ' + be.hitTp + ' TP atteint' + (be.hitTp > 1 ? 's' : '') + ' · ' + (be.closedOther + be.closedSl) + ' autre' + (be.closedOther + be.closedSl > 1 ? 's' : '');
    const h = anaFold('s:ana-be', 'Bilan de mes BE', beSub, beBody, true);

    /* Potentiel MFE + Retournements + Simulateur objectif de clôtures partielles */
    const p = calc.potential(scoped);
    const closedN = scoped.filter((t) => analyze(t).closed).length;
    const beMissing = scoped.filter((t) => { const a = analyze(t); return a.closed && t.be && a.mfe === null; }).length;
    const potSub = 'Mesure objective et simulations hypothétiques uniquement (jamais ajoutées au R réel).';

    if (!p.n) {
      return h + anaFold('s:ana-pot', 'Potentiel maximum & analyse des clôtures partielles', potSub,
        '<div class="empty muted" style="padding:14px">Renseigne le « R maximum atteint (MFE) » dans tes trades pour alimenter l\'analyse des retournements et des clôtures partielles.</div>' +
        (beMissing ? '<button class="btn ghost sm" data-a="check-mfe">Voir les ' + beMissing + ' BE à compléter</button>' : ''), false);
    }

    const pk = (k, v, s) => '<div class="kpi" style="border-style:dashed"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div></div>';
    let potBody = '<div class="grid g3" style="margin-top:0;padding-top:10px">' +
      pk('Trades avec MFE', p.n + ' / ' + closedN, 'MFE moyen : ' + fmt(p.avgMfe) + ' R') +
      pk('Potentiel au pic', fmtR(p.missed, false), 'somme de (MFE − gain encaissé)') +
      pk('Dont trades avec BE', fmtR(p.missedBE, false), p.nBE + ' trade' + (p.nBE > 1 ? 's' : '') + ' BE') + '</div>';
    if (beMissing) potBody += '<p class="hint" style="margin-top:10px">' + beMissing + ' trade' + (beMissing > 1 ? 's' : '') + ' BE sans MFE renseigné. <button class="btn ghost sm" data-a="check-mfe">Les voir</button></p>';

    const dist = ana.mfeDistribution(scoped);
    potBody += '<h3 class="h3" style="margin-top:20px">À quel niveau de R tes trades se retournent-ils ?</h3>' +
      '<div class="sub">Répartition des pics (MFE) selon l\'issue finale : permet de repérer où les trades BE et perdants bloquent.</div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Pic atteint (MFE)</th><th>Total</th><th>%</th><th>Finis en BE</th><th>Perdants</th><th>Gagnants</th></tr></thead><tbody>' +
      dist.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + r.label + '</td><td>' + r.n + '</td><td>' + fmtPct(r.pct) + '</td><td>' + r.be + '</td><td>' + r.loss + '</td><td>' + r.win + '</td></tr>').join('') +
      '</tbody></table></div>';

    const ff = ui.simOpt.focusFrac;
    const focus = ana.beReversalFocus(scoped, ff);
    const fracOpt = (v) => '<option value="' + v + '"' + (Math.abs(ff - v) < 1e-9 ? ' selected' : '') + '>' + Math.round(v * 100) + ' %</option>';
    potBody += '<h3 class="h3" style="margin-top:22px">Focus BE vs ensemble des trades comparables</h3>' +
      '<div class="sub">Ne jamais juger sur les BE seuls : un partiel sécurise sur les retournements, mais coûte du R sur les trades qui auraient continué au TP.</div>' +
      '<div class="field" style="max-width:220px"><label class="f">Part testée</label><select data-simopt="focusFrac">' + ana.PARTS.map(fracOpt).join('') + '</select></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Seuil atteint</th><th>BE revenus à 0</th><th>Capté sur BE seuls</th><th>Tous trades ≥ seuil</th><th>Ont continué</th><th>Ont reflué</th><th>Bilan net global</th></tr></thead><tbody>' +
      focus.map((r) => '<tr class="' + (r.allHit < 5 ? 'low' : '') + '"><td>≥ +' + fmt(r.k, 1).replace(',0', '') + ' R</td><td>' + r.beHit + '</td><td class="gain">' + fmtR(r.beCaptured) + '</td><td>' + r.allHit + '</td><td>' + r.continued + '</td><td>' + r.reversed + '</td><td class="' + cls(r.netAll) + '"><b>' + fmtR(r.netAll) + '</b></td></tr>').join('') +
      '</tbody></table></div>';

    const assets = Array.from(new Set(scoped.map((t) => t.s).filter(Boolean)));
    const mat = ana.partialMatrix(scoped, ui.simOpt);
    const aOpt = '<option value="">Tous les actifs</option>' + assets.map((a) => '<option value="' + esc(a) + '"' + (ui.simOpt.asset === a ? ' selected' : '') + '>' + esc(a) + '</option>').join('');
    const rrOpt = [[0, 'Tous R:R visés'], [2, 'TP visé ≥ 2 R'], [3, 'TP visé ≥ 3 R'], [4, 'TP visé ≥ 4 R']].map(([v, l]) => '<option value="' + v + '"' + (ui.simOpt.minRR === v ? ' selected' : '') + '>' + l + '</option>').join('');
    const confBadge = mat.confidence === 'fiable' ? 'Échantillon fiable (≥ 30)' : mat.confidence === 'indicatif' ? 'Échantillon indicatif (15–29)' : 'Échantillon insuffisant (< 15)';

    potBody += '<h3 class="h3" style="margin-top:22px">Matrice des stratégies de clôture partielle</h3>' +
      '<div class="sub">Comparaison objective de tous les scénarios face à ta gestion réelle (' + (mat.n ? 'réel : ' + fmtR(mat.real.total) + ' sur ' + mat.n + ' trades, DD −' + fmt(mat.real.dd) + ' R' : 'aucun trade éligible') + ').</div>' +
      '<div class="row r2" style="margin-bottom:12px"><div class="field" style="margin:0"><label class="f">Actif</label><select data-simopt="asset">' + aOpt + '</select></div>' +
      '<div class="field" style="margin:0"><label class="f">Objectif de TP</label><select data-simopt="minRR">' + rrOpt + '</select></div></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Scénario</th><th>R total</th><th>Écart / réel</th><th>Sauvé (retourn.)</th><th>Cédé (gagnants)</th><th>PF</th><th>Drawdown</th></tr></thead><tbody>' +
      (mat.n ? mat.cells.map((cell) => {
        const tag = cell === mat.best ? ' <span class="tag">meilleur</span>' : '';
        const warn = cell.concentrated ? ' <span class="tag" title="Plus de 50 % de l\'écart vient de 1 ou 2 trades">1-2 trades</span>' : '';
        return '<tr class="' + (mat.n < 15 ? 'low' : '') + '"><td>' + Math.round(cell.f * 100) + ' % à +' + fmt(cell.k, 1).replace(',0', '') + ' R' + tag + warn + '</td><td class="' + cls(cell.s.total) + '">' + fmtR(cell.s.total) + '</td><td class="' + cls(cell.diff) + '"><b>' + fmtR(cell.diff) + '</b></td><td class="gain">' + fmtR(cell.gainRev) + '</td><td class="loss">' + fmtR(-cell.costWin) + '</td><td>' + fmtPf(cell.s.pf) + '</td><td>' + (cell.s.dd > EPS ? '−' + fmt(cell.s.dd) + ' R' : '0,00 R') + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="muted" style="text-align:center">Aucun trade sans partiel réel ne correspond à ces filtres.</td></tr>') +
      '</tbody></table></div>' +
      '<div class="bilan hint"><b>' + confBadge + '</b> · ' + mat.n + ' trade' + (mat.n > 1 ? 's' : '') + ' simulé' + (mat.n > 1 ? 's' : '') + (mat.excluded ? ' (' + mat.excluded + ' exclu' + (mat.excluded > 1 ? 's' : '') + ' : ils ont déjà un vrai partiel)' : '') +
      '. Les trades dont le reste est supposé finir comme le trade réel ne reflètent pas un éventuel changement psychologique.</div>';

    return h + anaFold('s:ana-pot', 'Potentiel maximum & analyse des clôtures partielles', potSub, potBody, false);
  }

  function anaBehavioral(scoped) {
    const beh = ana.behavioral(scoped);
    const pr = ana.propRisk(scoped);
    return anaFold('s:ana-beh', 'Comportement, sur-trading & réactions aux séries', 'Calculé automatiquement à partir des dates, heures et résultats.',
      '<div style="margin-top:0;padding-top:10px"><h3 class="h3">Par rang du trade dans la journée</h3>' + tbl('rk', beh.dailyRank, 'Rang du jour', false) +
      '<h3 class="h3" style="margin-top:18px">Après une perte ou un gros gain</h3>' + tbl('seq', beh.sequence, 'Situation', false) + '</div>', true) +
      anaFold('s:ana-risk', 'Séries & calibrage du risque Prop Firm', 'Pire série : ' + pr.maxLoss + ' pertes de suite · Drawdown max : ' + (pr.dd > EPS ? '−' + fmt(pr.dd) + ' R' : '0,00 R'),
        '<div class="grid g3" style="margin-top:0;padding-top:10px"><div class="kpi"><div class="k">Pire série de pertes</div><div class="v loss">' + pr.maxLoss + ' de suite</div><div class="s">Meilleure série : ' + pr.maxWin + ' gains</div></div>' +
        '<div class="kpi"><div class="k">Drawdown max observé</div><div class="v loss">' + (pr.dd > EPS ? '−' + fmt(pr.dd) + ' R' : '0,00 R') + '</div><div class="s">sur ' + pr.n + ' trades</div></div>' +
        '<div class="kpi"><div class="k">R:R visé moyen</div><div class="v">' + (pr.avgRR !== null ? fmt(pr.avgRR) + ' R' : '—') + '</div><div class="s">' + (pr.rrN ? pr.negRR + ' / ' + pr.rrN + ' avec TP < 1 R (' + fmtPct(pr.negRRPct) + ')' : 'TP non renseignés') + '</div></div></div>' +
        '<h3 class="h3" style="margin-top:18px">Impact selon ton risque par trade</h3>' +
        '<div class="tbl-wrap"><table><thead><tr><th>Risque / trade</th><th>Pire série (' + pr.maxLoss + ' P)</th><th>Drawdown max</th><th>Pertes avant −4 %</th><th>Pertes avant −8 %</th><th>Pertes avant −10 %</th></tr></thead><tbody>' +
        pr.risks.map((r) => '<tr><td>' + fmt(r.pct, 2) + ' %</td><td class="loss">−' + fmt(r.worstStreakPct, 2) + ' %</td><td class="loss">−' + fmt(r.ddPct, 2) + ' %</td><td>' + r.to4 + '</td><td>' + r.to8 + '</td><td>' + r.to10 + '</td></tr>').join('') +
        '</tbody></table></div>', false);
  }

  function vAna() {
    const all = store.trades.filter((t) => analyze(t).valid);
    if (!all.length) return emptyState();
    const scoped = ana.filterPeriod(all, ui.period);
    const tabs = '<div class="chips" style="margin-top:12px">' +
      ANA_TABS.map(([id, l]) => '<button class="chip' + (ui.anaTab === id ? ' on' : '') + '" data-a="anatab" data-t="' + id + '">' + l + '</button>').join('') + '</div>';
    let body = '';
    if (!scoped.length) {
      body = '<div class="card empty">Aucun trade valide sur cette période.</div>';
    } else if (ui.anaTab === 'all') {
      body = anaSynth(scoped) + anaLit(scoped) + anaBeAndPartials(scoped) + anaBehavioral(scoped);
    } else {
      body = { syn: anaSynth, lit: anaLit, be: anaBeAndPartials, beh: anaBehavioral }[ui.anaTab](scoped);
    }
    return '<div class="card" style="padding:16px 18px">' + periodBar(all.length, scoped.length) + tabs + '</div>' +
      '<p class="hint" style="margin:0 4px 14px">Seuls les trades clôturés sont analysés. Les lignes de moins de 5 trades sont grisées : échantillon trop faible pour conclure.</p>' + body;
  }

  /* ---------- Configuration ---------- */
  function syncInfoHtml() {
    const s = sync.state;
    const names = { off: 'Non connecté', idle: 'Synchronisé', sync: 'Synchronisation…', error: 'Erreur', offline: 'Hors ligne' };
    let h = '<b>' + names[s.status] + '</b>';
    if (s.msg && s.status === 'error') h += ' — ' + esc(s.msg);
    if (sync.last && sync.enabled()) h += '<div class="hint">Dernière synchronisation : ' + new Date(sync.last).toLocaleString('fr-FR') + '</div>';
    return h;
  }

  function vCfg() {
    const chip = (kind, v, label) => '<span class="chip">' + esc(label || v) + '<span class="x" data-a="rm-' + kind + '" data-v="' + esc(v) + '" data-confirm="1" data-cl="Supprimer ?" role="button" aria-label="Supprimer">✕</span></span>';
    const msg = ui.cfgMsg ? '<div class="' + (ui.cfgMsg.ok ? 'ok' : 'err') + '">' + esc(ui.cfgMsg.t) + '</div>' : '';
    ui.cfgMsg = null;
    let cloud;
    if (!sync.configured()) {
      cloud = '<p class="hint">Pour retrouver tes trades et tes captures sur ton ordinateur ET ton téléphone, connecte l\'application à ton projet Supabase gratuit (voir LISEZMOI.md). Sans cela, les données restent sur cet appareil.</p>' +
        '<form data-form="conn"><div class="field"><label class="f">Adresse du projet (Project URL)</label><input type="url" name="url" placeholder="https://xxxx.supabase.co"></div>' +
        '<div class="field"><label class="f">Clé « anon public »</label><input type="text" name="key" placeholder="eyJ…" autocomplete="off"></div><button class="btn">Enregistrer</button></form>';
    } else if (!sync.enabled()) {
      cloud = '<form data-form="login"><div class="row r2"><div class="field"><label class="f">E-mail</label><input type="email" name="email" autocomplete="username" required></div>' +
        '<div class="field"><label class="f">Mot de passe</label><input type="password" name="pw" autocomplete="current-password" required minlength="6"></div></div>' +
        '<div class="btns"><button class="btn" name="mode" value="in">Se connecter</button><button class="btn ghost" name="mode" value="up">Créer mon compte</button></div></form>' +
        '<div class="btns" style="margin-top:12px"><button class="btn ghost sm" data-a="forget-conn">Changer de projet</button></div>';
    } else {
      cloud = '<p>Connecté en tant que <b>' + esc(sync.email) + '</b></p><div id="syncInfo" class="bilan">' + syncInfoHtml() + '</div>' +
        '<div class="btns" style="margin-top:12px"><button class="btn" data-a="sync-now">Synchroniser maintenant</button><button class="btn ghost" data-a="logout">Se déconnecter</button></div>';
    }
    const cfgFold = (k, title, sub, body, defMobile) => fold.wrap('s:cfg-' + k, '<div class="fold-title">' + title + '</div>' + (sub ? '<div class="fold-sub">' + sub + '</div>' : ''), '', '<div style="margin-top:0;padding-top:10px">' + body + '</div>', 'card', true, !!defMobile);
    return msg +
      '<div class="card"><h3>Synchronisation (ordinateur ↔ téléphone)</h3>' + (ui.authMsg ? '<div class="' + (ui.authMsg.ok ? 'ok' : 'err') + '">' + esc(ui.authMsg.t) + '</div>' : '') + cloud + '</div>' +
      '<div class="card"><h3>Style de l\'application & démo</h3>' +
      '<div class="sub">Choisis ton ambiance visuelle à tout moment (propre à cet appareil). Ton style Taupe & Crème d\'origine reste intact.</div>' +
      '<div class="theme-grid">' + THEMES.map((t) => {
        const cur = themeObj(store.settings.theme).id === t.id;
        return '<button type="button" class="theme-opt' + (cur ? ' on' : '') + '" data-a="set-theme" data-theme="' + t.id + '">' +
          '<div class="sw">' + t.sw.map((c) => '<span style="background:' + c + '"></span>').join('') + '</div>' +
          '<div class="tn">' + esc(t.name) + (cur ? ' ✓' : '') + '</div>' +
          '<div class="td">' + esc(t.desc) + '</div></button>';
      }).join('') + '</div>' +
      '<div class="btns">' +
      (JT.demo.has() ? '<button class="btn ghost sm" data-a="demo-rm">Retirer les trades de démonstration</button>' : '<button class="btn ghost sm" data-a="demo-add">Charger des trades de démonstration</button>') + '</div></div>' +
      '<div class="grid g2">' +
      cfgFold('assets', 'Actifs', store.assets.length + ' actif' + (store.assets.length > 1 ? 's' : ''),
        '<div class="chips" style="margin-bottom:14px">' + (store.assets.map((a) => chip('asset', a)).join('') || '<span class="hint">Aucun actif</span>') + '</div>' +
        '<form data-form="asset" class="btns" style="flex-wrap:nowrap"><input type="text" name="v" placeholder="Nouvel actif (ex. US30)" autocapitalize="characters"><button class="btn sm">Ajouter</button></form>', false) +
      cfgFold('confs', 'Confluences', store.confs.length + ' confluence' + (store.confs.length > 1 ? 's' : ''),
        '<div class="chips" style="margin-bottom:14px">' + (store.confs.map((a) => chip('conf', a)).join('') || '<span class="hint">Aucune confluence</span>') + '</div>' +
        '<form data-form="conf" class="btns" style="flex-wrap:nowrap"><input type="text" name="v" placeholder="Nouvelle confluence"><button class="btn sm">Ajouter</button></form>', false) + '</div>' +
      cfgFold('motifs', 'Raisons de mise à BE', store.motifs.length + ' raisons proposées dans le formulaire',
        '<div class="chips" style="margin-bottom:14px">' + (store.motifs.map((a) => chip('motif', a)).join('') || '<span class="hint">Aucune raison</span>') + '</div>' +
        '<form data-form="motif" class="btns" style="flex-wrap:nowrap"><input type="text" name="v" placeholder="Nouvelle raison"><button class="btn sm">Ajouter</button></form>', false) +
      cfgFold('sessions', 'Sessions & Killzones', store.sessions.length + ' plages horaires · décalage ' + (store.tzShift > 0 ? '+' : '') + store.tzShift + ' h',
        '<div class="chips" style="margin-bottom:14px">' + store.sessions.map((s) => chip('session', s.name, s.name + ' (' + s.start + '–' + s.end + ')')).join('') + '</div>' +
        '<form data-form="session" class="row r3" style="align-items:end"><div class="field" style="margin:0"><label class="f">Nom</label><input type="text" name="name" placeholder="Killzone NY" required></div>' +
        '<div class="field" style="margin:0"><label class="f">Début</label><input type="time" name="start" value="14:00" required></div>' +
        '<div class="field" style="margin:0"><label class="f">Fin</label><input type="time" name="end" value="16:00" required></div><div class="btns" style="margin-top:8px"><button class="btn sm">Ajouter la session</button><button type="button" class="btn ghost sm" data-a="reset-sessions">Par défaut</button></div></form>' +
        '<form data-form="tz" class="btns" style="margin-top:14px;align-items:end"><div style="max-width:220px"><label class="f">Décalage horaire (heures)</label><input type="text" inputmode="decimal" name="tz" value="' + esc(String(store.tzShift)) + '"></div><button class="btn ghost sm">Appliquer</button><span class="hint">Laisse 0 si tes heures sont en heure locale.</span></form>', false) +
      cfgFold('backup', 'Sauvegarde et restauration', 'Exporter ou restaurer au format JSON',
        '<p class="hint" style="margin-top:0">Copie ou télécharge le texte JSON pour garder une sauvegarde. Les captures ne sont pas incluses dans ce texte (elles sont sauvegardées par la synchronisation cloud).</p>' +
        '<textarea class="code" id="backup" readonly></textarea><div class="btns" style="margin:10px 0 18px"><button class="btn ghost sm" data-a="copy-json">Copier</button><button class="btn ghost sm" data-a="dl-json">Télécharger le fichier</button></div>' +
        '<label class="f">Restaurer : colle le texte JSON ou choisis un fichier</label><textarea class="code" id="restore" placeholder="{ … }"></textarea>' +
        '<div class="btns" style="margin-top:10px"><label class="btn ghost sm" style="display:inline-flex;align-items:center;cursor:pointer">Choisir un fichier<input type="file" id="restoreFile" accept=".json,application/json,text/plain" style="display:none"></label>' +
        '<button class="btn danger sm" data-a="restore" data-confirm="1">Restaurer (remplace tout)</button></div>', false) +
      cfgFold('install', 'Installer l\'application & mise à jour', 'Version ' + APP_VERSION,
        '<p style="margin-top:0"><b>iPhone / iPad (Safari)</b> : bouton Partager → « Sur l\'écran d\'accueil ».</p><p><b>Android (Chrome)</b> : menu ⋮ → « Installer l\'application ».</p><p><b>Ordinateur (Chrome / Edge)</b> : icône « Installer » dans la barre d\'adresse.</p>' +
        '<p class="hint">Version de l\'application : <b>' + APP_VERSION + '</b></p><div class="btns"><button class="btn ghost sm" data-a="force-update">Forcer la mise à jour</button></div><p class="hint">Vide le cache de l\'application et recharge la dernière version. Tes trades ne sont pas touchés.</p>', false) +
      cfgFold('danger', 'Zone dangereuse', 'Effacer tous les trades',
        '<p class="hint" style="margin-top:0">Efface tous les trades (et les captures). Si la synchronisation est active, ils seront aussi effacés du cloud et des autres appareils. Les actifs et confluences sont conservés.</p><button class="btn danger" data-a="wipe" data-confirm="1">Tout effacer</button>', false);
  }

  /* ---------- Rendu général ---------- */
  function applyTheme() {
    const t = themeObj(store.settings.theme);
    document.documentElement.dataset.theme = t.id;
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = t.meta;
    const tb = $('#themeBtn');
    if (tb) { tb.textContent = 'Style : ' + t.short; tb.title = 'Changer de style (' + t.name + ')'; }
  }
  function updatePill() {
    const s = sync.state;
    const b = $('#syncBtn');
    if (!b) return;
    b.className = 'pill-btn sync-' + (sync.configured() ? s.status : 'off');
    $('#syncTxt').textContent = !sync.configured() ? 'Local' : !sync.enabled() ? 'Non connecté' : { idle: 'Synchronisé', sync: 'Synchro…', error: 'Erreur', offline: 'Hors ligne', off: 'Non connecté' }[s.status];
    b.title = s.msg || 'Synchronisation';
  }

  function render() {
    const v = VIEWS.find((x) => x.id === ui.view) || VIEWS[0];
    $('#pageTitle').textContent = v.id === 'add' && ui.draft && ui.draft.id ? 'Modifier' : v.label;
    $('#pageScript').textContent = v.script;
    document.title = v.label + ' · Journal de trading';
    $('#nav').innerHTML = VIEWS.map((x) => '<button class="' + (x.id === ui.view ? 'on' : '') + '" data-go="' + x.id + '">' + x.label + '</button>').join('');
    $('#tabbar').innerHTML = VIEWS.map((x) => '<button class="' + (x.id === ui.view ? 'on ' : '') + (x.plus ? 'plus' : '') + '" data-go="' + x.id + '">' + x.icon + '<span>' + x.tab + '</span></button>').join('');
    let html = { dash: vDash, hist: vHist, add: vAdd, ana: vAna, acc: () => JT.accUI.render(), cfg: vCfg }[v.id]();
    if (ui.flash) { html = '<div class="ok">' + esc(ui.flash) + '</div>' + html; ui.flash = null; }
    $('#view').innerHTML = html;
    if (v.id === 'cfg') $('#backup').value = store.exportJSON();
    hydrate($('#view'));
    updatePill();
  }

  function hydrate(root) {
    root.querySelectorAll('img[data-img]').forEach((im) => {
      store.img.url(im.dataset.img).then((u) => { if (u) im.src = u; else im.parentElement.style.opacity = '.35'; });
    });
  }

  function go(id) {
    if (location.hash !== '#' + id) location.hash = id;
    else { ui.view = id; render(); }
    window.scrollTo(0, 0);
  }
  function route() {
    const id = location.hash.replace('#', '');
    ui.view = VIEWS.some((v) => v.id === id) ? id : 'dash';
    render();
  }

  /* ---------- Événements ---------- */
  function openImage(id) {
    store.img.url(id).then((u) => { if (!u) return; $('#lb img').src = u; $('#lb').classList.remove('hidden'); });
  }
  function closeLb() { $('#lb').classList.add('hidden'); $('#lb img').removeAttribute('src'); }
  $('#lb').addEventListener('click', closeLb);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });

  const armTimers = new WeakMap();
  function arm(el) {
    if (el.dataset.armed) return true;
    el.dataset.armed = '1'; el.dataset.orig = el.innerHTML;
    el.innerHTML = el.dataset.cl || 'Confirmer ?';
    el.classList.add('armed');
    armTimers.set(el, setTimeout(() => { if (!el.isConnected) return; el.innerHTML = el.dataset.orig; el.classList.remove('armed'); delete el.dataset.armed; }, 3000));
    return false;
  }

  function handleAction(el) {
    const a = el.dataset.a, id = el.dataset.id;
    switch (a) {
      case 'cal-prev': ui.cal.m--; if (ui.cal.m < 0) { ui.cal.m = 11; ui.cal.y--; } return render();
      case 'cal-next': ui.cal.m++; if (ui.cal.m > 11) { ui.cal.m = 0; ui.cal.y++; } return render();
      case 'period': ui.period.preset = el.dataset.p; return render();
      case 'anatab': ui.anaTab = el.dataset.t; return render();
      case 'filt-conf': { const c = el.dataset.c, i = ui.filt.c.indexOf(c); if (i >= 0) ui.filt.c.splice(i, 1); else ui.filt.c.push(c); return render(); }
      case 'fold-trades': {
        const keys = Array.from(document.querySelectorAll('.fold-card[data-tid]')).map((x) => 't:' + x.dataset.tid);
        fold.setAll('.fold-card[data-tid]', keys, el.dataset.v === '1');
        return;
      }
      case 'filt-reset': ui.filt = { s: '', res: '', c: [] }; return render();
      case 'check-be': ui.filt = { s: '', res: 'be', c: [] }; return go('hist');
      case 'check-mfe': ui.filt = { s: '', res: 'mfe', c: [] }; return go('hist');
      case 'rm-motif': store.setConfig(store.assets.slice(), store.confs.slice(), store.motifs.filter((x) => x !== el.dataset.v)); return render();
      case 'rm-session': store.setConfig(store.assets.slice(), store.confs.slice(), null, store.sessions.filter((x) => x.name !== el.dataset.v)); return render();
      case 'reset-sessions': store.setConfig(store.assets.slice(), store.confs.slice(), null, store.DEF_SESSIONS, 0); ui.cfgMsg = { ok: true, t: 'Sessions réinitialisées.' }; return render();
      case 'open-img': return openImage(id);
      case 'edit': ui.draft = newDraft(store.getTrade(id)); ui.newImgs = []; ui.errors = []; return go('add');
      case 'del': store.deleteTrade(id); return render();
      case 'add-pt': ui.draft.pt.push({ p: '', x: '' }); return render();
      case 'rm-pt': ui.draft.pt.splice(+el.dataset.i, 1); return render();
      case 'toggle-conf': { const c = el.dataset.c, i = ui.draft.c.indexOf(c); if (i >= 0) ui.draft.c.splice(i, 1); else ui.draft.c.push(c); el.classList.toggle('on'); return; }
      case 'rm-img': {
        ui.draft.im = ui.draft.im.filter((x) => x !== id);
        if (ui.newImgs.includes(id)) { ui.newImgs = ui.newImgs.filter((x) => x !== id); store.img.remove(id); }
        return render();
      }
      case 'save': return saveDraft();
      case 'cancel': return cancelDraft();
      case 'sort': { const s = ui.sort[el.dataset.t], k = el.dataset.k; if (s.k === k) s.d *= -1; else { s.k = k; s.d = k === 'label' ? 1 : -1; } return render(); }
      case 'rm-asset': store.setConfig(store.assets.filter((x) => x !== el.dataset.v), store.confs.slice()); return render();
      case 'rm-conf': store.setConfig(store.assets.slice(), store.confs.filter((x) => x !== el.dataset.v)); return render();
      case 'copy-json': {
        const ta = $('#backup'); ta.select();
        (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).catch(() => document.execCommand('copy')).then(() => { el.textContent = 'Copié ✓'; setTimeout(() => (el.textContent = 'Copier'), 1500); });
        return;
      }
      case 'dl-json': {
        const b = new Blob([store.exportJSON()], { type: 'application/json' });
        const u = URL.createObjectURL(b), l = document.createElement('a');
        l.href = u; l.download = 'journal-trading-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
        return;
      }
      case 'restore': {
        try {
          const j = JSON.parse($('#restore').value.trim());
          if (!j || !Array.isArray(j.trades) && !Array.isArray(j)) throw new Error();
          store.replaceAll(Array.isArray(j) ? { trades: j } : j);
          ui.cfgMsg = { ok: true, t: 'Restauration effectuée.' };
        } catch (e) { ui.cfgMsg = { ok: false, t: 'Texte JSON invalide : rien n\'a été modifié.' }; }
        return render();
      }
      case 'wipe': store.wipe(); ui.cfgMsg = { ok: true, t: 'Tous les trades ont été effacés.' }; return render();
      case 'demo-add': JT.demo.add(); return go('dash');
      case 'demo-rm': JT.demo.remove(); return render();
      case 'theme': {
        const cur = themeObj(store.settings.theme).id;
        const idx = THEMES.findIndex((t) => t.id === cur);
        store.settings.theme = THEMES[(idx + 1) % THEMES.length].id;
        store.saveSettings(); applyTheme(); return render();
      }
      case 'set-theme': {
        store.settings.theme = themeObj(el.dataset.theme).id;
        store.saveSettings(); applyTheme(); return render();
      }
      case 'logout': sync.signOut(); ui.authMsg = null; return render();
      case 'force-update': {
        el.textContent = 'Mise à jour…';
        (async () => {
          try {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
            const ks = await caches.keys();
            await Promise.all(ks.filter((k) => k !== 'jt-fonts').map((k) => caches.delete(k)));
            await Promise.all(['./', 'index.html', 'styles.css?v=' + APP_VERSION, 'config.js', 'js/calc.js?v=' + APP_VERSION, 'js/analytics.js?v=' + APP_VERSION, 'js/firms.js?v=' + APP_VERSION, 'js/accounts.js?v=' + APP_VERSION, 'js/store.js?v=' + APP_VERSION, 'js/sync.js?v=' + APP_VERSION, 'js/demo.js?v=' + APP_VERSION, 'js/accounts_ui.js?v=' + APP_VERSION, 'js/app.js?v=' + APP_VERSION, 'manifest.webmanifest'].map((u) => fetch(u, { cache: 'reload' }).catch(() => null)));
          } catch (e) {}
          location.reload();
        })();
        return;
      }
      case 'sync-now': sync.run(); return;
      case 'forget-conn': sync.setConnection('', ''); return render();
    }
  }

  document.addEventListener('click', (e) => {
    const fHead = e.target.closest('[data-fold]');
    if (fHead) {
      fold.toggle(fHead, fHead.dataset.fold, fHead.dataset.dd === '1', fHead.dataset.dm === '1');
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); if (g.dataset.go === 'acc' && ui.view === 'acc' && JT.accUI) JT.accUI.openList(); return go(g.dataset.go); }
    const accEl = e.target.closest('[data-acc]');
    if (accEl) {
      if (accEl.dataset.confirm && !arm(accEl)) return;
      return JT.accUI.onAction(accEl, render);
    }
    const el = e.target.closest('[data-a]');
    if (!el) return;
    if (el.dataset.a === 'open-img' && e.target.closest('[data-a=rm-img]')) return handleAction(e.target.closest('[data-a=rm-img]'));
    if (el.dataset.confirm && !arm(el)) return;
    handleAction(el);
  });

  $('#syncBtn').addEventListener('click', () => go('cfg'));
  $('#themeBtn').addEventListener('click', () => { handleAction({ dataset: { a: 'theme' } }); });

  const view = $('#view');
  function onField(e) {
    const t = e.target;
    if (t.dataset.accd || t.dataset.accu) { JT.accUI.onInput(t, $('#accPreview')); return; }
    if (!ui.draft) return;
    let refreshBe = false;
    if (t.dataset.f) {
      const f = t.dataset.f;
      ui.draft[f] = t.type === 'checkbox' ? t.checked : t.value;
      if (f === 'be') return render();
      if (f === 'en' || f === 'st' || f === 'tp' || f === 'ex' || f === 'beHit') refreshBe = true;
    } else if (t.dataset.pt !== undefined) {
      ui.draft.pt[+t.dataset.pt][t.dataset.k] = t.value;
      refreshBe = true;
    } else return;
    const p = $('#preview'); if (p) p.innerHTML = previewHtml();
    if (refreshBe) { const bp = $('#bePost'); if (bp) bp.innerHTML = bePostHtml(); }
  }
  view.addEventListener('input', onField);
  view.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.accd || t.dataset.accu || t.dataset.accstatus) { JT.accUI.onChange(t, render); return; }
    if (t.dataset.filter) { ui.filt[t.dataset.filter] = t.value; return render(); }
    if (t.dataset.pdate) { ui.period[t.dataset.pdate] = t.value; return render(); }
    if (t.dataset.simopt) { const k = t.dataset.simopt; ui.simOpt[k] = k === 'asset' ? t.value : +t.value; return render(); }
    if (t.dataset.f === 'be' || t.dataset.f === 'beHit' || t.dataset.f === 'bo' || t.dataset.f === 's' || t.dataset.f === 'pl' || t.dataset.f === 'mo') onField(e);
    if (t.id === 'fileIn') {
      const files = Array.from(t.files);
      $('#imgBusy').textContent = ' Traitement…';
      for (const f of files) {
        try { const id = await store.img.add(f); ui.draft.im.push(id); ui.newImgs.push(id); } catch (err) { ui.errors = ['Image non ajoutée : ' + err.message]; }
      }
      render();
    }
    if (t.id === 'restoreFile' && t.files[0]) {
      const r = new FileReader();
      r.onload = () => { $('#restore').value = r.result; };
      r.readAsText(t.files[0]);
    }
  });
  view.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, k = f.dataset.form, fd = new FormData(f);
    if (JT.accUI && JT.accUI.onSubmit(f, fd, render)) return;
    if (k === 'motif') {
      const v = String(fd.get('v') || '').trim();
      if (v && !store.motifs.includes(v)) store.setConfig(store.assets.slice(), store.confs.slice(), store.motifs.concat([v]));
      return render();
    }
    if (k === 'session') {
      const name = String(fd.get('name') || '').trim(), start = String(fd.get('start') || ''), end = String(fd.get('end') || '');
      if (name && start && end) {
        const list = store.sessions.filter((x) => x.name !== name).concat([{ name, start, end }]);
        store.setConfig(store.assets.slice(), store.confs.slice(), null, list);
      }
      return render();
    }
    if (k === 'tz') {
      const z = num(fd.get('tz'));
      if (z === null || z < -12 || z > 14) { ui.cfgMsg = { ok: false, t: 'Décalage horaire invalide (entre -12 et +14).' }; }
      else { store.setConfig(store.assets.slice(), store.confs.slice(), null, null, z); ui.cfgMsg = { ok: true, t: 'Décalage horaire enregistré.' }; }
      return render();
    }
    if (k === 'asset' || k === 'conf') {
      let v = String(fd.get('v') || '').trim();
      if (!v) return;
      if (k === 'asset') { v = v.toUpperCase(); if (!store.assets.includes(v)) store.setConfig(store.assets.concat([v]), store.confs.slice()); }
      else if (!store.confs.includes(v)) store.setConfig(store.assets.slice(), store.confs.concat([v]));
      return render();
    }
    if (k === 'conn') {
      const u = String(fd.get('url') || '').trim(), key = String(fd.get('key') || '').trim();
      if (!/^https:\/\/.+/.test(u) || key.length < 20) { ui.authMsg = { ok: false, t: 'Adresse ou clé invalide.' }; return render(); }
      sync.setConnection(u, key); ui.authMsg = null; return render();
    }
    if (k === 'login') {
      const email = String(fd.get('email')).trim(), pw = String(fd.get('pw'));
      const mode = (e.submitter && e.submitter.value) || 'in';
      try {
        if (mode === 'up') {
          const r = await sync.signUp(email, pw);
          ui.authMsg = r === 'ok' ? { ok: true, t: 'Compte créé et connecté.' } : { ok: true, t: 'Compte créé. Clique sur le lien reçu par e-mail, puis reviens te connecter.' };
        } else { await sync.signIn(email, pw); ui.authMsg = { ok: true, t: 'Connecté.' }; }
      } catch (err) { ui.authMsg = { ok: false, t: err.message === 'Failed to fetch' ? 'Impossible de joindre Supabase (réseau ou adresse incorrecte).' : err.message }; }
      return render();
    }
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('jt:syncstate', () => {
    updatePill();
    const si = $('#syncInfo'); if (si) si.innerHTML = syncInfoHtml();
  });
  window.addEventListener('jt:remote', () => { if (ui.view !== 'add' && !(ui.view === 'acc' && JT.accUI && JT.accUI.isEditing())) render(); });

  applyTheme();
  route();
})();
