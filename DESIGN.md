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

<!-- impeccable:design-map -->
Name: UangQ
Colors: indigo #5B47E0, indigo-soft #ECE9FD, gradient-start #4F46E5, gradient-mid #6D4AEB, gradient-end #8B5CF6, receipt-green #047857, receipt-teal #0F766E, ground #F3F3FA, surface #FFFFFF, field #F5F5FB, ink #16162E, ink-secondary #55556E (+33 more in the frontmatter)
Fonts: Plus Jakarta Sans (display, headline, title, body, label, data)
Spacing: xs 4px, sm 8px, md 12px, lg 16px, gutter 18px, section 20px
Radius: control 14px, card 20px, balance 24px, sheet 28px, chip 999px
Don't:
- Don't put the gradient on anything beyond the balance card, brand card and capture entry points.
- Don't use emoji as icons; use lucide icons in one stroke weight.
- Don't add kicker/eyebrow labels above headings, side-stripe borders, or gradient text.
- Don't rely on colour alone for income vs expense.
Do:
- Do keep a category's icon and colour identical on every screen.
- Do keep voice and receipt capture one tap from Beranda.
- Do label sample figures as examples wherever real data is absent.
- Do let amounts shrink to fit.
Map: components/CategoryIcon.tsx
Map: components/Money.tsx
Map: components/FinanceUI.tsx
Map: lib/localDraft.ts
Map: components/Splash.tsx
Map: screens/IntroScreen.tsx
Map: components/AuthShell.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
