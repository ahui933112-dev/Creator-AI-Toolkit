# Creator AI Toolkit - API Reference (contract v1)

Base URL: `${API_BASE_URL}/api`. All bodies are JSON (`Content-Type: application/json`).
This file is the single source of truth shared by the backend and the frontend.

## Conventions

**Auth.** `Authorization: Bearer <Supabase access token>`. "Public" endpoints need no token. "Admin" endpoints also require `profiles.role = 'admin'` (checked in the database on every request, never from the JWT).

**Envelope.**
- Success: `{ "data": <payload>, "meta": { ... } }` (`meta` only on lists / generation).
- Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "Human readable", "details": [...] } }`. Stack traces are never returned.

**Error codes.**

| HTTP | code | meaning |
|------|------|---------|
| 400 | `VALIDATION_ERROR` | body/query failed validation (`details`: `[{path, message}]`) |
| 401 | `UNAUTHENTICATED` | missing/invalid token |
| 402 | `INSUFFICIENT_CREDITS` | not enough credits (`details: {required, balance}`) |
| 403 | `FORBIDDEN` | not allowed (e.g. not admin) |
| 403 | `SUSPENDED` | account suspended |
| 403 | `PLAN_FEATURE_LOCKED` | feature not in plan (`details: {feature, required_plan}`) |
| 403 | `PLAN_LIMIT` | plan limit reached (`details: {limit, max}`) |
| 404 | `NOT_FOUND` | |
| 409 | `DUPLICATE_REQUEST` | same `X-Request-Id` still running |
| 429 | `RATE_LIMITED` | |
| 502 | `AI_BAD_RESPONSE` | provider answered but output unusable (credits refunded) |
| 503 | `AI_UNAVAILABLE` | provider down / not configured / 5xx (credits refunded) |
| 503 | `MAINTENANCE` | maintenance mode on (admins bypass) |
| 504 | `AI_TIMEOUT` | provider timed out (credits refunded) |
| 500 | `INTERNAL` | |

**Pagination.** `?page=1&limit=20` (limit max 100) -> `meta: { page, limit, total }`.

**Idempotency.** AI endpoints accept optional header `X-Request-Id: <uuid>`. Repeating a finished request id returns the stored result with no second charge; repeating a running one returns `409 DUPLICATE_REQUEST`.

## Shared enums (also served by `GET /api/meta`)

- `language`: `th` | `lo` | `en`
- `tone`: `funny, suspenseful, mysterious, emotional, dark, exciting, unexpected, wholesome, serious, cinematic`
- `story_mode`: `standalone` | `multi_part` | `long_running` | `final_episode`
- `story_length`: `15s, 30s, 60s, 90s, 180s`
- `hook_type`: `curiosity, mystery, suspense, shock, emotional, funny, question, unexpected_situation, dramatic, horror, cliffhanger, conflict, secret_reveal, impossible_situation, twist`
- `project_type`: `title` | `hook` | `story_idea` | `series`
- `generation_type`: `titles` | `hooks` | `story_idea` | `series`

## Public

### `GET /api/health`
`{ data: { status: "ok", time } }`

### `GET /api/meta`
`{ data: { languages:[{value,label}], tones:[{value,label}], story_modes:[{value,label,description}], story_lengths:[{value,label}], hook_types:[{value,label,description}], title_counts:[5,10,20,30], project_types:[{value,label}], generation_types:[{value,label}], series_durations:[{value,label}] } }`

### `GET /api/plans`
Active plans. `{ data: [ { id, name, description, price_cents, currency, billing_period:"month", monthly_credits, features:[string], limits:{...}, sort_order } ] }`

`limits` keys: `max_titles_per_request, max_hooks_per_request, max_genres_per_request, max_series_episodes, max_saved_projects, series_enabled, bulk_enabled, presets_enabled, advanced_controls, basic_genres_only`.

- `bulk_enabled`: titles `count` above 20 (custom counts).
- `presets_enabled`: `preset_id` allowed.
- `advanced_controls`: `additional_instructions`, `story_mode` other than `standalone`, `exclude_titles`.
- `basic_genres_only`: only genres with `is_basic = true`.

### `GET /api/genres`
Active genres (auth optional; with token, `locked` reflects the user's plan).
`{ data: [ { id, name, category, description, sort_order, is_basic, locked:boolean, subgenres:[{id, name}] } ] }`

### `GET /api/story-presets`  (auth)
`{ data: [ { id, key, name, description, sort_order } ] }` (the hidden `instructions` prompt is never returned)

## Account

### `GET /api/me`
```json
{ "data": { "id","email","display_name","role":"user|admin","is_suspended":false,
  "preferences": { "default_language":"th","default_tone":"mysterious" },
  "plan": { "id","name","monthly_credits","limits":{} },
  "subscription": { "status","provider","current_period_start","current_period_end" },
  "wallet": { "balance": 30 } } }
```
### `PATCH /api/me`
`{ display_name?: string<=80, preferences?: { default_language?, default_tone? } }` -> same as GET /me.

### `GET /api/dashboard`
All numbers come from real rows.
```json
{ "data": { "stats": { "total_titles": 0, "total_hooks": 0, "total_story_ideas": 0, "total_series": 0,
  "saved_projects": 0, "favorites": 0, "generations": 0 },
  "credit_balance": 30, "plan": { "id","name" },
  "recent_projects": [ <project>, ... up to 6 ] } }
