# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

One Expo/React Native codebase ships to web, Android, and iOS with a single visual language. Web is the platform verified first; native builds share the same screens.

## Users

Right now the owner is the main user: one person recording their own daily money in Rupiah across cash, bank accounts, and e-wallets. Later the app is meant for anyone in Indonesia, so it should not assume a profession, income level, or financial literacy.

## Product Purpose

UangQ records income and expenses in Rupiah and keeps every wallet's balance correct. Success is when recording a transaction takes seconds and the balances shown match the real wallets.

## Positioning

Fast capture and trustworthy balances matter equally. A transaction can be spoken as a voice note or taken from a photo of a receipt (struk/nota), and the balance change is written in the same atomic Firestore transaction as the entry (enforced by `firestore.rules`), so a double tap or a network retry never counts twice.

## Operating Context

- The app is opened on a phone, often mid-errand: right after paying, at the cashier, or while walking. One-handed use and short sessions are the norm.
- Inputs: typed amounts in Indonesian grouping ("25.000"), spoken phrases ("makan siang 25 ribu"), and photos of paper receipts and printed notas.
- Wallet types: tunai (cash), bank, e-wallet, investasi.
- Screens: Splash, Pengenalan (first run only), Masuk/Daftar/Lupa kata sandi, Setup (name + first wallet), Beranda, Dompet, Transaksi (list + form), Laporan (period summary, CSV export), Pengaturan.

## Capabilities and Constraints

- Backend: Firebase (Authentication + Cloud Firestore with owner-only security rules). The web config in the bundle is public by design; no secret ships in the app.
- Auth: email + password with Firebase password reset; Google sign-in on the web build.
- AI capture: receipt photos and voice notes are read by Google Gemini through Firebase AI Logic. The AI only fills a draft; the user always reviews before saving.
- All copy is in Bahasa Indonesia; currency is IDR with no decimals in the UI.

## Brand Commitments

- Name: UangQ. A new logo is being made: a "Q" monogram whose tail reads as a coin / Rupiah mark.
- Voice: plain, direct Bahasa Indonesia, "Anda" form, no hype.

## Evidence on Hand

No real users, testimonials, or metrics yet. Demo amounts must be labeled as examples.

## Product Principles

1. Recording is faster than forgetting: capture first, tidy up later.
2. The balance is sacred: nothing is saved without the user confirming it, and nothing is counted twice.
3. AI suggests, the person decides.
4. Works one-handed on a small phone before it works on a desktop.

## Accessibility & Inclusion

WCAG 2.2 AA: 4.5:1 text contrast, 44px touch targets, visible labels, color never the only signal for income vs expense.
