# Shwaas CI/CD & DevSecOps Architecture

This document explains every GitHub Actions workflow, quality/security gate, containerization choice, and production deployment safeguard in **Shwaas**, along with **why** each gate exists and which judging criterion it enforces.

---

## 1. Deployment Philosophy: Strict Gates -> Direct Production

Shwaas deploys **directly from `main` to production** with **no staging environment** and **no manual approval**.
Because there is no staging gate:
1. **Pre-merge CI & Security gates** must catch regressions, accessibility failures, leaked secrets, and vulnerable dependencies before code ever reaches `main`.
2. **Post-deploy verification** runs automatically against live production immediately after rollout.
3. **Automatic rollback** restores the previous known-good image/deployment if any smoke test fails.

---

## 2. Workflows & Gates

| Workflow | File | Trigger | Purpose & Judging Criterion |
|---|---|---|---|
| **Shwaas CI** | `.github/workflows/ci.yml` | `pull_request`, `push` to `main` | Enforces **Code Quality**, **Efficiency**, **Testing**, **Accessibility**, **Problem Alignment** |
| **Shwaas Security** | `.github/workflows/security.yml` | `pull_request`, `push` to `main`, weekly | Enforces **Security** (SAST, secret scan, container/FS scan, audits, SBOM) |
| **PR Preview** | `.github/workflows/preview.yml` | `pull_request` (`frontend/**`) | Ephemeral Vercel preview per PR using non-prod config; torn down on close |
| **Deploy to Production** | `.github/workflows/deploy.yml` | `workflow_run` (`Shwaas CI` + `Shwaas Security` success on `main`) | Builds SHA-tagged GHCR images once, deploys Backend -> `/api/ready` -> Frontend -> smoke tests -> auto-rollback |
| **Synthetic Monitor** | `.github/workflows/synthetic-monitor.yml` | Cron every 15 min | Probes `/api/health`, `/api/ready`, and frontend; opens a GitHub `incident` issue on outage |
| **Release** | `.github/workflows/release.yml` | `push` to `main` | Automated SemVer, `CHANGELOG.md`, GitHub Release, and CycloneDX SBOM attachment |

### Gate Details & Rationale

- **Path Filtering (`changes`)**: Docs-only PRs skip heavy frontend/backend/E2E builds to keep CI fast (<10 min) while keeping status checks reportable.
- **PR Title Lint (`pr-title-lint`)**: Enforces Conventional Commits (`feat:`, `fix:`, `ci:`, `docs:`) so `release-please` generates accurate SemVer bumps and changelogs.
- **Frontend Quality (`frontend-quality`)**: Runs `npm ci`, ESLint, Prettier, `tsc --noEmit`, Vitest with `>=80%` line/statement coverage, `next build`, and `bundle:check` (max 350 KB gzip single chunk, 1200 KB total JS) to protect mobile/low-bandwidth users.
- **Backend Quality (`backend-quality`)**: Runs `ruff check`, `ruff format --check`, `mypy app`, SQLite schema integrity check, and `pytest` with `>=80%` coverage on core modules (`app/core`, `app/models`, `impact_calculator.py`, `aqi_service.py`, `gemini_service.py`). All Gemini calls are mocked (`GEMINI_API_KEY=""`) so CI tests valid JSON, malformed JSON fallback, timeout fallback, and prompt-injection rejection deterministically without spending API quota.
- **E2E & Accessibility (`e2e-and-a11y`)**: Runs Playwright against the built Next.js server + FastAPI backend for critical flows (AQI display, profile-to-plan, predictive city search, 503 error resilience) and runs `@axe-core/playwright` failing on any `serious` or `critical` WCAG 2.1 AA violation. Uploads traces on failure.
- **Lighthouse CI (`lighthouse`)**: Enforces `Performance >= 90`, `Accessibility >= 95`, `Best Practices >= 90`, `SEO >= 90`.
- **Security Gates (`security.yml`)**:
  - `npm audit --audit-level=high` & `pip-audit` (blocks known high/critical CVEs).
  - `gitleaks` with `fetch-depth: 0` (prevents accidental API key commits).
  - `CodeQL` for `javascript-typescript` and `python` (SAST).
  - `dependency-review` on PRs (blocks vulnerable or copyleft GPL/AGPL new deps).
  - `Trivy` filesystem & Docker image scans (blocks HIGH/CRITICAL OS/package CVEs).
  - `Syft` (`anchore/sbom-action`) CycloneDX SBOM uploaded on scans and attached to every GitHub Release.
  - All third-party actions are pinned to full 40-character commit SHAs; default `permissions: contents: read` with per-job elevation only; zero `pull_request_target`.

