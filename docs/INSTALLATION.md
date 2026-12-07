# Installation (local development)

> **สรุปภาษาไทย:** (1) สร้างโปรเจกต์ Supabase (2) รัน SQL ใน `supabase/migrations` ตามลำดับ แล้วรัน `seed.sql` (3) ตั้งค่า Auth (Site URL / Redirect URLs) (4) คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า Supabase และ AI key (5) `npm install` แล้ว `npm run dev` เปิด http://localhost:3000 (6) สมัครสมาชิก แล้วตั้งตัวเองเป็น admin ด้วย `npm run make-admin -- อีเมล`

## 1. Prerequisites

- Node.js **20 or newer** (22 works): `node -v`
- A free [Supabase](https://supabase.com) account
- An API key from one AI provider (OpenAI, Anthropic, Google Gemini, OpenRouter, ...)

## 2. Create the Supabase project

1. Supabase dashboard → **New project**. Choose a region near you (e.g. Singapore). Save the database password.
2. **Project Settings → API**: copy
   - `Project URL` → `SUPABASE_URL`
   - `anon public` key → `SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**secret**, backend only)

## 3. Run the migrations and the seed

Run in this exact order.

**Option A – SQL editor (easiest):** Supabase → *SQL Editor* → paste and run each file:

1. `supabase/migrations/20260101000001_core_tables.sql`
2. `supabase/migrations/20260101000002_functions.sql`
3. `supabase/migrations/20260101000003_rls_and_grants.sql`
4. `supabase/seed.sql` (safe to run twice)

**Option B – Supabase CLI:**

```bash
npm i -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push            # applies supabase/migrations
# then run seed.sql in the SQL editor, or: psql "<connection string>" -f supabase/seed.sql
```

Check: *Table editor* shows `plans` (3 rows), `genres` (90+), `story_presets` (11).

## 4. Configure Supabase Auth

*Authentication → Providers → Email*: enable **Confirm email**.

*Authentication → URL Configuration*:

| Field | Local value |
|---|---|
| Site URL | `http://localhost:3000` |
| Redirect URLs | `http://localhost:3000/**` and `http://localhost:3000/reset-password` |

(For production add your Netlify URL too; see DEPLOYMENT.md.)

> **Email delivery:** Supabase's built-in mailer is heavily rate-limited (a few emails per hour) and meant for testing. For real users configure your own SMTP under *Authentication → SMTP Settings* (Resend, Brevo, SendGrid, Gmail app password, ...). For quick local tests you can temporarily disable *Confirm email*.

## 5. Environment variables

```bash
cp .env.example .env
```

| Variable | Meaning |
|---|---|
| `NODE_ENV` | `development` or `production` |
| `PORT` | Backend port (default 3000) |
| `CORS_ORIGINS` | Comma-separated browser origins allowed to call the API (allowlist) |
| `SERVE_FRONTEND` | `true` locally: backend also serves `./frontend` and `/env.js`. `false` in production (Netlify serves it) |
| `TRUST_PROXY` | `1` behind Render/Netlify so rate limiting sees real client IPs |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | Public anon key (also sent to the browser) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** service key, backend only |
| `AI_PROVIDER` | `openai`, `openai_compatible` or `anthropic` |
| `AI_API_KEY` | **Secret** provider key, backend only |
| `AI_BASE_URL` | Provider endpoint |
| `AI_MODEL` | Model name |
| `AI_TIMEOUT_MS` | Per-request timeout (default 60000) |
| `AI_MAX_RETRIES` | Retries for temporary errors (429/5xx/network), default 2 |
| `AI_JSON_MODE` | `true` asks for JSON mode; set `false` if your provider rejects `response_format` |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | Global per-IP limiter |
| `AI_RATE_LIMIT_MAX` | AI requests per user per window |
| `API_BASE_URL` | Only for the Netlify build (public backend URL); empty = same origin |

### AI provider examples

```ini
# OpenAI
AI_PROVIDER=openai
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini

# Anthropic (Claude) - use any current Claude model id from the Anthropic docs
AI_PROVIDER=anthropic
AI_BASE_URL=https://api.anthropic.com
AI_MODEL=<claude-model-id>

# Google Gemini through its OpenAI-compatible endpoint
AI_PROVIDER=openai_compatible
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_MODEL=gemini-2.0-flash

# OpenRouter (many models, one key)
AI_PROVIDER=openai_compatible
AI_BASE_URL=https://openrouter.ai/api/v1
AI_MODEL=<provider/model-name>
AI_JSON_MODE=false
```

Model names change over time; check your provider's model list. Pick a model that writes Thai/Lao well.

## 6. Install and run

```bash
npm install
npm run dev        # http://localhost:3000  (backend + frontend)
```

Health check: <http://localhost:3000/api/health> → `{"data":{"status":"ok",...}}`.

## 7. Create the first administrator

1. Open the site, **Register**, confirm the email, log in once.
2. Promote yourself:

```bash
npm run make-admin -- you@example.com
```

or in the Supabase SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

3. Reload; the **Admin Dashboard** item appears in the navigation. The role is checked in the database on every admin request.

## 8. First-run checklist

- [ ] `/api/health` is OK
- [ ] Register → confirmation email arrives → login works
- [ ] Dashboard shows credit balance 30 (Free welcome credits)
- [ ] Admin → AI Provider → **Test connection** succeeds
- [ ] Generate 5 titles → credits drop by 1 → item appears in History
- [ ] Save a title to the Library; log in as a second user and confirm they cannot see it
- [ ] Admin → Genres: add a genre, it appears in the Title Generator without code changes
- [ ] Temporarily set a wrong `AI_API_KEY`: generation shows a clear error and credits are refunded

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Browser console: CORS error | Add the exact origin (scheme + host + port, no trailing slash) to `CORS_ORIGINS` and restart the backend |
| `401 UNAUTHENTICATED` on every call | Expired/missing session; log in again. Check `SUPABASE_URL` and the keys belong to the same project |
| Blank page / "SUPABASE_URL missing" | With `SERVE_FRONTEND=true` backend serves `/env.js` from `.env`; otherwise run `npm run build:frontend` |
| `AI_UNAVAILABLE` | Wrong/missing `AI_API_KEY`, `AI_BASE_URL` or `AI_MODEL`, provider outage, or no quota. Use Admin → AI Provider → Test. Credits are refunded automatically |
| `AI_BAD_RESPONSE` | Model did not return valid JSON; try a stronger model or `AI_JSON_MODE=false` |
| `AI_TIMEOUT` | Increase `AI_TIMEOUT_MS`, lower the number of titles, or use a faster model |
| Confirmation / reset email never arrives | Built-in Supabase mailer limit or spam folder; configure SMTP; verify Redirect URLs |
| Reset link opens the wrong page | Add `/reset-password` (and `/**`) to Auth → Redirect URLs |
| Empty genres / `permission denied` | Migration 0003 or `seed.sql` was not run, or run out of order. Re-run `0003` then `seed.sql` |
| New user has no credits / no profile | Migration 0002 (trigger `on_auth_user_created`) not applied before the user registered. Apply it, then register a new user |
| `INSUFFICIENT_CREDITS` | Working as designed; admin can grant credits or assign a plan |
| `403 FORBIDDEN` on admin pages | Your profile role is not `admin` |
