/* Interface : 5 vues (Tableau de bord, Historique, Ajouter, Analyses, Configuration) */
(function () {
  const JT = window.JT;
  const { calc, store, sync } = JT;
  const { num, fmt, fmtR, fmtPct, fmtPrice, analyze, EPS } = calc;

  const APP_VERSION = '1.1.1';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cls = (n) => (n === null || n === undefined || !isFinite(n) ? '' : n > EPS ? 'gain' : n < -EPS ? 'loss' : '');
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const BO = { v: 'À vérifier', tp: 'TP serait passé', sl: 'SL initial aurait été touché', i: 'Indéterminé' };

  const ico = (p) => '<svg viewBox="0 0 24 24">' + p + '</svg>';
  const VIEWS = [
    { id: 'dash', label: 'Tableau de bord', tab: 'Bord', script: 'Vue d\'ensemble', icon: ico('<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>') },
    { id: 'hist', label: 'Historique', tab: 'Trades', script: 'Tous mes trades', icon: ico('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>') },
    { id: 'add', label: 'Ajouter un trade', tab: 'Ajouter', script: 'Nouveau trade', icon: ico('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'), plus: true },
    { id: 'ana', label: 'Analyses', tab: 'Analyses', script: 'Ce qui fonctionne', icon: ico('<path d="M5 20V11M11 20V4M17 20v-6M2 20h20"/>') },
    { id: 'cfg', label: 'Configuration', tab: 'Réglages', script: 'Mon espace', icon: ico('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>') },
  ];

  const today = new Date();
  const ui = {
    view: 'dash',
    cal: { y: today.getFullYear(), m: today.getMonth() },
    filt: { s: '', res: '', c: [] },
    sort: { conf: { k: 'total', d: -1 }, asset: { k: 'total', d: -1 } },
    draft: null, newImgs: [], errors: [], flash: null, cfgMsg: null, authMsg: null, sim: 0.5,
  };

  /* ---------- Outils ---------- */
  const fmtDate = (d) => {
    if (!d) return '';
    const dt = new Date(d + 'T12:00:00');
    return DAYS[(dt.getDay() + 6) % 7].slice(0, 3) + ' ' + d.split('-').reverse().join('/');
  };
  const resBadge = (a) => {
    if (!a.valid) return '<span class="res open">INVALIDE</span>';
    if (!a.closed) return '<span class="res open">OUVERT' + (Math.abs(a.rNow) > EPS ? ' · ' + fmtR(a.rNow) : '') + '</span>';
    return '<span class="res ' + a.res + '">' + fmtR(a.rReal) + '</span>';
  };

  /* ---------- Tableau de bord ---------- */
  function curveSvg(curve) {
    const W = 600, H = 190, L = 40, R = 10, T = 12, B = 22;
    if (!curve.length) return '<div class="empty muted">Aucun trade clôturé pour le moment.</div>';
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
    return '<div class="card"><div class="cal-head"><button class="btn ghost sm" data-a="cal-prev" aria-label="Mois précédent">‹</button>' +
      '<div class="m">' + MONTHS[m] + ' ' + y + '<div class="hint ' + cls(tot) + '" style="font-family:var(--f-text);letter-spacing:0;text-transform:none">' + (cnt ? fmtR(tot) + ' · ' + cnt + ' trade' + (cnt > 1 ? 's' : '') : 'Aucun trade clôturé') + '</div></div>' +
      '<button class="btn ghost sm" data-a="cal-next" aria-label="Mois suivant">›</button></div><div class="cal">' + cells + '</div></div>';
  }

  function vDash() {
    if (!store.trades.length) return emptyState();
    const s = calc.stats(store.trades);
    const kpi = (k, v, c, sub) => '<div class="kpi"><div class="k">' + k + '</div><div class="v ' + (c || '') + '">' + v + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div>';
    return '<div class="card hero"><div><div class="k muted" style="font-family:var(--f-title);letter-spacing:.12em;text-transform:uppercase;font-size:12px">R cumulé</div>' +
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
      if (f.res === 'be') return t.be && (t.bo || 'v') === 'v';
      if (f.res === 'mfe') return a.closed && t.be && a.mfe === null;
      return true;
    });
  }

  function tradeCard(t) {
    const a = analyze(t);
    const pt = (t.pt || []).map((q) => (num(q.p) || 0) + ' % à ' + fmtPrice(q.x) + (a.valid ? ' (' + fmtR(calc.rOf(t, q.x)) + ')' : '')).join(' · ');
    let be = '';
    if (t.be) {
      const bo = t.bo || 'v';
      let extra = '';
      if (a.be && a.be.counted) extra = bo === 'tp' ? ' · <span class="loss">R raté ' + fmtR(a.be.missed, false) + '</span>' : ' · <span class="gain">R sauvé ' + fmtR(a.be.saved) + '</span>';
      else if (bo === 'tp' && a.closed) extra = ' · <span class="loss">TP manquant : calcul impossible</span>';
      be = '<div class="note"><b>BE</b> — après le BE : ' + BO[bo] + extra + '</div>';
    }
    let pot = '';
    if (a.valid && a.mfe !== null) {
      pot = '<div class="note pot"><b>Potentiel</b> (non réalisé, pas une perte) — pic <b>' + fmtR(a.mfe) + '</b>' +
        (a.closed ? ' · réalisé ' + fmtR(a.rReal) + ' · <b>manqué ' + fmtR(a.missedPeak, false) + '</b>' : '') +
        (a.rp !== null ? ' · encaissable estimé ' + fmtR(a.rp) : '') + '</div>';
    }
    if (t.be && (t.mo || t.pp || t.an)) {
      pot += '<div class="note">' + (t.mo ? '<b>Motif du BE</b> : ' + esc(t.mo) : '') +
        (t.pp === 'oui' ? ' · un partiel aurait été préférable' : t.pp === 'non' ? ' · pas de partiel nécessaire' : '') +
        (t.an ? '<br>' + esc(t.an) : '') + '</div>';
    }
    return '<div class="trade"><div class="trade-h"><div><div class="t1">' + esc(t.s || '?') + ' <span class="tag">' + (a.valid ? (a.dir > 0 ? 'LONG' : 'SHORT') : '?') + '</span>' + (t.demo ? ' <span class="tag">démo</span>' : '') + '</div>' +
      '<div class="t2">' + fmtDate(t.d) + (t.h ? ' · ' + esc(t.h) : '') + '</div></div>' + resBadge(a) + '</div>' +
      '<div class="nums"><div>Entrée<b>' + fmtPrice(t.en) + '</b></div><div>Stop initial<b>' + fmtPrice(t.st) + '</b></div>' +
      '<div>TP<b>' + fmtPrice(t.tp) + (a.rTp !== null && a.rTp !== undefined ? ' <span class="muted" style="font-weight:400">(' + fmtR(a.rTp) + ')</span>' : '') + '</b></div>' +
      '<div>Sortie finale<b>' + fmtPrice(t.ex) + (a.valid && num(t.ex) !== null ? ' <span class="muted" style="font-weight:400">(' + fmtR(calc.rOf(t, t.ex)) + ')</span>' : '') + '</b></div></div>' +
      (pt ? '<div class="note"><b>Partiels</b> — ' + pt + '</div>' : '') + be + pot +
      '<div class="chips" style="margin-top:10px">' + (t.c || []).map((c) => '<span class="chip static">' + esc(c) + '</span>').join('') +
      (t.pl === true ? '<span class="chip static">✓ conforme au plan</span>' : t.pl === false ? '<span class="chip static">✗ hors plan</span>' : '') + '</div>' +
      (t.nt ? '<div class="note">' + esc(t.nt) + '</div>' : '') +
      ((t.im || []).length ? '<div class="thumbs">' + t.im.map((id) => '<div class="thumb" data-a="open-img" data-id="' + esc(id) + '"><img data-img="' + esc(id) + '" alt="Capture"></div>').join('') + '</div>' : '') +
      '<div class="btns" style="margin-top:14px"><button class="btn ghost sm" data-a="edit" data-id="' + esc(t.id) + '">Modifier</button>' +
      '<button class="btn danger sm" data-a="del" data-id="' + esc(t.id) + '" data-confirm="1">Supprimer</button></div></div>';
  }

  function vHist() {
    const f = ui.filt;
    const list = filteredTrades();
    const s = calc.stats(list);
    const assets = Array.from(new Set(store.assets.concat(store.trades.map((t) => t.s).filter(Boolean))));
    const confs = Array.from(new Set(store.confs.concat(store.trades.flatMap((t) => t.c || []))));
    const opt = (v, l, cur) => '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(l) + '</option>';
    return '<div class="card"><div class="filters"><div><label class="f">Actif</label><select data-filter="s">' + opt('', 'Tous les actifs', f.s) + assets.map((a) => opt(a, a, f.s)).join('') + '</select></div>' +
      '<div><label class="f">Résultat</label><select data-filter="res">' + opt('', 'Tous', f.res) + opt('win', 'Gagnants', f.res) + opt('loss', 'Perdants', f.res) + opt('zero', 'À zéro', f.res) + opt('open', 'Ouverts', f.res) + opt('be', 'BE à vérifier', f.res) + opt('mfe', 'BE : R max à renseigner', f.res) + '</select></div></div>' +
      '<label class="f">Confluences (toutes doivent être présentes)</label><div class="chips">' + confs.map((c) => '<button class="chip' + (f.c.includes(c) ? ' on' : '') + '" data-a="filt-conf" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
      (f.s || f.res || f.c.length ? '<div style="margin-top:12px"><button class="btn ghost sm" data-a="filt-reset">Réinitialiser les filtres</button></div>' : '') + '</div>' +
      '<div class="summary"><span><b>' + list.length + '</b> trade' + (list.length > 1 ? 's' : '') + '</span><span>R total <b class="' + cls(s.total) + '">' + fmtR(s.total) + '</b></span><span>Réussite <b>' + fmtPct(s.wr) + '</b></span><span>R moyen <b class="' + cls(s.avg) + '">' + fmtR(s.avg) + '</b></span><span>Ouverts <b>' + s.open + '</b></span></div>' +
      (list.length ? list.map(tradeCard).join('') : '<div class="card empty">Aucun trade ne correspond à la sélection.</div>');
  }

  /* ---------- Ajouter / modifier ---------- */
  function newDraft(t) {
    const d = new Date();
    if (t) {
      const s = (v) => (v === null || v === undefined ? '' : String(v));
      return { id: t.id, d: t.d, h: t.h, s: t.s, en: s(t.en), st: s(t.st), tp: s(t.tp), ex: s(t.ex), pt: (t.pt || []).map((q) => ({ p: s(q.p), x: s(q.x) })), be: !!t.be, bo: t.bo || 'v', c: (t.c || []).slice(), pl: t.pl === true ? 'oui' : t.pl === false ? 'non' : '', im: (t.im || []).slice(), nt: t.nt || '', mfe: s(t.mfe), rp: s(t.rp), mo: t.mo || '', pp: t.pp || '', an: t.an || '', _orig: t };
    }
    return { id: null, d: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), h: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), s: store.assets[0] || '', en: '', st: '', tp: '', ex: '', pt: [], be: false, bo: 'v', c: [], pl: '', im: [], nt: '', mfe: '', rp: '', mo: '', pp: '', an: '' };
  }
  const draftTrade = (d) => ({ en: d.en, st: d.st, tp: d.tp, ex: d.ex, be: d.be, bo: d.bo, pt: d.pt, mfe: d.mfe, rp: d.rp });

  function previewHtml() {
    const d = ui.draft, a = analyze(draftTrade(d));
    if (!a.valid) return 'Renseigne l\'entrée et le stop (différents) pour voir le calcul en direct.';
    let h = 'Sens : <b>' + (a.dir > 0 ? 'LONG' : 'SHORT') + '</b>';
    if (a.rTp !== null) h += ' · R au TP : <b class="' + cls(a.rTp) + '">' + fmtR(a.rTp) + '</b>';
    if (a.closed) h += ' · R réalisé : <b class="' + cls(a.rReal) + '">' + fmtR(a.rReal) + '</b> (' + (a.res === 'win' ? 'gagnant' : a.res === 'loss' ? 'perdant' : 'à zéro') + ')';
    else h += ' · <b>Trade ouvert</b>' + (Math.abs(a.rNow) > EPS ? ' (R encaissé : ' + fmtR(a.rNow) + ')' : '');
    if (a.be && a.be.counted) h += '<br>' + (a.be.bo === 'tp' ? 'R raté par le BE : <b class="loss">' + fmtR(a.be.missed, false) + '</b>' : 'R sauvé par le BE : <b class="gain">' + fmtR(a.be.saved) + '</b>');
    if (a.closed && a.missedPeak !== null) h += '<br>Potentiel non réalisé (au pic) : <b>' + fmtR(a.missedPeak, false) + '</b> <span class="hint">— ce n\'est pas une perte</span>';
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
      (d.pt.length ? d.pt.map((q, i) => '<div class="pt-row"><div><label class="f">% de la position</label><input type="text" inputmode="decimal" data-pt="' + i + '" data-k="p" value="' + esc(q.p) + '" placeholder="50"></div>' +
        '<div><label class="f">Prix</label><input type="text" inputmode="decimal" data-pt="' + i + '" data-k="x" value="' + esc(q.x) + '"></div>' +
        '<button class="btn ghost sm" style="min-height:44px" data-a="rm-pt" data-i="' + i + '" aria-label="Retirer">✕</button></div>').join('') : '<div class="hint" style="margin-bottom:8px">Aucun partiel. Le reste de la position sort au prix de sortie finale.</div>') +
      '<button class="btn ghost sm" data-a="add-pt">+ Ajouter un partiel</button>' +
      '<h3 class="h3" style="margin-top:22px">Break-even</h3>' +
      '<label class="chip' + (d.be ? ' on' : '') + '" style="cursor:pointer"><input type="checkbox" data-f="be" ' + (d.be ? 'checked' : '') + ' style="display:none">Stop passé à BE sur ce trade</label>' +
      (d.be ? '<div class="field" style="margin-top:12px"><label class="f">Après le BE, qu\'aurait fait le prix ?</label><select data-f="bo">' + Object.keys(BO).map((k) => '<option value="' + k + '"' + (d.bo === k ? ' selected' : '') + '>' + BO[k] + '</option>').join('') + '</select>' +
        '<div class="hint">« TP serait passé » exige un TP. « SL initial aurait été touché » mesure le R sauvé. Les cas « À vérifier » et « Indéterminé » sont exclus du bilan.</div></div>' : '') +
      '<h3 class="h3" style="margin-top:22px">Potentiel non réalisé</h3><div class="hint" style="margin-bottom:10px">Facultatif. Sert aux statistiques de gestion (partiels, BE). Jamais compté dans ton R réel.</div>' +
      '<div class="row r2">' + inp('mfe', 'R maximum atteint avant la sortie', 'ex. 3') + (d.be ? inp('rp', 'R que j\'aurais pu encaisser', 'ex. 2') : '') + '</div>' +
      (d.be ? '<div class="row r2"><div class="field"><label class="f">Motif de la sortie en BE</label><select data-f="mo"><option value="">Non renseigné</option>' + motifs.map((m) => '<option' + (d.mo === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></div>' +
        '<div class="field"><label class="f">Un partiel aurait-il été préférable ?</label><select data-f="pp"><option value=""' + (d.pp === '' ? ' selected' : '') + '>Non renseigné</option><option value="oui"' + (d.pp === 'oui' ? ' selected' : '') + '>Oui</option><option value="non"' + (d.pp === 'non' ? ' selected' : '') + '>Non</option></select></div></div>' +
        '<div class="field"><label class="f">Commentaire / analyse du BE</label><textarea data-f="an" placeholder="Pourquoi ce BE ? Qu\'aurais-tu pu faire ?">' + esc(d.an) + '</textarea></div>' : '') +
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
      const empty = q.p.trim() === '' && q.x.trim() === '';
      if (empty) return;
      const p = num(q.p), x = num(q.x);
      if (p === null || x === null || p <= 0 || p > 100) e.push('Partiel ' + (i + 1) + ' : indique un % entre 0 et 100 et un prix.');
      else sum += p;
    });
    if (sum > 100 + 1e-9) e.push('Les partiels dépassent 100 % de la position.');
    if (d.be && d.bo === 'tp' && tp === null) e.push('Le TP est obligatoire quand « TP serait passé » est choisi.');
    const mfe = num(d.mfe), rp = num(d.rp);
    if (d.mfe.trim() !== '' && mfe === null) e.push('R maximum atteint invalide.');
    if (mfe !== null && mfe < 0) e.push('Le R maximum atteint ne peut pas être négatif (0 = le prix n\'est jamais allé en ta faveur).');
    if (d.be && d.rp.trim() !== '' && rp === null) e.push('R encaissable invalide.');
    const an = analyze(draftTrade(d));
    if (mfe !== null && mfe >= 0 && an.valid && an.closed && mfe < an.rReal - EPS) e.push('Le R maximum atteint (' + fmt(mfe) + ') ne peut pas être inférieur au R réalisé (' + fmt(an.rReal) + ').');
    if (d.be && rp !== null && mfe !== null && rp > mfe + 1e-9) e.push('Le R encaissable ne peut pas dépasser le R maximum atteint.');
    return e;
  }

  function saveDraft() {
    ui.errors = validateDraft();
    if (ui.errors.length) { render(); window.scrollTo(0, 0); return; }
    const d = ui.draft;
    const t = {
      id: d.id || store.uid(), d: d.d, h: d.h, s: d.s, en: num(d.en), st: num(d.st), tp: num(d.tp), ex: num(d.ex),
      pt: d.pt.filter((q) => num(q.p) !== null && num(q.x) !== null).map((q) => ({ p: num(q.p), x: num(q.x) })),
      be: d.be, bo: d.be ? d.bo : null, c: d.c.slice(), pl: d.pl === 'oui' ? true : d.pl === 'non' ? false : null,
      im: d.im.slice(), nt: d.nt.trim(), demo: d._orig ? !!d._orig.demo : false,
      mfe: num(d.mfe), rp: d.be ? num(d.rp) : null, mo: d.be ? d.mo : '', pp: d.be ? d.pp : '', an: d.be ? d.an.trim() : '',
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
  function rowOf(label, list) {
    const s = calc.stats(list);
    return { label, n: s.n, wr: s.wr, total: s.total, avg: s.avg, pf: s.pf };
  }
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
      (rows.length ? rows.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>' + esc(r.label) + '</td><td>' + r.n + '</td><td>' + fmtPct(r.wr) + '</td><td class="' + cls(r.total) + '">' + (r.n ? fmtR(r.total) : '—') + '</td><td class="' + cls(r.avg) + '">' + fmtR(r.avg) + '</td><td>' + (r.pf === null ? '—' : r.pf === Infinity ? '∞' : fmt(r.pf)) + '</td></tr>').join('') : '<tr><td colspan="6" class="muted" style="text-align:center">Pas encore de données.</td></tr>') + '</tbody></table></div>';
  }

  /* Potentiel non réalisé : jamais mélangé au R réel */
  function potentialCard(all) {
    const p = calc.potential(all);
    const closedN = all.filter((t) => analyze(t).closed).length;
    const beMissing = all.filter((t) => { const a = analyze(t); return a.closed && t.be && a.mfe === null; }).length;
    let h = '<div class="card"><h3>Potentiel non réalisé</h3><div class="sub">⚠ Ce n\'est pas de l\'argent perdu : c\'est ce que le marché a offert en plus de ce que tu as encaissé. Ces chiffres ne sont jamais ajoutés à ton R réel.</div>';
    if (!p.n) return h + '<div class="empty muted" style="padding:14px">Renseigne le « R maximum atteint » dans tes trades (surtout tes BE) pour alimenter cette section.</div>' +
      (beMissing ? '<button class="btn ghost sm" data-a="check-mfe">Voir les ' + beMissing + ' BE à compléter</button>' : '') + '</div>';
    const pk = (k, v, s) => '<div class="kpi" style="border-style:dashed"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div></div>';
    h += '<div class="grid g3">' +
      pk('Trades avec R max', p.n + ' / ' + closedN, 'R max moyen : ' + fmt(p.avgMfe) + ' R') +
      pk('Potentiel au pic', fmtR(p.missed, false), 'somme de (R max − gain encaissé)') +
      pk('Dont trades BE', fmtR(p.missedBE, false), p.nBE + ' trade' + (p.nBE > 1 ? 's' : '') + ' BE') + '</div>';
    if (p.nEst) h += '<p class="hint" style="margin-top:10px">Estimation personnelle « R que j\'aurais pu encaisser » : ' + fmtR(p.est, false) + ' sur ' + p.nEst + ' trade' + (p.nEst > 1 ? 's' : '') + '.</p>';
    if (beMissing) h += '<p class="hint">' + beMissing + ' trade' + (beMissing > 1 ? 's' : '') + ' BE sans R max renseigné. <button class="btn ghost sm" data-a="check-mfe">Les voir</button></p>';

    const th = calc.thresholds(all);
    h += '<h3 class="h3" style="margin-top:20px">Jusqu\'où le prix est-il allé ?</h3><div class="sub">Sur les trades dont le R max est renseigné.</div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Seuil atteint</th><th>Trades</th><th>% des trades</th><th>Finis à 0 R ou moins</th><th>Dont BE</th></tr></thead><tbody>' +
      th.map((r) => '<tr class="' + (r.n < 5 ? 'low' : '') + '"><td>≥ +' + String(r.k).replace('.', ',') + ' R</td><td>' + r.n + '</td><td>' + fmtPct(r.pct) + '</td><td>' + r.back + '</td><td>' + r.backBE + '</td></tr>').join('') +
      '</tbody></table></div>';

    const f = ui.sim, sim = calc.simulate(all, f);
    const real = sim.rows[0].s.total;
    let best = null;
    sim.rows.slice(1).forEach((r) => { if (r.s.total > real + EPS && (!best || r.s.total > best.s.total)) best = r; });
    const opt = (v) => '<option value="' + v + '"' + (Math.abs(f - v) < 1e-9 ? ' selected' : '') + '>' + Math.round(v * 100) + ' %</option>';
    h += '<h3 class="h3" style="margin-top:20px">Simulateur de clôture partielle</h3>' +
      '<div class="sub">« Et si j\'avais clôturé une part de la position dès que le prix atteignait +k R ? » Le reste de la position est supposé finir comme le trade réel.</div>' +
      '<div class="field" style="max-width:260px"><label class="f">Part clôturée</label><select data-sim="1">' + [0.25, 0.33, 0.5, 0.66, 0.75].map(opt).join('') + '</select></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Stratégie</th><th>Trades</th><th>R total</th><th>R moyen</th><th>Réussite</th><th>PF</th><th>Drawdown</th><th>Écart / réel</th></tr></thead><tbody>' +
      sim.rows.map((r, i) => '<tr class="' + (sim.n < 5 ? 'low' : '') + '"><td>' + r.label + (r === best ? ' <span class="tag">meilleur</span>' : '') + '</td><td>' + r.s.n + '</td><td class="' + cls(r.s.total) + '">' + fmtR(r.s.total) + '</td><td>' + fmtR(r.s.avg) + '</td><td>' + fmtPct(r.s.wr) + '</td><td>' + (r.s.pf === null ? '—' : r.s.pf === Infinity ? '∞' : fmt(r.s.pf)) + '</td><td>' + (r.s.n ? '−' + fmt(r.s.dd) + ' R' : '—') + '</td><td class="' + (i ? cls(r.s.total - real) : '') + '">' + (i ? fmtR(r.s.total - real) : '—') + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<div class="bilan hint">' + sim.n + ' trade' + (sim.n > 1 ? 's' : '') + ' simulé' + (sim.n > 1 ? 's' : '') + (sim.excluded ? ' (' + sim.excluded + ' exclu' + (sim.excluded > 1 ? 's' : '') + ' : ils ont déjà un vrai partiel)' : '') + '.' +
      (sim.n < 30 ? ' <b>Échantillon trop faible pour conclure</b> : vise au moins 30 trades avant de changer ta gestion.' : ' Plusieurs scénarios sont comparés : méfie-toi du « meilleur », il peut être dû au hasard.') + '</div></div>';
    return h;
  }

  function vAna() {
    const all = store.trades.filter((t) => analyze(t).valid);
    if (!all.length) return emptyState();
    const closed = all.filter((t) => analyze(t).closed);
    const confs = Array.from(new Set(store.confs.concat(all.flatMap((t) => t.c || []))));
    const assets = Array.from(new Set(all.map((t) => t.s).filter(Boolean)));
    const dow = DAYS.map((d, i) => rowOf(d, closed.filter((t) => t.d && (new Date(t.d + 'T12:00:00').getDay() + 6) % 7 === i))).filter((r) => r.n);
    const hrs = Array.from(new Set(closed.map((t) => (t.h || '').slice(0, 2)).filter(Boolean))).sort();
    const hours = hrs.map((h) => rowOf(h + ' h', closed.filter((t) => (t.h || '').slice(0, 2) === h)));
    const be = calc.beReport(all);
    const hasPt = (t) => (t.pt || []).length > 0;
    const pair = (title, a, b, la, lb) => '<div class="card"><h3>' + title + '</h3>' + tbl('cmp', [rowOf(la, closed.filter(a)), rowOf(lb, closed.filter(b))], 'Groupe', false) + '</div>';
    const net = be.bilan;
    return '<p class="hint" style="margin:0 4px 14px">Seuls les trades clôturés sont analysés. Les lignes de moins de 5 trades sont grisées : échantillon trop faible pour conclure.</p>' +
      '<div class="card"><h3>Par confluence</h3><div class="sub">Un trade compte dans chacune de ses confluences. Clique sur un titre de colonne pour trier.</div>' + tbl('conf', confs.map((c) => rowOf(c, closed.filter((t) => (t.c || []).includes(c)))), 'Confluence', true) + '</div>' +
      '<div class="card"><h3>Par actif</h3>' + tbl('asset', assets.map((a) => rowOf(a, closed.filter((t) => t.s === a))), 'Actif', true) + '</div>' +
      '<div class="grid g2"><div class="card"><h3>Par jour de la semaine</h3>' + tbl('dow', dow, 'Jour', false) + '</div>' +
      '<div class="card"><h3>Par heure</h3>' + tbl('hour', hours, 'Heure', false) + '</div></div>' +
      '<div class="card"><h3>Bilan de mes BE</h3><div class="sub">Trades avec BE : ' + be.n + '. Seuls « TP serait passé » et « SL initial aurait été touché » entrent dans le calcul.</div>' +
      '<div class="grid g3"><div class="kpi"><div class="k">TP serait passé</div><div class="v loss">' + fmtR(be.missed, false) + '</div><div class="s">' + be.tp + ' trade' + (be.tp > 1 ? 's' : '') + ' · R raté</div></div>' +
      '<div class="kpi"><div class="k">SL aurait été touché</div><div class="v gain">' + fmtR(be.saved) + '</div><div class="s">' + be.sl + ' trade' + (be.sl > 1 ? 's' : '') + ' · R sauvé</div></div>' +
      '<div class="kpi"><div class="k">Bilan net</div><div class="v ' + cls(net) + '">' + fmtR(net) + '</div><div class="s">sauvé − raté</div></div></div>' +
      '<div class="bilan">' + (be.tp + be.sl === 0 ? 'Pas encore assez de BE analysés pour établir un bilan.' : net > EPS ? 'Tes BE t\'ont fait gagner <b class="gain">' + fmtR(net) + '</b> au total.' : net < -EPS ? 'Tes BE t\'ont fait perdre <b class="loss">' + fmtR(-net, false) + '</b> au total.' : 'Tes BE s\'équilibrent.') +
      '<br><span class="hint">Exclus du calcul : ' + be.verif + ' à vérifier, ' + be.indet + ' indéterminé' + (be.indet > 1 ? 's' : '') + (be.incomplete ? ', ' + be.incomplete + ' sans TP' : '') + '.</span>' +
      (be.verif ? ' <button class="btn ghost sm" data-a="check-be">Voir les BE à vérifier</button>' : '') + '</div></div>' +
      potentialCard(all) +
      pair('Avec BE / sans BE', (t) => t.be, (t) => !t.be, 'Avec BE', 'Sans BE') +
      pair('Avec partiel / sans partiel', hasPt, (t) => !hasPt(t), 'Avec partiel', 'Sans partiel') +
      pair('Conforme / hors plan', (t) => t.pl === true, (t) => t.pl === false, 'Conforme au plan', 'Hors plan');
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
    const chip = (kind, v) => '<span class="chip">' + esc(v) + '<span class="x" data-a="rm-' + kind + '" data-v="' + esc(v) + '" data-confirm="1" data-cl="Supprimer ?" role="button" aria-label="Supprimer">✕</span></span>';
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
    return msg +
      '<div class="card"><h3>Synchronisation (ordinateur ↔ téléphone)</h3>' + (ui.authMsg ? '<div class="' + (ui.authMsg.ok ? 'ok' : 'err') + '">' + esc(ui.authMsg.t) + '</div>' : '') + cloud + '</div>' +
      '<div class="grid g2"><div class="card"><h3>Actifs</h3><div class="chips" style="margin-bottom:14px">' + (store.assets.map((a) => chip('asset', a)).join('') || '<span class="hint">Aucun actif</span>') + '</div>' +
      '<form data-form="asset" class="btns" style="flex-wrap:nowrap"><input type="text" name="v" placeholder="Nouvel actif (ex. US30)" autocapitalize="characters"><button class="btn sm">Ajouter</button></form></div>' +
      '<div class="card"><h3>Confluences</h3><div class="chips" style="margin-bottom:14px">' + (store.confs.map((a) => chip('conf', a)).join('') || '<span class="hint">Aucune confluence</span>') + '</div>' +
      '<form data-form="conf" class="btns" style="flex-wrap:nowrap"><input type="text" name="v" placeholder="Nouvelle confluence"><button class="btn sm">Ajouter</button></form></div></div>' +
      '<div class="card"><h3>Motifs de sortie en BE</h3><div class="sub">Liste proposée dans la fiche d\'un trade avec BE. Modifie-la comme tu veux.</div><div class="chips" style="margin-bottom:14px">' + (store.motifs.map((a) => chip('motif', a)).join('') || '<span class="hint">Aucun motif</span>') + '</div>' +
      '<form data-form="motif" class="btns" style="flex-wrap:nowrap"><input type="text" name="v" placeholder="Nouveau motif"><button class="btn sm">Ajouter</button></form></div>' +
      '<div class="card"><h3>Sauvegarde et restauration</h3><p class="hint">Copie ou télécharge le texte JSON pour garder une sauvegarde. Les captures ne sont pas incluses dans ce texte (elles sont sauvegardées par la synchronisation cloud).</p>' +
      '<textarea class="code" id="backup" readonly></textarea><div class="btns" style="margin:10px 0 18px"><button class="btn ghost sm" data-a="copy-json">Copier</button><button class="btn ghost sm" data-a="dl-json">Télécharger le fichier</button></div>' +
      '<label class="f">Restaurer : colle le texte JSON ou choisis un fichier</label><textarea class="code" id="restore" placeholder="{ … }"></textarea>' +
      '<div class="btns" style="margin-top:10px"><label class="btn ghost sm" style="display:inline-flex;align-items:center;cursor:pointer">Choisir un fichier<input type="file" id="restoreFile" accept=".json,application/json,text/plain" style="display:none"></label>' +
      '<button class="btn danger sm" data-a="restore" data-confirm="1">Restaurer (remplace tout)</button></div></div>' +
      '<div class="card"><h3>Apparence et démo</h3><div class="btns"><button class="btn ghost sm" data-a="theme">Thème : ' + (store.settings.theme === 'clair' ? 'clair' : 'taupe') + ' (changer)</button>' +
      (JT.demo.has() ? '<button class="btn ghost sm" data-a="demo-rm">Retirer les trades de démonstration</button>' : '<button class="btn ghost sm" data-a="demo-add">Charger des trades de démonstration</button>') + '</div></div>' +
      '<div class="card"><h3>Installer l\'application</h3><p><b>iPhone / iPad (Safari)</b> : bouton Partager → « Sur l\'écran d\'accueil ».</p><p><b>Android (Chrome)</b> : menu ⋮ → « Installer l\'application ».</p><p><b>Ordinateur (Chrome / Edge)</b> : icône « Installer » dans la barre d\'adresse.</p>' +
      '<p class="hint">Version de l\'application : <b>' + APP_VERSION + '</b></p><div class="btns"><button class="btn ghost sm" data-a="force-update">Forcer la mise à jour</button></div><p class="hint">Vide le cache de l\'application et recharge la dernière version. Tes trades ne sont pas touchés.</p></div>' +
      '<div class="card"><h3>Zone dangereuse</h3><p class="hint">Efface tous les trades (et les captures). Si la synchronisation est active, ils seront aussi effacés du cloud et des autres appareils. Les actifs et confluences sont conservés.</p><button class="btn danger" data-a="wipe" data-confirm="1">Tout effacer</button></div>';
  }

  /* ---------- Rendu général ---------- */
  function applyTheme() {
    document.documentElement.dataset.theme = store.settings.theme === 'clair' ? 'clair' : 'taupe';
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = store.settings.theme === 'clair' ? '#e8e3de' : '#f1eeeb';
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
    let html = { dash: vDash, hist: vHist, add: vAdd, ana: vAna, cfg: vCfg }[v.id]();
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
      case 'filt-conf': { const c = el.dataset.c, i = ui.filt.c.indexOf(c); if (i >= 0) ui.filt.c.splice(i, 1); else ui.filt.c.push(c); return render(); }
      case 'filt-reset': ui.filt = { s: '', res: '', c: [] }; return render();
      case 'check-be': ui.filt = { s: '', res: 'be', c: [] }; return go('hist');
      case 'check-mfe': ui.filt = { s: '', res: 'mfe', c: [] }; return go('hist');
      case 'rm-motif': store.setConfig(store.assets.slice(), store.confs.slice(), store.motifs.filter((x) => x !== el.dataset.v)); return render();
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
      case 'theme': store.settings.theme = store.settings.theme === 'clair' ? 'taupe' : 'clair'; store.saveSettings(); applyTheme(); return render();
      case 'logout': sync.signOut(); ui.authMsg = null; return render();
      case 'force-update': {
        el.textContent = 'Mise à jour…';
        (async () => {
          try {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
            const ks = await caches.keys();
            await Promise.all(ks.filter((k) => k !== 'jt-fonts').map((k) => caches.delete(k)));
            // Rafraîchit aussi le cache HTTP du navigateur
            await Promise.all(['./', 'index.html', 'styles.css?v=' + APP_VERSION, 'config.js', 'js/calc.js?v=' + APP_VERSION, 'js/store.js?v=' + APP_VERSION, 'js/sync.js?v=' + APP_VERSION, 'js/demo.js?v=' + APP_VERSION, 'js/app.js?v=' + APP_VERSION, 'manifest.webmanifest'].map((u) => fetch(u, { cache: 'reload' }).catch(() => null)));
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
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); return go(g.dataset.go); }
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
    if (!ui.draft) return;
    if (t.dataset.f) {
      const f = t.dataset.f;
      ui.draft[f] = t.type === 'checkbox' ? t.checked : t.value;
      if (f === 'be') return render();
    } else if (t.dataset.pt !== undefined) {
      ui.draft.pt[+t.dataset.pt][t.dataset.k] = t.value;
    } else return;
    const p = $('#preview'); if (p) p.innerHTML = previewHtml();
  }
  view.addEventListener('input', onField);
  view.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.filter) { ui.filt[t.dataset.filter] = t.value; return render(); }
    if (t.dataset.sim) { ui.sim = +t.value; return render(); }
    if (t.dataset.f === 'be' || t.dataset.f === 'bo' || t.dataset.f === 's' || t.dataset.f === 'pl') onField(e);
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
    if (k === 'motif') {
      const v = String(fd.get('v') || '').trim();
      if (v && !store.motifs.includes(v)) store.setConfig(store.assets.slice(), store.confs.slice(), store.motifs.concat([v]));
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
  window.addEventListener('jt:remote', () => { if (ui.view !== 'add') render(); });

  applyTheme();
  route();
})();

