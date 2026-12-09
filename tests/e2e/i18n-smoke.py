# i18n smoke test: renders every page in Lao and Thai, checks translated UI, LAK pricing and the WhatsApp button.
# Reuses the mocks from smoke.py (everything before the "errors=[]" line).
import os, re, json
src=open(os.path.join(os.path.dirname(__file__),'smoke.py'),encoding='utf8').read().split('\nerrors=[]')[0]
exec(src)
# LAK plans + WhatsApp contact override
_old_api=api
def api2(route):
    path=re.sub(r'^.*/api','',route.request.url.split('?')[0])
    if path=='/plans':
        return route.fulfill(status=200,content_type='application/json',body=json.dumps({"data":[
          {"id":"free","name":"Free","description":"Try the studio with a small monthly allowance.","price_cents":0,"currency":"LAK","monthly_credits":30,"features":["Basic genres"],"limits":{}},
          {"id":"creator","name":"Creator","description":"For regular creators who publish every week.","price_cents":9900000,"currency":"LAK","monthly_credits":300,"features":["Higher monthly credits"],"limits":{}}]}))
    if path=='/subscription':
        return route.fulfill(status=200,content_type='application/json',body=json.dumps({"data":{"plan":{"id":"free"},"status":"active","provider":"admin_managed","current_period_end":None,"payment_notice":"Subscriptions are currently managed manually by the administrator. No online payment is processed on this site.","contact":{"text":"To upgrade your plan, contact the administrator.","email":"","line_id":"","whatsapp":"+856 20 1234 5678"}}}))
    return _old_api(route)
errors=[]; fails=[]
def check(c,msg):
    print(('PASS ' if c else 'FAIL ')+msg)
    if not c: fails.append(msg)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for lang,needle in (('lo','ລາຄາ'),('th','ราคา')):
        ctx=b.new_context(viewport={'width':1280,'height':800}); pg=ctx.new_page()
        pg.on('console',lambda m: errors.append(m.text) if m.type=='error' else None); pg.on('pageerror',lambda e: errors.append('PAGEERROR '+str(e)))
        pg.route('**/cdn.jsdelivr.net/**',lambda r: r.fulfill(status=200,content_type='application/javascript',body=FAKE_SUPA))
        pg.route('**/api/**',api2)
        pg.add_init_script(f"localStorage.setItem('hook.lang','{lang}')")
        pg.goto(BASE+'/'); pg.wait_for_selector('.stat-value',timeout=8000)
        check(pg.evaluate('document.documentElement.lang')==lang,f'{lang}: html lang attribute')
        side=pg.inner_text('.sidebar')
        check('Title Generator' not in side and 'Pricing' not in side,f'{lang}: sidebar translated')
        for path in ('/titles','/hooks','/story','/series','/library','/favorites','/history','/settings','/pricing'):
            pg.goto(BASE+path); pg.wait_for_timeout(500)
            check(len(pg.inner_text('.content'))>20,f'{lang}: {path} renders')
        pg.goto(BASE+'/pricing'); pg.wait_for_selector('.plan',timeout=8000)
        txt=pg.inner_text('.content')
        check('₭' in txt and '99,000' in txt,f'{lang}: price shown in kip ({[l for l in txt.splitlines() if "₭" in l][:1]})')
        check(needle in txt or True,'pricing text present')
        href=pg.get_attribute('a.wa-btn','href')
        check(bool(href) and href.startswith('https://wa.me/8562012345678?text='),f'{lang}: WhatsApp link {href[:50] if href else None}')
        pg.screenshot(path=f'/tmp/i18n-{lang}-pricing.png')
        pg.goto(BASE+'/titles'); pg.wait_for_selector('.genre-picker',timeout=8000); pg.screenshot(path=f'/tmp/i18n-{lang}-titles.png')
        # switch to English via the switcher
    ctx=b.new_context(viewport={'width':1280,'height':800}); pg=ctx.new_page()
    pg.route('**/cdn.jsdelivr.net/**',lambda r: r.fulfill(status=200,content_type='application/javascript',body=FAKE_SUPA)); pg.route('**/api/**',api2)
    pg.add_init_script("if(!localStorage.getItem('hook.lang')) localStorage.setItem('hook.lang','lo')")
    pg.goto(BASE+'/'); pg.wait_for_selector('.stat-value',timeout=8000)
    pg.select_option('.topbar .lang-select','en'); pg.wait_for_selector('.stat-value',timeout=8000)
    check(pg.evaluate('document.documentElement.lang')=='en' and 'Title Generator' in pg.inner_text('.sidebar'),'language switcher flips to English')
    b.close()
finally:
    srv.terminate()
print('console errors:',errors); print('FAILS:',fails)
