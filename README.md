# Casino – GitHub Pages

Statische Seite, läuft komplett auf GitHub Pages. Die Datenbank ist `members.json` in diesem Repo.

## Hochladen
1. Neues Repo auf GitHub anlegen (public).
2. **Den Inhalt** dieses Ordners hochladen (nicht den Ordner selbst), inklusive der Datei `.nojekyll`.
3. Repo → **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
4. Nach ca. 1 Minute ist die Seite unter `https://DEINNAME.github.io/REPONAME/` online.

## Datenbank (members.json)
- Besucher laden die Mitglieder aus `members.json`.
- Im Admin-Bereich (unsichtbarer Button oben rechts + PIN) wird beim **Speichern** `members.json` per GitHub-API ins Repo committet. Nach ca. 1 Minute sehen es alle.
- Beim ersten Speichern fragt die Seite nach einem **GitHub-Token**. Er bleibt nur in deinem Browser.

### Token erstellen (einmalig)
GitHub → Profilbild → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
- Repository access: **Only select repositories** → dein Casino-Repo
- Permissions → Repository permissions → **Contents: Read and write**
- Token kopieren (`github_pat_…`) und beim Speichern einfügen. Nie ins Repo hochladen.

### PIN ändern
Standard-PIN ist der alte (77708). Neuen setzen:
```
printf '%s' 'NEUERPIN' | sha256sum
```
Den Hash in `db-config.js` bei `pinHash` eintragen. Der PIN schützt nur das Admin-Fenster; wirklich schreiben kann nur, wer den Token hat.

### Eigene Domain
Die Domain steht in der Datei `CNAME` (`kodex.lol`), Repo-Konto und -Name in `db-config.js` (`obsac` / `discord`). Bei einer anderen Domain oder einem anderen Repo beides anpassen.

## Musik
`media/skin.mp3` austauschen (Dateiname beibehalten) oder in `music.js` bei `SONG` den Pfad ändern.

## Hinweise
- Jedes Speichern ist ein Commit. Bilder werden beim Upload verkleinert, trotzdem lieber kleine Bilder nehmen.
- `index.html` lädt `bg.js` und `sign.js`. Beide Dateien waren nicht im Zip. Die Seite läuft auch ohne.
