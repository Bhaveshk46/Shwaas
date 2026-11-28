# PRODUCT.md — Shwaas (AirAssist)

## Platform
web

## Positioning
**Shwaas (AirAssist)** is a calm, trustworthy GenAI-powered environmental health assistant for urban families, parents, seniors, and commuters navigating severe winter smog and urban air pollution. It combines real-time Open-Meteo AQI data with deterministic exposure math and grounded AI explanations.

## Target Users
- Urban families with children, elderly members, or respiratory sensitivities (asthma, COPD, allergies)
- Daily urban commuters choosing between two-wheelers, cars, public transit, or work-from-home
- English and Hindi-speaking households across budget tiers (`free_diy`, `low_budget`, `moderate_premium`)

## Operating Context
- **Stack**: Next.js 15 App Router (TypeScript strict, Tailwind CSS v4) + FastAPI (Python 3.12, Pydantic v2) + Google Gemini (`google-genai`) + Open-Meteo Air Quality API.
- **Privacy & Security**: Coordinates rounded to 2 decimal places (~1.1 km), prompt-injection sanitization, sliding-window rate limiting, and client-side profile storage.
- **Accessibility**: WCAG 2.1 AA contrast, 44px touch targets, semantic landmarks, `prefers-reduced-motion`, and English/Hindi i18n.

## Evidence on Hand
- Pure-Python exposure & CO₂ savings formulas in `backend/app/services/impact_calculator.py` grounded in EPA Exposure Factors Handbook, LBNL infiltration models, and DEFRA emission factors.
- 20 passing backend pytest tests and 7 passing frontend Vitest + RTL tests.
- Live Impeccable detector scan (`npx impeccable detect http://localhost:3000`) passing with 0 anti-patterns.

## Product Principles
1. **Deterministic Math, Grounded AI**: All PM2.5 exposure and CO₂ numbers are computed in Python; AI only explains those exact figures.
2. **Never Color Alone**: Every US EPA AQI severity level pairs color with an icon, text category label, and numeric value.
3. **Calm Clinical Clarity**: Plain-language guidance, visible non-medical disclaimers, and severe AQI (>200) emergency alerts.
