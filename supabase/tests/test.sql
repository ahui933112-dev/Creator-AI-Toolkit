\set ON_ERROR_STOP on
-- two users
insert into auth.users (id,email) values ('11111111-1111-1111-1111-111111111111','a@x.com'),('22222222-2222-2222-2222-222222222222','b@x.com');
select 'wallet a', balance from credit_wallets where user_id='11111111-1111-1111-1111-111111111111';
select 'sub a', plan_id, status from subscriptions where user_id='11111111-1111-1111-1111-111111111111';
-- spend idempotent
insert into usage_logs (id,user_id,generation_type) values ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','titles');
select public.spend_credits('11111111-1111-1111-1111-111111111111',5,'t','usage:1','aaaaaaaa-0000-0000-0000-000000000001');
select public.spend_credits('11111111-1111-1111-1111-111111111111',5,'t','usage:1','aaaaaaaa-0000-0000-0000-000000000001') as dup;
select 'after spend (expect 25)', balance from credit_wallets where user_id='11111111-1111-1111-1111-111111111111';
-- insufficient
do $$ begin
  perform public.spend_credits('11111111-1111-1111-1111-111111111111',999,'t','usage:2',null);
  raise exception 'should have failed';
exception when others then if sqlerrm <> 'INSUFFICIENT_CREDITS' then raise; end if; end $$;
-- partial refund then second refund is no-op
select public.refund_credits('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001',2,'partial');
select public.refund_credits('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001',null,'again') as second;
select 'after refund (expect 27)', balance, lifetime_spent from credit_wallets where user_id='11111111-1111-1111-1111-111111111111';
-- negative adjustment cannot go below zero
do $$ begin
  perform public.grant_credits('11111111-1111-1111-1111-111111111111',-1000,'adjustment','x',null,null,null);
  raise exception 'should have failed';
exception when others then if sqlerrm <> 'INSUFFICIENT_CREDITS' then raise; end if; end $$;
-- assign plan
select public.admin_assign_plan('11111111-1111-1111-1111-111111111111','creator',30,true,null) ->> 'plan_id' as plan;
select 'after assign (expect 300)', balance from credit_wallets where user_id='11111111-1111-1111-1111-111111111111';
-- expire the paid plan and renew -> falls back to free
update subscriptions set current_period_end = now() - interval '1 day' where user_id='11111111-1111-1111-1111-111111111111' and status='active';
select public.renew_subscription_if_due('11111111-1111-1111-1111-111111111111') ->> 'plan_id' as after_expiry;
-- projects + RLS isolation
insert into projects (user_id, project_type, title, content_json) values ('11111111-1111-1111-1111-111111111111','title','Secret A','{"x":1}');
insert into projects (user_id, project_type, title, content_json) values ('22222222-2222-2222-2222-222222222222','title','Secret B','{"x":2}');
select 'search_text', search_text from projects where title='Secret A';
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select 'A sees (expect 1 row: Secret A)', title from projects;
select 'A sees wallets', count(*) from credit_wallets;
select 'A sees presets cols ok', count(*) from story_presets;
do $$ begin
  perform instructions from story_presets limit 1; raise exception 'instructions must be hidden';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.spend_credits('11111111-1111-1111-1111-111111111111',1,'x','hack',null); raise exception 'should be denied';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into projects (user_id,project_type,title) values ('11111111-1111-1111-1111-111111111111','title','direct'); raise exception 'direct write should be denied';
exception when insufficient_privilege then null; end $$;
do $$ begin
  update credit_wallets set balance = 99999; raise exception 'direct wallet write should be denied';
exception when insufficient_privilege then null; end $$;
select 'A sees audit logs (expect 0)', count(*) from admin_audit_logs;
reset role;
select 'ALL OK';
