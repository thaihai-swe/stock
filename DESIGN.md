---
name: Stock Manager
description: Private wealth treasury ledger aesthetic for Vietnamese equity portfolio management and enterprise valuation.
colors:
  forest-jade: "#0F3D2E"
  forest-jade-hover: "#195944"
  forest-jade-border: "#18513E"
  amber-bronze: "#B45309"
  amber-bronze-hover: "#92400E"
  alabaster-ground: "#F8F6F1"
  paper-surface: "#FFFEFB"
  parchment-subtle: "#F3EFE6"
  parchment-border: "#E4DDD0"
  ink-primary: "#12261E"
  ink-secondary: "#5C6860"
  night-ground: "#0E1512"
  night-surface: "#141E1A"
  night-header: "#0B291F"
  night-border: "#23332C"
  profit-jade: "#15803D"
  loss-crimson: "#BE123C"
typography:
  display:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "'tnum' 1"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  shell-header:
    backgroundColor: "{colors.forest-jade}"
    textColor: "#F4F1EA"
    height: "60px"
  button-primary:
    backgroundColor: "{colors.amber-bronze}"
    textColor: "#FFFDF7"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.amber-bronze-hover}"
  card:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: Stock Manager

## Overview

**Creative North Star: "Institutional Equity Ledger"**

Stock Manager brings the calm authority of a private wealth ledger to Vietnamese retail equity investors. Rather than mimicking generic indigo-on-slate SaaS templates or neon-dark crypto terminals, the interface pairs a deep forest-jade operational header with warm alabaster paper surfaces, hairline dividers, and warm amber-bronze primary actions.

Every screen operates in **Operate** mode: familiarity, scanability, and numerical precision come first. Vietnamese diacritics render cleanly in `Be Vietnam Pro`, while VND amounts, percentages, P/E multiples, and FIFO P&L figures align in tabular `JetBrains Mono`. In Dark Mode, the palette shifts to deep pine-slate (`#0E1512`) and elevated pine surfaces (`#141E1A`) to protect investors' eyes during multi-hour market sessions without losing warmth or contrast.

**Key Characteristics:**
- Deep Forest-Jade (`#0F3D2E`) navigation shell anchoring every view.
- Warm Alabaster (`#F8F6F1`) ground with Crisp Paper (`#FFFEFB`) cards and `#E4DDD0` hairline borders.
- Warm Amber-Bronze (`#B45309`) reserved strictly for primary actions (`+ Ghi Lệnh`, key highlights).
- Semantic Jade (`#15803D`) and Crimson (`#BE123C`) reserved strictly for P&L, Margin of Safety, and risk states.
- Zero purple/indigo AI gradients, zero nested cards, zero emoji-as-icons.

## Colors

Restrained, high-trust financial palette built from warm paper neutrals, deep forest-jade shell authority, and purposeful amber-bronze accents.

### Primary
- **Forest Jade** (`#0F3D2E`): Top navigation header, active tab pills, primary stock ticker ink in light mode.
- **Forest Jade Hover** (`#195944`): Active navigation pill background and interactive header states.

### Secondary
- **Amber Bronze** (`#B45309`): Primary CTA buttons (`+ Ghi Lệnh`), brand seal mark, and high-priority attention badges.

### Neutral
- **Alabaster Ground** (`#F8F6F1`): Main page canvas in light mode.
- **Paper Surface** (`#FFFEFB`): Primary card and table surface in light mode.
- **Parchment Subtle** (`#F3EFE6`): Table headers, secondary panels, and inactive pill tracks in light mode.
- **Parchment Border** (`#E4DDD0`): 1px structural hairline dividers.
- **Night Ground** (`#0E1512`) / **Night Surface** (`#141E1A`) / **Night Border** (`#23332C`): Dark mode canvas, cards, and 1px hairline seams.

### Semantic
- **Profit Jade** (`#15803D` light / `#34D399` dark): Positive P&L, undervalued Margin of Safety, tailwind macro sectors.
- **Loss Crimson** (`#BE123C` light / `#FB7185` dark): Negative P&L, drawdown warnings, headwind sectors, destructive actions.

## Typography

- **Primary UI Face:** `Be Vietnam Pro` — engineered for crisp Vietnamese diacritics across headings, labels, navigation, and dense tables.
- **Numeric / Data Face:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` for VND currency, shares, ratios, and percentages.
- **Scale:** Fixed rem scale (`1.5rem` page title, `1rem` card title, `0.875rem` body, `0.75rem` dense tables/controls, `0.6875rem` uppercase table headers).

## Layout

- Max container width `1440px` (`max-w-7xl` / `max-w-[1440px]`) centered with consistent `24px–32px` desktop padding.
- Max 2 navigation levels: Top Forest-Jade Shell (`Danh Mục`, `Giao Dịch`, `Nghiên Cứu`, `Thị Trường`) + clean sub-tab strip per workspace.
- Progressive disclosure drawers for advanced quantitative models (DCF, Forensic M-Score, Sandbox, Trailing Stop details).

## Elevation & Depth

- Flat with hairline separation (`1px solid #E4DDD0` light / `#23332C` dark) and subtle tonal layering (`#F8F6F1` ground → `#FFFEFB` cards → `#F3EFE6` table headers).
- Minimal soft offset shadows only on floating menus, dropdowns, and modals; zero colored glow halos.

## Shapes

- `12px` (`rounded-xl`) for cards and panels.
- `8px` (`rounded-lg`) for buttons, inputs, tabs, and inner containers.
- `6px` (`rounded-md`) for compact status/MoS badges.

## Components

- **Shell Header (`AppShell.jsx`):** Forest-Jade (`#0F3D2E`) sticky bar with dropdown quick-menus, `Cmd/Ctrl + K` command search, Privacy toggle, Theme toggle, and Amber-Bronze `+ Ghi Lệnh` CTA.
- **Cards (`Card.jsx`):** Paper surface with hairline border, clean flex-wrap header, and zero-padding mode for full-bleed data tables.
- **Metrics (`Metric.jsx`):** Uppercase muted label, crisp tabular value, and semantic delta badge.
- **Tables:** Sticky left ticker column on wide tables, `tabular-nums`, `whitespace-nowrap`, and summary `<tfoot>` totals where applicable.

## Do's and Don'ts

- **Do:** Use `Be Vietnam Pro` + `tabular-nums` for all Vietnamese copy and financial figures.
- **Do:** Keep colors restrained so green/red P&L and amber warnings stand out immediately.
- **Do:** Pair every dark-mode surface with its corresponding pine-slate token (`#0E1512` / `#141E1A` / `#23332C`).
- **Don't:** Use purple/indigo gradients, gray text on colored buttons, or thick one-sided accent borders on rounded cards.
- **Don't:** Use `Inter` as the primary face or raw emojis in place of `lucide-react` icons.
