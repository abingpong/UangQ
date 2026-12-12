# UangQ

[English](#english) | [Bahasa Indonesia](#bahasa-indonesia)

## English

UangQ is an Indonesian Rupiah (IDR) personal finance app for Android, iOS, and the web (PWA). I built it with Expo, React Native, Firebase Authentication, and Cloud Firestore so logging expenses stays fast and wallet balances stay consistent across devices.

| Link | Address |
| :--- | :--- |
| Landing and APK download | https://uang-q.vercel.app |
| Web App / PWA | https://uangq-bqz8b.firebaseapp.com |
| Android Releases | https://github.com/abingpong/UangQ/releases |

For Google Sign In on mobile browsers, open the `firebaseapp.com` URL directly.

### Main features

- Quick entry by voice or receipt photo. Speak a phrase like *"makan siang 25 ribu"* or upload a receipt image to fill in the amount, category, and notes. Local parsing (`tesseract.js` on web plus regex rules) runs first, falling back to Gemini through Firebase AI Logic so no API key is shipped in the client. AI only fills a draft until you confirm it.
- Atomic Firestore ledger. Adding, editing, or deleting transactions, wallet transfers, and debt payments update wallet balances inside a single Firestore transaction validated by `firestore.rules`. Double taps or dropped connections do not create duplicate entries.
- Separate wallets for Cash, Bank, E Wallet, and Investment accounts with Indonesian and global provider icons, transfers with optional admin fees, balance reconciliation, monthly budgets, savings goals, debts and receivables, recurring transactions, custom categories, and undo toasts.
- Cashflow summaries by day, week, month, or custom range, category breakdowns, period comparisons, and CSV export.
- Local 6 digit PIN lock plus native fingerprint or Face ID unlock, 6 languages (`id`, `en`, `ms`, `ja`, `zh`, `es`), light and dark themes, three layout styles, offline PWA support, and over the air updates via `expo-updates`.

### Stack and folder layout

The app uses Expo SDK 56, React Native 0.85, React 19, TypeScript, React Navigation, Firebase 13, Tesseract.js, `expo-local-authentication`, and `expo-updates`. The `landing/` site uses Vite 6, React 19, TypeScript, Tailwind CSS v4, and Three.js (`@react-three/fiber` and `@react-three/drei`).

```text
├── App.tsx             # Main Expo entry point (mobile + web)
├── screens/            # Home, Wallets, History, Reports, Tools, Settings
├── components/         # UI controls, charts, PIN/biometric lock, capture modals
├── context/            # Auth, PIN lock, theme, language, category, toast, tour
├── lib/                # Atomic ledger, local OCR/parsers, i18n, OTA updates, AI quota
├── tests/              # Node test runner suite (node --test)
├── firestore.rules     # Owner access and atomic balance rules
├── eas.json            # EAS build and update channels
├── .env.example
└── landing/            # Marketing and APK download site
```

### Local development and deployment

Use Node.js 24. Copy `.env.example` to `.env.local` and fill in your Firebase Web SDK keys (Firebase client config is public; access control lives in `firestore.rules`).

```sh
npm ci
cp .env.example .env.local
npm run web
npm start
```

For the landing page:

```sh
cd landing
npm ci
npm run dev
```

Put a local release build at `landing/public/downloads/uangq.apk` when testing locally, or point `VITE_APK_DOWNLOAD_URL` (see `landing/.env.example`) to GitHub Releases in production to keep binary files out of Git.

Checks and deployment (connected Firebase project `uangq-bqz8b`, Firestore region `asia-southeast2`):

```sh
npm run typecheck
npm test
npm run build:web
npm run deploy
firebase deploy --only firestore
firebase deploy --only auth
```

Android EAS builds and OTA updates:

```sh
npx eas-cli env:push preview --path .env.local
npm run build:android:apk
npm run build:android:aab
npm run update:preview
npm run update:production
```

Landing checks and Vercel deploy:

```sh
cd landing
npm run typecheck
npm run build
npm run deploy:vercel
```

Product notes and design tokens are in [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md).

---

## Bahasa Indonesia

UangQ adalah aplikasi pencatat keuangan pribadi berbahasa Indonesia (Rupiah / IDR) untuk Android, iOS, dan Web (PWA). Aplikasi ini dibangun dengan Expo, React Native, Firebase Authentication, dan Cloud Firestore agar pencatatan transaksi cepat dan saldo setiap dompet tetap sinkron.

- Website pengenalan dan unduhan APK: https://uang-q.vercel.app
- Aplikasi Web / PWA: https://uangq-bqz8b.firebaseapp.com *(untuk login Google di browser HP, pakai alamat `firebaseapp.com` ini)*
- Halaman rilis APK: https://github.com/abingpong/UangQ/releases

### Fitur utama

- Catat cepat lewat suara atau foto struk. Rekam ucapan seperti *"makan siang 25 ribu"* atau unggah struk belanja untuk mengisi nominal, kategori, dan catatan. Pembacaan lokal (`tesseract.js` di web dan parser frasa lokal) dijalankan terlebih dahulu, lalu memakai Gemini lewat Firebase AI Logic sebagai cadangan tanpa menyimpan API key di aplikasi. AI hanya mengisi draf dan baru tersimpan setelah Anda konfirmasi.
- Ledger atomik di Firestore. Setiap tambah, ubah, hapus transaksi, transfer antar dompet, dan pelunasan utang memperbarui saldo dalam satu transaksi atomik yang dijaga `firestore.rules`, sehingga ketukan ganda atau jaringan putus tidak mencatat dua kali.
- Pemisahan dompet Tunai, Bank, E Wallet, dan Investasi dengan logo penyedia Indonesia dan global, transfer dengan biaya admin opsional, rekonsiliasi saldo, anggaran bulanan, target tabungan, utang piutang, transaksi berulang, kategori kustom, serta tombol undo.
- Ringkasan arus kas harian, mingguan, bulanan, atau rentang tanggal bebas, grafik kategori, perbandingan antar periode, dan ekspor CSV.
- Kunci PIN 6 angka dan biometrik (sidik jari atau Face ID) di perangkat native, dukungan 6 bahasa (`id`, `en`, `ms`, `ja`, `zh`, `es`), mode terang dan gelap, 3 gaya tampilan, PWA offline, dan pembaruan langsung di aplikasi melalui `expo-updates`.

### Memasang di HP

- Untuk Android (APK), unduh file `.apk` dari https://uang-q.vercel.app lalu pasang di ponsel. Pembaruan berikutnya bisa dicek dari menu Akun lalu Cek pembaruan aplikasi tanpa mengunduh ulang APK.
- Untuk memasang sebagai PWA di browser, buka https://uangq-bqz8b.firebaseapp.com lewat Chrome di Android lalu pilih Instal aplikasi, atau lewat Safari di iPhone lalu pilih Bagikan dan Tambah ke Layar Utama.

### Pengembangan lokal

Gunakan Node.js 24, instal dependensi dengan `npm ci`, salin `.env.example` menjadi `.env.local`, lalu jalankan `npm run web` untuk browser atau `npm start` untuk Expo. Perintah pengujian, build Android EAS, update OTA, dan deploy Firebase atau Vercel tersedia lengkap pada bagian English di atas.

Dokumentasi produk dan desain ada di [PRODUCT.md](PRODUCT.md) dan [DESIGN.md](DESIGN.md).
