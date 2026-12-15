// Menyiapkan folder dist (dipakai Vercel dan Capacitor):
// nomor versi ditanam ke index.html dan ditulis ke version.json untuk notif update.
const fs = require('fs');
fs.mkdirSync('dist', { recursive: true });
const version = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || Date.now().toString(36);
const marker = "const APP_VERSION = '__VERSION__';";
const html = fs.readFileSync('index.html', 'utf8');
if (!html.includes(marker)) throw new Error('Penanda versi tidak ditemukan di index.html');
fs.writeFileSync('dist/index.html', html.replace(marker, `const APP_VERSION = '${version}';`));
for (const file of ['offline.html', 'sw.js']) fs.copyFileSync(file, `dist/${file}`);
fs.cpSync('ikon', 'dist/ikon', { recursive: true });
fs.mkdirSync('dist/unduh', { recursive: true });
fs.copyFileSync('pc/KotaMini.exe', 'dist/unduh/KotaMini.exe'); // aplikasi PC, diunduh dari layar awal
fs.writeFileSync('dist/version.json', JSON.stringify({ v: version }));
console.log(`dist/ siap (versi ${version})`);
