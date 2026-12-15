// Menyiapkan folder dist (dipakai Vercel dan Capacitor):
//   index.html = halaman unduh, main.html = game (hanya jalan di aplikasi PC & Android).
// Nomor versi dari versi.json ditanam ke keduanya; kode deploy ditulis ke version.json untuk notif update.
const fs = require('fs');
const { versi } = require('./versi.json');
fs.mkdirSync('dist', { recursive: true });
const build = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || Date.now().toString(36);
// nomor di aplikasi harus ikut naik; kalau lupa menjalankan rilis.js, deploy berhenti di sini
for (const [file, isi] of [['capacitor.config.json', `KotaMiniApp/${versi}"`], ['pc/KotaMini.cs', `Versi = "${versi}"`]])
  if (!fs.readFileSync(file, 'utf8').includes(isi)) throw new Error(`Versi di ${file} belum ${versi}. Jalankan: node rilis.js ${versi}`);
for (const file of ['index.html', 'main.html']) {
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('__VERSI__')) throw new Error(`Penanda versi tidak ditemukan di ${file}`);
  html = html.replaceAll("'__VERSI__'", `'${versi}'`);
  if (file === 'main.html') {
    const marker = "const APP_VERSION = '__VERSION__';";
    if (!html.includes(marker)) throw new Error('Penanda kode deploy tidak ditemukan di main.html');
    html = html.replace(marker, `const APP_VERSION = '${build}';`);
  }
  fs.writeFileSync(`dist/${file}`, html);
}
for (const file of ['offline.html', 'sw.js']) fs.copyFileSync(file, `dist/${file}`);
fs.cpSync('ikon', 'dist/ikon', { recursive: true });
fs.mkdirSync('dist/unduh', { recursive: true });
fs.copyFileSync('pc/KotaMini.exe', 'dist/unduh/KotaMini.exe'); // aplikasi PC, diunduh dari halaman depan
fs.writeFileSync('dist/version.json', JSON.stringify({ v: build, versi }));
console.log(`dist/ siap (versi ${versi}, deploy ${build})`);
