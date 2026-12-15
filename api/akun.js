// Akun & simpanan cloud Kota Mini. Disimpan permanen di Upstash Redis (lewat Vercel Marketplace), satu hash per akun.
//   GET                                            -> { siap }              (false = penyimpanan belum disambungkan)
//   POST { aksi: 'daftar', nama, sandi, ...isi }   -> { kunci, rev }
//   POST { aksi: 'masuk', nama, sandi }            -> { kunci, rev, t, ...isi }
//   POST { aksi: 'simpan', nama, kunci, rev, cap, paksa, ...isi } -> { rev } atau 409 { rev, cap, ringkas } kalau perangkat lain lebih baru
//        cap = penanda acak tiap kiriman, supaya perangkat tahu kirimannya sudah masuk walau jawabannya tidak sampai
//   POST { aksi: 'ambil', nama, kunci, rev }       -> { rev, sama: true } atau { rev, punyaku, t, ringkas, ...isi }   (punyaku = cap terakhir dari perangkat ini)
//   POST { aksi: 'sandi', nama, kunci, sandi }     -> { kunci }             (perangkat lain otomatis keluar)
//   POST { aksi: 'keluar', nama, kunci } | { aksi: 'hapus', nama, sandi }
// isi = { profil, kota }. Sandi tidak pernah disimpan, hanya hash scrypt-nya. Kunci perangkat disimpan sebagai hash juga.
const crypto = require('crypto'), zlib = require('zlib'), { promisify } = require('util');
const scrypt = promisify(crypto.scrypt), gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const BESAR = 400e3, ALAT = 10;
const benda = (v) => v && typeof v === 'object' && !Array.isArray(v);
const sidik = (v) => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 40);
const acak = () => crypto.randomBytes(24).toString('base64url');
const hashSandi = async (sandi, garam) => (await scrypt(sandi.normalize('NFKC'), garam, 32, { N: 16384, r: 8, p: 1 })).toString('hex');
const samaHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

class Tolak extends Error { constructor(status, pesan, data) { super(pesan); this.status = status; this.data = data; } }
const gudang = () => ({ url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL, token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN });
async function redis(...perintah) {
  const { url, token } = gudang();
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(perintah), signal: AbortSignal.timeout(8000) });
  const d = await r.json();
  if (!r.ok || d.error) throw new Error(`redis ${r.status}`);
  return d.result;
}
const naskah = (lua, nama, ...isi) => redis('EVAL', lua, '1', `km:akun:${nama}`, ...isi.map(String));