```
`total_titles` / `total_hooks` = sum of `usage_logs.item_count` for successful `titles` / `hooks` generations.

## Credits, subscription, history

### `GET /api/credits`
Runs lazy period renewal. `{ data: { balance, lifetime_granted, lifetime_spent, plan:{id,name,monthly_credits}, period_end, costs:{ titles_per_5, hooks_per_5, story_idea, series_base, series_per_episode } } }`

### `GET /api/credits/estimate?type=titles|hooks|story_idea|series&count=10&episodes=5`
Backend-calculated price. `{ data: { cost, balance, affordable } }`

### `GET /api/credits/history?page&limit&type`
`credit_transactions` of the caller: `[ { id, amount, type, balance_after, reason, reference_id, created_at } ]`

### `GET /api/subscription`
`{ data: { plan:<plan>, status, provider, current_period_start, current_period_end, payment_mode:"admin_managed", payment_notice, contact:{text,email,line_id,whatsapp} } }`

### `GET /api/history?page&limit&type&status`
Generation history of the caller: `[ { id, generation_type, status, credits_cost, credits_refunded, item_count, input_json, provider, model, latency_ms, error_code, error_message, created_at } ]`
### `GET /api/history/:id`
Same plus `output_json` (the result, so it can be re-opened).

## AI generation (all server side; never fake content)

Common response: `{ data: {...}, meta: { usage_id, cost, refunded, balance, provider, model, requested, delivered, language } }`.
Cost is calculated by the backend from `system_settings.credit_costs`:
`titles = ceil(count/5)*titles_per_5`, `hooks = ceil(count/5)*hooks_per_5`, `story_idea = story_idea`, `series = series_base + episodes*series_per_episode`. Minimum 1. Credits are deducted before the call, refunded in full on failure and pro-rata when fewer items than requested were delivered.

### `POST /api/ai/titles`
```json
{ "genre_ids": ["uuid"], "subgenre_ids": ["uuid"], "topic": "", "main_character": "", "setting": "",
  "target_audience": "", "language": "th", "tone": "mysterious", "story_length": "60s",
  "count": 10, "preset_id": "uuid", "story_mode": "standalone",
  "additional_instructions": "", "similar_to": { "title": "", "short_concept": "", "genre": "" },
  "exclude_titles": ["..."] }
```
All fields optional except none required (`count` default 10, `language` default `th`). Limits: `count` 1..100 and `<= plan.max_titles_per_request`; genres `<= max_genres_per_request`.
Response `data`: `{ items: [ { id, title, genre, short_concept, main_conflict, hook, suggested_ending, series_potential, language } ] }`

### `POST /api/ai/hooks`
```json
{ "title": "required", "short_concept": "", "main_conflict": "", "genre_id": "uuid", "genre": "free text",
  "hook_types": ["curiosity","twist"], "count": 5, "language": "th", "tone": "", "preset_id": "",
  "story_mode": "standalone", "additional_instructions": "", "existing_hooks": ["avoid repeating"] }
```
`count` 1..20 (<= `max_hooks_per_request`), `hook_types` 0..15 (empty = AI chooses best fit).
Response `data`: `{ items: [ { id, hook_text, hook_type, opening_scene, character_action, suggested_camera_shot, sound_effect_suggestion, viewer_curiosity, connection_to_story, title, language } ] }`
Every hook must relate to the given title/concept.

### `POST /api/ai/story-ideas`
```json
{ "title": "required", "short_concept": "", "hook": "", "main_conflict": "", "genre_id": "uuid", "genre": "",
  "main_character": "", "setting": "", "language": "th", "tone": "", "story_length": "60s",
  "story_mode": "standalone", "preset_id": "", "additional_instructions": "" }
```
Response `data`: `{ item: { id, story_title, story_premise, main_character, supporting_characters:[{name,role,description}], setting, main_conflict, important_secret, twist, cliffhanger, possible_continuation, language } }`
`cliffhanger` is `null` when the story mode does not call for one (standalone / final episode). A cliffhanger is never forced.

### `POST /api/ai/series`  (plan: `series_enabled`)
```json
{ "series_name": "required", "genre_ids": ["uuid"], "main_character": "", "episode_count": 5,
  "episode_duration": "60s", "language": "th", "tone": "", "story_mode": "long_running",
  "preset_id": "", "premise_hint": "", "additional_instructions": "",
  "continue_from": { "series_premise": "", "character_profiles": [], "long_term_mystery": "",
                     "unresolved_question": "", "episodes": [ { "episode_number": 1, "title": "", "story_concept": "", "cliffhanger": "" } ],
                     "start_episode": 6, "development_notes": "" } }
