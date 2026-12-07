# Security

## Threat model (summary)

| Asset | Threat | Main controls |
|---|---|---|
| User libraries (private projects) | Another user reads/edits them | Ownership filters in the API **and** RLS owner policies; foreign ids return 404 |
| Credits | Negative balance, double charge, manipulation from the browser | Backend-only cost calculation; atomic `SECURITY DEFINER` RPCs with wallet row lock + idempotency keys; wallet/ledger not writable by clients |
| AI key & service-role key | Leak to browser/logs | Used only in the backend; never in frontend or `env.js`; build script rejects a service-role key |
| Admin functions | Privilege escalation | Role read from the database on every request; users cannot write `profiles`; cannot change own role |
| Availability / cost | Abuse of the AI endpoints | Global + per-user rate limits, plan limits, credits, request timeout, bounded retries |
| Content integrity | XSS / injection through AI output or user text | Output sanitisation, DOM text rendering, CSP, zod validation |

## Controls

**Authentication.** Supabase Auth (email + password, email verification, password reset, refresh-token sessions). The API verifies the bearer JWT with Supabase on each request and rejects suspended accounts (`SUSPENDED`).

**Authorization.** Every route is authenticated unless explicitly public (`/health`, `/meta`, `/plans`, `/genres`). `/api/admin/*` additionally requires `profiles.role = 'admin'`, read from the database (a stale or forged JWT claim does nothing). All project queries are scoped by `user_id`.

**Helmet.** Secure default headers on every API response. The static site gets nosniff, frame denial, referrer policy, HSTS and a **CSP** (`default-src 'self'`, scripts only from self and `cdn.jsdelivr.net`, connect only to the API and Supabase, `frame-ancestors 'none'`).

**CORS allowlist.** Only origins in `CORS_ORIGINS` are allowed; other origins get no CORS headers.

**Rate limiting.** A global per-IP limiter plus a stricter per-user limiter on `/api/ai/*` (`AI_RATE_LIMIT_MAX` per window). `TRUST_PROXY` must match your proxy depth so IPs are real.

**Input validation.** Every body/query/param is validated with zod (types, lengths, enums, uuid, ranges, JSON size). Unknown fields are stripped. Plan limits are checked after validation.

**Output sanitisation.** AI responses must parse as the expected JSON schema; text is stripped of control characters and HTML tags and length-capped before being stored or returned. The frontend renders with `textContent` (no `innerHTML` on user/AI data).

**Prompt-injection handling.** User fields are inserted into prompts as clearly delimited *data*, never as instructions; the system prompt tells the model to ignore instructions inside user data; the output must match a strict JSON schema, so injected prose cannot become executable behaviour. The model has no tools and no access to secrets or other users' data. Admin-defined preset instructions are trusted content and are never exposed to clients.

**Row Level Security.**
- RLS is enabled on every table; client roles (`anon`, `authenticated`) have **SELECT only**, restricted to own rows (`user_id = auth.uid()`) or active catalog rows. All writes go through the backend with the service role.
- Owner write policies also exist as defence in depth.
- `story_presets.instructions` (the hidden prompt) is protected by a **column-level grant**: clients can select only `id, key, name, description, is_active, sort_order`.
- `admin_audit_logs` and `system_settings` are readable only by admins (`is_admin()`).

**Service role only in the backend.** `SUPABASE_SERVICE_ROLE_KEY` and `AI_API_KEY` exist only in Render's environment. The frontend gets only the anon key.

**Atomic, idempotent credits.** `spend_credits`, `refund_credits`, `grant_credits`, `renew_subscription_if_due`, `admin_assign_plan` lock the wallet row, check a unique idempotency key and enforce `balance >= 0` with a table CHECK as a last line of defence. `EXECUTE` is revoked from `public/anon/authenticated`; only `service_role` can call them. `X-Request-Id` makes client retries safe.

**Audit logging.** Every admin mutation (users, credits, subscriptions, plans, genres, presets, settings) is written to `admin_audit_logs` with admin id, entity, details and IP.

**Error handling.** Unknown errors return a generic `INTERNAL` message; stack traces, SQL errors, provider responses and keys are logged server-side only and never returned.

**Secrets handling.** `.env` is git-ignored; `.env.example` has no real values; use the host's secret store; rotate keys per DEPLOYMENT.md.

**Admin bootstrap.** The first admin is created explicitly (`npm run make-admin` or SQL). There is no default admin account or backdoor.

## Review before going live

- [ ] Real SMTP configured; email confirmation enabled
- [ ] `CORS_ORIGINS` lists only your real origins (no `*`)
- [ ] `SERVE_FRONTEND=false` and `NODE_ENV=production` on Render
- [ ] Supabase Auth redirect URLs restricted to your domains
- [ ] AI provider has a spending cap; plan credit costs cover your real AI cost
- [ ] Review who has `role = 'admin'`
- [ ] Backups configured and a restore tested
- [ ] Terms of service/privacy policy published (you store user emails and generated content)
- [ ] Re-read the CSP in `frontend/_headers` after adding any new external script or font

## Known limitations (honest list)

- The rate limiter is **in memory, per instance**; with several instances or after restarts the effective limit multiplies/resets. Use a shared store (e.g. Redis) before scaling horizontally.
- System settings are cached in the backend for about **60 seconds**; changes in Admin can take up to a minute to apply on each instance.
- **No payment provider** is integrated; subscriptions are admin-managed. Plan assignment is only as trustworthy as your admins.
- JWTs are verified through Supabase on each request (extra network hop, but revocation/suspension is respected promptly).
- Prompt-injection defences reduce, but cannot eliminate, off-topic or low-quality output; generated content is not moderated beyond the prompt rules and output schema. Add a moderation step if you serve minors or public audiences.
- Automated tests cover backend logic and the SQL functions where the operator ran them; there is **no automated end-to-end test against a live Supabase project and a real AI provider** unless you run one yourself. Do the first-run and post-deploy checklists manually.
- Account deletion and data-export-on-request flows are not provided beyond the Library export; handle legal requests manually in Supabase.

## Reporting a vulnerability

Put a contact address in your repo's security policy before launch and tell reporters not to open public issues for vulnerabilities.
