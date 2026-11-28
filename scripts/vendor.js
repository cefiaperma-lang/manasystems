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
// Icônes et écran de démarrage : générés depuis www/logo.jpg si le dossier assets est absent
const assets = path.join(root, 'assets');
if (!fs.existsSync(path.join(assets, 'icon-only.png'))) {
  let sharp = null;
  try { sharp = require('sharp'); } catch (e) { console.log('sharp indisponible : icônes par défaut'); }
  if (sharp) {
    fs.mkdirSync(assets, { recursive: true });
    const logo = path.join(root, 'www', 'logo.jpg');
    const white = { r: 255, g: 255, b: 255, alpha: 1 };
    const mk = async (size, pad, file) => {
      const inner = Math.round(size * (1 - 2 * pad));
      const img = await sharp(logo).resize(inner, inner, { fit: 'contain', background: white }).toBuffer();
      await sharp({ create: { width: size, height: size, channels: 4, background: white } })
        .composite([{ input: img, gravity: 'center' }]).png().toFile(path.join(assets, file));
    };
    Promise.all([
      mk(1024, 0.12, 'icon-only.png'),
      mk(1024, 0.26, 'icon-foreground.png'),
      sharp({ create: { width: 1024, height: 1024, channels: 4, background: white } }).png().toFile(path.join(assets, 'icon-background.png')),
      mk(2732, 0.3, 'splash.png'),
    ]).then(() => console.log('icônes générées depuis le logo')).catch((e) => console.log('icônes non générées :', e.message));
  }
}
