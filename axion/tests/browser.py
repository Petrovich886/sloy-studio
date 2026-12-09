"""Real browser acceptance; run with python -m playwright install chromium first."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
import threading,json,os,sys
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
results=[]
def run(label,fn):
    try:fn();results.append({'test':label,'status':'pass'});print('PASS',label,flush=True)
    except Exception as e:results.append({'test':label,'status':'fail','error':str(e)});print('FAIL',label,str(e)[:250],flush=True)
def check(v):assert v
try:
    with sync_playwright() as p:
        options={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']}
        if os.environ.get('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
        b=p.chromium.launch(**options);ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True,reduced_motion='reduce');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        def go(file):pg.goto(base+file,wait_until='domcontentloaded',timeout=15000)
        try:go('index.html')
        except Exception as e:
            results.append({'test':'initial navigation','status':'blocked','error':str(e)});raise
        for w in [360,390,768,1440]:
            pg.set_viewport_size({'width':w,'height':1000})
            for file in ['index.html','catalog.html','gallery.html','atelier.html','configurator.html','legal.html']:
                def layout(file=file):go(file);check(pg.locator('h1').count()==1);check(pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
                run(f'{file} / {w}px',layout)
        pg.set_viewport_size({'width':390,'height':844});go('index.html')
        run('mobile menu',lambda:(pg.locator('#menu').click(),check(pg.locator('#nav').is_visible()),pg.keyboard.press('Escape'),check(not pg.locator('#nav').is_visible())))
        pg.set_viewport_size({'width':1440,'height':1000});go('catalog.html')
        run('catalog filter',lambda:(pg.locator('[data-type="Автоматический"]').click(),check(pg.locator('.product:visible').count()==4)))
        go('gallery.html');pg.wait_for_selector('.gallery-card')
        run('gallery count',lambda:check('100' in pg.locator('#gallery-count').inner_text()))
        run('load more',lambda:(pg.locator('#more').click(),check(pg.locator('.gallery-card').count()==48)))
        run('gallery category',lambda:(pg.locator('[data-cat="jewels"]').click(),check(pg.locator('.gallery-card').count()==10)))
        run('lightbox',lambda:(pg.locator('.gallery-card').first.click(),check(pg.locator('#lightbox').is_visible()),pg.locator('#light-next').click(),check(pg.locator('#light-count').inner_text()=='2 / 10'),pg.keyboard.press('Escape'),check(not pg.locator('#lightbox').is_visible())))
        run('gallery empty',lambda:(pg.locator('#search').fill('zzzz'),check('Ничего' in pg.locator('#gallery-grid').inner_text())))
        go('configurator.html?calibre=1');pg.wait_for_timeout(300)
        run('model query',lambda:check(pg.locator('#calibre').input_value()=='1'))
        run('price update',lambda:(pg.locator('#metal-options [data-value=gold]').click(),check(pg.locator('#total').inner_text().replace('\xa0',' ')=='4 500 CHF')))
        def model_ready():pg.wait_for_function('window.axionReady===true',timeout=30000);check('готова' in pg.locator('#model-status').inner_text())
        run('WebGL model ready',model_ready)
        def controls():
            pg.locator('#exploded').click();check(pg.locator('#spread').input_value()=='80');pg.locator('#rotate-right').click();pg.locator('#zoom-in').click();pg.locator('#studio').click();check(pg.locator('#studio-render').is_visible());pg.locator('#assembled').click();pg.locator('#reset-view').click();check(pg.locator('#spread').input_value()=='0')
        run('3D controls and modes',controls)
        def download_spec():
            with pg.expect_download() as d:pg.locator('#spec-link').click()
            data=json.loads(Path(d.value.path()).read_text());check(data['totalCHF']==4500 and data['calibre']=='AX–02')
        run('specification export',download_spec)
        def download_request():
            pg.locator('#request').click();pg.locator('#customer').fill('Тест');pg.locator('#email').fill('test@example.com')
            with pg.expect_download() as d:pg.locator('#request-form [type=submit]').click()
            check(json.loads(Path(d.value.path()).read_text())['email']=='test@example.com')
        run('request export',download_request)
        run('no page errors',lambda:check(not errors));b.close()
except Exception as e:
    if not results:results.append({'test':'browser setup','status':'blocked','error':str(e)})
    print('Browser suite stopped:',str(e)[:300],flush=True)
finally:
    server.shutdown();(ROOT/'tests/browser-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps(results,ensure_ascii=False),flush=True)
sys.exit(0 if results and all(x['status']=='pass' for x in results) else 1)
