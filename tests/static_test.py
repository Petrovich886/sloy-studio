"""Static integrity and selected WCAG color-pair tests (not a full accessibility audit)."""
from pathlib import Path
from bs4 import BeautifulSoup
import re,json,subprocess,xml.etree.ElementTree as ET
import tinycss2
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'index.html').read_text(); soup=BeautifulSoup(html,'html.parser'); css=(ROOT/'style.css').read_text(); checks=[]
def check(name,passed,detail=''):
 checks.append({'test':name,'pass':bool(passed),'detail':detail}); print(('PASS' if passed else 'FAIL'),name,detail)
ids=[el['id'] for el in soup.select('[id]')];check('Unique IDs',len(ids)==len(set(ids)))
check('All anchor targets exist',all(a['href'][1:] in ids for a in soup.select('a[href^="#"]')))
check('Labels have targets',all(el.get('for') in ids for el in soup.select('label')))
check('All aria-controls targets exist',all(el['aria-controls'] in ids for el in soup.select('[aria-controls]')))
check('All local resources exist',all((ROOT/el[attr]).is_file() for el,attr in [(e,'src') for e in soup.select('[src]')]+[(e,'href') for e in soup.select('link[href]')]))
check('Image alt and dimensions',all(all(x in i.attrs for x in ['alt','width','height']) for i in soup.select('img')))
check('HTML semantics and language',soup.html.get('lang')=='ru' and len(soup.select('main'))==1 and len(soup.select('h1'))==1 and len(soup.select('main section'))>=5)
check('SEO metadata and JSON-LD',bool(soup.title and soup.select_one('meta[name=description]') and soup.select_one('meta[property="og:image"]') and json.loads(soup.select_one('script[type="application/ld+json"]').string)['@type']=='WebSite'))
check('JavaScript syntax',subprocess.run(['node','--check',str(ROOT/'script.js')],capture_output=True).returncode==0)
check('SVG XML integrity',all(ET.parse(f).getroot().tag.endswith('svg') for f in (ROOT/'assets').glob('*.svg')))
def css_errors(rules):
 errors=[]
 for r in rules:
  if r.type=='error': errors.append(r.message)
  elif r.type=='qualified-rule': errors.extend(d.message for d in tinycss2.parse_declaration_list(r.content,skip_comments=True,skip_whitespace=True) if d.type=='error')
  elif r.type=='at-rule' and r.content and r.lower_at_keyword in ['media','keyframes']: errors.extend(css_errors(tinycss2.parse_rule_list(r.content,skip_comments=True,skip_whitespace=True)))
 return errors
errors=css_errors(tinycss2.parse_stylesheet(css,skip_comments=True,skip_whitespace=True));check('CSS syntax',not errors,str(errors))
def luminance(c):
 c=c.lstrip('#'); vals=[int(c[i:i+2],16)/255 for i in (0,2,4)];return sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),vals))
for name,fg,bg,target in [('light text','#20241f','#f4f1ea',4.5),('light secondary','#555c50','#f4f1ea',4.5),('light secondary on surface','#555c50','#e9e4da',4.5),('light accent','#983e28','#f4f1ea',4.5),('light CTA','#ffffff','#983e28',4.5),('dark text','#f4f1ea','#20241f',4.5),('dark secondary','#c0c5b8','#20241f',4.5),('dark secondary on surface','#c0c5b8','#30372e',4.5),('dark accent','#f2a38c','#20241f',4.5),('dark CTA','#20241f','#f2a38c',4.5),('forest text','#f4f1ea','#485244',4.5),('forest secondary','#e1e4d9','#485244',4.5),('forest accent','#e9c4a9','#485244',4.5),('forest CTA','#20241f','#ead9c2',4.5),('light controls','#777b70','#f4f1ea',3),('dark controls','#a1a99a','#20241f',3),('forest input border','#abb2a4','#485244',3)]:
 a,b=sorted((luminance(fg),luminance(bg))); ratio=(b+.05)/(a+.05);check('Contrast: '+name,ratio>=target,f'{ratio:.2f}:1 (target {target})')
check('No external runtime scripts/styles',all(not e.get('src','').startswith(('http:','https:')) for e in soup.select('script[src]')) and all(not e.get('href','').startswith(('http:','https:')) for e in soup.select('link[rel=stylesheet]')))
check('Reduced motion CSS', bool(re.search(r'prefers-reduced-motion\s*:\s*reduce',css)))
check('Source register count',len(re.findall(r'^\d+\. \[', (ROOT/'research/SOURCES.md').read_text(),re.M))>=100)
(ROOT/'tests/static-results.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2))
print(f'{sum(x["pass"] for x in checks)}/{len(checks)} passed');raise SystemExit(0 if all(x['pass'] for x in checks) else 1)
