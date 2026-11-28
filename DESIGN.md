# DESIGN.md — Shwaas (AirAssist) Visual System

## Brand Palette (Sampled from `frontend/public/Shwaas_Clean_Air_Urban_Logo.png`)
- **Deep Navy (`--brand-navy-900`)**: `#00153C` — wordmark, primary headings, light-mode body text (16.5:1 on `#FFFFFF`)
- **Deep Royal (`--brand-navy-700` / `--brand-link`)**: `#013877` — light-mode links (10.4:1 on `#FFFFFF`)
- **Mid Blue / Cerulean (`--brand-blue-600`)**: `#0769B5` — primary buttons, swoosh accents (5.60:1 on `#FFFFFF`)
- **Electric Cyan (`--brand-sky-400`)**: `#45B4ED` — focus rings, dark-mode link base (`#7DD3FC`, 10.2:1 on `#020917`)
- **Sunrise Accent**: `#FD8B02` / `#FEA32A` / `#FDB74F` — safe-window highlights (text uses `#9A3412` light / `#FDB74F` dark for WCAG AA contrast)
- **Semantic Green (Non-Brand)**: `#15803D` (`bg-emerald-700` for white-text buttons) — strictly for emissions saved and community pledges

## Surfaces
- **Light**: Canvas `#F8FAFC`, Surface `#FFFFFF`, Border `#E2E8F0`
- **Dark**: Canvas `#020917`, Surface `#07152E`, Border `#11284E`

## Layout & Component Rules
- **Flat Hierarchy**: Use outer section cards (`rounded-2xl border`) with borderless inner surface tints (`bg-[var(--bg-canvas)]`) or dividers—avoid nesting bordered cards inside bordered cards.
- **Logo**: Always render with the Next.js Image component (`priority`, explicit width/height, `alt="Shwaas – clean air for urban families"`). In dark mode, swap to `frontend/public/Shwaas_Clean_Air_Urban_Logo_dark.png` (transparent background with `#F8FAFC` wordmark, no white box).
- **US EPA AQI Categories**: Always pair color with an icon, text category label, and numeric value.
