/* Einstellungen für die GitHub-Datenbank (db.js).
   owner / repo: leer lassen – werden bei *.github.io automatisch erkannt.
   Nur eintragen, wenn du eine eigene Domain benutzt.
   branch: leer = Standard-Branch des Repos.
   pinHash: SHA-256 vom Admin-PIN. Neuen PIN setzen:  printf '%s' 'NEUERPIN' | sha256sum */
window.CASINO_DB_CONFIG = {
  owner: '',
  repo: '',
  branch: '',
  file: 'members.json',
  pinHash: 'b0993702fabca8663c937cd50cd51396c7981070c6e8f579775d8cbb31289fe5'
};
