// Membuat kunci tanda tangan APK yang tetap (sekali saja), lalu menyalinnya ke clipboard
// untuk ditempel ke GitHub Secret "DEBUG_KEYSTORE_B64". Jalankan: node buat-kunci.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

// openssl ikut terpasang bersama Git for Windows
const openssl = [process.env.ProgramFiles, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]
  .filter(Boolean)
  .flatMap((root) => ['usr/bin/openssl.exe', 'mingw64/bin/openssl.exe'].map((p) => path.join(root, 'Git', p)))
  .find((p) => fs.existsSync(p));
if (!openssl) {
  console.error('openssl tidak ditemukan. Instal Git dulu: winget install --id Git.Git -e');
  process.exit(1);
}

// disimpan di luar folder proyek supaya tidak ikut ter-upload ke GitHub atau Vercel
const dir = path.join(os.homedir(), 'kota-mini-kunci');
const store = path.join(dir, 'debug.keystore');
fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(store)) {
  const key = path.join(dir, 'key.pem'), cert = path.join(dir, 'cert.pem');
  // nama alias & sandi mengikuti bawaan debug Android, jadi Gradle memakainya otomatis
  execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '10000', '-subj', '/CN=Kota Mini', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  execFileSync(openssl, ['pkcs12', '-export', '-inkey', key, '-in', cert, '-name', 'androiddebugkey', '-passout', 'pass:android', '-out', store], { stdio: 'ignore' });
  fs.rmSync(key);
  fs.rmSync(cert);
  console.log('Kunci baru dibuat.');
} else console.log('Kunci sudah ada, dipakai lagi.');

const base64 = fs.readFileSync(store).toString('base64');
const copied = spawnSync('clip', { input: base64 }).status === 0;
if (!copied) fs.writeFileSync(path.join(dir, 'debug.keystore.b64.txt'), base64);
console.log(copied ? 'Isi secret sudah disalin ke clipboard. Tempel di GitHub.' : `Isi secret ada di ${path.join(dir, 'debug.keystore.b64.txt')}`);
console.log(`Simpan folder ini baik-baik dan jangan dibagikan: ${dir}`);
