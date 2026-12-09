/* Stockage local : localStorage (données) + IndexedDB (images) */
(function () {
  const JT = (window.JT = window.JT || {});
  const KEY = 'jt:v2', KEY_V1 = 'jt:v1', KEY_SET = 'jt:set';
  const DEF_ASSETS = ['XAUUSD', 'NAS100', 'GER40', 'DOWJONES', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD'];
  const DEF_CONFS = ['Zone d\'inducement', 'IPA', 'Support', 'Résistance'];
  const DEF_MOTIFS = [
    'Sécurisation après une impulsion',
    'Protection après un mouvement favorable',
    'Approche d\'une zone technique',
    'Protection avant une annonce économique',
    'Autre',
  ];
  const OLD_DEF_MOTIFS = ['Peur de perdre le gain latent', 'Annonce / news', 'Zone ou structure cassée', 'Fin de session', 'Gestion trop prudente', 'Autre'];
  const DEF_SESSIONS = [
    { name: 'Asie', start: '00:00', end: '07:59' },
    { name: 'Londres', start: '08:00', end: '12:59' },
    { name: 'New York', start: '13:00', end: '17:59' },
    { name: 'Soir / Hors session', start: '18:00', end: '23:59' },
  ];

  const sameList = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);
  function normSessions(arr) {
    if (!Array.isArray(arr) || !arr.length) return DEF_SESSIONS.map((x) => Object.assign({}, x));
    const ok = arr.filter((x) => x && x.name && /^\d{2}:\d{2}$/.test(x.start) && /^\d{2}:\d{2}$/.test(x.end))
      .map((x) => ({ name: String(x.name).trim(), start: x.start, end: x.end }));
    return ok.length ? ok : DEF_SESSIONS.map((x) => Object.assign({}, x));
  }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const now = () => Date.now();

  /* ---------- Réglages propres à l'appareil (non synchronisés) ---------- */
  let settings = { theme: 'taupe', url: '', key: '', auth: null, last: 0, imgDelQ: [] };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY_SET) || '{}')); } catch (e) {}
  const saveSettings = () => localStorage.setItem(KEY_SET, JSON.stringify(settings));

  /* ---------- Données ---------- */
  let data = { v: 2, trades: [], accounts: [], assets: DEF_ASSETS.slice(), confs: DEF_CONFS.slice(), motifs: DEF_MOTIFS.slice(), sessions: normSessions(null), tzShift: 0, cfgUa: 0, tomb: {}, tombAcc: {} };
  const normAcc = (a) => (JT.accounts ? JT.accounts.normAccount(a) : a);

  function numOrNull(v) { const n = JT.calc.num(v); return n === null ? null : n; }
  function normTrade(t) {
    return {
      id: t.id || uid(), d: t.d || '', h: t.h || '', s: t.s || '',
      en: t.en, st: t.st, tp: t.tp === undefined ? null : t.tp, ex: t.ex === undefined ? null : t.ex,
      pt: Array.isArray(t.pt) ? t.pt : [], be: !!t.be,
      beHit: t.be ? (t.beHit === true ? true : t.beHit === false ? false : null) : null,
      bo: t.be && t.bo ? t.bo : null,
      c: Array.isArray(t.c) ? t.c : [], pl: t.pl === true ? true : t.pl === false ? false : null,
      im: Array.isArray(t.im) ? t.im : [], nt: t.nt || '', demo: !!t.demo, ua: t.ua || 0,
      // Décision de mise à BE et potentiel objectif (jamais comptés dans le R réalisé)
      beR: t.be ? numOrNull(t.beR) : null, mfe: numOrNull(t.mfe), mo: t.be ? (t.mo || '') : '', an: t.be ? (t.an || '') : '',
    };
  }

  function load() {
    let raw = localStorage.getItem(KEY);
    let migrated = false;
    if (!raw && localStorage.getItem(KEY_V1)) { raw = localStorage.getItem(KEY_V1); migrated = true; }
    if (!raw) return;
    try {
      let j = JSON.parse(raw);
      if (Array.isArray(j)) j = { trades: j };
      data.trades = (j.trades || []).map(normTrade);
      data.accounts = Array.isArray(j.accounts) ? j.accounts.map(normAcc) : [];
      if (Array.isArray(j.assets) && j.assets.length) data.assets = j.assets;
      const cf = j.confs || j.conf || j.confluences;
      if (Array.isArray(cf) && cf.length) data.confs = cf;
      if (Array.isArray(j.motifs) && j.motifs.length) data.motifs = sameList(j.motifs, OLD_DEF_MOTIFS) ? DEF_MOTIFS.slice() : j.motifs;
      data.sessions = normSessions(j.sessions);
      data.tzShift = isFinite(+j.tzShift) ? +j.tzShift : 0;
      data.cfgUa = j.cfgUa || 0;
      data.tomb = j.tomb || {};
      data.tombAcc = j.tombAcc || {};
      if (migrated) {
        const t0 = now();
        data.trades.forEach((t) => (t.ua = t0));
        data.cfgUa = t0;
        persist();
      }
    } catch (e) { console.warn('Lecture des données impossible', e); }
  }

  let silent = false;
  function persist() { localStorage.setItem(KEY, JSON.stringify(data)); }
  function changed() {
    persist();
    if (!silent) window.dispatchEvent(new CustomEvent('jt:change'));
  }

  const S = {
    uid, DEF_ASSETS, DEF_CONFS, DEF_MOTIFS, DEF_SESSIONS,
    get settings() { return settings; },
    saveSettings,
    get trades() { return data.trades; },
    get accounts() { return data.accounts; },
    get assets() { return data.assets; },
    get confs() { return data.confs; },
    get motifs() { return data.motifs; },
    get sessions() { return data.sessions; },
    get tzShift() { return data.tzShift || 0; },
    getTrade: (id) => data.trades.find((t) => t.id === id),
    saveTrade(t) {
      t = normTrade(t);
      t.ua = now();
      const i = data.trades.findIndex((x) => x.id === t.id);
      if (i >= 0) data.trades[i] = t; else data.trades.push(t);
      delete data.tomb[t.id];
      changed();
      return t;
    },
    deleteTrade(id) {
      const t = S.getTrade(id);
      if (!t) return;
      (t.im || []).forEach((im) => S.img.remove(im));
      data.trades = data.trades.filter((x) => x.id !== id);
      data.tomb[id] = now();
      changed();
    },
    getAccount: (id) => data.accounts.find((a) => a.id === id),
    saveAccount(a) {
      a = normAcc(a);
      a.ua = now();
      const i = data.accounts.findIndex((x) => x.id === a.id);
      if (i >= 0) data.accounts[i] = a; else data.accounts.push(a);
      delete data.tombAcc[a.id];
      changed();
      return a;
    },
    deleteAccount(id) {
      if (!S.getAccount(id)) return;
      data.accounts = data.accounts.filter((x) => x.id !== id);
      data.tombAcc[id] = now();
      changed();
    },
    setConfig(assets, confs, motifs, sessions, tzShift) {
      data.assets = assets; data.confs = confs;
      if (motifs) data.motifs = motifs;
      if (sessions) data.sessions = normSessions(sessions);
      if (tzShift !== undefined) data.tzShift = isFinite(+tzShift) ? +tzShift : 0;
      data.cfgUa = now(); changed();
    },
    /* Remplacement complet (restauration) */
    replaceAll(j) {
      const t0 = now();
      const incoming = (j.trades || []).map(normTrade);
      const ids = new Set(incoming.map((t) => t.id));
      data.trades.forEach((t) => { if (!ids.has(t.id)) { data.tomb[t.id] = t0; (t.im || []).forEach((im) => S.img.remove(im)); } });
      incoming.forEach((t) => { t.ua = t0; delete data.tomb[t.id]; });
      data.trades = incoming;
      if (Array.isArray(j.accounts)) {
        const incAcc = j.accounts.map(normAcc);
        const accIds = new Set(incAcc.map((a) => a.id));
        data.accounts.forEach((a) => { if (!accIds.has(a.id)) data.tombAcc[a.id] = t0; });
        incAcc.forEach((a) => { a.ua = t0; delete data.tombAcc[a.id]; });
        data.accounts = incAcc;
      }
      if (Array.isArray(j.assets) && j.assets.length) data.assets = j.assets;
      const cf = j.confs || j.confluences;
      if (Array.isArray(cf) && cf.length) data.confs = cf;
      if (Array.isArray(j.motifs) && j.motifs.length) data.motifs = sameList(j.motifs, OLD_DEF_MOTIFS) ? DEF_MOTIFS.slice() : j.motifs;
      if (j.sessions) data.sessions = normSessions(j.sessions);
      if (j.tzShift !== undefined) data.tzShift = isFinite(+j.tzShift) ? +j.tzShift : 0;
      data.cfgUa = t0;
      changed();
    },
    wipe() {
      const t0 = now();
      data.trades.forEach((t) => { data.tomb[t.id] = t0; (t.im || []).forEach((im) => S.img.remove(im)); });
      data.trades = [];
      changed();
    },
    exportJSON() {
      return JSON.stringify({ app: 'jt', v: 2, assets: data.assets, confs: data.confs, motifs: data.motifs, sessions: data.sessions, tzShift: data.tzShift, trades: data.trades.map((t) => { const c = Object.assign({}, t); delete c.ua; return c; }), accounts: data.accounts.map((a) => { const c = Object.assign({}, a); delete c.ua; return c; }) }, null, 1);
    },

    /* ----- pour la synchronisation ----- */
    localItems() {
      const m = {};
      data.trades.forEach((t) => (m['trade:' + t.id] = { kind: 'trade', id: t.id, ua: t.ua || 0, del: false, data: t }));
      Object.keys(data.tomb).forEach((id) => (m['trade:' + id] = { kind: 'trade', id, ua: data.tomb[id], del: true, data: null }));
      data.accounts.forEach((a) => (m['account:' + a.id] = { kind: 'account', id: a.id, ua: a.ua || 0, del: false, data: a }));
      Object.keys(data.tombAcc).forEach((id) => (m['account:' + id] = { kind: 'account', id, ua: data.tombAcc[id], del: true, data: null }));
      m['config:main'] = { kind: 'config', id: 'main', ua: data.cfgUa || 0, del: false, data: { assets: data.assets, confs: data.confs, motifs: data.motifs, sessions: data.sessions, tzShift: data.tzShift } };
      return m;
    },
    applyRemote(items) {
      silent = true;
      items.forEach((it) => {
        if (it.kind === 'trade') {
          if (it.del) {
            data.trades = data.trades.filter((t) => t.id !== it.id);
            data.tomb[it.id] = it.ua;
          } else if (it.data) {
            const t = normTrade(it.data); t.id = it.id; t.ua = it.ua;
            const i = data.trades.findIndex((x) => x.id === it.id);
            if (i >= 0) data.trades[i] = t; else data.trades.push(t);
            delete data.tomb[it.id];
          }
        } else if (it.kind === 'account') {
          if (it.del) {
            data.accounts = data.accounts.filter((a) => a.id !== it.id);
            data.tombAcc[it.id] = it.ua;
          } else if (it.data) {
            const a = normAcc(it.data); a.id = it.id; a.ua = it.ua;
            const i = data.accounts.findIndex((x) => x.id === it.id);
            if (i >= 0) data.accounts[i] = a; else data.accounts.push(a);
            delete data.tombAcc[it.id];
          }
        } else if (it.kind === 'config' && it.data) {
          if (Array.isArray(it.data.assets)) data.assets = it.data.assets;
          if (Array.isArray(it.data.confs)) data.confs = it.data.confs;
          if (Array.isArray(it.data.motifs)) data.motifs = sameList(it.data.motifs, OLD_DEF_MOTIFS) ? DEF_MOTIFS.slice() : it.data.motifs;
          if (it.data.sessions) data.sessions = normSessions(it.data.sessions);
          if (it.data.tzShift !== undefined) data.tzShift = isFinite(+it.data.tzShift) ? +it.data.tzShift : 0;
          data.cfgUa = it.ua;
        }
      });
      persist();
      silent = false;
      window.dispatchEvent(new CustomEvent('jt:remote'));
    },
  };

  /* ---------- Images (IndexedDB "jt-img") ---------- */
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('jt-img', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('imgs', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('imgs', mode);
      const out = fn(t.objectStore('imgs'));
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }
  const urls = {};
  const img = {
    async put(id, blob, up) { await tx('readwrite', (s) => s.put({ id, blob, up: !!up })); },
    async get(id) { return tx('readonly', (s) => s.get(id)); },
    async pending() { const all = await tx('readonly', (s) => s.getAll()); return (all || []).filter((r) => !r.up).map((r) => r.id); },
    async markUp(id) { const r = await img.get(id); if (r) { r.up = true; await img.put(id, r.blob, true); } },
    remove(id) {
      if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
      settings.imgDelQ = settings.imgDelQ || [];
      if (!settings.imgDelQ.includes(id)) settings.imgDelQ.push(id);
      saveSettings();
      return tx('readwrite', (s) => s.delete(id)).catch(() => {});
    },
    // Redimensionne à 1600 px max en JPEG
    async compress(file) {
      const bmp = await new Promise((res, rej) => {
        const u = URL.createObjectURL(file);
        const im = new Image();
        im.onload = () => { URL.revokeObjectURL(u); res(im); };
        im.onerror = () => rej(new Error('Image illisible'));
        im.src = u;
      });
      const M = 1600;
      const k = Math.min(1, M / Math.max(bmp.naturalWidth, bmp.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.naturalWidth * k); c.height = Math.round(bmp.naturalHeight * k);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Compression impossible'))), 'image/jpeg', 0.82));
    },
    async add(file) {
      const blob = await img.compress(file);
      const id = uid();
      await img.put(id, blob, false);
      return id;
    },
    // URL affichable (cache local, sinon téléchargement depuis le cloud)
    async url(id) {
      if (urls[id]) return urls[id];
      let r = await img.get(id);
      if (!r && JT.sync && JT.sync.enabled()) {
        try {
          const blob = await JT.sync.downloadImage(id);
          if (blob) { await img.put(id, blob, true); r = { blob }; }
        } catch (e) {}
      }
      if (!r) return null;
      urls[id] = URL.createObjectURL(r.blob);
      return urls[id];
    },
  };
  S.img = img;

  load();
  JT.store = S;

  /* Aide de repliage / dépliage (compact par défaut sur mobile <= 760 px) */
  const foldState = {};
  const isMobile = () => typeof window !== 'undefined' && window.innerWidth <= 760;
  function foldIsOpen(key, defDesktop = true, defMobile = false) {
    if (Object.prototype.hasOwnProperty.call(foldState, key)) return !!foldState[key];
    return isMobile() ? !!defMobile : !!defDesktop;
  }
  function foldToggle(el, key, defDesktop = true, defMobile = false) {
    const card = el && el.closest('.fold-card');
    const next = !foldIsOpen(key, defDesktop, defMobile);
    foldState[key] = next;
    if (card) {
      card.classList.toggle('is-open', next);
      const btn = card.querySelector('.fold-head');
      if (btn) btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    }
    return next;
  }
  function foldSetAll(selector, keys, open) {
    keys.forEach((k) => { foldState[k] = !!open; });
    document.querySelectorAll(selector).forEach((card) => {
      card.classList.toggle('is-open', !!open);
      const btn = card.querySelector('.fold-head');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  function foldWrap(key, headHtml, compactHtml, bodyHtml, clsCard, defDesktop = true, defMobile = false, attrs = '') {
    const open = foldIsOpen(key, defDesktop, defMobile);
    const chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return '<div class="' + (clsCard || 'card') + ' fold-card' + (open ? ' is-open' : '') + '"' + (attrs ? ' ' + attrs : '') + '>' +
      '<button type="button" class="fold-head" data-fold="' + key.replace(/"/g, '&quot;') + '" data-dd="' + (defDesktop ? '1' : '0') + '" data-dm="' + (defMobile ? '1' : '0') + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<div class="fold-bar"><div class="fold-main">' + headHtml + '</div>' + chev + '</div>' +
      (compactHtml ? '<div class="fold-compact">' + compactHtml + '</div>' : '') +
      '</button>' +
      '<div class="fold-wrap"><div class="fold-inner">' + bodyHtml + '</div></div></div>';
  }
  JT.fold = { isMobile, isOpen: foldIsOpen, toggle: foldToggle, setAll: foldSetAll, wrap: foldWrap };
})();
