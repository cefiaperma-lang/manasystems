// Ajoute les autorisations Android nécessaires (localisation, notifications, appareil photo).
const fs = require('fs');
const file = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(file, 'utf8');
const perms = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.CAMERA',
];
const add = perms
  .filter((p) => !xml.includes(p))
  .map((p) => `    <uses-permission android:name="${p}" />`)
  .join('\n');
if (add) xml = xml.replace(/(\s*)<\/manifest>/, `\n${add}\n</manifest>`);
if (!xml.includes('android.hardware.location.gps')) {
  xml = xml.replace(/(\s*)<\/manifest>/, '\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n</manifest>');
}
fs.writeFileSync(file, xml);
console.log('AndroidManifest.xml mis à jour');
