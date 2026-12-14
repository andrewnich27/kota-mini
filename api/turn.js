// Memberi kredensial TURN sementara ke game, supaya pemain di jaringan berbeda
// (WiFi PC dan data seluler HP) tetap bisa tersambung lewat WebRTC.
// Kunci asli disimpan di Environment Variables Vercel, tidak pernah dikirim ke browser:
//   CF_TURN_KEY_ID     = Turn Token ID dari Cloudflare (Realtime > TURN Server)
//   CF_TURN_API_TOKEN  = API Token dari Cloudflare untuk TURN key itu
// Tanpa variabel di atas, fungsi ini mengembalikan daftar kosong (game tetap jalan tanpa TURN).
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const id = process.env.CF_TURN_KEY_ID, token = process.env.CF_TURN_API_TOKEN;
  if (!id || !token) return res.status(200).json({ iceServers: [], turn: false });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 6 * 3600 }),
    });
    if (!r.ok) throw new Error(`Cloudflare ${r.status}`);
    const data = await r.json();
    const list = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers].filter(Boolean);
    // port 53 sering diblokir browser, jadi dibuang
    const iceServers = list
      .map((s) => ({ ...s, urls: [].concat(s.urls || []).filter((u) => !/:53(\?|$)/.test(u)) }))
      .filter((s) => s.urls.length);
    res.status(200).json({ iceServers, turn: iceServers.some((s) => s.urls.some((u) => /^turns?:/.test(u))) });
  } catch (e) {
    res.status(200).json({ iceServers: [], turn: false, error: String(e.message || e) });
  }
};
