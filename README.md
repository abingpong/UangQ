# UangQ

UangQ adalah aplikasi pencatatan keuangan pribadi berbahasa Indonesia (Rupiah / IDR) untuk **Android**, **iOS**, dan **Web (PWA)**. Dibangun dengan Expo / React Native dan Firebase (Authentication + Cloud Firestore), dirancang untuk pencatatan cepat dan saldo dompet yang selalu sinkron.

| Tautan | Alamat |
| :--- | :--- |
| **Website Pengenalan** | https://uang-q.vercel.app |
| **Aplikasi Web / PWA** | https://uangq-bqz8b.firebaseapp.com *(untuk login Google di browser HP, gunakan alamat `firebaseapp.com`)* |
| **Unduh APK Android** | Melalui tombol unduh di https://uang-q.vercel.app atau [GitHub Releases](https://github.com/abingpong/UangQ/releases) |

---

## Fitur Utama

- **Catat Cepat (Suara & Foto Struk):**
  - Rekam suara (contoh: *"makan siang 25 ribu"*) atau foto/unggah struk belanja untuk mengisi nominal, kategori, dan catatan secara otomatis.
  - Menggunakan pemrosesan lokal di perangkat (`tesseract.js` di web + parser frasa/struk lokal) dengan fallback otomatis ke Gemini melalui Firebase AI Logic tanpa menyimpan API key di klien. AI hanya mengisi draf; transaksi baru tersimpan setelah Anda konfirmasi.
- **Ledger Atomik di Firestore:**
  - Setiap tambah, ubah, hapus transaksi, transfer antar dompet, maupun pelunasan utang memperbarui saldo dompet dalam satu transaksi atomik yang dijaga langsung oleh `firestore.rules`, sehingga ketukan ganda atau koneksi putus tidak pernah mencatat dua kali.
- **Multi-Dompet & Alat Keuangan:**
  - Pisahkan saldo **Tunai**, **Bank**, **E-Wallet**, dan **Investasi** (lengkap dengan logo penyedia Indonesia & global), transfer antar dompet dengan biaya admin opsional, serta rekonsiliasi saldo.
  - Dilengkapi **Anggaran bulanan**, **Target tabungan**, **Utang & piutang**, **Transaksi berulang**, **Kategori kustom**, dan **Undo toast**.
- **Laporan & Ekspor:**
  - Ringkasan arus kas harian, mingguan, bulanan, maupun rentang kustom, grafik rasio & sebaran kategori, perbandingan antar periode, serta ekspor CSV.
- **Keamanan & Kenyamanan:**
  - Kunci **PIN 6 angka** lokal + buka kunci **biometrik** (sidik jari / Face ID) di perangkat native.
  - Dukungan **6 bahasa** (`id`, `en`, `ms`, `ja`, `zh`, `es`), mode terang/gelap, 3 gaya tampilan + warna aksen kustom, PWA offline, dan **pembaruan in-app (OTA)** lewat `expo-updates`.

---

## Teknologi

- **Aplikasi Utama:** Expo SDK 56, React Native 0.85, React 19, TypeScript, React Navigation, Firebase (Auth, Cloud Firestore, AI Logic), Tesseract.js, `expo-local-authentication`, `expo-updates`
- **Landing Page (`landing/`):** Vite 6, React 19, TypeScript, Tailwind CSS v4, Three.js (`@react-three/fiber` & `@react-three/drei`)

---

## Struktur Proyek

```text
├── App.tsx                  # Entry aplikasi utama (Expo / React Native + Web)
├── screens/                 # Layar Beranda, Dompet, Riwayat, Laporan, Alat, Pengaturan
├── components/              # Komponen UI, grafik, PIN & biometrik, modal capture
├── context/                 # Auth, PIN lock, tema, bahasa, kategori, toast, tour
├── lib/                     # Logika ledger, OCR/parser lokal, i18n, update OTA, AI quota
├── tests/                   # Unit test Node (node --test)
├── firestore.rules          # Aturan keamanan pemilik akun & validasi saldo atomik
├── eas.json                 # Profil build & channel EAS (development, preview, production)
├── .env.example             # Contoh konfigurasi environment Firebase & AI Logic
└── landing/                 # Landing page terpisah (Vite + React + TypeScript + Tailwind v4)
```

---

## Memasang di HP

- **Android (APK):** Unduh file `.apk` dari https://uang-q.vercel.app (atau halaman [GitHub Releases](https://github.com/abingpong/UangQ/releases)) lalu pasang di ponsel. Pembaruan berikutnya dapat langsung dijalankan dari menu **Akun → Cek pembaruan aplikasi** tanpa mengunduh ulang APK.
- **Android / iPhone (PWA via Browser):** Buka https://uangq-bqz8b.firebaseapp.com di Chrome (Android) → **Instal aplikasi**, atau Safari (iPhone) → **Bagikan → Tambah ke Layar Utama**.

---

## Pengembangan Lokal

### 1. Aplikasi Utama (Expo / Web / Android / iOS)

1. Gunakan **Node.js 24**, lalu jalankan:
   ```sh
   npm ci
   ```
2. Salin `.env.example` menjadi `.env.local` dan isi konfigurasi Firebase Web SDK Anda (nilai konfigurasi klien Firebase bersifat publik by design; keamanan data dijaga oleh `firestore.rules`):
   ```sh
   cp .env.example .env.local
   ```
3. Jalankan secara lokal:
   ```sh
   npm run web     # versi web di browser
   npm start       # Expo dev server (Android / iOS / Expo Go)
   ```

### 2. Landing Page (`landing/`)

```sh
cd landing
npm ci
npm run dev
```

Letakkan file `.apk` rilis di `landing/public/downloads/uangq.apk` untuk pengujian lokal, atau isi `VITE_APK_DOWNLOAD_URL` (lihat `landing/.env.example`) ke URL permanen seperti **GitHub Releases** saat deploy ke produksi agar repo Git tetap ringan tanpa file biner besar.

---

## Firebase, EAS Build & Deploy

### Firebase Hosting & Rules

Proyek Firebase yang terhubung: **`uangq-bqz8b`** (region Firestore `asia-southeast2`).

```sh
npm run deploy                     # build web (dist/) + deploy Firebase Hosting
firebase deploy --only firestore   # deploy firestore.rules & firestore.indexes.json
firebase deploy --only auth        # sinkronkan konfigurasi auth provider
```

### Android Build & Update OTA (`expo-updates`)

```sh
npx eas-cli env:push preview --path .env.local
npm run build:android:apk          # build APK Android (profil preview)
npm run build:android:aab          # build AAB Play Store (profil production)
npm run update:preview             # kirim pembaruan JS/UI OTA ke APK preview
npm run update:production          # kirim pembaruan JS/UI OTA ke build production
```

### Deploy Landing Page (Vercel)

```sh
cd landing
npm run deploy:vercel
```

---

## Pemeriksaan Lokal

Aplikasi utama:

```sh
npm run typecheck
npm test
npm run build:web
```

Landing page:

```sh
cd landing
npm run typecheck
npm run build
```

---

## Dokumentasi Terkait

- [PRODUCT.md](PRODUCT.md) — Tujuan produk, prinsip UX, dan batasan sistem
- [DESIGN.md](DESIGN.md) — Token warna, tipografi, dan standar desain UangQ
