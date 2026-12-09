"""Install the upstream landing-page-design skill and verify its Git blob."""
from pathlib import Path
from urllib.request import urlopen
import hashlib
ROOT = Path(__file__).resolve().parents[1]
URL = 'https://raw.githubusercontent.com/elayadesign/ai-design-skills/main/skills/landing-page-design/SKILL.md'
EXPECTED = '519a6f2cd6c942c2fb36a906b8ef7d11f78ba6d1'
def git_blob(b): return hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
if __name__ == '__main__':
    dest = ROOT/'.claude/skills/landing-page-design/SKILL.md'
    if dest.exists() and git_blob(dest.read_bytes()) == EXPECTED:
        print('Already installed, verified:', dest); raise SystemExit(0)
    with urlopen(URL,timeout=30) as res: data=res.read()
    if git_blob(data)!=EXPECTED: raise SystemExit('Upstream changed; inspect and update expected revision before installing.')
    dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(data)
    print('Installed and verified:', dest)
