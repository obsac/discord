/* Casino DB – zwei Modi (automatisch gewählt über db-config.js):
   A) Supabase (supabaseUrl + supabaseKey gesetzt): kein Token nötig, PIN wird auf dem Server geprüft,
      Änderungen sind sofort für alle sichtbar.
   B) GitHub (Fallback): nutzt das GitHub-Repo selbst als Datenbank.
   Lesen:   members.json von GitHub Pages (Admin mit Token: frisch direkt über die GitHub-API).
   Schreiben: Admin-Bereich -> "Speichern" committet members.json per GitHub-API ins Repo.
   Die Seite ruft weiterhin /api/members auf; dieser Layer fängt das ab (kein Server nötig). */
(function () {
  'use strict';
  const CFG = Object.assign({ owner: '', repo: '', branch: '', file: 'members.json', pinHash: '', supabaseUrl: '', supabaseKey: '' }, window.CASINO_DB_CONFIG || {});
  const SB_URL = String(CFG.supabaseUrl || '').trim().replace(/\/+$/, '');
  const SB_KEY = String(CFG.supabaseKey || '').trim();
  const SB = !!(SB_URL && SB_KEY);
  const realFetch = window.fetch.bind(window);
  const TOKEN_KEY = 'casino-gh-token';
  const MAX_BYTES = 8 * 1024 * 1024;

  /* ---------- helpers ---------- */
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  const notify = m => { try { if (typeof window.toast === 'function') return window.toast(m); } catch (e) {} alert(m); };
  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } };
  const setToken = t => { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) {} };
  const clearToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} };

  function toB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  /* compact SHA-256 (works on http/file too, where crypto.subtle is missing) */
  function sha256(str) {
    const K = [], H = [];
    for (let n = 2, c = 0; c < 64; n++) {
      let p = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
      if (!p) continue;
      if (c < 8) H[c] = (Math.pow(n, 1 / 2) % 1 * 4294967296) | 0;
      K[c++] = (Math.pow(n, 1 / 3) % 1 * 4294967296) | 0;
    }
    const ror = (x, n) => (x >>> n) | (x << (32 - n));
    const u = new TextEncoder().encode(str), l = u.length, len = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(len); m.set(u); m[l] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(len - 8, Math.floor(l * 8 / 4294967296)); dv.setUint32(len - 4, (l * 8) >>> 0);
    let h = H.slice();
    const w = new Array(64);
    for (let o = 0; o < len; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h = [h[0] + a | 0, h[1] + b | 0, h[2] + c | 0, h[3] + d | 0, h[4] + e | 0, h[5] + f | 0, h[6] + g | 0, h[7] + hh | 0];
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const pinOK = pin => !CFG.pinHash || sha256(String(pin == null ? '' : pin)) === String(CFG.pinHash).toLowerCase();

  /* ---------- repo + GitHub API ---------- */
  function repoId() {
    let owner = CFG.owner, repo = CFG.repo;
    const host = location.hostname;
    if ((!owner || !repo) && /\.github\.io$/i.test(host)) {
      owner = owner || host.split('.')[0];
      const first = location.pathname.split('/').filter(Boolean)[0];
      repo = repo || (first && !/\.[a-z0-9]+$/i.test(first) ? first : host);
    }
    return owner && repo ? { owner, repo } : null;
  }
  const refQ = () => CFG.branch ? '?ref=' + encodeURIComponent(CFG.branch) : '';
  const filePath = id => `/repos/${id.owner}/${id.repo}/contents/${CFG.file.split('/').map(encodeURIComponent).join('/')}`;

  function gh(method, path, token, body, accept) {
    const headers = { 'Accept': accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    return realFetch('https://api.github.com' + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  }
  async function apiErr(r) {
    let m = '';
    try { m = (await r.json()).message || ''; } catch (e) {}
    const e = new Error(r.status + (m ? ' – ' + m : ''));
    e.status = r.status;
    return e;
  }

  async function commit(id, token, text) {
    const url = filePath(id);
    for (let attempt = 0; attempt < 2; attempt++) {
      let sha;
      const g = await gh('GET', url + refQ(), token, null, 'application/vnd.github.object+json');
      if (g.ok) sha = (await g.json()).sha;
      else if (g.status !== 404) throw await apiErr(g);
      const body = { message: 'Update ' + CFG.file + ' (Admin)', content: toB64(text) };
      if (sha) body.sha = sha;
      if (CFG.branch) body.branch = CFG.branch;
      const p = await gh('PUT', url, token, body);
      if (p.ok) return;
      if ((p.status === 409 || p.status === 422) && attempt === 0) continue; // sha veraltet -> nochmal
      throw await apiErr(p);
    }
    throw new Error('Konflikt – bitte nochmal speichern');
  }

  /* ---------- token dialog (nutzt die Modal-Styles der Seite) ---------- */
  function askToken() {
    return new Promise(resolve => {
      const d = document.createElement('div');
      d.className = 'modal open';
      d.style.zIndex = 400;
      d.innerHTML = '<div class="mbox" style="width:min(440px,100%)"><h3>GitHub Token</h3>' +
        '<p class="hint" style="margin:0 0 14px">Einmalig nötig, um Änderungen ins Repo zu speichern. Fine-grained Token nur für dieses Repo mit „Contents: Read and write“. Bleibt nur in diesem Browser.</p>' +
        '<input type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" style="letter-spacing:normal;font-size:13px;text-align:left">' +
        '<div class="mrow"><button type="button" class="abtn ghost" data-ok="0">Abbrechen</button><button type="button" class="abtn" data-ok="1">Speichern</button></div></div>';
      document.body.appendChild(d);
      const inp = d.querySelector('input');
      const done = v => { d.remove(); resolve(v); };
      d.addEventListener('click', e => { const b = e.target.closest('[data-ok]'); if (b) done(b.dataset.ok === '1' ? inp.value.trim() : ''); });
      inp.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') done(inp.value.trim());
        else if (e.key === 'Escape') done('');
      });
      setTimeout(() => inp.focus(), 30);
    });
  }

  /* ---------- Supabase-Modus ---------- */
  function sb(path, opts) {
    const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (/^eyJ/.test(SB_KEY)) headers.Authorization = 'Bearer ' + SB_KEY; // alter JWT-Key; neue sb_publishable_-Keys brauchen das nicht
    return realFetch(SB_URL + '/rest/v1/' + path, Object.assign({ cache: 'no-store', headers }, opts));
  }
  async function sbGet() {
    try {
      const r = await sb('casino_kv?key=eq.members&select=value');
      if (r.ok) {
        const rows = await r.json();
        if (Array.isArray(rows) && rows[0] && Array.isArray(rows[0].value)) return json(rows[0].value);
        if (Array.isArray(rows) && !rows.length) return json([]);
      }
    } catch (e) {}
    return staticGet(); // Datenbank nicht erreichbar -> members.json als Notnagel
  }
  async function sbPost(b) {
    const pin = String(b.pin == null ? '' : b.pin);
    try {
      if (b.check) {
        const r = await sb('rpc/casino_check_pin', { method: 'POST', body: JSON.stringify({ p_pin: pin }) });
        if (!r.ok) return json({ error: 'unavailable' }, 503);
        return (await r.json()) === true ? json({ ok: true }) : json({ error: 'wrong pin' }, 401);
      }
      if (!Array.isArray(b.members)) return json({ error: 'bad data' }, 400);
      if (JSON.stringify(b.members).length > MAX_BYTES) { notify('Zu groß – bitte kleinere Bilder verwenden.'); return json({ error: 'too large' }, 413); }
      const r = await sb('rpc/casino_save_members', { method: 'POST', body: JSON.stringify({ p_pin: pin, p_members: b.members }) });
      if (!r.ok) {
        let m = '';
        try { m = (await r.json()).message || ''; } catch (e) {}
        notify('Datenbank-Fehler: ' + (m || r.status));
        return json({ error: m || 'db error' }, 502);
      }
      if ((await r.json()) === true) { notify('Gespeichert – jetzt für alle sichtbar.'); return json({ ok: true }); }
      return json({ error: 'wrong pin' }, 401);
    } catch (e) {
      notify('Keine Verbindung zur Datenbank.');
      return json({ error: 'offline' }, 503);
    }
  }

  async function staticGet() { // members.json von GitHub Pages
    try {
      const r = await realFetch(CFG.file + '?v=' + Date.now(), { cache: 'no-store' });
      if (r.ok) { const d = await r.json(); if (Array.isArray(d)) return json(d); }
    } catch (e) {}
    return json({ error: 'unavailable' }, 503);
  }

  /* ---------- /api/members ---------- */
  async function handleGet() {
    if (SB) return sbGet();
    const id = repoId(), token = getToken();
    if (id && token) {
      try { // Admin: immer die frische Version direkt von GitHub
        const r = await gh('GET', filePath(id) + refQ(), token, null, 'application/vnd.github.raw+json');
        if (r.ok) { const d = JSON.parse(await r.text()); if (Array.isArray(d)) return json(d); }
        else if (r.status === 401) clearToken();
      } catch (e) {}
    }
    return staticGet();
  }

  async function handlePost(init) {
    let b;
    try { b = JSON.parse(init && init.body); } catch (e) { return json({ error: 'bad request' }, 400); }
    if (SB) return sbPost(b);
    if (!pinOK(b.pin)) return json({ error: 'wrong pin' }, 401);
    if (b.check) return json({ ok: true });
    if (!Array.isArray(b.members)) return json({ error: 'bad data' }, 400);
    const text = JSON.stringify(b.members, null, 2) + '\n';
    if (text.length > MAX_BYTES) { notify('Zu groß – bitte kleinere Bilder verwenden.'); return json({ error: 'too large' }, 413); }
    const id = repoId();
    if (!id) { notify('Repo nicht erkannt – owner/repo in db-config.js eintragen.'); return json({ error: 'no repo' }, 503); }
    let token = getToken();
    if (!token) {
      token = await askToken();
      if (!token) { notify('Ohne Token nur lokal gespeichert.'); return json({ error: 'no token' }, 503); }
    }
    try {
      await commit(id, token, text);
      setToken(token);
      notify('In GitHub gespeichert – in ca. 1 Min. für alle live.');
      return json({ ok: true });
    } catch (e) {
      if (e.status === 401 || e.status === 403 || e.status === 404) clearToken();
      notify('GitHub-Fehler: ' + e.message + (e.status === 404 ? ' (Token ohne Zugriff aufs Repo?)' : ''));
      return json({ error: e.message }, 502);
    }
  }

  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/(^|\/)api\/members(\?|$)/.test(url)) return realFetch(input, init);
    return ((init && init.method) || 'GET').toUpperCase() === 'POST' ? handlePost(init) : handleGet();
  };
  window.CasinoDB = { sha256, repoId, mode: SB ? 'supabase' : 'github' };
})();
