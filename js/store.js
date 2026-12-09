/* Stockage local : localStorage (données) + IndexedDB (images) */
(function () {
  const JT = (window.JT = window.JT || {});
  const KEY = 'jt:v2', KEY_V1 = 'jt:v1', KEY_SET = 'jt:set';
  const DEF_ASSETS = ['XAUUSD', 'NAS100', 'GER40', 'DOWJONES', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD'];
  const DEF_CONFS = ['Zone d\'inducement', 'IPA', 'Support', 'Résistance'];
  const DEF_MOTIFS = ['Peur de perdre le gain latent', 'Annonce / news', 'Zone ou structure cassée', 'Fin de session', 'Gestion trop prudente', 'Autre'];

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const now = () => Date.now();

  /* ---------- Réglages propres à l'appareil (non synchronisés) ---------- */
  let settings = { theme: 'taupe', url: '', key: '', auth: null, last: 0, imgDelQ: [] };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY_SET) || '{}')); } catch (e) {}
  const saveSettings = () => localStorage.setItem(KEY_SET, JSON.stringify(settings));

  /* ---------- Données ---------- */
  let data = { v: 2, trades: [], assets: DEF_ASSETS.slice(), confs: DEF_CONFS.slice(), motifs: DEF_MOTIFS.slice(), cfgUa: 0, tomb: {} };

  function numOrNull(v) { const n = JT.calc.num(v); return n === null ? null : n; }
  function normTrade(t) {
    return {
      id: t.id || uid(), d: t.d || '', h: t.h || '', s: t.s || '',
      en: t.en, st: t.st, tp: t.tp === undefined ? null : t.tp, ex: t.ex === undefined ? null : t.ex,
      pt: Array.isArray(t.pt) ? t.pt : [], be: !!t.be, bo: t.be ? t.bo || 'v' : null,
      c: Array.isArray(t.c) ? t.c : [], pl: t.pl === true ? true : t.pl === false ? false : null,
      im: Array.isArray(t.im) ? t.im : [], nt: t.nt || '', demo: !!t.demo, ua: t.ua || 0,
      // Potentiel non réalisé (n'entre jamais dans le R réalisé)
      mfe: numOrNull(t.mfe), rp: numOrNull(t.rp), mo: t.mo || '', pp: t.pp === 'oui' || t.pp === 'non' ? t.pp : '', an: t.an || '',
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
      if (Array.isArray(j.assets) && j.assets.length) data.assets = j.assets;
      const cf = j.confs || j.conf || j.confluences;
      if (Array.isArray(cf) && cf.length) data.confs = cf;
      if (Array.isArray(j.motifs) && j.motifs.length) data.motifs = j.motifs;
      data.cfgUa = j.cfgUa || 0;
      data.tomb = j.tomb || {};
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
    uid, DEF_ASSETS, DEF_CONFS,
    get settings() { return settings; },
    saveSettings,
    get trades() { return data.trades; },
    get assets() { return data.assets; },
    get confs() { return data.confs; },
    get motifs() { return data.motifs; },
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
    setConfig(assets, confs, motifs) {
      data.assets = assets; data.confs = confs; if (motifs) data.motifs = motifs; data.cfgUa = now(); changed();
    },
    /* Remplacement complet (restauration) */
    replaceAll(j) {
      const t0 = now();
      const incoming = (j.trades || []).map(normTrade);
      const ids = new Set(incoming.map((t) => t.id));
      data.trades.forEach((t) => { if (!ids.has(t.id)) { data.tomb[t.id] = t0; (t.im || []).forEach((im) => S.img.remove(im)); } });
      incoming.forEach((t) => { t.ua = t0; delete data.tomb[t.id]; });
      data.trades = incoming;
      if (Array.isArray(j.assets) && j.assets.length) data.assets = j.assets;
      const cf = j.confs || j.confluences;
      if (Array.isArray(cf) && cf.length) data.confs = cf;
      if (Array.isArray(j.motifs) && j.motifs.length) data.motifs = j.motifs;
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
      return JSON.stringify({ app: 'jt', v: 2, assets: data.assets, confs: data.confs, motifs: data.motifs, trades: data.trades.map((t) => { const c = Object.assign({}, t); delete c.ua; return c; }) }, null, 1);
    },

    /* ----- pour la synchronisation ----- */
    localItems() {
      const m = {};
      data.trades.forEach((t) => (m['trade:' + t.id] = { kind: 'trade', id: t.id, ua: t.ua || 0, del: false, data: t }));
      Object.keys(data.tomb).forEach((id) => (m['trade:' + id] = { kind: 'trade', id, ua: data.tomb[id], del: true, data: null }));
      m['config:main'] = { kind: 'config', id: 'main', ua: data.cfgUa || 0, del: false, data: { assets: data.assets, confs: data.confs, motifs: data.motifs } };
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
        } else if (it.kind === 'config' && it.data) {
          if (Array.isArray(it.data.assets)) data.assets = it.data.assets;
          if (Array.isArray(it.data.confs)) data.confs = it.data.confs;
          if (Array.isArray(it.data.motifs)) data.motifs = it.data.motifs;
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
})();
