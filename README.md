# UangQ

UangQ adalah aplikasi pencatatan pemasukan dan pengeluaran Rupiah untuk ponsel. Aplikasi ini dibuka dan dipasang lewat web (PWA), tanpa Play Store atau App Store. Dompet tunai, bank, dan e-wallet memakai saldo dan riwayat yang disimpan di Firebase (Authentication + Cloud Firestore). Transaksi bisa dicatat dengan suara atau foto struk, dibaca oleh Gemini melalui Firebase AI Logic.

**Alamat aplikasi: https://uangq-bqz8b.firebaseapp.com** (alamat `https://uangq-bqz8b.web.app` juga bisa dipakai, tetapi untuk login Google di HP gunakan alamat `firebaseapp.com`).

## Memasang di HP

- **Android (Chrome)**: buka alamat di atas, ketuk menu ⋮, lalu **Instal aplikasi** / **Tambahkan ke layar utama**.
- **iPhone (Safari)**: buka alamat di atas, ketuk tombol **Bagikan**, lalu **Tambahkan ke Layar Utama**.

UangQ lalu muncul sebagai ikon di layar utama dan terbuka layar penuh seperti aplikasi biasa. Setiap kali versi baru di-deploy, aplikasi yang terpasang ikut memakai versi baru saat dibuka ulang.

## Firebase

Proyek Firebase sudah disiapkan: **`uangq-bqz8b`** ([console](https://console.firebase.google.com/project/uangq-bqz8b/overview)).

- **Authentication**: Email/Password dan Google aktif.
- **Firestore**: database `(default)` di `asia-southeast2` (Jakarta), aturan dari `firestore.rules`, indeks dari `firestore.indexes.json`.
- **AI Logic**: Gemini Developer API aktif (paket gratis). App Check tidak diwajibkan.
- **Hosting**: menyajikan hasil build web dari `dist/`.
- Konfigurasi web ada di `.env.local` (tidak ikut ke git). Nilainya memang ikut masuk ke aplikasi dan bukan rahasia; keamanan data dijaga oleh aturan Firestore. Contoh formatnya ada di `.env.example`.

Perintah yang sering dipakai (Firebase CLI: `npm install -g firebase-tools`, lalu `firebase login`):

```sh
npm run deploy                     # build web + unggah ke Firebase Hosting
firebase deploy --only firestore   # setelah mengubah firestore.rules atau indeks
firebase deploy --only auth        # setelah mengubah penyedia login di firebase.json
```

Jika komputer memakai beberapa akun Google di Firebase CLI, tambahkan `--account <email-pemilik-proyek>`.

### Login dengan Google

Tombol Google ada di versi web, termasuk UangQ yang dipasang dari web. Di HP, login Google berpindah ke halaman Google lalu kembali ke UangQ. Cara ini hanya berhasil jika aplikasi dibuka dari alamat `uangq-bqz8b.firebaseapp.com`, domain yang sama dengan domain login Firebase. Di komputer, login Google memakai jendela popup dan berhasil dari alamat mana pun yang terdaftar di **Authentication → Settings → Authorized domains**.

Expo Go (aplikasi pengembangan) tidak menampilkan tombol Google, karena login Google di aplikasi native butuh build sendiri. Untuk pemakaian sehari-hari lewat web, hal ini tidak berpengaruh.

## Mengembangkan

1. Gunakan Node.js 24, lalu jalankan `npm ci`.
2. Pastikan `.env.local` berisi konfigurasi Firebase (lihat `.env.example`).
3. Jalankan `npm run web` untuk versi web berukuran ponsel di `localhost:8081`, atau `npm start` lalu pindai kode QR dengan Expo Go.

Jika konfigurasi belum diisi, aplikasi menampilkan layar "UangQ belum terhubung ke Firebase".

## Alur aplikasi

- **Splash**: animasi pembuka tampil setiap aplikasi dibuka.
- **Pengenalan** (3 slide) hanya untuk pemakaian pertama di perangkat, lalu menuju **Daftar**. Setelah itu, orang yang belum masuk langsung diarahkan ke **Masuk**.
- **Daftar** meminta nama panggilan, email, dan kata sandi. Setelah mendaftar, **Setup** menanyakan nama dan dompet pertama beserta saldonya (bisa dilewati).
- Orang yang sudah masuk langsung ke **Beranda** setelah splash.
- **Lupa kata sandi** mengirim email reset dari Firebase. Halaman resetnya disediakan Firebase, jadi tidak perlu pengaturan URL.

## Data di Firestore

```
users/{uid}                          name, email, setupDone, createdAt
users/{uid}/accounts/{accountId}     name, type, providerCode, balance, archivedAt, createdAt
users/{uid}/transactions/{id}        accountId, accountName, category, type, amount, notes, date, createdAt, updatedAt
```

Nominal disimpan sebagai bilangan bulat Rupiah. Transaksi baru memakai ID yang dibuat di perangkat, sehingga ketukan ganda atau simpan ulang setelah koneksi putus tidak pernah mencatat dua kali. Saldo dan transaksi selalu ditulis bersama dalam satu transaksi Firestore.

## Catat lewat suara dan foto struk

Foto struk dan rekaman suara dikirim ke Gemini melalui Firebase AI Logic, tanpa kunci API di aplikasi. AI hanya mengisi draf; transaksi baru tersimpan setelah pengguna memeriksa dan menekan Simpan. Model bawaan `gemini-3.5-flash-lite`, bisa diganti lewat `EXPO_PUBLIC_GEMINI_MODEL`.

Di web, perekaman suara memerlukan HTTPS atau `localhost`. Di Android dan iOS, izin mikrofon dan kamera diminta saat pertama dipakai.

### Identitas visual

Sistem desain dicatat di [DESIGN.md](DESIGN.md). Ikon aplikasi (layar utama HP, favicon) dirender oleh `python scripts/make_icons.py .` ke `public/icons/` dan `assets/`, dengan geometri yang sama seperti `components/Logo.tsx`. Manifest PWA ada di `public/manifest.json`, dan tag HTML-nya di `public/index.html`.

## Pemeriksaan lokal

```sh
npm run typecheck
npm test
npm run build:web
```

Skenario penerimaan utama: daftar akun baru, buat dompet Rp100.000 di Setup, catat pemasukan Rp50.000 dan pengeluaran Rp25.000. Cocokkan saldo Rp125.000 di Beranda dan Dompet, lalu cocokkan kedua transaksi di laporan periode yang sama. Uji juga ketukan ganda, mode pesawat saat menyimpan lalu simpan ulang, edit tanggal, pindah dompet, arsip dompet, dan lupa kata sandi.
