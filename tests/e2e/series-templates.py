# Series page: ready-made formats. Reuses the mocks from smoke.py (everything before the "errors=[]" line).
import os, re, json
src=open(os.path.join(os.path.dirname(__file__),'smoke.py'),encoding='utf8').read().split('\nerrors=[]')[0]
exec(src)
TPL=[{"value":"time_loop","label":"Time Loop","description":"The same day, again and again. Each loop reveals a rule and a cost.","defaults":{"episode_count":8,"episode_duration":"90s","tone":"mysterious","story_mode":"long_running"},"group":"Horror","genres":["Ghost Story","Nope"]},
     {"value":"chaos_sitcom","label":"Chaos Sitcom","description":"A small group, a simple problem that keeps escalating, and a running joke that grows.","defaults":{"episode_count":6,"episode_duration":"60s","tone":"funny","story_mode":"long_running"},"group":"Comedy","genres":["Haunted House"]}]
META['series_templates']=TPL; META['series_template_groups']=['Horror','Comedy']; META['series_durations']=[{"value":"60s","label":"60s"},{"value":"90s","label":"90s"}]
LIMITS.update({"series_enabled":True,"max_series_episodes":30,"max_genres_per_request":3,"basic_genres_only":False})
META['series_looks']=[{"value":"neon_rain_night","label":"Neon Rain Night","description":"Wet streets at night, magenta and cyan signs reflected in puddles.","caption":"yellow_text","palette":[{"hex":"#0B1020","role":"Background"},{"hex":"#00E5FF","role":"Key light"},{"hex":"#FF2E93","role":"Accent"}]},
 {"value":"cold_clinic","label":"Cold Clinic","description":"Pale green-white fluorescent light, empty corridors, a feeling of being watched.","caption":"red_pill","palette":[{"hex":"#0E1412","role":"Background"},{"hex":"#D62839","role":"Accent"}]}]
META['ending_types']=[{"value":"twist","label":"Twist ending"},{"value":"cta","label":"Comment call-to-action"}]
META['subtitle_styles']=[{"value":"red_pill","label":"Red highlight pill"},{"value":"yellow_text","label":"Yellow key words"}]
META['series_layouts']=[{"value":"full","label":"Full screen 9:16"},{"value":"letterbox","label":"Letterbox 16:9 with top and bottom text"}]
META['cast_sizes']=[{"value":"solo","label":"One character"},{"value":"duo","label":"Two characters"}]
POSTED=[]
_base_api=api
def api3(route):
    req=route.request; path=re.sub(r'^.*/api','',req.url.split('?')[0])
    if path=='/ai/series' and req.method=='POST':
        body=json.loads(req.post_data or '{}'); POSTED.append(body)
        item={"id":"s1","series_name":body['series_name'],"story_mode":body.get('story_mode'),"template_id":body.get('template_id'),"language":"th","episode_duration":body.get('episode_duration'),"series_premise":"p","character_profiles":[],"look_id":body.get("look_id"),"ending_type":body.get("ending_type"),"visual_direction":{"look":"Neon Rain Night","palette":[{"hex":"#00E5FF","role":"Key light"},{"hex":"#FF2E93","role":"Accent"}],"lighting":"Low-key night","camera":"Slow push-in","texture":"Glossy","ambience":"Rain","color_arc":"cyan to magenta"},"episodes":[{"episode_number":1,"title":"T1","hook":"h","story_concept":"c","cliffhanger":None,"visual_beat":{"lighting":"dim sign","color":"cyan","camera":"low angle","sound":"rain"}}],"long_term_mystery":"m","unresolved_question":"q","character_development":[]}
        return route.fulfill(status=200,content_type='application/json',body=json.dumps({"data":{"item":item},"meta":{"cost":4,"balance":26,"requested":1,"delivered":1}}))
    return _base_api(route)
