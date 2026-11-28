# Shwaas (AirAssist / श्वास)
### GenAI-Powered Urban Smog Navigator & Direct Exposure Reduction Assistant

[![Shwaas CI](https://github.com/Bhaveshk46/Shwaas/actions/workflows/ci.yml/badge.svg)](https://github.com/Bhaveshk46/Shwaas/actions/workflows/ci.yml)
[![Shwaas Security](https://github.com/Bhaveshk46/Shwaas/actions/workflows/security.yml/badge.svg)](https://github.com/Bhaveshk46/Shwaas/actions/workflows/security.yml)
[![Coverage >=80%](https://img.shields.io/badge/Coverage-%E2%89%A580%25-brightgreen.svg)](docs/CICD.md)
[![WCAG 2.2 AA](https://img.shields.io/badge/Accessibility-WCAG%202.2%20AA-success.svg)](https://www.w3.org/WAI/WCAG22/quickref/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

**Shwaas (AirAssist)** is a GenAI-assisted environmental health navigator that helps families and communities respond to severe winter smog and urban air pollution. Rather than stopping at raw AQI numbers, it combines **live local air quality data**, **deterministic exposure physics**, and **Google Gemini** to recommend practical low-emission daily routines, indoor air-quality hacks, and sustainable commute/cooking alternatives—while transparently showing **how much PM2.5 and emissions each choice avoids**.

---

## 1. Chosen Vertical

**Urban Environmental Health & Household Clean-Air Resilience (CleanTech / Public Health)**

Severe winter smog episodes (thermal inversions, vehicular exhaust, road dust resuspension, and biomass/solid-fuel burning) disproportionately harm urban families, children, seniors, and daily commuters across Indian cities and polluted metros worldwide. Most consumer weather apps stop at showing a single AQI score without translating that number into household-specific, budget-aware actions or explaining the tangible exposure benefit of following them. Shwaas bridges that gap at the household and neighborhood level.

---

## 2. Approach & Logic

Shwaas uses a **hybrid neuro-symbolic architecture** that separates **mathematical exposure modeling** from **GenAI communication**:

### A. Deterministic Micro-Environmental Physics Engine (`backend/app/services/impact_calculator.py`)
LLMs should never hallucinate health impact numbers or carbon savings. Every quantitative metric in Shwaas is computed deterministically first using peer-reviewed environmental formulas:

1. **Three-Microenvironment Inhaled Dose Model** (`US EPA Exposure Factors Handbook, Ch. 6`):
   $$\text{Daily Intake}\;(\mu\text{g/day}) = \sum_{i \in \{\text{indoor},\,\text{commute},\,\text{outdoor}\}} C_i \times V_i \times t_i$$
   - Resting indoor ventilation: `0.55 m³/h`, light commute: `1.10 m³/h`, vigorous outdoor: `1.95 m³/h`, scaled by `1.25×` when children are present.
2. **Indoor Envelope & Cooking Adjustments** (`LBNL-44122` / Chen & Zhao):
   - Indoor/Outdoor (I/O) infiltration ratios by home sealing (`well_sealed`: `0.35`, `moderately_drafty`: `0.65`, `open_ventilated`: `0.85`).
   - Floor/building dust factors (`apartment_high`: `0.88`, `apartment_low`: `1.05`, `independent_house`: `1.00`, `slum_unsealed`: `1.20`).
   - Purifier attenuation (`0.50×` baseline indoor residual when already owned) + `2h/day` cooking PM2.5 contribution (`biomass_wood_coal`: `+95 µg/m³`, `kerosene`: `+45 µg/m³`, `lpg_piped_gas`: `+15 µg/m³`, `electric_induction`: `+2 µg/m³`).
3. **Diurnal Thermal Inversion & Safe-Window Physics**:
   - Models morning traffic inversion trapping (`1.45×` surface factor) and midday solar dispersion relief (`0.72×`) alongside real 24-hour Open-Meteo hourly curves to identify the cleanest outdoor window today.
4. **Interventions & Emissions Saved** (`UK DEFRA` / `US EPA GHG Factors`):
   - Computes realistic exposure reductions (`%` cut capped at `92%`, daily `µg/day` avoided) across user budget tiers (`free_diy`: `28%` indoor cut, `low_budget`: `50%` DIY box-fan/MERV-13 filter cut, `moderate_premium`: `72%` HEPA cut; plus mode-specific N95/timing cuts).
   - Computes weekly `CO2` (`kg/week`) and smog precursor (`NOx/VOC g/week`) reductions from transit/carpool and clean-cooking swaps, outputting step-by-step symbolic formulas and citations for the **How We Calculated This** view.

### B. Dual-Scale AQI Engine: US EPA AQI + Official India CPCB NAQI
- **Live Data Pipeline** (`backend/app/services/aqi_service.py`): Queries **WAQI (`aqicn.org`)** government ground stations within `75 km` (validated via Haversine distance) as primary current reading and falls back cleanly to **Open-Meteo Air Quality** atmospheric models when no nearby station is available, while fetching 24-hour hourly and 3-day forecasts with in-memory TTL caching and HTTP connection pooling (`httpx.AsyncClient`).
- **Dual Standards**: Computes both **US EPA AQI** and **India CPCB NAQI** sub-indices (`max(PM2.5 sub-index, PM10 sub-index)`) server-side (`models/aqi.py`) and client-side (`src/lib/aqi-scale.ts`), letting users toggle live between **US AQI** and **India NAQI** across the main gauge, hourly strip, and 3-day forecast.

### C. Grounded, Delimited GenAI + Deterministic Fallback (`backend/app/services/gemini_service.py`)
- Pre-computed numeric results and user context are passed to **Google Gemini (`gemini-2.5-flash`)** inside explicit `<user_input>...</user_input>` XML delimiters with `max_output_tokens` caps and strict JSON schema validation.
- System instructions enforce a plain-language reading level (avoiding dense jargon), forbid altering pre-computed numbers, and support **English** and **Hindi** (`en` / `hi`).
- **Zero-downtime fallback**: If Gemini is unconfigured, times out, or returns malformed JSON, an offline deterministic rules engine generates tailored schedules, budget/purifier-aware indoor hacks, and cleaner swaps automatically.

---

## 3. How the Solution Works

```
+-------------------------------------------------------------------+
|               Next.js 15 App Router (TypeScript)                  |
|  Air Now (US AQI / India NAQI) • Your Home • Your Plan • Community|
|  SSE Streaming Chat • Bilingual EN/HI • Dark Mode • WCAG 2.2 AA   |
+-------------------------------------------------------------------+
                 |                                  |
     Location (GPS/Search)              Profile / Chat / Community
                 v                                  v
+-------------------------+      +----------------------------------+
| WAQI Ground Stations +  | <--- |         FastAPI Backend          |
| Open-Meteo + Nominatim  |      | - Coordinate rounding (~1.1 km)  |
+-------------------------+      | - Prompt-injection guard + CSP   |
                                 | - Rate limiter + magic-byte check|
                                 | - SQLite WAL store (posts/users) |
                                 +----------------------------------+
                                            |               |
                              Exact Dose & CO2 Math   Strict JSON / SSE
                                            v               v
                                 +-------------------+ +------------+
                                 | impact_calculator | |   Gemini   |
                                 | (EPA/LBNL/DEFRA)  | |  2.5 Flash |
                                 +-------------------+ +------------+
```

### User Flow
1. **Air Now (`/` default tab)**: Auto-detects location (supporting both precise and approximate mobile location permissions with IP fallback, visible loading states, and `1.1 km` coordinate rounding) or lets families search any global/Indian city with predictive autocomplete. Displays US AQI ↔ India CPCB NAQI, PM2.5/PM10 breakdown, WHO guideline comparison, safest outdoor time window, and 8-hour / 3-day outlook.
2. **Your Home (`LifestyleForm`)**: Quick presets or custom toggles for household members (kids, seniors, expectant mothers, asthma/respiratory sensitivities), commute mode & distance, home type & sealing, existing purifier, cooking fuel, outdoor hours, and budget tier (`Free / DIY`, `Low Budget`, `Moderate / Premium`).
3. **Your Plan (`RoutineTimeline` + `MethodologyView`)**: Shows time-slotted morning/midday/evening guidance, interactive indoor hacks checklist, sustainable swap cards with personal + community impact notes, vulnerable-group alerts, and an expandable **How We Calculated This** breakdown citing every formula and scientific source.
4. **Ask Shwaas (`GroundedChat`)**: Floating assistant streamed live via **Server-Sent Events** (`POST /api/chat/stream`), grounded in the current city, AQI, and household context, with medical disclaimers on symptom/medication queries.
5. **Community (`PledgeTracker`)**: Neighborhood wall for sharing clean-air tips, photo/voice updates (verified by file magic-bytes, optional Gemini voice transcription), weekly CO2 pledges, and activity streaks—supporting both Firebase Google Sign-In and native FastAPI manual accounts.

---

## 4. Assumptions Made

1. **Particulate Proxy for AQI & Dose**: Daily exposure calculations use PM2.5 (`µg/m³`) as the primary health-relevant fine particulate metric; CPCB NAQI computes `max(PM2.5, PM10)` sub-indices when both particulates are available (`NO2`/`SO2`/`CO`/`O3` 8-hr monitoring gases are not separately weighted when absent from free global forecast feeds).
2. **Modeled Microenvironment Estimates**: Indoor concentrations assume equilibrium infiltration ratios (`LBNL-44122`), `2h/day` cooking duration, and an `~18 km/h` average urban commute speed (bounded `0.3–3.0 h/day`). All values are explicitly labeled as **estimates**, not clinical measurements.
3. **Diurnal Urban Smog Profile**: Morning/evening peaks reflect shallow urban winter boundary-layer trapping (`1.45×` commute multiplier), while midday (`~13:00–15:30`) assumes improved thermal mixing (`0.72×`). Coastal or industrial point-source spikes can diverge from typical diurnal curves.
4. **Location Privacy**: Coordinates sent to `/api/aqi` and `/api/plan` are rounded to `2` decimal places (`~1.1 km` neighborhood resolution) before external API calls and caching—precise GPS coordinates and PII are never persisted in logs.
5. **Non-Medical Informational Guidance**: All routines, mask advice, and chat replies carry explicit disclaimers and are not a substitute for professional medical diagnosis or emergency care.
6. **Persistence Scope**: Community posts, user sessions, and streak logs currently use SQLite (`WAL` mode + indexed queries in `backend/data/community.db`) for zero-dependency deployment; multi-region PostgreSQL/PostGIS scaling is documented in [docs/CICD.md](docs/CICD.md).

---

## 5. Quality, Security & Accessibility Highlights

- **Security**: CSP, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, CORS allowlist, `X-Forwarded-For`-aware rate limiting, `<user_input>` prompt-injection defenses, magic-byte media upload verification, and `0` high/critical vulnerabilities in `npm audit` and `pip-audit`.
- **Efficiency**: TTL caches for AQI (`15 min`), plans (`30 min`), and geocoding (`1–24 h`), persistent `httpx.AsyncClient` connection pooling, `asyncio.to_thread` non-blocking Gemini SDK calls + SSE streaming, self-hosted `@fontsource` fonts, `290×100` WebP brand assets, and `next/dynamic` code splitting (`179 kB` First Load JS on `/`).
- **Accessibility (WCAG 2.2 AA)**: Skip link, semantic landmarks and `role="group"` fieldsets, modal keyboard focus trap with return-focus restoration, `>=44px` touch targets, `aria-live="polite"` status updates, non-color status badges/labels, `prefers-reduced-motion`, dark mode, and `0` serious/critical `@axe-core/playwright` violations across all tabs.

---

## 6. Running & Verifying Locally

### Option A: Single-Command Full Verification
```bash
npm run verify       # Ruff lint/format, mypy, pytest (>=80% cov), Prettier, ESLint, tsc, Vitest (>=80% cov), Next build & bundle budget
npm run verify:e2e   # Includes Playwright critical flows & @axe-core/playwright accessibility audit
```

### Option B: Local Python + Node.js Servers
```bash
# Terminal 1: Backend
cd backend
cp .env.example .env   # add GEMINI_API_KEY / WAQI_API_TOKEN as needed
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2: Frontend
cd frontend
cp .env.example .env.local   # optional NEXT_PUBLIC_FIREBASE_* & NEXT_PUBLIC_BACKEND_URL
npm ci
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend health/readiness: `http://localhost:8000/api/health` & `/api/ready`

### Option C: Docker Compose
```bash
docker compose up --build
```

---

## 7. CI/CD & Production Architecture

Push commits to `main` are validated by GitHub Actions workflows in `.github/workflows/`:
- **Shwaas CI (`ci.yml`)**: Frontend lint/format/typecheck/Vitest/Next build/bundle budget, Backend Ruff/`mypy`/SQLite schema integrity/`pytest` (with Gemini mocked), Playwright + `@axe-core/playwright`, and Lighthouse CI budgets.
- **Shwaas Security (`security.yml`)**: `npm audit`, `pip-audit`, Gitleaks secret scan, CodeQL (`javascript-typescript` & `python`), and Trivy filesystem & container image scans + CycloneDX SBOMs.
- **Deploy & Monitor (`deploy.yml`, `synthetic-monitor.yml`, `release.yml`)**: GHCR container builds, Render/Vercel deploy & readiness verification with automatic rollback when configured, synthetic uptime probes, and tag-triggered releases with SBOM attachment.

### Cloud Hosting Notes (Vercel + Render)
- **Frontend (Vercel)**: Set `NEXT_PUBLIC_BACKEND_URL` to the deployed Render API URL (no trailing slash) and redeploy so the client bundle points to production.
- **Backend (Render)**: Set `CORS_ALLOWED_ORIGINS` (e.g. `["https://shwaas-one.vercel.app"]`), `ENVIRONMENT=production`, `DEBUG=false`, `GEMINI_API_KEY`, and optionally `WAQI_API_TOKEN`.
- **Render Free-Tier Cold Start**: Render free-tier web services spin down after `15 minutes` of inactivity (`~30–50 s` cold start on the first request). Warm the backend via `GET /api/health` before live demos or enable the `15-minute` `synthetic-monitor.yml` probe (`PROD_BACKEND_URL`).

Full pipeline gate details and future database scaling notes are in [docs/CICD.md](docs/CICD.md).