// Setiap langkah tulis berjalan utuh di Redis, jadi dua perangkat tidak bisa saling menimpa diam-diam.
const DAFTAR = `if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('HSET', KEYS[1], 'tampil', ARGV[1], 'garam', ARGV[2], 'sandi', ARGV[3], 'k:' .. ARGV[4], ARGV[5], 'c:' .. ARGV[4], ARGV[6], 'dibuat', ARGV[5], 'rev', '1', 'cap', ARGV[6], 't', ARGV[5], 'ringkas', ARGV[7], 'isi', ARGV[8])
return 1`;
const MASUK = `redis.call('HSET', KEYS[1], 'k:' .. ARGV[1], ARGV[2])
local n, tua, kapan = 0, nil, nil
for _, f in ipairs(redis.call('HKEYS', KEYS[1])) do
  if string.sub(f, 1, 2) == 'k:' then
    n = n + 1
    local t = tonumber(redis.call('HGET', KEYS[1], f)) or 0
    if not kapan or t < kapan then tua = f; kapan = t end
  end
end
if n > ${ALAT} then redis.call('HDEL', KEYS[1], tua, 'c:' .. string.sub(tua, 3)) end
return redis.call('HMGET', KEYS[1], 'rev', 't', 'ringkas', 'isi', 'tampil')`;
const SIMPAN = `if redis.call('HEXISTS', KEYS[1], 'k:' .. ARGV[1]) == 0 then return {'keluar'} end
local rev = redis.call('HGET', KEYS[1], 'rev') or '0'
if rev ~= ARGV[2] and ARGV[3] ~= '1' then return {'beda', rev, redis.call('HGET', KEYS[1], 'cap') or '', redis.call('HGET', KEYS[1], 'ringkas') or ''} end
redis.call('HSET', KEYS[1], 'cap', ARGV[4], 't', ARGV[5], 'k:' .. ARGV[1], ARGV[5], 'c:' .. ARGV[1], ARGV[4], 'ringkas', ARGV[6], 'isi', ARGV[7])
return {'ok', redis.call('HINCRBY', KEYS[1], 'rev', 1)}`;
const AMBIL = `if redis.call('HEXISTS', KEYS[1], 'k:' .. ARGV[1]) == 0 then return {'keluar'} end
local rev = redis.call('HGET', KEYS[1], 'rev') or '0'
if rev == ARGV[2] then return {'sama', rev} end
local v = redis.call('HMGET', KEYS[1], 'c:' .. ARGV[1], 't', 'ringkas', 'isi')
return {'baru', rev, v[1], v[2], v[3], v[4]}`;
const SANDI = `if redis.call('HEXISTS', KEYS[1], 'k:' .. ARGV[1]) == 0 then return 0 end
for _, f in ipairs(redis.call('HKEYS', KEYS[1])) do local jenis = string.sub(f, 1, 2); if jenis == 'k:' or jenis == 'c:' then redis.call('HDEL', KEYS[1], f) end end
redis.call('HSET', KEYS[1], 'garam', ARGV[2], 'sandi', ARGV[3], 'k:' .. ARGV[4], ARGV[5])
return 1`;
const BATAS = `local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;

async function batasi(kunci, maks, detik) {
  if (await redis('EVAL', BATAS, '1', `km:batas:${kunci}`, String(detik)) > maks) throw new Tolak(429, 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.');
}
function bacaNama(v) {
  const tampil = String(v ?? '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(tampil)) throw new Tolak(400, 'Nama akun 3 sampai 16 huruf, angka, atau garis bawah.');
  return [tampil.toLowerCase(), tampil];
}
function bacaSandi(v) {
  if (typeof v !== 'string' || v.length < 6 || v.length > 64) throw new Tolak(400, 'Sandi minimal 6 huruf.');
  return v;
}
function sandiBaru(v, nama) { // yang paling gampang ditebak ditolak waktu dibuat
  const s = bacaSandi(v), kecil = s.toLowerCase();
  if (new Set(kecil).size < 3 || kecil === nama || '01234567890 9876543210 qwertyuiop asdfghjkl abcdefghij password sayang'.includes(kecil)) throw new Tolak(400, 'Sandinya terlalu gampang ditebak. Coba yang lain.');
  return s;
}
const angka = (v) => Math.max(0, Math.floor(Number(v) || 0));
async function bungkus(body) { // simpanan -> [ringkasan, isi yang dimampatkan]
  if (!benda(body.profil) || (body.kota != null && !benda(body.kota))) throw new Tolak(400, 'Simpanan tidak valid.');
  const teks = JSON.stringify({ profil: body.profil, kota: body.kota ?? null });
  if (teks.length > BESAR) throw new Tolak(413, 'Simpanan terlalu besar.');
  const ringkas = { nama: String(body.profil.name ?? '').slice(0, 16), xp: angka(body.profil.xp), uang: angka(body.kota?.money), hari: angka(body.kota?.day), alat: ['PC', 'Android'].includes(body.alat) ? body.alat : 'browser', t: Date.now() };
  return [JSON.stringify(ringkas), (await gzip(teks)).toString('base64')];
}
const buka = async (isi) => JSON.parse((await gunzip(Buffer.from(isi, 'base64'), { maxOutputLength: 2e6 })).toString());
const baca = (v) => { try { return JSON.parse(v); } catch { return null; } };
const cap = (v) => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 40);
// Anti-cheat sederhana: game berjalan di perangkat pemain, jadi server hanya menolak lonjakan yang mustahil dari simpanan sebelumnya.
async function wajar(nama, baru) {
  const lama = baca((await redis('HGET', `km:akun:${nama}`, 'ringkas')) || 'null');
  if (!lama) return;
  const menit = Math.max(1, (baru.t - lama.t) / 60000);
  if (baru.xp - lama.xp > 3000 + 150 * menit || baru.uang - lama.uang > 50000 + 3000 * menit) throw new Tolak(422, 'Simpanan tidak wajar, tidak disimpan.');
}
const KELUAR = () => new Tolak(401, 'Akun ini sudah keluar di perangkat ini. Masuk lagi ya.');

async function cekSandi(nama, sandi) { // nama yang tidak ada tetap dihitung, supaya waktunya sama dengan sandi salah
  const [garam, simpan] = await redis('HMGET', `km:akun:${nama}`, 'garam', 'sandi');
  const hitung = await hashSandi(sandi, garam || 'kosong');
  if (!simpan || !samaHash(hitung, simpan)) throw new Tolak(403, 'Nama akun atau sandinya salah.');
}

const AKSI = {
  async daftar(body, ip) {
    const [nama, tampil] = bacaNama(body.nama), sandi = sandiBaru(body.sandi, nama), [ringkas, isi] = await bungkus(body);
    await batasi(`daftar:${ip}`, 20, 3600);
    const garam = acak(), kunci = acak();
    if (!await naskah(DAFTAR, nama, tampil, garam, await hashSandi(sandi, garam), sidik(kunci), Date.now(), cap(body.cap), ringkas, isi)) throw new Tolak(409, 'Nama akun itu sudah dipakai. Coba nama lain.');
    return { nama: tampil, kunci, rev: 1 };
  },
  async masuk(body, ip) {
    const [nama] = bacaNama(body.nama), sandi = bacaSandi(body.sandi);
    await batasi(`masuk:${ip}`, 20, 600);
    await batasi(`sandi:${nama}`, 60, 3600);
    await cekSandi(nama, sandi);
    const kunci = acak(), [rev, t, ringkas, isi, tampil] = await naskah(MASUK, nama, sidik(kunci), Date.now());
    return { nama: tampil || nama, kunci, rev: Number(rev), t: Number(t), ringkas: baca(ringkas), ...await buka(isi) };
  },
  async simpan(body) {
    const [nama] = bacaNama(body.nama), [ringkas, isi] = await bungkus(body);
    await wajar(nama, baca(ringkas));
    const [hasil, rev, stempel, lama] = await naskah(SIMPAN, nama, sidik(body.kunci), angka(body.rev), body.paksa === true ? 1 : 0, cap(body.cap), Date.now(), ringkas, isi);
    if (hasil === 'keluar') throw KELUAR();
    if (hasil === 'beda') throw new Tolak(409, 'Ada simpanan yang lebih baru dari perangkat lain.', { rev: Number(rev), cap: stempel, ringkas: baca(lama) });
    return { rev: Number(rev) };
  },
  async ambil(body) {
    const [nama] = bacaNama(body.nama), [hasil, rev, punyaku, t, ringkas, isi] = await naskah(AMBIL, nama, sidik(body.kunci), angka(body.rev));
    if (hasil === 'keluar') throw KELUAR();
    if (hasil === 'sama') return { rev: Number(rev), sama: true };
    return { rev: Number(rev), punyaku: punyaku || '', t: Number(t), ringkas: baca(ringkas), ...await buka(isi) };
  },
  async sandi(body, ip) {
    const [nama] = bacaNama(body.nama), sandi = sandiBaru(body.sandi, nama), garam = acak(), kunci = acak();
    await batasi(`ganti:${ip}`, 10, 3600);
    if (!await naskah(SANDI, nama, sidik(body.kunci), garam, await hashSandi(sandi, garam), sidik(kunci), Date.now())) throw KELUAR();
    return { kunci };
  },
  async keluar(body) {
    const [nama] = bacaNama(body.nama);
    await redis('HDEL', `km:akun:${nama}`, `k:${sidik(body.kunci)}`, `c:${sidik(body.kunci)}`);
    return { ok: true };
  },
  async hapus(body, ip) {
    const [nama] = bacaNama(body.nama), sandi = bacaSandi(body.sandi);
    await batasi(`masuk:${ip}`, 20, 600);
    await batasi(`sandi:${nama}`, 60, 3600);
    await cekSandi(nama, sandi);
    await redis('DEL', `km:akun:${nama}`);
    return { ok: true };
  },
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { url, token } = gudang(), siap = !!(url && token);
  if (req.method === 'GET') return res.status(200).json({ siap });
  if (req.method !== 'POST') return res.status(405).json({ error: 'pakai GET atau POST' });
  if (!siap) return res.status(503).json({ error: 'Simpanan cloud belum siap.' });
  try {
    let body = null;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { /* bukan JSON */ }
    if (!benda(body) || !Object.hasOwn(AKSI, body.aksi)) throw new Tolak(400, 'Permintaan tidak dikenal.');
    const ip = sidik(req.headers['x-real-ip'] || 'lokal').slice(0, 20); // alamat asli tidak disimpan
    return res.status(200).json(await AKSI[body.aksi](body, ip));
  } catch (e) {
    if (e instanceof Tolak) return res.status(e.status).json({ error: e.message, ...e.data });
    console.error('akun', e?.message);
    return res.status(503).json({ error: 'Servernya lagi tidak bisa dipakai. Coba lagi sebentar.' });
  }
};
