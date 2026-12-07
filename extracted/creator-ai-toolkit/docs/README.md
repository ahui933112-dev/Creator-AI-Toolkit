# Creator AI Toolkit · Title & Hook Studio

**Product name:** Hook for video ai animation · **Version:** 1.0 · **Type:** AI story-idea generator (SaaS)

> **สรุปภาษาไทย:** เว็บนี้ช่วยครีเอเตอร์คิด **ชื่อเรื่อง, Hook, ไอเดียเนื้อเรื่อง และซีรีส์** สำหรับคลิป AI Animation / TikTok / YouTube Shorts / Reels (รองรับไทย ลาว อังกฤษ) ระบบ **ไม่ใช่เครื่องมือสร้างวิดีโอ** ไม่มีการอัปโหลดวิดีโอ ไม่มี render — ผู้ใช้นำชื่อเรื่องและ Hook ไปสร้างคลิปด้วยเครื่องมือ AI ภายนอกเอง ระบบมีเครดิตจริง, แพ็กเกจ Free/Creator/Pro, หน้า Admin และ Supabase Auth + RLS

## What it is (and is not)

Creator AI Toolkit generates **titles, hooks, story concepts and series plans**. It is **not** an AI video generator: there is no text-to-video, no video upload/processing and no rendering. Creators copy the output into external AI video tools.

It never returns fake AI content. If the AI provider is down or not configured, the user sees a clear error and the credits are refunded. It never promises that content will go viral.

## Features

| Area | What you get |
|---|---|
| Title Generator | Multi-genre (90+ genres, admin-extendable), subgenre, topic, character, setting, audience, language (Thai/Lao/English), tone, length, 5/10/20/30/custom titles. Each card: title, genre, concept, conflict, hook, suggested ending, series potential. Actions: copy title/hook, another hook, expand story idea, save, favorite, create series, similar titles, multi-select copy. |
| Hook Generator | 15 hook types; each hook has opening scene, character action, camera shot, sound effect, viewer curiosity and the link to the story. Always tied to the chosen title/concept. |
| Story Idea Generator | Premise, characters, setting, conflict, secret, twist, optional cliffhanger, continuation. |
| Series Generator | Standalone / multi-part / long-running / final episode. Character continuity, long-term mystery that is not resolved early, "next episodes" continuation. Cliffhangers are never forced. |
| Style presets | 11 admin-editable presets that change the AI instructions. |
| Library | Save, search, filter by genre/date, sort, favorites, rename, duplicate, delete, export TXT/JSON. Every item belongs to one user. |
| Dashboard | Real counts from the database (no fake statistics). |
| Credits | Real wallet, backend-calculated costs, history, refunds on failure, atomic and idempotent. |
| Plans | Free / Creator / Pro, editable in the Admin Dashboard. |
| Admin | Users, genres, subgenres, presets, AI provider status/test, credits, subscriptions, analytics, generation history, system settings, audit logs. |
| Security | Supabase Auth, RLS, Helmet, CORS allowlist, rate limiting, zod validation, audit logs. |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Vanilla JS SPA<br/>Netlify] -- "Auth (anon key)" --> SA[Supabase Auth]
  B -- "REST + Bearer JWT" --> API[Express API<br/>Render]
  API -- "verify JWT / service role" --> SDB[(Supabase Postgres<br/>RLS + credit RPCs)]
  API -- "server-side only, API key" --> AI[AI provider<br/>OpenAI / Anthropic / Gemini / OpenRouter ...]
  B -. "read-only, RLS" .-> SDB
```

```
Browser ──JWT──▶ Express API ──service role──▶ Postgres (RLS, RPC credits)
                     │
                     └──API key (never leaves server)──▶ AI provider
```

Request flow for a generation: validate input → check plan limits → create `usage_logs` row → **atomically spend credits** (RPC) → call provider (timeout + retry) → validate/sanitise JSON → store result → refund fully on failure or pro-rata when fewer items were delivered.

## Tech stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript ES Modules (no build framework), Supabase JS client (CDN).
- **Backend:** Node.js 20+, Express, Helmet, CORS, express-rate-limit, zod, `@supabase/supabase-js`.
- **Database/Auth:** Supabase PostgreSQL + Supabase Auth.
- **Hosting:** Netlify (frontend), Render (backend), Supabase (database).
- **AI:** provider adapters configured by `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.

## Project structure

```
creator-ai-toolkit/
├── frontend/            index.html, assets/{css,js,images}, env.js (generated)
├── backend/
│   ├── src/             app.js, server.js, config, middleware, routes,
│   │                    controllers, services, providers, validators, utils
│   ├── tests/           node:test unit tests
│   └── scripts/         make-admin.js
├── supabase/
│   ├── migrations/      0001 tables · 0002 functions/triggers · 0003 RLS & grants
│   └── seed.sql         plans, genres, subgenres, presets, settings
├── scripts/             build-frontend.js (Netlify build step)
├── docs/                README, INSTALLATION, API, DEPLOYMENT, SECURITY
├── netlify.toml  render.yaml  package.json  .env.example  .gitignore
```

## Credit system

- Each user has one wallet (`credit_wallets`, balance can never be negative) and an append-only ledger (`credit_transactions`).
- The **backend** computes costs from `system_settings.credit_costs` (editable by admins); the browser only displays an estimate that the backend calculated.

