/* Einstellungen für die GitHub-Datenbank (db.js).
   owner / repo: GitHub-Konto und Repo-Name (hier: obsac/discord), nötig wegen eigener Domain.
   Bei *.github.io würden sie automatisch erkannt.
   branch: leer = Standard-Branch des Repos.
   supabaseUrl + supabaseKey: Datenbank-Modus (kein Token nötig, PIN wird auf dem Server geprüft).
     Beides leer = GitHub-Token-Modus. Der Key hier ist der PUBLISHABLE/anon Key – der darf öffentlich sein.
     NIEMALS den secret/service_role Key hier eintragen!
   pinHash: nur für den GitHub-Token-Modus (leer = kein PIN-Fenster-Schutz; der Token schützt das Schreiben). */
window.CASINO_DB_CONFIG = {
  owner: 'obsac',
  repo: 'discord',
  branch: '',
  file: 'members.json',
  pinHash: '',
  supabaseUrl: 'https://gelwbgozeoatuvjsriui.supabase.co',   // z.B. https://abcdxyz.supabase.co
  supabaseKey: 'sb_publishable_zXb9RsaoVD12BPEvDMkZyg_OaMU_9-s'    // "Publishable"/anon Key (darf öffentlich sein)
};
