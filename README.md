# AirAssist (Shwaas / श्वास)
### GenAI-Powered Urban Smog Navigator & Direct Exposure Reduction Architecture

[![Shwaas CI](https://github.com/bhaveshkumawat/shwaas/actions/workflows/ci.yml/badge.svg)](https://github.com/bhaveshkumawat/shwaas/actions/workflows/ci.yml)
[![Shwaas Security](https://github.com/bhaveshkumawat/shwaas/actions/workflows/security.yml/badge.svg)](https://github.com/bhaveshkumawat/shwaas/actions/workflows/security.yml)
[![Coverage >=80%](https://img.shields.io/badge/Coverage-%E2%89%A580%25-brightgreen.svg)](docs/CICD.md)
[![Release](https://github.com/bhaveshkumawat/shwaas/actions/workflows/release.yml/badge.svg)](https://github.com/bhaveshkumawat/shwaas/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![WCAG AA](https://img.shields.io/badge/Accessibility-WCAG%202.1%20AA-success.svg)](https://www.w3.org/WAI/WCAG21/quickref/)

**AirAssist (Shwaas)** is an AI-powered atmospheric resilience assistant engineered to help families and urban communities navigate severe winter smog and urban air pollution. It combines real-time ground-station and atmospheric AQI data with deterministic micro-environmental physics to recommend safe activity windows, low-emission daily routines, indoor air quality hacks, and sustainable swaps—while explaining the direct mathematical impact of every choice.

---

## 1. System Architecture

```
                                    +-------------------------------------------------------------+
                                    |                   Next.js 15 (App Router)                   |
                                    |    TypeScript (Strict) + Tailwind v4 + Lucide React         |
                                    +-------------------------------------------------------------+
                                               |                                      |
                                      Location / Profile                            Queries
                                               |                                      |
                                               v                                      v
+------------------------+          +-------------------------------------------------------------+
|  WAQI Ground Stations  | <------- |                     FastAPI Backend                         |
|  + Open-Meteo Forecast |          |  - Security & Rate Limiting + Request ID JSON Logs          |
+------------------------+          |  - Privacy Coordinate Rounding (~1.1km)                     |
                                    |  - /api/health (liveness) & /api/ready (SQLite probe)       |
                                    +-------------------------------------------------------------+
                                               |                                      |
                                    Deterministic Intake Math                Strict JSON Schema
                                               |                                      |
                                               v                                      v
                                    +----------------------+              +-----------------------+
                                    | impact_calculator.py |              |   Google Gemini API   |
                                    | EPA & LBNL Formulas  | -----------> | Grounded Explanation  |
                                    +----------------------+              +-----------------------+
```

---

## 2. CI/CD Pipeline Overview (Direct-to-Production)

```
Pull Request / Push to main
   ├── Shwaas CI (ci.yml)
   │     ├── Path Filter + PR Title Lint (Conventional Commits)
   │     ├── Frontend: npm ci -> ESLint -> Prettier -> tsc -> Vitest (>=80% cov) -> next build -> Bundle Budget
   │     ├── Backend:  Ruff lint/format -> mypy -> SQLite Schema Check -> pytest (>=80% cov, Gemini mocked)
   │     ├── E2E + A11y: Playwright critical flows + @axe-core/playwright (0 serious/critical)
   │     └── Lighthouse CI: Perf >=90, A11y >=95, Best Practices >=90, SEO >=90
   │
   └── Shwaas Security (security.yml)
         ├── npm audit + pip-audit (fail on high/critical)
         ├── Gitleaks secret scan + Dependency Review
         ├── CodeQL (JS/TS & Python)
         └── Trivy (Filesystem + Built Docker Images) + CycloneDX SBOM
            │
            ▼ (Both succeed on main -> automatic, zero manual approval)
   Deploy to Production (deploy.yml)
     1. Build SHA-tagged Docker images ONCE -> push to GHCR
     2. Deploy Backend (Render) -> poll /api/ready
     3. Deploy Frontend (Vercel)
     4. Smoke tests (/api/health, /api/aqi, /api/plan, error leak check)
     5. Auto-rollback on any verification failure
            │
            ▼
   Synthetic Monitor (every 15m) + Release Please (SemVer + SBOM)
```

Full gate rationale, branch ruleset settings, and observability details are in [docs/CICD.md](docs/CICD.md).

---

## 3. Environments, URLs & Required Secrets

| Environment | Frontend | Backend | Notes |
|---|---|---|---|
| **Local Dev** | `http://localhost:3000` | `http://localhost:8000` | `docker compose up --build` or manual servers |
| **PR Preview** | Ephemeral Vercel URL (posted on PR) | Mocked / non-prod `PREVIEW_BACKEND_URL` | Auto-torn down on PR close |
| **Production** | `PROD_FRONTEND_URL` (e.g. `https://shwaas.vercel.app`) | `PROD_BACKEND_URL` (e.g. `https://shwaas-api.onrender.com`) | Auto-deployed from `main` |

### Required GitHub Secrets & Variables (`Settings -> Environments -> production` & Repo Secrets)

- **Secrets (Production Environment)**:
  - `RENDER_API_KEY` & `RENDER_SERVICE_ID` (or `RENDER_DEPLOY_HOOK_URL`) — Backend container deploy & rollback
  - `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` — Frontend production & PR preview deploys
- **Repository Variables**:
  - `PROD_BACKEND_URL` — Public backend base URL (used for smoke tests & synthetic monitoring)
  - `PROD_FRONTEND_URL` — Public frontend URL
  - `PREVIEW_BACKEND_URL` — Non-production backend URL for PR previews

---

## 4. Manual Rollback (One Command)

Production deploys automatically roll back if post-deploy verification fails. To roll back manually:

```bash
# Backend (Render):
curl -X POST "https://api.render.com/v1/services/$RENDER_SERVICE_ID/deploys/$PREV_DEPLOY_ID/rollback" \
  -H "Authorization: Bearer $RENDER_API_KEY"

# Frontend (Vercel):
npx vercel rollback --yes --token="$VERCEL_TOKEN"
```

---

## 5. Running Locally

### Option A: One-Command Docker Compose (Recommended)
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000` (`/api/health`, `/api/ready`)

### Option B: Local Python + Node.js
```bash
# Terminal 1: Backend
cd backend
cp .env.example .env   # add GEMINI_API_KEY / WAQI_API_TOKEN as needed
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2: Frontend
cd frontend
npm ci
npm run dev
```

### Option C: Single-Command Full Verification
```bash
npm run verify       # Runs Ruff, mypy, pytest (>=80%), Prettier, ESLint, tsc, Vitest (>=80%), Next build & bundle budget
npm run verify:e2e   # Includes Playwright E2E & @axe-core/playwright accessibility audit
```