| Operation | Default cost |
|---|---|
| Titles | `ceil(count / 5) × 1` (10 titles = 2) |
| Hooks | `ceil(count / 5) × 1` |
| Story idea | 2 |
| Series | `3 + episodes × 1` |

- Spend/refund/grant happen in `SECURITY DEFINER` Postgres functions that lock the wallet row and use idempotency keys → no negative balance, no duplicate deduction, no client manipulation. Only `service_role` can execute them.
- Failed generations are refunded in full; partial results are refunded pro-rata.
- Monthly allowance: the Free plan renews every 30 days (wallet topped up to the plan allowance; unused credits do not stack). Paid plans managed by an admin expire at period end and fall back to Free until the admin extends them.

## Plans and limits (defaults from `seed.sql`, editable in Admin)

| | Free | Creator | Pro |
|---|---|---|---|
| Price (USD / month) | 0 | 9 | 24 |
| Monthly credits | 30 | 300 | 1,500 |
| Titles per request | 10 | 20 | 100 (bulk) |
| Hooks per request | 5 | 10 | 20 |
| Genres per request | 2 | 3 | 5 |
| Genres | Basic only | All | All |
| Style presets | – | ✔ | ✔ |
| Series Generator | – | ✔ (12 episodes) | ✔ (30 episodes) |
| Advanced controls (custom instructions, story modes) | – | – | ✔ |
| Saved projects | 20 | 300 | 5,000 |

## Subscription mode: admin-managed (no online payments)

**There is no payment processing in this project, and none is simulated.** Subscriptions run in *admin-managed mode*: an administrator receives payment outside the app (bank transfer, PromptPay, LAPNet, cash, etc.) and then assigns the plan in **Admin → Users → Plan**. The Pricing page states this clearly (text editable in Admin → System settings → *Contact info* / *Subscription mode notice*).

### Plugging in a real payment provider later

Choose a provider that supports your country (Stripe is **not** available everywhere, e.g. Laos; check Omise, 2C2P, local gateways, or a merchant-of-record service). Then:

1. Add a backend route, e.g. `POST /api/webhooks/<provider>`, that verifies the provider's **signature** with the raw request body.
2. Map the event to a user (store your user id in the provider's metadata at checkout).
3. On a successful payment call the existing RPC `admin_assign_plan(user, plan, period_days, grant => true, admin => null)` (or insert into `subscriptions` with `provider = '<provider>'` and `external_id`), so plans, limits and credits keep working unchanged.
4. On cancellation / failed renewal set the subscription to `canceled`/`expired` (the user falls back to Free).
5. Make webhook handling idempotent (store the provider event id) and log it.

## Data model overview

`profiles` · `plans` · `subscriptions` · `genres` · `subgenres` · `story_presets` · `projects` · `favorites` · `credit_wallets` · `credit_transactions` · `usage_logs` · `admin_audit_logs` · `system_settings`. All tables have RLS enabled; clients can only read their own rows, writes go through the backend. See `supabase/migrations`.

## Implemented vs. not implemented

**Implemented:** everything listed in *Features*; real AI provider adapters (OpenAI-compatible and Anthropic); credit ledger; admin-managed subscriptions; RLS; audit logs; deployment configs.

**Not implemented (by design or scope):**
- Video generation / upload / rendering (explicitly out of scope).
- Online payment processing (admin-managed mode instead; see above).
- UI translation: the interface is English; *generated content* supports Thai, Lao and English.
- Email templates/SMTP are configured in Supabase, not in this repo.

## Verification status

These checks were actually executed while building this project (on the author's sandbox, Node 22, PostgreSQL 16, headless Chromium):

| Check | How to re-run | Result |
|---|---|---|
| Database migrations + seed (idempotent) + credit functions (spend, duplicate spend, insufficient credits, partial/full refund, negative adjustment blocked, plan assignment, expiry fallback) + RLS isolation between two users + hidden `story_presets.instructions` + direct client writes denied | `bash supabase/tests/run-local.sh` | ALL OK on a local PostgreSQL 16 with a **stubbed** Supabase `auth` schema |
| Backend unit + integration tests (cost calculation, JSON extraction, sanitiser, plan entitlements, prompt rules, validators, env validation, provider adapters with mocked `fetch`: retry/timeout/fallback/no key leak, generation flow with in-memory fakes: charge, full refund, partial refund, no negative balance, no fake output, CORS, 401 envelope) | `npm test` | 28 tests, 28 passed |
| Frontend syntax + import/export resolution of all 33 modules | small Node script (not shipped) | 0 problems |
| Browser smoke test: serves the real frontend through the real backend, **mocks** `/api` and supabase-js; every page renders at 1280px and 390px, title generation renders 10 cards with all 8 actions, every admin tab loads, non-admin sees the 403 screen, no console errors | `python3 tests/e2e/smoke.py` (needs `pip install playwright && playwright install chromium`) | 52 checks passed |

**Not verified (needs you):** a live Supabase project (real Auth emails, real RLS through PostgREST), real calls to your AI provider (output quality depends on the model you choose), the Netlify/Render deployments, and load/penetration testing. The AI endpoints were exercised only with mocked providers; no real model output was generated here. Follow the first-run checklist in `INSTALLATION.md` to verify these on your own project.

## Documentation index

[INSTALLATION.md](INSTALLATION.md) · [API.md](API.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [SECURITY.md](SECURITY.md)