---

## 3. Database & Schema Evolution Note (SQLite -> Future PostGIS)

Currently, Shwaas stores community posts, sessions, and contribution streaks in SQLite (`backend/data/community.db`) with idempotent `CREATE TABLE IF NOT EXISTS` and additive `ALTER TABLE` column checks in `community_store.py`.

If migrating to managed **PostgreSQL + PostGIS** (Neon or Supabase) with **Alembic**:
1. Add a `postgres` (`postgis/postgis:16-3.4-alpine`) service container to `ci.yml` and run `alembic upgrade head && alembic downgrade base && alembic upgrade head` + `alembic heads` (single head check).
2. Follow **expand/contract** migrations in `deploy.yml`:
   - **Release N (Expand)**: Add new nullable columns/tables; deploy new code that writes both/reads safely.
   - **Release N+1 (Contract)**: Drop old columns only after the previous container image is no longer needed for rollback.

---

## 4. Branch Protection / Ruleset Settings for `main`

Configure under **GitHub Repository -> Settings -> Rules -> Rulesets -> New branch ruleset**:

- **Target branch**: `main` (`Default branch`)
- **Enforcement status**: `Active`
- **Bypass list**: None (**apply rules to admins/owners too**)
- **Rules**:
  - ✅ **Restrict deletions** & **Block force pushes**
  - ✅ **Require linear history** (squash or rebase merge only)
  - ✅ **Require a pull request before merging** (1 approval recommended; dismiss stale approvals on new commits; require review from Code Owners via `.github/CODEOWNERS`)
  - ✅ **Require status checks to pass** + **Require branches to be up to date before merging**:
    - `PR Title Lint`
    - `Frontend Quality & Build`
    - `Backend Quality & Tests`
    - `E2E & Accessibility (Playwright + axe)`
    - `Lighthouse CI Budgets`
    - `npm & pip Vulnerability Audit`
    - `Secret Scan (Gitleaks)`
    - `CodeQL (javascript-typescript)`
    - `CodeQL (python)`
    - `Dependency Review`
    - `Trivy Filesystem Scan`
    - `Trivy Docker Image Scan & SBOM`

---

## 5. Free-Tier Observability & Monitoring Hooks

- **Structured JSON Logs**: `backend/app/main.py` emits single-line JSON logs with `request_id` (`X-Request-ID` header), `method`, `path`, `status_code`, and `duration_ms` — never logging PII or precise GPS coordinates.
- **Error Tracking (Sentry Free Tier)**: Set `SENTRY_DSN` in production environment variables (and optionally install `sentry-sdk[fastapi]`). `main.py` initializes Sentry with `send_default_pii=False` when `SENTRY_DSN` is present.
- **Uptime Monitoring (UptimeRobot / Better Stack Free Tier + GitHub Synthetic Monitor)**: Point an external monitor at `GET https://<backend>/api/ready` every 5 minutes, complementing `.github/workflows/synthetic-monitor.yml` (every 15 minutes).

---

## 6. Manual One-Command Rollback

If an issue is discovered after deployment:

```bash
# Roll back Render backend to previous deploy ID:
curl -X POST "https://api.render.com/v1/services/$RENDER_SERVICE_ID/deploys/$PREV_DEPLOY_ID/rollback" \
  -H "Authorization: Bearer $RENDER_API_KEY"

# Roll back Vercel frontend to previous production deployment:
npx vercel rollback --yes --token="$VERCEL_TOKEN"
```