errors=[]; fails=[]
def check(c,msg):
    print(('PASS ' if c else 'FAIL ')+msg)
    if not c: fails.append(msg)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for lang in ('en','th','lo'):
        ctx=b.new_context(viewport={'width':1280,'height':900}); pg=ctx.new_page()
        pg.on('console',lambda m: errors.append(m.text) if m.type=='error' else None); pg.on('pageerror',lambda e: errors.append('PAGEERROR '+str(e)))
        pg.route('**/cdn.jsdelivr.net/**',lambda r: r.fulfill(status=200,content_type='application/javascript',body=FAKE_SUPA)); pg.route('**/api/**',api3)
        pg.add_init_script(f"localStorage.setItem('hook.lang','{lang}')")
        pg.goto(BASE+'/series'); pg.wait_for_selector('.tpl-card:not(.look-card)',timeout=8000)
        check(pg.locator('.tpl-card:not(.look-card)').count()==2,f'{lang}: two format cards')
        txt=pg.inner_text('.tpl-grid:not(.look-grid)')
        if lang!='en': check('Time Loop' not in txt and 'Chaos Sitcom' not in txt and 'Ready-made' not in pg.inner_text('.content'),f'{lang}: formats translated')
        check(pg.locator('div.chips[role=group] .chip').count()>=3,f'{lang}: group chips shown')
        pg.click('div.chips[role=group] .chip >> nth=2')
        check(pg.locator('.tpl-card:not(.look-card):visible').count()==1,f'{lang}: group filter hides other formats')
        pg.click('div.chips[role=group] .chip >> nth=0')
        check(pg.locator('.tpl-card:not(.look-card):visible').count()==2,f'{lang}: All shows every format')
        pg.click('.tpl-card:not(.look-card) >> nth=0')
        check(pg.locator('.tpl-card:not(.look-card).is-on').count()==1,f'{lang}: card marked selected')
        check(pg.input_value('input[type=number]')=='8',f'{lang}: episodes filled from format')
        selects=pg.evaluate("[...document.querySelectorAll('form select')].map(s=>s.value)")
        check('90s' in selects and 'mysterious' in selects and 'long_running' in selects,f'{lang}: duration/tone/mode filled {selects}')
        check('Ghost Story' in pg.inner_text('.genre-picker') or 'เรื่องผี' in pg.inner_text('.genre-picker') or 'ເລື່ອງຜີ' in pg.inner_text('.genre-picker'),f'{lang}: matching genre selected, unknown ignored')
        check(pg.locator('.look-card').count()==2 and pg.locator('.look-card .swatches i').count()==5,f'{lang}: look cards with palette swatches')
        pg.click('.look-card >> nth=0')
        check(pg.locator('.look-card.is-on').count()==1,f'{lang}: look selected')
        sels=pg.evaluate("[...document.querySelectorAll('form select')].map(s=>s.value)")
        check('yellow_text' in sels,f'{lang}: look suggests its subtitle style {sels}')
        pg.select_option('form select >> nth=%d'%[i for i,v in enumerate(sels) if v=='yellow_text'][0],'')
        pg.evaluate("[...document.querySelectorAll('form select')].forEach(s=>{const o=[...s.options].find(o=>o.value==='twist'); if(o){s.value='twist'; s.dispatchEvent(new Event('change'))}})")
        pg.fill('input[placeholder]:not([type=search]):not([type=number]) >> nth=0','My Loop')
        pg.click('button[type=submit]'); pg.wait_for_selector('.series-view',timeout=8000)
        check(bool(POSTED) and POSTED[-1].get('template_id')=='time_loop' and POSTED[-1].get('episode_count')==8 and POSTED[-1].get('genre_ids')==['g1'],f'{lang}: request carries template_id {POSTED[-1] if POSTED else None}')
        P=POSTED[-1]
        check(P.get('look_id')=='neon_rain_night' and P.get('ending_type')=='twist' and 'subtitle_style' not in P,f'{lang}: look/ending sent, empty options omitted {P}')
        check(pg.locator('.visual-direction .palette-chip').count()==2 and 'cyan' in pg.inner_text('.visual-direction'),f'{lang}: visual direction shown')
        check('dim sign' in pg.inner_text('.series-view'),f'{lang}: episode visual beat shown')
        check(pg.locator('.series-view .badge').count()>=3,f'{lang}: result shows format badge')
        pg.screenshot(path=f'/tmp/series-tpl-{lang}.png'); pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(300); pg.locator('.tpl-grid:not(.look-grid)').screenshot(path=f'/tmp/series-grid-{lang}.png')
        # deselect: click again clears template_id
        pg.goto(BASE+'/series'); pg.wait_for_selector('.tpl-card:not(.look-card)')
        pg.click('.tpl-card:not(.look-card) >> nth=1'); pg.click('.tpl-card:not(.look-card) >> nth=1')
        check(pg.locator('.tpl-card:not(.look-card).is-on').count()==0,f'{lang}: second click deselects')
    b.close()
finally:
    srv.terminate()
print('console errors:',errors[:5]); print('FAILS:',fails); sys.exit(1 if (fails or errors) else 0)
