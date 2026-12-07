# MERSAD (مِرْصَاد) — AI Business Intelligence & Lead Discovery Platform

MERSAD is a bilingual (Arabic-first RTL + English LTR) full-stack Business Intelligence and Lead Discovery SaaS platform focused on discovering real Egyptian businesses across all **27 Egyptian governorates** that may benefit from a professional website or digital upgrade.

## Scope & Integrity Principles

- **Focused on Discovery & Qualification**: MERSAD does not perform automated outreach, mass messaging, or automated email campaigns.
- **No Fabricated Data**: Never generates fake businesses, fake metrics, or guessed map coordinates.
- **Epistemic Transparency**: Gemini AI analyses strictly separate *Verified Facts*, *AI Observations*, and *Unverified Assumptions*.
- **Explainable Scoring**: Opportunity scores (0–100) are calculated from 7 auditable criteria with manual override support and full audit history.

## Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons, `@vis.gl/react-google-maps`
- **Backend**: Node.js + Express (`server.ts`) with Vite dev middleware, rate limiting, and Firebase Admin token verification
- **Database & Auth**: Firebase Firestore (owner-scoped security rules) & Firebase Google Sign-In (`email_verified` enforced)
- **AI**: Server-side `@google/genai` SDK (`gemini-4-hydrogen`) for structured lead analysis, grounded web discovery, and bilingual assistant command translation
- **Maps & Discovery**: Google Maps Platform (Maps JS API + Places API New via server-side proxy)

## Environment Variables

See `.env.example`:
- `GEMINI_API_KEY`: Required server-side secret for Gemini API calls.
- `VITE_GOOGLE_MAPS_API_KEY`: Google Maps Platform key (used for interactive Maps JS and server-side Places API New discovery).
- `GOOGLE_CUSTOM_SEARCH_API_KEY` / `GOOGLE_CUSTOM_SEARCH_CX`: Optional secondary search provider credentials.
- `APP_URL`: Runtime URL.

## API Endpoints

- `GET /api/health` — Public server health probe
- `GET /api/integrations/status` — Authenticated provider connection status (never exposes secrets)
- `POST /api/integrations/test/:id` — Safe live connectivity test for a provider
- `POST /api/discovery/search` — Controlled discovery query (`google_places` or `gemini_web_discovery`)
- `POST /api/ai/analyze` — Structured 8-question Gemini lead evaluation
- `POST /api/ai/assistant` — Bilingual Arabic/English assistant intent & filter parser

## Commands

```bash
npm install
npm run dev       # Starts Express + Vite dev server on port 3000
npm test          # Runs Vitest unit & Firestore security rule tests
npm run lint      # Runs TypeScript typechecking
npm run build     # Builds production frontend bundle into dist/
npm start         # Runs production server
```

## GitHub Sync

Target private repository: `mersad` (branch `main`). Connect your GitHub account inside Google AI Studio to synchronize changes directly.
