## Summary
<!-- Describe what this PR changes and why. Use Conventional Commits in the PR title (e.g. feat:, fix:, ci:, docs:). -->

## Related Issue / Context
- 

## Pre-Merge Checklist
### Tests & Quality
- [ ] Backend `pytest` passes with >=80% coverage (Gemini client mocked; no real API keys)
- [ ] Frontend `vitest` passes with >=80% coverage, ESLint, Prettier, and `tsc --noEmit` clean
- [ ] Playwright E2E critical flows pass

### Accessibility & Performance
- [ ] `@axe-core/playwright` check has 0 serious or critical violations
- [ ] Lighthouse CI budgets met (Perf >=90, A11y >=95, Best Practices >=90, SEO >=90)

### Security & Privacy
- [ ] No secrets, tokens, or `.env` files committed
- [ ] No PII or exact GPS coordinates logged (2-decimal rounding preserved)
- [ ] Dependency changes reviewed (`npm audit` / `pip-audit` clean)

### Docs
- [ ] `README.md` or `docs/CICD.md` updated if workflows, env vars, or architecture changed
