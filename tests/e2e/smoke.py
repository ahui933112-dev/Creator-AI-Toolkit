# Browser smoke test (Playwright for Python + Chromium). Mocks /api and supabase-js, serves the real frontend through the real backend.
# Run: pip install playwright && playwright install chromium && python3 tests/e2e/smoke.py
import json, re, subprocess, time, os, sys
from playwright.sync_api import sync_playwright

ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
env=dict(os.environ, NODE_ENV='development', PORT='3111', SERVE_FRONTEND='true', SUPABASE_URL='https://example.supabase.co', SUPABASE_ANON_KEY='anon-test-key', SUPABASE_SERVICE_ROLE_KEY='service-role-key-1234567')
srv=subprocess.Popen(['node','backend/src/server.js'],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
time.sleep(1.5)
BASE='http://localhost:3111'
G=[{"id":"g1","name":"Ghost Story","category":"Horror","description":"","sort_order":101,"is_basic":True,"locked":False,"subgenres":[{"id":"s1","name":"Vengeful Spirit"}]},
   {"id":"g2","name":"Haunted House","category":"Horror","description":"","sort_order":102,"is_basic":True,"locked":False,"subgenres":[]},
   {"id":"g3","name":"Zombie Apocalypse","category":"Survival","description":"","sort_order":201,"is_basic":False,"locked":True,"subgenres":[]}]
LIMITS={"max_titles_per_request":10,"max_hooks_per_request":5,"max_genres_per_request":2,"max_series_episodes":0,"max_saved_projects":20,"series_enabled":False,"bulk_enabled":False,"presets_enabled":False,"advanced_controls":False,"basic_genres_only":True}
def me(role): return {"id":"u1","email":"a@x.com","display_name":"Aom","role":role,"is_suspended":False,"preferences":{"default_language":"th"},"plan":{"id":"free","name":"Free","monthly_credits":30,"limits":LIMITS},"subscription":{"status":"active","provider":"admin_managed","current_period_start":"2026-01-01T00:00:00Z","current_period_end":"2026-02-01T00:00:00Z"},"wallet":{"balance":30}}
META={"languages":[{"value":"th","label":"Thai"},{"value":"lo","label":"Lao"},{"value":"en","label":"English"}],"tones":[{"value":"funny","label":"Funny"},{"value":"mysterious","label":"Mysterious"}],"story_modes":[{"value":"standalone","label":"Standalone Story","description":"d"},{"value":"multi_part","label":"Multi-Part Story","description":"d"},{"value":"long_running","label":"Long-Running Series","description":"d"},{"value":"final_episode","label":"Final Episode","description":"d"}],"story_lengths":[{"value":"30s","label":"30s"}],"hook_types":[{"value":"curiosity","label":"Curiosity Hook","description":""},{"value":"twist","label":"Twist Hook","description":""}],"title_counts":[5,10,20,30],"project_types":[],"generation_types":[{"value":"titles","label":"Titles"},{"value":"hooks","label":"Hooks"},{"value":"story_idea","label":"Story idea"},{"value":"series","label":"Series"}],"series_durations":[{"value":"60s","label":"60s"}]}
ROLE={'v':'admin'}
def api(route):
    req=route.request; path=re.sub(r'^.*/api','',req.url.split('?')[0]); m=req.method
    def ok(d,meta=None): route.fulfill(status=200,content_type='application/json',body=json.dumps({"data":d,**({"meta":meta} if meta else {})}))
    if path=='/me': return ok(me(ROLE['v']))
    if path=='/meta': return ok(META)
    if path=='/genres': return ok(G)
    if path=='/story-presets': return ok([])
    if path=='/dashboard': return ok({"stats":{"total_titles":12,"total_hooks":4,"total_story_ideas":1,"total_series":0,"saved_projects":3,"favorites":1,"generations":5},"credit_balance":30,"plan":{"id":"free","name":"Free"},"recent_projects":[{"id":"p1","project_type":"title","title":"The Door","genre_name":"Ghost Story","is_favorite":True,"created_at":"2026-01-01T00:00:00Z","content_json":{"title":"The Door"}}]})
    if path=='/credits/estimate': return ok({"cost":2,"balance":30,"affordable":True})
    if path=='/plans': return ok([{"id":"free","name":"Free","description":"d","price_cents":0,"currency":"USD","monthly_credits":30,"features":["a","b"],"limits":LIMITS,"sort_order":1},{"id":"creator","name":"Creator","description":"d","price_cents":900,"currency":"USD","monthly_credits":300,"features":["x"],"limits":LIMITS,"sort_order":2}])
    if path=='/subscription': return ok({"plan":{"id":"free"},"status":"active","provider":"admin_managed","current_period_end":"2026-02-01T00:00:00Z","payment_mode":"admin_managed","payment_notice":"Managed by admin.","contact":{"text":"Contact admin","email":"","line_id":"","whatsapp":""}})
    if path=='/ai/titles':
        body=json.loads(req.post_data or '{}')
        items=[{"id":f"i{i}","title":f"MOCK TITLE {i}","genre":"Ghost Story","short_concept":"concept","main_conflict":"conflict","hook":"hook text","suggested_ending":"end","series_potential":"high","language":"th"} for i in range(body.get('count',10))]
        return ok({"items":items},{"usage_id":"u","cost":2,"refunded":0,"balance":28,"requested":len(items),"delivered":len(items)})
    if path=='/projects' and m=='POST': return route.fulfill(status=201,content_type='application/json',body=json.dumps({"data":{"id":"p9","project_type":"title","title":"x","is_favorite":False,"content_json":{},"created_at":"2026-01-01T00:00:00Z"}}))
    if path=='/projects': return ok([],{"page":1,"limit":20,"total":0})
    if path in('/history','/credits/history','/admin/users','/admin/genres','/admin/audit-logs','/admin/generations','/admin/subscriptions','/admin/subgenres','/admin/story-presets'): return ok([],{"page":1,"limit":20,"total":0})
    if path=='/admin/stats': return ok({"users_total":5,"users_new_7d":1,"projects_total":9,"generations_total":20,"generations_success":18,"generations_failed":2,"credits_spent_total":100,"credits_granted_total":200,"subscriptions_by_plan":{"free":4,"creator":1,"pro":0}})
    if path=='/admin/usage': return ok({"by_day":[{"date":f"2026-01-{d:02d}","generations":d%5,"failed":0,"credits_spent":d} for d in range(1,15)],"by_type":[{"type":"titles","count":5,"credits":10}],"top_users":[]})
    if path=='/admin/ai-config': return ok({"provider":"openai","model":"gpt","base_url":"https://api.openai.com/v1","api_key_configured":False,"json_mode":True,"timeout_ms":60000,"max_retries":2,"temperature":0.9,"max_output_tokens":4096})
    if path=='/admin/plans': return ok([{"id":"free","name":"Free","description":"","price_cents":0,"currency":"USD","monthly_credits":30,"features":[],"limits":LIMITS,"is_active":True,"sort_order":1}])
    if path=='/admin/settings': return ok({"credit_costs":{"titles_per_5":1,"hooks_per_5":1,"story_idea":2,"series_base":3,"series_per_episode":1},"ai_params":{"temperature":0.9,"max_output_tokens":4096},"maintenance":{"enabled":False,"message":""},"contact_info":{"text":"","email":"","line_id":"","whatsapp":""},"payment":{"mode":"admin_managed","notice":"n"}})
    return route.fulfill(status=404,content_type='application/json',body=json.dumps({"error":{"code":"NOT_FOUND","message":"mock: "+path}}))

FAKE_SUPA="""const S={access_token:'tok',user:{id:'u1',email:'a@x.com'}};
export function createClient(){return{auth:{onAuthStateChange(cb){setTimeout(()=>cb('SIGNED_IN',S),0);return{data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:S},error:null}),signOut:async()=>({error:null}),signInWithPassword:async()=>({data:{},error:null}),updateUser:async()=>({data:{},error:null})}}}"""
errors=[]; fails=[]
def check(c,msg):
    print(('PASS ' if c else 'FAIL ')+msg)
    if not c: fails.append(msg)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); 
    for name,vp in (('desktop',{'width':1280,'height':800}),('mobile',{'width':390,'height':780})):
        ctx=b.new_context(viewport=vp); pg=ctx.new_page()
        pg.on('console',lambda m: errors.append(m.text) if m.type=='error' else None); pg.on('pageerror',lambda e: errors.append('PAGEERROR '+str(e)))
        pg.route('**/cdn.jsdelivr.net/**',lambda r: r.fulfill(status=200,content_type='application/javascript',body=FAKE_SUPA))
        pg.route('**/api/**',api)
        pg.goto(BASE+'/'); pg.wait_for_selector('.stat-value',timeout=8000)
        check('12' in pg.inner_text('.stat-grid'),f'{name}: home shows real stats from API')
        pg.screenshot(path=f'/tmp/{name}-home.png')
        pg.goto(BASE+'/titles'); pg.wait_for_selector('.genre-picker',timeout=8000)
        pg.click('.genre-grid .chip:has-text("Ghost Story")')
        pg.click('button:has-text("Generate titles")'); pg.wait_for_selector('.item-card',timeout=8000)
        check(pg.locator('.item-card').count()==10,f'{name}: 10 title cards rendered')
        check('MOCK TITLE 0' in pg.inner_text('.item-card'),f'{name}: card content')
        for lbl in ['Copy Title','Copy Hook','Generate Another Hook','Expand Story Idea','Save to Library','Add to Favorites','Create Series','Generate Similar Titles']:
            check(pg.locator(f'.item-card >> nth=0 >> button:has-text("{lbl}")').count()>=1,f'{name}: action "{lbl}"')
        pg.screenshot(path=f'/tmp/{name}-titles.png')
        for path,sel in (('/hooks','form'),('/story','form'),('/series','.empty, form'),('/library','.empty'),('/favorites','.empty'),('/history','.empty'),('/settings','form'),('/pricing','.plan'),('/admin','.stat-grid')):
            pg.goto(BASE+path); 
            try: pg.wait_for_selector(sel,timeout=6000); check(True,f'{name}: {path} renders')
            except Exception: check(False,f'{name}: {path} renders')
        if name=='desktop':
            for tab in ['Users','Genres','Subgenres','Story presets','Plans & pricing','Subscriptions','AI provider','Usage analytics','Generations','System settings','Audit logs']:
                pg.goto(BASE+'/admin'); pg.wait_for_selector('.tabs')
                pg.click(f'.tab:has-text("{tab}")'); pg.wait_for_timeout(400)
                check(pg.locator('.error-state').count()==0,f'admin tab "{tab}" has no error state')
            pg.screenshot(path='/tmp/desktop-admin.png')
            ROLE['v']='user'; pg.goto(BASE+'/admin'); pg.wait_for_selector('.empty'); check('Admins only' in pg.inner_text('#main'),'non-admin gets 403 screen'); ROLE['v']='admin'
        pg.goto(BASE+'/pricing'); pg.wait_for_selector('.plan'); pg.screenshot(path=f'/tmp/{name}-pricing.png')
        ctx.close()
    b.close()
finally:
  srv.terminate()
print('console errors:',[e for e in errors if 'Failed to load resource' not in e][:8])
print('FAILS:',fails)
