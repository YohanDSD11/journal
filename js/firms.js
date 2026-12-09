/* Catalogue évolutif des Prop Firms et de leurs offres/règles.
   Source TraderScale vérifiée sur traderscale.com/challenges/ et help.traderscale.com/fr/challenges/ (2026-12-09).
   Conçu pour intégrer facilement FTMO et d'autres Prop Firms ultérieurement. */
(function () {
  const JT = (window.JT = window.JT || {});

  function tsCommonRules(o) {
    return [
      'Durée minimale : 2 minutes par trade (les profits < 2 min sont retirés, les pertes restent comptées).',
      'Ratio R:R négatif sur 60 % ou plus des trades examinés → refus de retrait et clôture du compte.',
      'Calcul journalier à 21:00 UTC : max(solde, equity à 21:00 UTC) − ' + o.dailyDdPct + ' % du solde initial (trades ouverts compris).',
      'Interdits : EAs, bots, scripts, copieurs automatiques, martingale, grille, hedging entre comptes.',
      'Plafond global TraderScale : 600 000 $ cumulés sur les comptes financés.',
    ];
  }

  const CATALOG = {
    traderscale: {
      id: 'traderscale',
      name: 'TraderScale',
      currency: 'USD',
      plans: [
        {
          id: 'pro_2_0',
          name: 'Pro 2.0 (2-Step)',
          sizes: [5000, 10000, 25000, 50000, 100000, 200000, 400000],
          addons: [{ id: 'share90', label: 'Profit Share 90 % (sinon 80 %)' }],
          phases: [
            {
              key: 'step1', label: 'Step 1', targetPct: 8, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true,
              buildRules: () => ({
                minDays: '4 jours de trading (≥ 1 nouveau trade sur 4 dates)',
                consistency: 'Aucune règle de cohérence',
                stopLoss: 'SL obligatoire sous 5 min (inclus gratuitement)',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: 'Week-end inclus gratuitement',
                leverage: '1:100 (métaux/crypto 1:10, indices 1:5)',
                inactivity: '30 jours calendaires',
                maxAssetRisk: '5 % par actif (au SL)',
                extra: 'Objectif en profit clôturé (aucune position ouverte). Aucune limite de temps.',
              }),
            },
            {
              key: 'step2', label: 'Step 2', targetPct: 5, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true,
              buildRules: () => ({
                minDays: '4 jours de trading (≥ 1 nouveau trade sur 4 dates)',
                consistency: 'Aucune règle de cohérence',
                stopLoss: 'SL obligatoire sous 5 min (inclus gratuitement)',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: 'Week-end inclus gratuitement',
                leverage: '1:100 (métaux/crypto 1:10, indices 1:5)',
                inactivity: '30 jours calendaires',
                maxAssetRisk: '5 % par actif (au SL)',
                extra: '1 nouvel essai gratuit accordé si Step 1 validée et Step 2 échouée (1 fois par trader).',
              }),
            },
            {
              key: 'funded', label: 'Funded', targetPct: null, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '4 jours profitables (≥ +0,5 % net/jour UTC) avant chaque retrait',
                consistency: 'Aucune règle de cohérence',
                profitShare: (addons && addons.share90 ? 90 : 80) + ' % · retrait min. 250 $ de profit',
                payoutDelay: '1er retrait après 14 j, puis tous les 14 j',
                stopLoss: 'SL obligatoire sous 5 min (inclus gratuitement)',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: 'Week-end inclus gratuitement',
                leverage: '1:100 (métaux/crypto 1:10, indices 1:5)',
                inactivity: '30 jours calendaires',
                maxAssetRisk: '5 % par actif (au SL)',
                extra: 'Un retrait diminue le solde sans abaisser le plancher de perte max (90 %). Frais remboursés au 1er retrait approuvé.',
              }),
            },
          ],
          commonNotes: tsCommonRules({ dailyDdPct: 5 }),
        },
        {
          id: 'speedy',
          name: 'Speedy (1-Step)',
          sizes: [5000, 10000, 25000, 50000, 100000, 200000, 400000],
          addons: [
            { id: 'share90', label: 'Profit Share 90 %' },
            { id: 'payout14', label: '14 Day Payout (sinon 30 j)' },
            { id: 'weekend', label: 'Weekend Holding' },
            { id: 'sl5m', label: 'SL sous 5 min (sinon à l\'entrée)' },
          ],
          phases: [
            {
              key: 'eval', label: 'Évaluation', targetPct: 10, dailyDdPct: 4, maxDdPct: 8, ddType: 'trailing', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '1 jour de trading minimum',
                consistency: 'Aucune en évaluation (< 40 % une fois financé)',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:30 (métaux/crypto 1:3, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '4 % par actif (au SL)',
                extra: 'Drawdown max 8 % trailing sur l\'equity la plus haute, bloqué définitivement au solde initial.',
              }),
            },
            {
              key: 'funded', label: 'Funded', targetPct: null, dailyDdPct: 4, maxDdPct: 8, ddType: 'trailing', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '10 jours de trading avant chaque retrait',
                consistency: 'Strictement < 40 % (meilleur jour UTC ÷ profit total période)',
                profitShare: (addons && addons.share90 ? 90 : 80) + ' % · retrait min. 250 $ de profit',
                payoutDelay: '1er retrait après ' + (addons && addons.payout14 ? '14 j (add-on)' : '30 j') + ', puis tous les 14 j',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:30 (métaux/crypto 1:3, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '4 % par actif (au SL)',
                extra: 'Un retrait baisse le solde sans abaisser le plancher max.',
              }),
            },
          ],
          commonNotes: tsCommonRules({ dailyDdPct: 4 }),
        },
        {
          id: 'pro',
          name: 'Pro (2-Step classique)',
          sizes: [10000, 25000, 50000, 100000, 200000, 400000],
          addons: [
            { id: 'share90', label: 'Profit Share 90 %' },
            { id: 'payout14', label: '14 Day Payout (sinon 30 j)' },
            { id: 'weekend', label: 'Weekend Holding' },
            { id: 'sl5m', label: 'SL sous 5 min (sinon à l\'entrée)' },
          ],
          phases: [
            {
              key: 'step1', label: 'Step 1', targetPct: 10, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '3 jours de trading',
                consistency: 'Aucune',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:100 (métaux/crypto 1:10, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '5 % par actif (au SL)',
              }),
            },
            {
              key: 'step2', label: 'Step 2', targetPct: 5, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '3 jours de trading',
                consistency: 'Aucune',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:100 (métaux/crypto 1:10, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '5 % par actif (au SL)',
                extra: '1 nouvel essai gratuit après échec en Step 2 (1 fois par trader).',
              }),
            },
            {
              key: 'funded', label: 'Funded', targetPct: null, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '3 jours de trading avant chaque retrait',
                consistency: 'Aucune',
                profitShare: (addons && addons.share90 ? 90 : 80) + ' % · retrait min. 250 $ de profit',
                payoutDelay: '1er retrait après ' + (addons && addons.payout14 ? '14 j (add-on)' : '30 j') + ', puis tous les 14 j',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'News directionnelles autorisées (bracketing interdit)',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:100 (métaux/crypto 1:10, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '5 % par actif (au SL)',
                extra: 'Frais remboursés au 1er retrait approuvé. Un retrait n\'abaisse pas le plancher à 90 %.',
              }),
            },
          ],
          commonNotes: tsCommonRules({ dailyDdPct: 5 }),
        },
        {
          id: 'flex',
          name: 'Flex (1-Step)',
          sizes: [10000, 25000, 50000, 100000, 200000],
          addons: [
            { id: 'share90', label: 'Profit Share 90 %' },
            { id: 'payout14', label: '14 Day Payout (sinon 30 j)' },
            { id: 'weekend', label: 'Weekend Holding' },
            { id: 'sl5m', label: 'SL sous 5 min (sinon à l\'entrée)' },
          ],
          phases: [
            {
              key: 'eval', label: 'Évaluation', targetPct: 10, dailyDdPct: 3, maxDdPct: 8, ddType: 'static', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '4 jours profitables qualifiants (≥ +0,25 % net/jour UTC)',
                consistency: 'Aucune',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'Interdit 5 min avant/après une annonce à fort impact (rouge)',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:30 (métaux/crypto 1:3, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '3 % par actif (au SL)',
                extra: 'Max 2 comptes Flex par taille.',
              }),
            },
            {
              key: 'funded', label: 'Funded', targetPct: null, dailyDdPct: 3, maxDdPct: 8, ddType: 'static', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '4 jours profitables qualifiants (≥ +0,25 % net/jour UTC) avant retrait',
                consistency: 'Aucune',
                profitShare: (addons && addons.share90 ? 90 : 80) + ' % · retrait min. 250 $ de profit',
                payoutDelay: '1er retrait après ' + (addons && addons.payout14 ? '14 j (add-on)' : '30 j') + ', puis tous les 14 j',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'Interdit ±5 min autour des news rouges',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:30 (métaux/crypto 1:3, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '3 % par actif (au SL)',
                extra: 'Drawdown max 8 % statique (plancher fixe à 92 %).',
              }),
            },
          ],
          commonNotes: tsCommonRules({ dailyDdPct: 3 }),
        },
        {
          id: 'instant',
          name: 'Instant Funding',
          sizes: [10000, 25000, 50000, 100000, 200000, 400000],
          addons: [
            { id: 'share90', label: 'Profit Share 90 %' },
            { id: 'weekend', label: 'Weekend Holding' },
            { id: 'sl5m', label: 'SL sous 5 min (sinon à l\'entrée)' },
          ],
          phases: [
            {
              key: 'funded', label: 'Funded', targetPct: null, dailyDdPct: 3, maxDdPct: 6, ddType: 'trailing', lockAtStart: true,
              buildRules: (addons) => ({
                minDays: '4 jours profitables qualifiants (≥ +0,25 % net/jour UTC) avant retrait',
                consistency: 'Strictement < 20 % (meilleur jour UTC ÷ profit total période)',
                profitShare: (addons && addons.share90 ? 90 : 80) + ' % · retrait min. 250 $ de profit',
                payoutDelay: '1er retrait après 14 j, puis tous les 7 j',
                stopLoss: addons && addons.sl5m ? 'SL sous 5 min (add-on)' : 'SL obligatoire dès l\'ouverture',
                news: 'Interdit ±5 min autour des news rouges',
                weekend: addons && addons.weekend ? 'Week-end autorisé (add-on)' : 'Clôture auto vendredi 20:30 UTC',
                leverage: '1:30 (métaux/crypto 1:3, indices 1:5)',
                inactivity: '10 jours calendaires',
                maxAssetRisk: '2,5 % par actif (au SL)',
                extra: 'TraderProtect 2 % : si perte flottante combinée atteint 2 % du solde initial, clôture de toutes les positions (1re fois alerte, 2e fois compte inactif).',
              }),
            },
          ],
          commonNotes: tsCommonRules({ dailyDdPct: 3 }),
        },
        {
          id: 'custom',
          name: 'Offre personnalisée',
          sizes: [10000, 25000, 50000, 100000, 200000],
          addons: [],
          phases: [
            { key: 'step1', label: 'Step 1', targetPct: 8, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true, buildRules: () => ({}) },
            { key: 'step2', label: 'Step 2', targetPct: 5, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true, buildRules: () => ({}) },
            { key: 'funded', label: 'Funded', targetPct: null, dailyDdPct: 5, maxDdPct: 10, ddType: 'static', lockAtStart: true, buildRules: () => ({}) },
          ],
          commonNotes: [],
        },
      ],
    },
  };

  function firms() { return Object.keys(CATALOG).map((k) => CATALOG[k]); }
  function getFirm(id) { return CATALOG[id] || CATALOG.traderscale; }
  function getPlan(firmId, planId) {
    const f = getFirm(firmId);
    return f.plans.find((p) => p.id === planId) || f.plans[0];
  }

  /* Construit l'instantané des règles d'une phase (copié sur le compte pour rester immuable si la firme change ensuite) */
  function buildPhaseRules(firmId, planId, phaseKey, addons, overrides) {
    const plan = getPlan(firmId, planId);
    const tpl = plan.phases.find((p) => p.key === phaseKey) || plan.phases[0];
    const extra = tpl.buildRules ? tpl.buildRules(addons || {}) : {};
    const ov = overrides || {};
    return Object.assign({
      targetPct: ov.targetPct !== undefined ? ov.targetPct : tpl.targetPct,
      dailyDdPct: ov.dailyDdPct !== undefined ? ov.dailyDdPct : tpl.dailyDdPct,
      maxDdPct: ov.maxDdPct !== undefined ? ov.maxDdPct : tpl.maxDdPct,
      ddType: ov.ddType || tpl.ddType,
      lockAtStart: tpl.lockAtStart !== false,
      commonNotes: (plan.commonNotes || []).slice(),
    }, extra);
  }

  JT.firms = { CATALOG, firms, getFirm, getPlan, buildPhaseRules };
})();
