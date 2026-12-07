-- ============================================================
-- Seed data. Safe to re-run (idempotent). Run AFTER the migrations.
-- Everything here can later be edited from the Admin Dashboard.
-- ============================================================

-- ---------- plans ----------
insert into public.plans (id, name, description, price_cents, currency, monthly_credits, features, limits, sort_order) values
('free', 'Free', 'Try the studio with a small monthly allowance.', 0, 'USD', 30,
  '["Limited title generation","Limited Hook generation","Basic genres","Up to 20 saved projects"]'::jsonb,
  '{"max_titles_per_request":10,"max_hooks_per_request":5,"max_genres_per_request":2,"max_series_episodes":0,"max_saved_projects":20,"series_enabled":false,"bulk_enabled":false,"presets_enabled":false,"advanced_controls":false,"basic_genres_only":true}'::jsonb, 1),
('creator', 'Creator', 'For regular creators who publish every week.', 900, 'USD', 300,
  '["Higher monthly credits","All genres + story style presets","Series Generator (up to 12 episodes)","Up to 300 saved projects"]'::jsonb,
  '{"max_titles_per_request":20,"max_hooks_per_request":10,"max_genres_per_request":3,"max_series_episodes":12,"max_saved_projects":300,"series_enabled":true,"bulk_enabled":false,"presets_enabled":true,"advanced_controls":false,"basic_genres_only":false}'::jsonb, 2),
('pro', 'Pro', 'High volume, advanced controls and bulk generation.', 2400, 'USD', 1500,
  '["Highest usage allowance","Advanced generation controls (custom instructions, story modes)","Bulk generation (up to 100 titles)","Series up to 30 episodes","Up to 5,000 saved projects"]'::jsonb,
  '{"max_titles_per_request":100,"max_hooks_per_request":20,"max_genres_per_request":5,"max_series_episodes":30,"max_saved_projects":5000,"series_enabled":true,"bulk_enabled":true,"presets_enabled":true,"advanced_controls":true,"basic_genres_only":false}'::jsonb, 3)
on conflict (id) do nothing;

-- ---------- genres ----------
with src(category, names, cat_order) as (
  values
  ('Horror',    array['Ghost Story','Haunted House','Psychological Horror','Supernatural','Urban Legend','Cursed Object','Possession','Monster Horror','Survival Horror','Found Footage','Dark Mystery','Horror Comedy'], 1),
  ('Comedy',    array['Slapstick Comedy','Situational Comedy','Dark Comedy','Absurd Comedy','Satire','Prank Comedy','Family Comedy','Romantic Comedy','Workplace Comedy','Friendship Comedy'], 2),
  ('Mystery',   array['Detective Mystery','Crime Mystery','Missing Person','Secret Identity','Hidden Truth','Unsolved Mystery','Murder Mystery','Conspiracy','Psychological Mystery'], 3),
  ('Romance',   array['Romantic Drama','Secret Love','Forbidden Love','Love Triangle','Childhood Friends','Unrequited Love','Second Chance Romance','Romantic Comedy'], 4),
  ('Action',    array['Action Adventure','Martial Arts','Revenge','Crime Action','Superhero','Spy Thriller','Chase','Rescue Mission'], 5),
  ('Drama',     array['Family Drama','School Drama','Friendship Drama','Emotional Drama','Life Story','Betrayal','Redemption','Inspirational Drama'], 6),
  ('Fantasy',   array['Magic','Mythical Creatures','Fantasy Kingdom','Supernatural Powers','Magical Object','Parallel World','Fairy Tale','Dark Fantasy'], 7),
  ('Sci-Fi',    array['Artificial Intelligence','Robot','Time Travel','Parallel Universe','Future Technology','Space Adventure','Cyberpunk','Dystopian World'], 8),
  ('Survival',  array['Wilderness Survival','Zombie Apocalypse','Disaster Survival','Island Survival','Escape Room','Dangerous Experiment','Survival Mystery'], 9),
  ('Additional',array['Educational','Documentary','Historical Fiction','Adventure','Thriller','Psychological Thriller','Slice of Life','Animal Story','Kids Animation','Fantasy Comedy','Mystery Comedy','Action Comedy'], 10)
)
insert into public.genres (category, name, is_basic, sort_order)
select s.category,
       n.name,
       n.name = any (array[
         'Ghost Story','Haunted House','Slapstick Comedy','Situational Comedy','Family Comedy',
         'Detective Mystery','Missing Person','Romantic Drama','Action Adventure','Family Drama',
         'Magic','Artificial Intelligence','Wilderness Survival','Adventure','Kids Animation','Slice of Life'
       ]),
       s.cat_order * 100 + n.ord
from src s, unnest(s.names) with ordinality as n(name, ord)
on conflict (category, name) do nothing;

