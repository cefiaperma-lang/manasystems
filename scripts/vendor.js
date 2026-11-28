// Copie les bibliothèques dans www/vendor pour que l'application fonctionne sans internet au démarrage.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'www', 'vendor');
fs.mkdirSync(out, { recursive: true });
const files = [
  [['@supabase/supabase-js/dist/umd/supabase.js'], 'supabase.js'],
  [['jspdf/dist/jspdf.umd.min.js', 'jspdf/dist/jspdf.umd.js'], 'jspdf.umd.min.js'],
  [['leaflet/dist/leaflet.js'], 'leaflet.js'],
  [['leaflet/dist/leaflet.css'], 'leaflet.css'],
];
for (const [cands, dst] of files) {
  const src = cands.map((c) => path.join(root, 'node_modules', c)).find((p) => fs.existsSync(p));
  if (!src) { console.error('Introuvable :', cands.join(' ou ')); process.exit(1); }
  fs.copyFileSync(src, path.join(out, dst));
  console.log('copié', path.relative(root, src));
}
// Paramètres Supabase fournis par les secrets GitHub (sinon on garde www/config.js tel quel)
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY, tel = process.env.PC_TEL || '';
if (url && key) {
  fs.writeFileSync(path.join(root, 'www', 'config.js'),
    `window.CONFIG = ${JSON.stringify({ SUPABASE_URL: url.trim(), SUPABASE_ANON_KEY: key.trim(), PC_TEL: tel.trim() })};\n`);
  console.log('config.js écrit depuis les secrets GitHub');
}
