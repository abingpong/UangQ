# Folder Unduhan APK Langsung

Letakkan file APK hasil build EAS di folder ini dengan nama:

`uangq.apk`

Sehingga saat website ini di-deploy, tombol **Unduh APK Android** di halaman landing langsung mengunduh `/downloads/uangq.apk` secara permanen tanpa kedaluwarsa dan tanpa mengarahkan pengguna ke halaman web Expo.

Jika Anda lebih suka menaruh APK di GitHub Releases atau Firebase Storage agar repo tetap ringan, isi variabel `VITE_APK_DOWNLOAD_URL` di `.env` dengan URL unduhan langsung (direct download link) ke file `.apk`.
