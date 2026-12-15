// Apakah APK bernomor versi sekarang sudah selesai dibuat & bisa diunduh? (dibuat GitHub Actions beberapa menit setelah deploy)
// GET -> { versi, siap, url, ukuran }
const { versi } = require('../versi.json');
const url = `https://github.com/andrewnich27/kota-mini/releases/download/android/KotaMini-${versi}.apk`;
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let siap = false, ukuran = 0;
  try {
    const jawab = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(6000) });
    siap = jawab.ok;
    ukuran = Number(jawab.headers.get('content-length')) || 0;
  } catch { /* GitHub tidak menjawab: anggap belum siap */ }
  res.status(200).json({ versi, siap, url, ukuran });
};
