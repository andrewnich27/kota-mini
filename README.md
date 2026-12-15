# Kota Mini

Simulasi kota 3D. Seluruh game ada di `index.html`.
Web: https://kota-mini.vercel.app

## Update game

- Sebelum repo disambungkan ke Vercel: `vercel.cmd --prod`
- Sesudah disambungkan (Vercel > Settings > Git > Connect): cukup commit dan push.

APK memuat game dari alamat di atas, jadi tidak perlu pasang ulang. Tutup dan buka lagi aplikasinya.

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

- PC: `pc/KotaMini.exe` (disalin ke `/unduh/KotaMini.exe` saat deploy). Bangun ulang dengan
  `powershell -ExecutionPolicy Bypass -File pc\build.ps1`; hanya perlu kalau `pc/KotaMini.cs` atau ikonnya berubah.
- Android: workflow Build APK menaruh `KotaMini.apk` di Releases (tag `android`), dipakai tombol unduh di layar awal.
- Daftar server online: `api/servers.js` (Runtime Cache Vercel).
