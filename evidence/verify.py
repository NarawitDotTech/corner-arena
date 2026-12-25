"""Run from an extracted project with python3 evidence/verify.py. No network."""
from pathlib import Path
import hashlib, json, re
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
for entry in (root/'evidence/manifest.txt').read_text().splitlines():
    digest, name = entry.split('  ',1)
    assert hashlib.sha256((root/name).read_bytes()).hexdigest()==digest, name
for file in (root/'public').rglob('*'):
    if file.is_file():
        assert file.read_bytes()==(dist/file.relative_to(root/'public')).read_bytes(),file
for name in re.findall(r'(?:src|href)="([^"]+)"',(dist/'index.html').read_text()):
    assert (dist/name.lstrip('/')).is_file(),name
for css in dist.glob('assets/*.css'):
    for name in re.findall(r'url\(([^)]+)\)',css.read_text()):
        name=name.strip('"\'')
        if not name.startswith('data:'):
            assert (dist/name.lstrip('/')).is_file(),name
assert json.loads((root/'package.json').read_text())['version']==json.loads((root/'package-lock.json').read_text())['version']
print('PASS manifest, bundled models, workers, inference files, entry points, fonts and lockfile version')
