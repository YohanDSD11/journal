/* Synchronisation cloud (Supabase) : sans bibliothèque, uniquement fetch.
   Hors-ligne d'abord : tout fonctionne en local, la synchro se fait quand c'est possible. */
(function () {
  const JT = (window.JT = window.JT || {});
  const st = JT.store;
  const cfg = () => window.JT_CONFIG || {};
  // Accepte aussi une adresse collée avec « /rest/v1/ » à la fin
  const url = () => (st.settings.url || cfg().supabaseUrl || '').replace(/\/(rest|auth|storage)\/v1.*$/, '').replace(/\/+$/, '');
  const key = () => st.settings.key || cfg().supabaseKey || '';
  const BUCKET = 'captures';

  let state = { status: 'off', msg: '' }; // off | idle | sync | error | offline
  let running = false, again = false, timer = null;

  function setState(status, msg) {
    state = { status, msg: msg || '' };
    window.dispatchEvent(new CustomEvent('jt:syncstate'));
  }
  const configured = () => !!(url() && key());
  const auth = () => st.settings.auth;
  const enabled = () => configured() && !!auth();

  async function authCall(path, body) {
    const r = await fetch(url() + '/auth/v1/' + path, {
      method: 'POST',
      headers: { apikey: key(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      let m = j.error_description || j.msg || j.message || 'Erreur ' + r.status;
      if (/Invalid login/i.test(m)) m = 'E-mail ou mot de passe incorrect.';
      if (/Email not confirmed/i.test(m)) m = 'Confirme d\'abord ton adresse e-mail (lien reçu par mail).';
      if (/already registered/i.test(m)) m = 'Ce compte existe déjà : utilise « Se connecter ».';
      if (/at least 6/i.test(m)) m = 'Mot de passe trop court (6 caractères minimum).';
      throw new Error(m);
    }
    return j;
  }
  function setSession(j) {
    st.settings.auth = {
      access: j.access_token, refresh: j.refresh_token,
      exp: Date.now() + (j.expires_in || 3600) * 1000,
      uid: j.user && j.user.id, email: j.user && j.user.email,
    };
    st.saveSettings();
  }
  async function refresh() {
    const a = auth();
    if (!a) throw new Error('Non connecté');
    try {
      const j = await authCall('token?grant_type=refresh_token', { refresh_token: a.refresh });
      setSession(j);
    } catch (e) {
      if (navigator.onLine && /invalid|expired|not found|revoked/i.test(e.message)) { st.settings.auth = null; st.saveSettings(); }
      throw e;
    }
  }
  async function token() {
    if (!auth()) throw new Error('Non connecté');
    if (auth().exp - Date.now() < 60000) await refresh();
    return auth().access;
  }
  async function api(path, opt = {}, retry = true) {
    const tk = await token();
    const headers = Object.assign({ apikey: key(), Authorization: 'Bearer ' + tk }, opt.headers || {});
    let body = opt.body;
    if (body !== undefined && !(body instanceof Blob) && typeof body !== 'string') {
      body = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    }
    const r = await fetch(url() + path, { method: opt.method || 'GET', headers, body });
    if (r.status === 401 && retry) { await refresh(); return api(path, opt, false); }
    if (!r.ok) {
      let m = '';
      try { const j = await r.clone().json(); m = j.message || j.error || ''; } catch (e) {}
      const err = new Error(m || 'Erreur ' + r.status);
      err.status = r.status;
      throw err;
    }
    return r;
  }

  async function fetchAll(q) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const r = await api('/rest/v1/' + q, { headers: { Range: from + '-' + (from + 999), 'Range-Unit': 'items' } });
      const rows = await r.json();
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out;
  }

  async function run() {
    if (!enabled()) { setState(configured() ? 'off' : 'off', configured() ? 'Non connecté' : ''); return; }
    if (!navigator.onLine) { setState('offline', 'Hors ligne'); return; }
    if (running) { again = true; return; }
    running = true;
    setState('sync');
    try {
      const uid = auth().uid;
      const meta = await fetchAll('items?select=kind,id,ua,del&user_id=eq.' + uid);
      const remote = {};
      meta.forEach((m) => (remote[m.kind + ':' + m.id] = m));
      const local = st.localItems();

      const toPull = [], toPush = [];
      Object.keys(remote).forEach((k) => { if (!local[k] || remote[k].ua > local[k].ua) toPull.push(remote[k]); });
      Object.keys(local).forEach((k) => {
        const l = local[k];
        if (!remote[k]) { if (!(l.kind === 'config' && !l.ua)) toPush.push(l); }
        else if (l.ua > remote[k].ua) toPush.push(l);
      });

      // Récupération
      const pulled = [];
      for (let i = 0; i < toPull.length; i += 50) {
        const chunk = toPull.slice(i, i + 50);
        const ids = chunk.map((m) => '"' + m.id.replace(/"/g, '') + '"').join(',');
        const rows = await fetchAll('items?select=kind,id,ua,del,data&user_id=eq.' + uid + '&id=in.(' + encodeURIComponent(ids) + ')');
        pulled.push(...rows);
      }
      if (pulled.length) st.applyRemote(pulled);

      // Envoi : images d'abord, puis données
      for (const id of await st.img.pending()) {
        const rec = await st.img.get(id);
        if (!rec) continue;
        await api('/storage/v1/object/' + BUCKET + '/' + uid + '/' + id + '.jpg', {
          method: 'POST', body: rec.blob, headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
        });
        await st.img.markUp(id);
      }
      for (let i = 0; i < toPush.length; i += 100) {
        const rows = toPush.slice(i, i + 100).map((l) => ({ user_id: uid, kind: l.kind, id: l.id, ua: l.ua, del: l.del, data: l.data }));
        await api('/rest/v1/items?on_conflict=user_id,kind,id', {
          method: 'POST', body: rows, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        });
      }
      // Suppressions d'images en attente
      const q = (st.settings.imgDelQ || []).slice();
      for (const id of q) {
        try { await api('/storage/v1/object/' + BUCKET + '/' + uid + '/' + id + '.jpg', { method: 'DELETE' }); } catch (e) { if (e.status && e.status !== 404 && e.status < 500) {} else if (!e.status) throw e; }
        st.settings.imgDelQ = st.settings.imgDelQ.filter((x) => x !== id);
      }
      st.settings.last = Date.now();
      st.saveSettings();
      setState('idle');
    } catch (e) {
      console.warn('Synchro :', e);
      setState(navigator.onLine ? 'error' : 'offline', e.message);
    } finally {
      running = false;
      if (again) { again = false; schedule(500); }
    }
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(run, ms === undefined ? 1500 : ms);
  }

  const sync = {
    get state() { return state; },
    configured, enabled,
    get email() { return auth() && auth().email; },
    get last() { return st.settings.last; },
    run: () => run(),
    async signIn(email, password) {
      setSession(await authCall('token?grant_type=password', { email, password }));
      schedule(100);
    },
    async signUp(email, password) {
      const j = await authCall('signup', { email, password });
      if (j.access_token) { setSession(j); schedule(100); return 'ok'; }
      return 'confirm';
    },
    signOut() { st.settings.auth = null; st.saveSettings(); setState('off'); },
    async downloadImage(id) {
      const uid = auth().uid;
      const r = await api('/storage/v1/object/authenticated/' + BUCKET + '/' + uid + '/' + id + '.jpg');
      return r.blob();
    },
    setConnection(u, k) {
      st.settings.url = (u || '').trim(); st.settings.key = (k || '').trim(); st.saveSettings();
    },
  };
  JT.sync = sync;

  window.addEventListener('jt:change', () => schedule());
  window.addEventListener('online', () => schedule(300));
  window.addEventListener('offline', () => enabled() && setState('offline', 'Hors ligne'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  setInterval(() => { if (document.visibilityState === 'visible') run(); }, 60000);
  setState(configured() ? (auth() ? 'idle' : 'off') : 'off');
  schedule(800);
})();
