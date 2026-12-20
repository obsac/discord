# Casino – GitHub Pages

Statische Seite auf GitHub Pages. Die Mitglieder liegen in einer Datenbank (Supabase) oder alternativ in `members.json`.

## Hochladen
1. Neues Repo auf GitHub anlegen (public).
2. **Den Inhalt** dieses Ordners hochladen (nicht den Ordner selbst), inklusive der Datei `.nojekyll`.
3. Repo → **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
4. Nach ca. 1 Minute ist die Seite unter `https://DEINNAME.github.io/REPONAME/` online.

## Datenbank
Es gibt zwei Modi. Welcher aktiv ist, steht in `db-config.js`.

### Modus 1: Supabase (empfohlen, kein Token nötig)
Alles, was im Admin-Bereich gespeichert wird, ist sofort für alle sichtbar. Der PIN wird auf dem Server geprüft (nach 5 Fehlversuchen 15 Minuten gesperrt).
1. Auf supabase.com kostenlos registrieren und ein neues Projekt anlegen.
2. Im Projekt **SQL Editor → New query**. Den Inhalt von `supabase-setup.sql` einfügen (diese Datei NICHT ins Repo hochladen), vorher `DEIN_PIN_HIER` durch deinen neuen Admin-PIN ersetzen, dann **Run**.
3. In den Projekt-Einstellungen unter **API** die **Project URL** und den **Publishable (anon) Key** kopieren.
4. In `db-config.js` bei `supabaseUrl` und `supabaseKey` eintragen und committen.

Der Publishable/anon Key darf öffentlich sein, er kann nur lesen und die zwei PIN-geschützten Funktionen aufrufen. Niemals den `secret`/`service_role` Key eintragen.
PIN ändern: im SQL Editor `update public.casino_admin set pin_hash = encode(extensions.digest('NEUER_PIN','sha256'),'hex'), fails = 0, locked_until = null;`

### Modus 2: GitHub (Fallback, wenn Supabase-Felder leer sind)
`members.json` im Repo ist die Datenbank. Beim Speichern committet die Seite per GitHub-API und fragt dafür einmalig nach einem Token (Fine-grained, nur dieses Repo, **Contents: Read and write**). Änderungen sind nach ca. 1 Minute live.

### Eigene Domain
Die Domain steht in der Datei `CNAME` (`kodex.lol`), Repo-Konto und -Name in `db-config.js` (`obsac` / `discord`). Bei einer anderen Domain oder einem anderen Repo beides anpassen.

## Musik
`media/skin.mp3` austauschen (Dateiname beibehalten) oder in `music.js` bei `SONG` den Pfad ändern.

## Hinweise
- Jedes Speichern ist ein Commit. Bilder werden beim Upload verkleinert, trotzdem lieber kleine Bilder nehmen.
- `index.html` lädt `bg.js` und `sign.js`. Beide Dateien waren nicht im Zip. Die Seite läuft auch ohne.
