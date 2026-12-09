-- Run ONCE in Supabase > SQL Editor (paste everything, press Run).
-- price_cents stores the amount x 100 (so 199,000 LAK = 19900000). You can change prices later in Admin Dashboard > Plans.

-- 1) Plan prices in Lao Kip
update public.plans set currency = 'LAK', price_cents = 0         where id = 'free';
update public.plans set currency = 'LAK', price_cents = 19900000  where id = 'creator';  -- 199,000 LAK / month
update public.plans set currency = 'LAK', price_cents = 49900000  where id = 'pro';      -- 499,000 LAK / month

-- 2) WhatsApp contact shown on the Pricing page
update public.system_settings
   set value = jsonb_set(value, '{whatsapp}', '"+856 20 55 587 532"')
 where key = 'contact_info';

-- 3) Make this account an administrator (the user must have registered / logged in at least once)
update public.profiles set role = 'admin' where email = lower('ahui933112@gmail.com');

-- Check: should list the account with role = admin
select email, role from public.profiles where role = 'admin';