-- ---------- subgenres (examples; manage more in Admin > Subgenres) ----------
with src(category, genre, sub) as (
  values
  ('Horror','Ghost Story','Vengeful Spirit'),
  ('Horror','Ghost Story','Lonely Spirit'),
  ('Horror','Ghost Story','Folk Ghost (Phi)'),
  ('Horror','Haunted House','Abandoned Mansion'),
  ('Horror','Haunted House','Haunted Apartment'),
  ('Horror','Haunted House','Haunted School'),
  ('Horror','Psychological Horror','Paranoia'),
  ('Horror','Psychological Horror','Unreliable Reality'),
  ('Horror','Urban Legend','Late-Night Legend'),
  ('Horror','Urban Legend','Roadside Legend'),
  ('Mystery','Detective Mystery','Cold Case'),
  ('Mystery','Detective Mystery','Locked Room'),
  ('Mystery','Missing Person','Vanished Without a Trace'),
  ('Romance','Romantic Drama','Long Distance'),
  ('Romance','Romantic Drama','Office Romance'),
  ('Comedy','Situational Comedy','Awkward Misunderstanding'),
  ('Comedy','Family Comedy','Generation Gap'),
  ('Fantasy','Magic','Wizard School'),
  ('Fantasy','Magic','Forbidden Spell'),
  ('Sci-Fi','Time Travel','Time Loop'),
  ('Sci-Fi','Time Travel','Paradox'),
  ('Sci-Fi','Artificial Intelligence','Rogue AI'),
  ('Sci-Fi','Artificial Intelligence','AI Companion'),
  ('Survival','Zombie Apocalypse','First Outbreak'),
  ('Survival','Zombie Apocalypse','Safe-Zone Collapse'),
  ('Survival','Wilderness Survival','Lost in the Jungle'),
  ('Action','Revenge','Quiet Revenge'),
  ('Drama','Family Drama','Family Secret')
)
insert into public.subgenres (genre_id, name, sort_order)
select g.id, s.sub, row_number() over (partition by g.id order by s.sub)
from src s
join public.genres g on g.category = s.category and g.name = s.genre
on conflict (genre_id, name) do nothing;

-- ---------- story style presets ----------
insert into public.story_presets (key, name, description, instructions, sort_order) values
('viral_short', 'Viral-Style Short Story', 'Fast, punchy, built for the first 3 seconds.',
 'Write in the style of a high-retention short video. Open with an immediate, attention-grabbing situation in the very first line. Keep one clear central question. Use short punchy sentences, strong visual moments and no slow exposition. Never claim or imply the content will go viral.', 1),
('cinematic', 'Cinematic Animation', 'Atmospheric, visual, film-like storytelling.',
 'Write with a cinematic feel: vivid visual imagery, clear camera-friendly scenes, atmosphere, contrast of light and shadow, and emotional beats that could be animated shot by shot.', 2),
('horror_mystery', 'Horror Mystery', 'Creeping dread with a puzzle to solve.',
 'Blend horror and mystery. Build dread slowly through small wrong details, hint at a hidden truth, and keep the viewer asking what is really happening. Avoid gore; prefer implication and tension.', 3),
('funny_everyday', 'Funny Everyday Life', 'Relatable daily-life humour.',
 'Base the story on relatable everyday situations with comic escalation. Use clear, light humour, exaggerated reactions and a punchline-friendly structure. Keep it warm and non-offensive.', 4),
('emotional', 'Emotional Story', 'Heartfelt and touching.',
 'Focus on genuine emotion: relationships, loss, hope or reconciliation. Use simple, sincere moments rather than melodrama, and aim for an ending that makes the viewer feel something.', 5),
('unexpected_twist', 'Unexpected Twist', 'Misdirection and a satisfying reveal.',
 'Structure the story around a twist. Plant fair clues early, misdirect the viewer, and deliver a reveal that recontextualises what came before while still being logical.', 6),
('survival', 'Survival Story', 'High stakes, scarce resources, hard choices.',
 'Emphasise danger, scarce resources, time pressure and difficult moral choices. Show clear stakes and a ticking clock. Keep the situation plausible within its genre.', 7),
('suspense_series', 'Suspense Series', 'Slow-burn tension across episodes.',
 'Design for serialised suspense: each part adds a new question while moving the main mystery forward, escalates tension, and keeps character continuity. Do not resolve the main mystery early.', 8),
('family_animation', 'Family Animation', 'Friendly for all ages.',
 'Keep the story family-friendly: bright imagination, positive values, gentle humour and light peril only. No graphic violence, horror or mature themes.', 9),
('dark_fantasy', 'Dark Fantasy', 'Grim worlds, costly magic.',
 'Set the story in a dark fantasy world: costly magic, morally grey choices, ancient curses and an oppressive atmosphere. Keep the tone grim but not gratuitous.', 10),
('educational', 'Educational Story', 'Teach something through a story.',
 'Teach one clear idea or fact through a narrative. Keep facts accurate and simple, use a curious character who discovers the lesson, and make the takeaway memorable without lecturing.', 11)
on conflict (key) do nothing;

-- ---------- system settings ----------
insert into public.system_settings (key, value) values
('credit_costs', '{"titles_per_5":1,"hooks_per_5":1,"story_idea":2,"series_base":3,"series_per_episode":1}'::jsonb),
('ai_params',    '{"temperature":0.9,"max_output_tokens":4096}'::jsonb),
('maintenance',  '{"enabled":false,"message":""}'::jsonb),
('contact_info', '{"text":"To upgrade your plan, contact the administrator.","email":"","line_id":"","whatsapp":""}'::jsonb),
('payment',      '{"mode":"admin_managed","notice":"Subscriptions are currently managed manually by the administrator. No online payment is processed on this site."}'::jsonb)
on conflict (key) do nothing;
