(async function () {
  'use strict';
  const C = window.KODEX;
  const ready = !C.url.includes('DEIN-') && !C.key.includes('DEIN-');
  const LINKS = ['discord', 'telegram', 'btc', 'eth', 'ltc', 'sol', 'instagram', 'tiktok', 'youtube', 'twitch', 'github', 'steam', 'spotify', 'x', 'website'];
  const COPY = ['btc', 'eth', 'ltc', 'sol'];
  const EMPTY = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#151515"/><text x="300" y="420" font-size="220" fill="#555" text-anchor="middle">?</text></svg>');

  let rows = [];
  if (ready) {
    try {
      const r = await fetch(C.url + '/rest/v1/profiles?select=*', { headers: { apikey: C.key }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(await r.text());
      rows = await r.json();
    } catch (e) { console.error('Supabase:', e); }
  }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  const SLOTS = [1, 2, 3, 4, 5];
  // Platz 5 (oben im Himmel): Lenny mit dem Song von twentythree, bis im Admin etwas anderes gespeichert ist
  const tt = rows.find((r) => r.slot === 2) || {};
  const DEFAULTS = { 5: { name: 'Lenny', image_url: 'images/lenny.png', focus: 0.75, mp3_url: tt.mp3_url, cover_url: tt.cover_url, song_title: tt.song_title, links: { discord: 'bjtcoins' } } };

  window.KODEX_PEOPLE = SLOTS.map((slot) => {
    const d = rows.find((r) => r.slot === slot) || DEFAULTS[slot] || {};
    return { profile: 'slot' + slot, name: d.name || 'leer ' + slot, tagline: d.tagline, img: d.image_url || EMPTY, focus: d.focus, mp3: d.mp3_url, cover: d.cover_url, song: d.song_title, links: d.links || {} };
  });

  window.KODEX_PEOPLE.forEach((p) => {
    const view = el('div', 'profile-view');
    view.id = 'profile-' + p.profile;
    view.innerHTML = '<div class="profile-card"><img class="card-image" alt="" draggable="false"><div class="track-progress"><div class="track-progress-bar"><div class="track-progress-fill"></div></div><div class="track-time">0:00 / 0:00</div></div></div><div class="profile-info"></div>';
    view.querySelector('img').src = p.img;
    if (p.focus !== undefined) view.querySelector('img').style.objectPosition = p.focus * 100 + '% 50%';
    const info = view.querySelector('.profile-info');
    info.append(el('h2', 'profile-name', p.name), el('p', 'profile-tagline', p.tagline));
    if (p.mp3) {
      const song = el('div', 'song');
      if (p.cover) { const i = el('img'); i.src = p.cover; i.alt = ''; song.append(i); }
      song.append(el('span', '', p.song || 'mp3'));
      info.append(song);
    }
    const list = el('div', 'profile-links');
    LINKS.forEach((key) => {
      const v = p.links[key];
      if (!v) return;
      const a = el('a', '', key);
      if (!COPY.includes(key) && /^https?:\/\//i.test(v)) {
        a.href = v; a.target = '_blank'; a.rel = 'noopener noreferrer';
      } else {
        a.href = '#'; a.className = 'copy-link'; a.dataset.copy = v;
      }
      list.append(a);
    });
    info.append(list);
    document.getElementById('profiles').append(view);
  });

  const app = document.createElement('script');
  app.src = 'js/app.js';
  document.body.append(app);

  // ---------- Admin ----------
  let token = null;
  let box = null;

  async function api(path, opt = {}) {
    const headers = { apikey: C.key, ...(token && { Authorization: 'Bearer ' + token }), ...opt.headers };
    const r = await fetch(C.url + path, { ...opt, headers });
    const text = await r.text();
    if (!r.ok) throw new Error(text || r.status);
    return text ? JSON.parse(text) : null;
  }

  async function upload(file, slot) {
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `slot${slot}/${crypto.randomUUID()}.${ext}`;
    await api('/storage/v1/object/media/' + path, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    return `${C.url}/storage/v1/object/public/media/${path}`;
  }

  const button = (text, fn) => { const b = el('button', '', text); b.type = 'button'; b.onclick = fn; return b; };
  function field(label, type, value, accept) {
    const l = el('label', '', label), i = el('input');
    i.type = type;
    if (accept) i.accept = accept;
    if (value) i.value = value;
    l.append(i);
    return [l, i];
  }

  function close() {
    box.remove(); box = null; token = null;
  }

  function open() {
    if (box) return;
    box = el('div'); box.id = 'admin';
    // Tasten im Panel nicht an die 3D-Seite weitergeben
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    const inner = el('div', 'box'); box.append(inner); document.body.append(box);
    login(inner);
  }

  function login(inner) {
    const [label, input] = field('Admin-Code', 'password');
    const msg = el('p');
    const go = async () => {
      if (!ready) { msg.textContent = 'Zuerst js/config.js mit deinen Supabase-Daten ausfüllen.'; return; }
      try {
        const r = await api('/auth/v1/token?grant_type=password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: C.adminEmail, password: input.value }) });
        token = r.access_token;
        editor(inner, 1);
      } catch (e) { msg.textContent = 'Login fehlgeschlagen. Code falsch oder Admin-User fehlt.'; }
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    inner.replaceChildren(label, button('Einloggen', go), button('Schließen', close), msg);
    input.focus();
  }

  async function editor(inner, slot) {
    let all;
    try { all = await api('/rest/v1/profiles?select=*'); }
    catch (e) { inner.append(el('p', '', 'Fehler: ' + e.message)); return; }
    const d = all.find((r) => r.slot === slot) || DEFAULTS[slot] || {};
    const tabs = el('div', 'row');
    SLOTS.forEach((n) => {
      const who = all.find((r) => r.slot === n);
      tabs.append(button((n === slot ? '● ' : '') + (who ? who.name : 'Platz ' + n), () => editor(inner, n)));
    });
    const name = field('Name', 'text', d.name);
    name[1].maxLength = 24;
    const tag = field('Spruch', 'text', d.tagline);
    const img = field('Profilbild (leer lassen = behalten)', 'file', '', 'image/png,image/jpeg,image/webp,image/gif');
    const mp3 = field('MP3 (leer lassen = behalten)', 'file', '', 'audio/mpeg');
    const cover = field('Eigenes Bild zur MP3', 'file', '', 'image/png,image/jpeg,image/webp,image/gif');
    const song = field('Songtitel', 'text', d.song_title);
    const links = LINKS.map((k) => [k, field(k + (COPY.includes(k) ? ' Adresse' : k === 'discord' ? ' (Name oder https-Link)' : ' (https-Link)'), 'text', (d.links || {})[k])]);
    const msg = el('p');
    const save = button('Speichern', async () => {
      if (!name[1].value.trim()) { msg.textContent = 'Name fehlt.'; return; }
      save.disabled = true; msg.textContent = 'Lädt hoch …';
      try {
        const pick = async (input, old) => (input.files[0] ? upload(input.files[0], slot) : old || null);
        const row = {
          slot, name: name[1].value.trim(), tagline: tag[1].value.trim(), song_title: song[1].value.trim(),
          image_url: await pick(img[1], d.image_url), mp3_url: await pick(mp3[1], d.mp3_url), cover_url: await pick(cover[1], d.cover_url),
          links: Object.fromEntries(links.map(([k, f]) => [k, f[1].value.trim()]).filter(([, v]) => v))
        };
        await api('/rest/v1/profiles?on_conflict=slot', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(row) });
        msg.textContent = 'Gespeichert. Seite neu laden, um es zu sehen.';
      } catch (e) { msg.textContent = 'Fehler: ' + e.message; }
      save.disabled = false;
    });
    let sure = false;
    const del = button('Person entfernen', async () => {
      if (!sure) { sure = true; del.textContent = 'Wirklich entfernen?'; return; }
      try { await api('/rest/v1/profiles?slot=eq.' + slot, { method: 'DELETE' }); editor(inner, slot); }
      catch (e) { msg.textContent = 'Fehler: ' + e.message; }
    });
    const actions = el('div', 'row');
    actions.append(save, del, button('Neu laden', () => location.reload()), button('Schließen', close));
    inner.replaceChildren(tabs, name[0], tag[0], img[0], mp3[0], cover[0], song[0], ...links.map(([, f]) => f[0]), actions, msg);
  }

  document.getElementById('adminHit').addEventListener('click', open);
})();
