from pathlib import Path
import json,hashlib,gzip,subprocess,re
from urllib.parse import urlsplit
from bs4 import BeautifulSoup
from PIL import Image
root=Path(__file__).resolve().parents[1]; results=[]
def check(label, fn):
 try: fn(); results.append({'test':label,'pass':True}); print('PASS',label)
 except Exception as e: results.append({'test':label,'pass':False,'error':str(e)}); print('FAIL',label,e)
def require(x): assert x
for p in sorted(root.glob('*.html')):
 def html(p=p):
  s=BeautifulSoup(p.read_text(),'html.parser');ids=[i['id'] for i in s.select('[id]')];assert len(ids)==len(set(ids));assert s.title and s.select_one('h1') and s.select_one('main') and s.select_one('meta[name=viewport]');assert all(x.has_attr('alt') for x in s.select('img'))
  for e in s.select('[src],[href]'):
   v=e.get('src') or e.get('href');u=urlsplit(v)
   if u.scheme or not u.path:continue
   assert (root/u.path).is_file(),v
 check('HTML and local resources '+p.name,html)
for p in sorted(root.glob('*.js')):check('JS syntax '+p.name,lambda p=p:subprocess.run(['node','--check',str(p)],check=True,capture_output=True))
m=json.loads((root/'assets/gallery.json').read_text())
def imgs():
 assert len(m)==100 and len({x['sha256'] for x in m})==100 and len({x['category'] for x in m})==10
 for x in m:
  p=root/x['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==x['sha256'];im=Image.open(p);assert im.size==(960,640);im.verify()
check('100 WebP, hashes, dimensions, 10 categories',imgs)
def model():
 p=root/'assets/model.json';b=p.read_bytes();assert gzip.open(root/'assets/model.json.gz','rb').read()==b;d=json.loads(b);assert len(d['models'])==3
 for k,v in d['meshes'].items():assert len(v['v'])==len(v['n']) and len(v['v'])%3==0 and len(v['i'])%3==0 and max(v['i'])<len(v['v'])//3<=65535
 for a in d['models']:
  assert all(x['mesh'] in d['meshes'] for x in a)
check('3 model assemblies, mesh index bounds and gzip integrity',model)
check('Verified original skill',lambda:subprocess.run(['python',str(root/'tools/install_skill.py')],check=True,capture_output=True))
check('Pricing combinations',lambda:subprocess.run(['node',str(root/'tests/pricing.test.js')],check=True,capture_output=True))
(root/'tests/static-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(sum(x['pass'] for x in results),'/',len(results));raise SystemExit(0 if all(x['pass'] for x in results) else 1)
