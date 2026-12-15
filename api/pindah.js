// Memindahkan simpanan antar perangkat memakai kode pendek. Disimpan di Runtime Cache Vercel selama 24 jam saja:
// ini titipan sementara, bukan database. Yang punya kode bisa mengambil simpanannya, jadi kodenya jangan disebar.
//   POST { profil, kota } -> { kode }
//   GET ?kode=XXXXXXXX    -> { profil, kota }
const crypto = require('crypto');
const { getCache } = require('@vercel/functions');
const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', BESAR = 400e3, SEHARI = 86400;
const benda = (v) => v && typeof v === 'object' && !Array.isArray(v);
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cache = getCache({ namespace: 'kota-mini-pindah' });
  try {
    if (req.method === 'POST') {
      let isi = null;
      try { isi = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { /* bukan JSON */ }
      if (!benda(isi) || !benda(isi.profil) || (isi.kota != null && !benda(isi.kota))) return res.status(400).json({ error: 'simpanan tidak valid' });
      const teks = JSON.stringify({ profil: isi.profil, kota: isi.kota ?? null });
      if (teks.length > BESAR) return res.status(413).json({ error: 'simpanan terlalu besar' });
      const kode = Array.from(crypto.randomBytes(8), (b) => HURUF[b % 32]).join('');
      await cache.set(kode, teks, { ttl: SEHARI });
      if ((await cache.get(kode)) !== teks) return res.status(503).json({ error: 'titipan sedang tidak bisa disimpan' });
      return res.status(200).json({ kode });
    }
    if (req.method === 'GET') {
      const kode = String(req.query?.kode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const teks = kode.length === 8 ? await cache.get(kode) : null;
      if (typeof teks !== 'string') return res.status(404).json({ error: 'kode salah atau sudah lewat 24 jam' });
      return res.status(200).json(JSON.parse(teks));
    }
    return res.status(405).json({ error: 'pakai GET atau POST' });
  } catch { return res.status(503).json({ error: 'titipan sedang tidak bisa dipakai' }); }
};
