---
name: UangQ
description: Pencatat uang Rupiah yang lembut dan ramah, dicatat lewat suara atau foto struk.
colors:
  indigo: "#5B47E0"
  indigo-soft: "#ECE9FD"
  gradient-start: "#4F46E5"
  gradient-mid: "#6D4AEB"
  gradient-end: "#8B5CF6"
  receipt-green: "#047857"
  receipt-teal: "#0F766E"
  ground: "#F3F3FA"
  surface: "#FFFFFF"
  field: "#F5F5FB"
  ink: "#16162E"
  ink-secondary: "#55556E"
  ink-muted: "#6B6B85"
  rule: "#E7E7F1"
  on-gradient-soft: "#E2DEFF"
  income: "#14804A"
  expense: "#D02F3C"
  night-ground: "#0F0F1A"
  night-surface: "#1A1A2B"
  night-ink: "#F2F2FA"
  night-accent: "#9A8CFF"
  night-income: "#4ADE80"
  night-expense: "#FF7F8A"
  wallet-1: "#5B47E0"
  wallet-2: "#0E9F6E"
  wallet-3: "#E8730C"
  wallet-4: "#0284C7"
  wallet-5: "#DB2777"
  wallet-6: "#7C3AED"
  cat-food: "#E8730C"
  cat-transport: "#0284C7"
  cat-shopping: "#7C3AED"
  cat-snack: "#DB2777"
  cat-travel: "#0D9488"
  cat-study: "#2563EB"
  cat-bills: "#CA8A04"
  cat-health: "#E11D48"
  cat-fun: "#4F46E5"
  cat-beauty: "#C026D3"
  cat-sport: "#16A34A"
  cat-salary: "#15803D"
  cat-allowance: "#0891B2"
  cat-other: "#64748B"
  cat-other-chart: "#94A3B8"
  scrim: "rgba(14,12,40,0.45)"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "38px"
    fontWeight: 800
    letterSpacing: "-0.8px"
    fontFeature: "tnum"
  headline:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "26px"
    fontWeight: 800
    letterSpacing: "-0.6px"
  title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    letterSpacing: "-0.4px"
  body:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  data:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "14.5px"
    fontWeight: 700
    fontFeature: "tnum"
rounded:
  control: "14px"
  card: "20px"
  balance: "24px"
  sheet: "28px"
  chip: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  gutter: "18px"
  section: "20px"
---

# Design System: UangQ

## Overview

Soft, friendly fintech for one person recording daily Rupiah on a phone. Lavender-grey ground, white rounded cards that float on a soft shadow, one indigo-to-violet gradient card that carries the money, and colourful category icons that make a list scannable at a glance. The two capture paths (voice and receipt photo) are always one tap away: on Beranda as two cards under the balance, and behind the raised "+" in the centre of the tab bar.

Chosen by the user on 2026-12-05 with two reference mockups (soft indigo finance app; green receipt app) and the instruction to keep voice and receipt capture as the core. Replaces the earlier "Rupiah banknote" world.

## Colors

- **Indigo (`#5B47E0`)** is the one action colour: primary buttons, selected chips and tabs, links, focus.
- **Balance gradient** (`#4F46E5 → #6D4AEB → #8B5CF6`, diagonal) appears on exactly three things: the balance card, the auth brand card, and the capture "+" button / voice tile. White text on it; secondary text `#E2DEFF`.
- **Receipt green** (`#047857 → #0F766E`) marks the photo-receipt path wherever it sits next to voice.
- **Income green / expense red** colour amounts, always with a `+` / `−` sign so colour is never the only signal.
- **Category colours** are fixed per category (see `components/CategoryIcon.tsx`), shown as a ~10% tint behind a full-colour icon. Wallet colours are fixed per wallet position.
- Dark theme ("Gelap") keeps the same roles with lifted accents (`#9A8CFF`, `#4ADE80`, `#FF7F8A`); text on light-red/indigo fills turns dark.

## Typography

Plus Jakarta Sans (an Indonesian-designed geometric sans) carries everything. ExtraBold for amounts and screen titles, Bold for section titles and figures, SemiBold for row titles and labels, Regular for body. Figures always use tabular numerals. Amounts shrink to fit their line instead of wrapping (`Nominal` in `components/Money.tsx`).

## Elevation

One soft shadow for cards (`0 6px 18px` at 6% of `#2A2470`), a stronger coloured shadow under the gradient card and the "+" button. A card has a shadow or a border, never both. Dark theme drops card shadows and relies on the surface step.

## Components

- **GradientCard** (`components/Money.tsx`): balance and net flow; two faint white circles in the top-right corner.
- **Card** (`components/FinanceUI.tsx`): white, 20px radius, the container for every grouped list.
- **Rows**: 44px category or wallet badge (rounded square, tinted), title + meta, right-aligned amount. Rows in one card are split by hairlines.
- **Tab bar**: Beranda, Riwayat, raised gradient "+", Laporan, Akun. White, 24px top corners.
- **CaptureSheet**: bottom sheet behind "+": two large gradient tiles (Rekam suara, Foto struk), then rows for gallery and manual entry.
- **QuickCapture**: the same two tiles on the form; recording shows a breathing mic, a timer to 1:00, Batal / Selesai. Any voice failure opens the on-device phrase reader (`lib/localDraft.ts`).
- **Segmented control**: pill track in the field colour, the selected segment filled (red/green for expense/income on the form, indigo elsewhere).
- **Chips**: full pills, optional colour dot for wallets.
- **Splash** (`components/Splash.tsx`): full-bleed gradient; the white logo tile springs in (scale + slight turn), then wordmark and line rise with an exponential ease-out. The app's one authored motion moment; reduced motion shows the end state.
- **Intro** (`screens/IntroScreen.tsx`): first run only. Three paged scenes built from real product pieces (mic + transaction row, scanned receipt, balance card + donut) on a soft tinted disc; round next button inside a ring that fills per slide, a labelled "Buat akun" pill on the last.
- **AuthShell** (`components/AuthShell.tsx`): gradient hero with mark or round back button, white title and lilac subtitle; the form sits on a 28px-radius sheet that overlaps the hero by 30px. Fields carry a leading Lucide icon; new passwords show a three-step strength meter.

## Do's and Don'ts

Do:
- Do keep a category's icon and colour identical on every screen.
- Do keep voice and receipt capture one tap from Beranda.
- Do label sample figures as examples wherever real data is absent.
- Do let amounts shrink to fit.

Don't:
- Don't put the gradient on anything beyond the balance card, brand card and capture entry points.
- Don't use emoji as icons; use lucide icons in one stroke weight.
- Don't add kicker/eyebrow labels above headings, side-stripe borders, or gradient text.
- Don't rely on colour alone for income vs expense.
