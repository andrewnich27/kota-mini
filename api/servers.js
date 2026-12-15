// Daftar server online Kota Mini. Dicatat di Runtime Cache Vercel, jadi server buatan Android langsung
// terlihat di PC (dan sebaliknya) walau kedua perangkat beda jaringan.
//   GET  -> { servers: [{ id, n, h, c }] }
//   POST { id, n, h, c }  -> pemain terlama di server melapor tiap beberapa detik; c = 0 berarti server tutup
const { getCache } = require('@vercel/functions');
const KEY = 'servers', ALIVE = 40e3, MAX = 80;
const okId = (id) => (Number.isInteger(id) && id >= 1 && id <= 40) || (typeof id === 'string' && /^[a-z0-9]{6}$/.test(id));
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cache = getCache({ namespace: 'kota-mini' });
  const now = Date.now();
  let all = {};
  try {
    const saved = await cache.get(KEY);
    if (saved && typeof saved === 'object') for (const [k, v] of Object.entries(saved)) if (v && now - v.t < ALIVE) all[k] = v;
  } catch { /* cache kosong: laporan berikutnya mengisi lagi */ }
  if (req.method === 'POST') {
    let body = null;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { /* bukan JSON */ }
    if (!body || !okId(body.id)) return res.status(400).json({ error: 'data server tidak valid' });
    const count = Math.round(Number(body.c)) || 0;
    if (count <= 0) delete all[body.id];
    else if (all[body.id] || Object.keys(all).length < MAX) all[body.id] = { id: body.id, n: clean(body.n, 20), h: clean(body.h, 16), c: Math.min(count, 99), t: now };
    try { await cache.set(KEY, all, { ttl: 300 }); } catch { return res.status(503).json({ error: 'daftar server sedang tidak bisa disimpan' }); }
  } else if (req.method !== 'GET') return res.status(405).json({ error: 'pakai GET atau POST' });
  res.status(200).json({ servers: Object.values(all).map(({ id, n, h, c }) => ({ id, n, h, c })) });
};
