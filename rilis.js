// Menaikkan nomor versi Kota Mini di semua tempat sekaligus: node rilis.js 0.2
// Web, aplikasi PC, dan APK harus bernomor sama. Aplikasi bernomor lain diminta unduh ulang.
// Sesudahnya: bangun ulang exe (powershell -ExecutionPolicy Bypass -File pc\build.ps1), lalu commit & push.
const fs = require('fs');
const baru = process.argv[2];
const lama = require('./versi.json').versi;
if (!/^\d+\.\d+$/.test(baru || '')) { console.error(`Tulis nomor versinya, misalnya: node rilis.js 0.2 (sekarang ${lama})`); process.exit(1); }
function ganti(file, pola, isi) {
  const teks = fs.readFileSync(file, 'utf8');
  if (!pola.test(teks)) throw new Error(`Nomor versi tidak ditemukan di ${file}`);
  fs.writeFileSync(file, teks.replace(pola, isi));
}
ganti('versi.json', /"versi": "[\d.]+"/, `"versi": "${baru}"`);
ganti('capacitor.config.json', /KotaMiniApp\/[\d.]+/, `KotaMiniApp/${baru}`);
ganti('pc/KotaMini.cs', /Versi = "[\d.]+"/, `Versi = "${baru}"`);
ganti('pc/KotaMini.cs', /AssemblyVersion\("[\d.]+"\)/, `AssemblyVersion("${baru}.0.0")`);
ganti('pc/KotaMini.cs', /AssemblyFileVersion\("[\d.]+"\)/, `AssemblyFileVersion("${baru}.0.0")`);
console.log(`Versi ${lama} -> ${baru}. Sekarang bangun ulang exe: powershell -ExecutionPolicy Bypass -File pc\\build.ps1`);
