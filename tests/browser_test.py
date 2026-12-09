"""Real Chromium regression suite; launch from project root with playwright installed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, threading, http.server, functools, os
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
results=[]
def check(label,value):
 results.append({'test':label,'pass':bool(value)}); print(('PASS ' if value else 'FAIL ')+label)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width,height in [(360,800),(768,1024),(1440,900)]:
  context=browser.new_context(viewport={'width':width,'height':height},color_scheme='light',reduced_motion='reduce',accept_downloads=True)
  page=context.new_page(); errors=[]; failures=[]
  page.on('pageerror',lambda error:errors.append(str(error)))
  page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
  page.on('response',lambda r:failures.append(f'{r.status}: {r.url}') if r.status>=400 else None)
  page.goto(url,wait_until='networkidle')
  check(f'{width}: no horizontal overflow',page.evaluate('document.documentElement.scrollWidth === innerWidth'))
  check(f'{width}: hero and all sections exist',page.locator('h1').count()==1 and page.locator('main section').count()>=8)
  page.screenshot(path=str(ROOT/'tests'/f'preview-{width}.png'),full_page=True,animations='disabled')
  if width<781:
   page.locator('.menu').click(); check(f'{width}: menu opens',page.locator('#navigation').is_visible()); page.keyboard.press('Escape'); check(f'{width}: Escape closes menu',not page.locator('#navigation').is_visible()); page.locator('.menu').click(); page.locator('nav a[href="#projects"]').click(); check(f'{width}: menu link closes',not page.locator('#navigation').is_visible())
  else: check(f'{width}: desktop navigation',page.locator('#navigation').is_visible())
  page.locator('[data-filter="interior"]').click(); check(f'{width}: filter',page.locator('.project:visible').count()==1)
  button=page.locator('[data-project="interior"]').first; button.click(); check(f'{width}: dialog opens',page.locator('dialog').is_visible() and page.locator('#dialog-title').inner_text()=='Тёплый свет')
  page.keyboard.press('Escape'); check(f'{width}: dialog Escape and focus return',not page.locator('dialog').is_visible() and button.evaluate('(el)=>el===document.activeElement'))
  page.locator('[data-filter="all"]').click(); check(f'{width}: restore all projects',page.locator('.project:visible').count()==3)
  page.locator('#package').select_option('7000'); page.locator('#area').fill('100'); check(f'{width}: calculation', '700000' in ''.join(filter(str.isdigit,page.locator('#estimate').inner_text())))
  page.locator('#estimate-button').click(); check(f'{width}: estimate transfers into brief','100 м²' in page.locator('#message').input_value())
  page.locator('summary').first.click(); check(f'{width}: FAQ expands',page.locator('details').first.get_attribute('open') is not None)
  page.locator('#brief button[type=submit]').click(); check(f'{width}: invalid submission blocked',page.locator('#form-status').inner_text()=='' and not page.locator('#brief').evaluate('(el)=>el.checkValidity()'))
  page.locator('#name').fill('Тест'); page.locator('#email').fill('invalid'); check(f'{width}: invalid email blocked',not page.locator('#email').evaluate('(el)=>el.checkValidity()'))
  page.locator('#email').fill('test@example.com'); page.locator('#message').fill('Тестовый проект дома 100 м².');
  with page.expect_download() as info: page.locator('#brief button[type=submit]').click()
  download=info.value; check(f'{width}: actual brief download',download.suggested_filename=='sloy-brief.txt' and 'Тестовый проект' in Path(download.path()).read_text())
  page.locator('.theme').click(); check(f'{width}: dark theme',page.locator('html').get_attribute('data-theme')=='dark')
  check(f'{width}: dark no overflow',page.evaluate('document.documentElement.scrollWidth === innerWidth'))
  page.reload(wait_until='networkidle'); check(f'{width}: theme persists',page.locator('html').get_attribute('data-theme')=='dark')
  page.screenshot(path=str(ROOT/'tests'/f'dark-{width}.png'),full_page=True,animations='disabled')
  check(f'{width}: all loaded images valid',page.locator('img:visible').evaluate_all('(imgs)=>imgs.every(i=>i.complete && i.naturalWidth>0)'))
  check(f'{width}: no console or page errors',not errors); check(f'{width}: no HTTP failures',not failures)
  context.close()
 browser.close()
server.shutdown()
(ROOT/'tests'/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
print(f'{sum(r["pass"] for r in results)}/{len(results)} passed')
raise SystemExit(0 if all(r['pass'] for r in results) else 1)
