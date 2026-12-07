# Deployment: Supabase + Render + Netlify

```
Netlify (frontend, static)  ──▶  Render (Express API)  ──▶  Supabase (Postgres + Auth)
                                         └──▶ AI provider
```

Deploy in this order: **Supabase → Render → Netlify → back to Render (CORS) and Supabase (redirect URLs)**.

## 1. Supabase (production project)

Use a separate project from your local one.

1. Create the project; run the three migrations and `seed.sql` exactly as in INSTALLATION.md §3.
2. *Authentication → Providers → Email*: enable **Confirm email**.
3. *Authentication → SMTP Settings*: configure a real SMTP provider (built-in mailer is for testing only).
4. Leave *Site URL* for step 5 (you need the Netlify URL first).
5. Note `SUPABASE_URL`, `anon` key and `service_role` key.

## 2. Render (backend)

Option A – Blueprint: push the repo to GitHub → Render → **New → Blueprint** → select the repo. `render.yaml` creates the web service `creator-ai-toolkit-api`.

Option B – manual: **New → Web Service**: Runtime Node, Build `npm install --omit=dev`, Start `npm start`, Health check path `/api/health`.

Set environment variables (secrets marked `sync: false` are prompted in the dashboard):

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `SERVE_FRONTEND` | `false` |
| `TRUST_PROXY` | `1` |
| `CORS_ORIGINS` | your Netlify URL, e.g. `https://my-studio.netlify.app` (add your custom domain too, comma separated) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | from Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | from Supabase (**secret**) |
| `AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY` | your AI provider (**key is secret**) |
| `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_JSON_MODE` | optional tuning |

After deploy open `https://<service>.onrender.com/api/health`.

> **Free tier cold starts:** a free Render web service sleeps after ~15 min idle and needs roughly 30–60 s to wake. The first request after sleeping may be slow or time out. Use the `starter` plan for real users (or an external uptime pinger). Also note rate-limit counters live in memory and reset on restart.

## 3. Netlify (frontend)

1. Netlify → **Add new site → Import from Git** → select the repo. `netlify.toml` already sets build command `node scripts/build-frontend.js`, publish directory `frontend`, SPA redirect `/* → /index.html (200)` and baseline security headers.
2. *Site configuration → Environment variables*:

| Variable | Value |
|---|---|
| `SUPABASE_URL` | Supabase Project URL (https) |
| `SUPABASE_ANON_KEY` | **anon** key only |
| `API_BASE_URL` | Render URL, no trailing slash, e.g. `https://creator-ai-toolkit-api.onrender.com` |

3. Deploy. The build script writes `frontend/env.js` and `frontend/_headers` (CSP restricted to your API + Supabase origins). The build fails with a clear message if a variable is missing or not https.

> Never put the service-role key or the AI key in Netlify. The build script refuses a key that decodes as `service_role`.

## 4. Connect the pieces

1. **Render → `CORS_ORIGINS`** = the final Netlify URL → redeploy.
2. **Supabase → Authentication → URL Configuration**:
   - Site URL: `https://my-studio.netlify.app`
   - Redirect URLs: `https://my-studio.netlify.app/**` and `https://my-studio.netlify.app/reset-password`
3. Create your admin: register on the live site, then run (locally with production `.env`, or in the SQL editor):

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## 5. Post-deploy checklist

- [ ] `GET /api/health` returns ok; response headers include `x-content-type-options` (Helmet)
- [ ] Register → confirmation email → login
- [ ] Browser console has no CORS or CSP errors
- [ ] Admin → AI Provider → Test connection OK
- [ ] Generate titles/hooks; credits decrease; failed generation (wrong key) refunds
- [ ] A second account cannot see the first account's library (also try reading another id via the API → 404)
- [ ] `/reset-password` link from the email works
- [ ] Admin → Plans / Settings: update prices, contact info and the admin-managed payment notice
- [ ] Direct deep link (e.g. `/library`) reloads correctly (SPA redirect)
- [ ] Service-role and AI keys are not present in the Netlify site (search the deployed JS)

## Custom domain

- Netlify: *Domain management → Add custom domain*, follow the DNS instructions (HTTPS is automatic).
- Render: *Settings → Custom Domains* (e.g. `api.example.com`).
- Update `API_BASE_URL` (Netlify env, then redeploy), `CORS_ORIGINS` (Render), and Supabase Site/Redirect URLs.

## Backups and monitoring

- Supabase free plan has no point-in-time recovery. Schedule your own dumps (`pg_dump` against the pooled/direct connection string) or upgrade to a paid plan with daily backups/PITR. Test a restore at least once.
- Monitor `/api/health` with an uptime service (UptimeRobot, Better Stack, ...).
- Watch Render logs for `AI_*` error spikes, and Admin → Usage Analytics / Generation History for failure rates and cost.
- Set billing alerts/hard limits at your AI provider.

## Rotating keys

| Key | How |
|---|---|
| AI key | Create a new key at the provider → update `AI_API_KEY` on Render → revoke the old key |
| Supabase service role / JWT secret | Supabase → Settings → API (rotate) → update Render (and Netlify anon key if the JWT secret changed) → redeploy both |
| Admin access | Demote with `update public.profiles set role='user' where email='...'` |

## Upgrading

1. `git pull`; read new files in `supabase/migrations` (they are numbered; run only the new ones, in order, in the SQL editor or `supabase db push`). Take a backup first.
2. Push to the main branch; Render and Netlify redeploy automatically.
3. Run the post-deploy checklist. Never edit an already-applied migration; add a new one.
