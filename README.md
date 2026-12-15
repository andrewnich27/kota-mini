# Kota Mini

Game kota anime 3D untuk PC Windows dan Android. Seluruh game ada di `main.html`.
Web: https://kota-mini.vercel.app (`index.html`) hanya halaman unduhan. Game-nya dimainkan lewat aplikasi.

## Update game

Setiap update menaikkan nomor versi. Aplikasi bernomor lain tidak bisa main dan diminta unduh ulang.

1. `node rilis.js 0.2` mengganti nomor di `versi.json`, `capacitor.config.json`, dan `pc/KotaMini.cs`.
2. `powershell -ExecutionPolicy Bypass -File pc\build.ps1` membangun ulang exe dengan nomor baru.
3. Commit dan push. Vercel memasang web + exe, GitHub Actions membuat APK. `build.js` gagal kalau nomornya tidak sama.

Tombol Android di web aktif sendiri begitu APK versi itu selesai dibuat (beberapa menit). Selama itu APK lama masih bisa main.
Di `localhost` pemeriksaan versi dimatikan, jadi `main.html` bisa langsung dicoba di browser.

## Membuat APK (sekali saja)

1. Instal Git: `winget install --id Git.Git -e`, lalu buka terminal baru.
2. `node buat-kunci.js` membuat kunci tanda tangan tetap dan menyalinnya ke clipboard.
3. Buat repo kosong (Private) bernama `kota-mini` di GitHub.
4. Di repo itu: Settings > Secrets and variables > Actions > New repository secret,
   nama `DEBUG_KEYSTORE_B64`, isinya tempel dari clipboard.
5. Push isi folder ini. Tab **Actions** membuat APK; unduh artefak `kota-mini-apk`.

## Catatan

- APK butuh internet dan Android 8 (API 26) ke atas.
- Folder `kota-mini-kunci` di folder pengguna jangan dihapus atau dibagikan.
  APK baru hanya bisa menimpa yang lama kalau ditandatangani kunci yang sama.
- `server.url` menurut dokumentasi Capacitor ditujukan untuk pengembangan, bukan rilis Play Store.

## Aplikasi PC & Android

- PC: `pc/KotaMini.exe` (disalin ke `/unduh/KotaMini.exe` saat deploy). Foto masuk `Gambar\Kota Mini`, cadangan simpanan masuk `Dokumen\Kota Mini`.
- Android: workflow Build APK menaruh `KotaMini-<versi>.apk` di Releases (tag `android`). Kode Java tambahan ada di `android-native/` (foto ke galeri).
- `api/apk.js` memeriksa apakah APK versi sekarang sudah ada, `api/servers.js` daftar server online, `api/turn.js` kredensial TURN.

## Simpanan

Tersimpan di perangkat masing-masing (`localStorage`), dengan satu salinan cadangan kalau yang utama rusak.
`api/pindah.js` menitipkan simpanan 24 jam lewat kode 8 huruf untuk pindah perangkat (Runtime Cache Vercel, bukan database permanen).
