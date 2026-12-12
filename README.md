# UangQ

[English](#english) · [Bahasa Indonesia](#bahasa-indonesia)

---

## English

### Overview

**UangQ** is an Indonesian Rupiah (IDR) personal finance app for **Android**, **iOS**, and **Web (PWA)**. Built with **Expo / React Native** and **Firebase (Authentication + Cloud Firestore)**, it is designed for fast expense/income logging and synchronized multi-wallet balances.

| Link | URL |
| :--- | :--- |
| **Landing & Download Page** | https://uang-q.vercel.app |
| **Web App / PWA** | https://uangq-bqz8b.firebaseapp.com *(use the `firebaseapp.com` origin for Google Sign-In on mobile browsers)* |
| **Android APK** | Download from https://uang-q.vercel.app or [GitHub Releases](https://github.com/abingpong/UangQ/releases) |

### Key Features

- **Quick Capture (Voice & Receipt OCR):**
  - Record voice notes (e.g., *"makan siang 25 ribu"*) or snap/upload a receipt to auto-fill amount, category, and notes.
  - Uses on-device processing (`tesseract.js` on web + local phrase/receipt parsers) with automatic fallback to Gemini via Firebase AI Logic without storing any API key on the client. AI only pre-fills a draft — transactions are saved only after you confirm.
- **Atomic Firestore Ledger:**
  - Creating, editing, or deleting transactions, wallet transfers, and debt settlements update wallet balances in a single atomic transaction enforced by `firestore.rules`, preventing double entries on repeated taps or flaky connections.
- **Multi-Wallet & Financial Tools:**
  - Separate **Cash**, **Bank**, **E-Wallet**, and **Investment** balances (complete with Indonesian & global provider logos), inter-wallet transfers with optional admin fees, and balance reconciliation.
  - Includes **Monthly Budgets**, **Savings Goals**, **Debts & Receivables**, **Recurring Transactions**, **Custom Categories**, and **Undo Toast**.
- **Reports & Export:**
  - Daily, weekly, monthly, and custom date-range cashflow summaries, category distribution & ratio charts, period-over-period comparisons, and CSV export.
- **Security & Ergonomics:**
  - Local **6-digit PIN** lock + **Biometric unlock** (Fingerprint / Face ID) on native devices.
  - **6 languages** (`id`, `en`, `ms`, `ja`, `zh`, `es`), Light/Dark mode, 3 visual themes + custom accent colors, offline PWA support, and **in-app OTA updates** via `expo-updates`.

### Tech Stack

- **Main App:** Expo SDK 56, React Native 0.85, React 19, TypeScript, React Navigation, Firebase (Auth, Cloud Firestore, AI Logic), Tesseract.js, `expo-local-authentication`, `expo-updates`
- **Landing Page (`landing/`):** Vite 6, React 19, TypeScript, Tailwind CSS v4, Three.js (`@react-three/fiber` & `@react-three/drei`)

### Project Structure

```text
├── App.tsx                  # Main application entry (Expo / React Native + Web)
├── screens/                 # Home, Wallets, History, Reports, Tools, Settings screens
├── components/              # UI components, charts, PIN & biometric lock, capture modals
├── context/                 # Auth, PIN lock, theme, language, category, toast, tour contexts
├── lib/                     # Atomic ledger logic, local OCR/parsers, i18n, OTA updates, AI quota
├── tests/                   # Node unit tests (node --test)
├── firestore.rules          # Owner-only & atomic balance validation rules
├── eas.json                 # EAS build & update channels (development, preview, production)
├── .env.example             # Sample Firebase & AI Logic environment variables
└── landing/                 # Separate landing page (Vite + React + TypeScript + Tailwind v4)
```

### Local Development, Build & Checks

1. **Main App (Node.js 24):**
   ```sh
   npm ci
   cp .env.example .env.local   # fill in your Firebase Web SDK config
   npm run web                  # run web version in browser
   npm start                    # start Expo dev server (Android / iOS / Expo Go)
   ```
2. **Landing Page (`landing/`):**
   ```sh
   cd landing
   npm ci
   npm run dev
   ```
3. **Checks & Deployment:**
   ```sh
   npm run typecheck && npm test && npm run build:web
   npm run deploy               # build web + deploy Firebase Hosting (project: uangq-bqz8b)
   ```

---

## Bahasa Indonesia

### Gambaran Umum

**UangQ** adalah aplikasi pencatatan keuangan pribadi berbahasa Indonesia (Rupiah / IDR) untuk **Android**, **iOS**, dan **Web (PWA)**. Dibangun dengan **Expo / React Native** dan **Firebase (Authentication + Cloud Firestore)**, dirancang untuk pencatatan cepat dan saldo dompet yang selalu sinkron.

- **Website Pengenalan:** https://uang-q.vercel.app
- **Aplikasi Web / PWA:** https://uangq-bqz8b.firebaseapp.com *(untuk login Google di browser HP, gunakan alamat `firebaseapp.com`)*
- **Unduh APK Android:** Tersedia langsung melalui tombol unduhan di https://uang-q.vercel.app atau di halaman [GitHub Releases](https://github.com/abingpong/UangQ/releases).

### Fitur Utama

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

### Memasang di HP

- **Android (APK):** Unduh file `.apk` dari https://uang-q.vercel.app (atau [GitHub Releases](https://github.com/abingpong/UangQ/releases)) lalu pasang di ponsel. Pembaruan berikutnya dapat langsung dijalankan dari menu **Akun → Cek pembaruan aplikasi** tanpa mengunduh ulang APK.
- **Android / iPhone (PWA via Browser):** Buka https://uangq-bqz8b.firebaseapp.com di Chrome (Android) → **Instal aplikasi**, atau Safari (iPhone) → **Bagikan → Tambah ke Layar Utama**.

### Pengembangan Lokal, Build & Deploy

Letakkan file `.apk` rilis di `landing/public/downloads/uangq.apk` untuk pengujian lokal, atau isi `VITE_APK_DOWNLOAD_URL` (lihat `landing/.env.example`) ke URL permanen seperti **GitHub Releases** saat deploy ke produksi.

```sh
# Firebase Hosting & Rules (proyek: uangq-bqz8b, region asia-southeast2)
npm run deploy
firebase deploy --only firestore
firebase deploy --only auth

# Android EAS Build & Update OTA (expo-updates)
npx eas-cli env:push preview --path .env.local
npm run build:android:apk
npm run build:android:aab
npm run update:preview
npm run update:production

# Pemeriksaan & Deploy Landing Page
cd landing
npm run typecheck && npm run build && npm run deploy:vercel
```

### Dokumentasi Terkait

- [PRODUCT.md](PRODUCT.md) — Tujuan produk, prinsip UX, dan batasan sistem
- [DESIGN.md](DESIGN.md) — Token warna, tipografi, dan standar desain UangQ