```
`story_mode`: `multi_part | long_running | final_episode | standalone`. `episode_count` 1..30 (<= `max_series_episodes`). When `continue_from` is given the AI writes ONLY the next `episode_count` episodes numbered from `start_episode`, continuing logically from the supplied episodes.
Response `data`: `{ item: { id, series_name, series_premise, story_mode, language, episode_duration,
 character_profiles:[{name,role,description,goal,flaw}], episodes:[{episode_number,title,hook,story_concept,cliffhanger}],
 long_term_mystery, unresolved_question, character_development:[{name,development}] } }`
Episode `cliffhanger` may be `null`. The main mystery must not be resolved early unless `story_mode = final_episode`.

## Library (projects)

Project object: `{ id, project_type, title, genre_id, genre_name, content_json, is_favorite, created_at, updated_at }`.

`content_json` per type (object, max 100 KB):
- `title`: the title item (`title, genre, short_concept, main_conflict, hook, suggested_ending, series_potential, language`)
- `hook`: the hook item (`hook_text, hook_type, ..., title`)
- `story_idea`: the story item
- `series`: the series item (`episodes` grows when "next episodes" are appended)

Project `title` column: title -> `title`; hook -> `hook_text` (<= 120 chars); story_idea -> `story_title`; series -> `series_name`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/projects?type&genre_id&q&favorite=true&from&to&sort=recent\|oldest\|title&page&limit` | `q` searches title + content. `from/to` ISO dates. |
| POST | `/api/projects` | `{ project_type, title, genre_id?, content_json, favorite?: boolean }` -> 201. Enforces `max_saved_projects` (`PLAN_LIMIT`). |
| GET | `/api/projects/:id` | |
| PATCH | `/api/projects/:id` | `{ title?, genre_id?, content_json?, is_favorite? }` |
| DELETE | `/api/projects/:id` | `{ data: { id } }` |
| POST | `/api/projects/:id/duplicate` | title + " (copy)" -> 201 |
| PUT | `/api/projects/:id/favorite` | add favorite -> project |
| DELETE | `/api/projects/:id/favorite` | remove favorite -> project |

Another user's project always returns `404`.

## Admin  (`/api/admin/*`, role admin)

Every mutation writes `admin_audit_logs`.

- `GET /admin/stats` -> `{ users_total, users_new_7d, projects_total, generations_total, generations_success, generations_failed, credits_spent_total, credits_granted_total, subscriptions_by_plan:{ free, creator, pro } }`
- Genres: `GET /admin/genres` (incl. inactive; `?q&category`), `POST /admin/genres`, `PATCH /admin/genres/:id`, `DELETE /admin/genres/:id`. Body: `{ name, category, description?, is_active?, is_basic?, sort_order? }`.
- Subgenres: `GET /admin/subgenres?genre_id`, `POST`, `PATCH /:id`, `DELETE /:id`. Body `{ genre_id, name, description?, is_active?, sort_order? }`.
- Story presets: `GET/POST /admin/story-presets`, `PATCH/DELETE /admin/story-presets/:id`. Body `{ key, name, description?, instructions, is_active?, sort_order? }` (admin sees `instructions`).
- Users: `GET /admin/users?q&page&limit` -> `[ { id, email, display_name, role, is_suspended, created_at, plan_id, balance } ]`; `PATCH /admin/users/:id` `{ role?, is_suspended?, display_name? }` (cannot change own role/suspension).
- Credits: `POST /admin/users/:id/credits` `{ amount: nonzero int (+/-), reason }` -> `{ balance }`; `GET /admin/users/:id/credits?page` history.
- Subscriptions: `GET /admin/subscriptions?plan_id&status&page&limit`; `PUT /admin/users/:id/subscription` `{ plan_id, period_days?: 30, grant_credits?: true }`.
- Plans (pricing): `GET /admin/plans` (incl. inactive); `PATCH /admin/plans/:id` `{ name?, description?, price_cents?, currency?, monthly_credits?, features?, limits?, is_active?, sort_order? }`.
- Settings: `GET /admin/settings` -> `{ data: { credit_costs, ai_params, maintenance, contact_info, payment } }`; `PATCH /admin/settings` `{ key, value }` (key allowlist, value validated per key).
- AI provider: `GET /admin/ai-config` -> `{ provider, model, base_url, api_key_configured:boolean, json_mode, timeout_ms, max_retries, temperature, max_output_tokens }` (the key itself is never returned; the provider/model/key are set via environment variables). `POST /admin/ai-config/test` -> `{ ok, latency_ms, model }` or an `AI_*` error.
- Analytics: `GET /admin/usage?days=30` -> `{ by_day:[{date,generations,failed,credits_spent}], by_type:[{type,count,credits}], top_users:[{user_id,email,count,credits}] }`
- Generations: `GET /admin/generations?page&limit&type&status&user_id` -> usage_logs rows + `email`. `GET /admin/generations/:id` adds `output_json`.
- Audit: `GET /admin/audit-logs?page&limit&action` -> `[ { id, admin_id, admin_email, action, entity_type, entity_id, details, ip, created_at } ]`

## Security notes
Helmet, CORS allowlist, global + per-user AI rate limits, zod validation on every body/query, output sanitisation (control chars and HTML tags stripped from AI text), service-role key and AI key only in the backend, RLS on every table, atomic idempotent credit functions. See `SECURITY.md`.
