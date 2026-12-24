#!/usr/bin/env python3
"""Build the deployable game into ./dist.

    python3 tools/build.py

Steps
1. Validate every JSON file under content/ (required fields, originality, ids unique).
2. Concatenate src/systems/** in manifest order inside one IIFE, with the content bundled in front
   as window.MM_CONTENT -> dist/a/game.<hash>.js.
3. Copy three.js and the self-hosted fonts, and write styles -> dist/a/*.<hash>.*. The hero model and its
   loader (assets/hero/, vendor/three-r128-GLTFLoader.js) are emitted the same way but fetched after start,
   so they sit outside the first-load budget; game.js finds them in window.MM_ASSETS.
4. Write dist/index.html (it is the only file that names the hashed ones) and dist/healthz.
5. Write dist/vercel.json: security headers for every path (deploy/headers.json) and cache rules
   (deploy/cache.json): everything under /a/ is immutable, everything else revalidates.
6. Write .gz copies of text files and models. nginx serves the text ones through gzip_static; the game fetches the
   model ones itself (<name>.glb.gz) and unpacks them in the browser, because static hosts do not compress .glb.
   Then check the first-load size budget.
7. Syntax-check game.js with node if it is installed.

game.js and the GLTFLoader are minified with esbuild when it is installed (npm ci, pinned in package-lock.json).
Without it the build still works and ships them unminified, with a warning. Models are shrunk before they are
committed, not here: see tools/optimize_models.mjs.

Files under dist/a/ are named by a hash of their bytes, so a file only changes name when it changes,
and browsers can keep it for a year without asking again.

dist/ is build output and is never committed. A dist/.vercel link, if present, is kept.
"""
import gzip, hashlib, json, pathlib, shutil, subprocess, sys
from urllib.parse import quote

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, CONTENT, DIST = ROOT / 'src', ROOT / 'content', ROOT / 'dist'
ASSETS = DIST / 'a'
FONTS = ROOT / 'vendor' / 'fonts'
# Gzip bytes a phone fetches before the first frame (HTML, CSS, scripts, preloaded font).
# Raised for the QOL batch; real art assets are coming, so this is a sanity ceiling, not a design limit
BUDGET_KB = 420

REQUIRED = {
    'character': ['id', 'name', 'kind', 'world', 'originality'],
    'world': ['id', 'name', 'status', 'originality'],
}
KINDS = {'hero', 'boss', 'creep', 'spirit', 'mount'}


def fail(msg):
    raise SystemExit(f'content error: {msg}')


def load_content():
    characters, worlds, ids = [], [], set()
    for path in sorted((CONTENT / 'characters').rglob('*.json')):
        d = json.loads(path.read_text(encoding='utf-8'))
        for k in REQUIRED['character']:
            if k not in d: fail(f'{path.relative_to(ROOT)} is missing "{k}"')
        if d['kind'] not in KINDS: fail(f'{path.relative_to(ROOT)} has unknown kind "{d["kind"]}"')
        if d['originality'] != 'original': fail(f'{path.relative_to(ROOT)}: all characters must be original')
        if d['id'] in ids: fail(f'duplicate character id "{d["id"]}"')
        ids.add(d['id']); characters.append(d)
    for path in sorted((CONTENT / 'worlds').rglob('world.json')):
        d = json.loads(path.read_text(encoding='utf-8'))
        for k in REQUIRED['world']:
            if k not in d: fail(f'{path.relative_to(ROOT)} is missing "{k}"')
        if d['originality'] != 'original': fail(f'{path.relative_to(ROOT)}: all worlds must be original')
        worlds.append(d)
    env_path = CONTENT / 'environments.json'
    environments = json.loads(env_path.read_text(encoding='utf-8')) if env_path.exists() else []
    for e in environments:
        if 'name' not in e: fail('every environment needs a "name"')
    return {'characters': characters, 'worlds': worlds, 'environments': environments}


def emit(name, data):
    """Write data to dist/a/ as <stem>.<hash>.<ext> and return its URL relative to index.html."""
    if isinstance(data, str): data = data.encode()
    stem, ext = name.rsplit('.', 1)
    out = f'{stem}.{hashlib.sha256(data).hexdigest()[:10]}.{ext}'
    (ASSETS / out).write_bytes(data)
    return f'a/{out}'


def font_faces():
    """@font-face rules for vendor/fonts/<family>-latin-<weight>.woff2, plus the URL of each file."""
    rules, urls = [], {}
    for f in sorted(FONTS.glob('*.woff2')):
        weight = f.stem.rsplit('-', 1)[1]
        url = emit(f.name, f.read_bytes())
        urls[weight] = url
        rules.append(f'@font-face{{font-family:"IBM Plex Mono";font-style:normal;font-weight:{weight};font-display:swap;'
                     f'src:url("{url[2:]}") format("woff2")}}')
    return '\n'.join(rules) + '\n', urls


def clean_dist():
    DIST.mkdir(exist_ok=True)
    for child in DIST.iterdir():
        if child.name == '.vercel': continue
        shutil.rmtree(child) if child.is_dir() else child.unlink()
    ASSETS.mkdir()


def strip_line_comments(code, rel):
    """Drop lines that hold only a // comment: the source keeps its notes, players do not download them.
    A line is kept if it sits inside a multi-line template literal (an odd number of backticks before it)."""
    out, ticks = [], 0
    for line in code.split('\n'):
        if line.lstrip().startswith('//') and ticks % 2 == 0:
            continue
        code_part = line.split('//')[0] if "'" not in line and '"' not in line and '`' not in line else line
        ticks += code_part.count('`') - code_part.count('\\`')
        out.append(line)
    return '\n'.join(out)


ESBUILD = ROOT / 'node_modules' / '.bin' / 'esbuild'


def minify(js, name):
    """Minify one script with the pinned esbuild (no bundling: it stays one IIFE), or return it as it is."""
    if not ESBUILD.exists():
        print(f'warning: esbuild is not installed (npm ci), so {name} ships unminified', file=sys.stderr)
        return js
    r = subprocess.run([str(ESBUILD), '--minify', '--target=es2019', '--loader=js', '--log-level=warning'],
                       input=js, capture_output=True, encoding='utf-8')
    if r.returncode != 0:
        sys.stderr.write(r.stderr); raise SystemExit(f'esbuild could not minify {name}')
    return r.stdout


def build():
    content = load_content()
    clean_dist()

    manifest = json.loads((SRC / 'systems' / 'manifest.json').read_text(encoding='utf-8'))
    parts = []
    for rel in manifest:
        code = strip_line_comments((SRC / 'systems' / rel).read_text(encoding='utf-8'), rel)
        parts.append(f'  // ===== src/systems/{rel} =====\n{code}')
    # Lazy assets: fetched after the game starts, so they sit outside the first-load budget
    lazy = {'gltfLoader': emit('gltf-loader.js', minify((ROOT / 'vendor' / 'three-r128-GLTFLoader.js').read_text(encoding='utf-8'), 'gltf-loader.js')),
            'hero': emit('moonlit-her.glb', (ROOT / 'assets' / 'hero' / 'moonlit-her.glb').read_bytes()),
            'warden': emit('warden.glb', (ROOT / 'assets' / 'bosses' / 'warden.glb').read_bytes()),
            'nyxara': emit('nyxara.glb', (ROOT / 'assets' / 'bosses' / 'nyxara.glb').read_bytes()),
            'vesthra': emit('vesthra.glb', (ROOT / 'assets' / 'bosses' / 'vesthra.glb').read_bytes()),
            'moonstag': emit('moonstag.glb', (ROOT / 'assets' / 'mounts' / 'moonstag.glb').read_bytes()),
            'gryphon': emit('gryphon.glb', (ROOT / 'assets' / 'mounts' / 'gryphon.glb').read_bytes()),
            'godling': emit('godling.glb', (ROOT / 'assets' / 'creeps' / 'godling.glb').read_bytes()),
            'oni': emit('oni.glb', (ROOT / 'assets' / 'mythics' / 'oni.glb').read_bytes()),
            'minotaur': emit('minotaur.glb', (ROOT / 'assets' / 'mythics' / 'minotaur.glb').read_bytes()),
            'hydraFire': emit('hydra-fire.glb', (ROOT / 'assets' / 'mythics' / 'hydra-fire.glb').read_bytes()),
            'hydraCreep': emit('hydra-creep.glb', (ROOT / 'assets' / 'mythics' / 'hydra-creep.glb').read_bytes()),
            'hydraFrost': emit('hydra-frost.glb', (ROOT / 'assets' / 'mythics' / 'hydra-frost.glb').read_bytes()),
            'cinderwing': emit('cinderwing.glb', (ROOT / 'assets' / 'bosses' / 'cinderwing.glb').read_bytes()),
            'rex': emit('tyrant-rex.glb', (ROOT / 'assets' / 'bosses' / 'tyrant-rex.glb').read_bytes()),
            'drake': emit('drake.glb', (ROOT / 'assets' / 'mounts' / 'drake.glb').read_bytes()),
            'crawler': emit('crawler.glb', (ROOT / 'assets' / 'creeps' / 'crawler.glb').read_bytes()),
            'wispCage': emit('ash-wisp-cage.glb', (ROOT / 'assets' / 'creeps' / 'ash-wisp-cage.glb').read_bytes()),
            'gravebelly': emit('gravebelly.glb', (ROOT / 'assets' / 'creeps' / 'gravebelly.glb').read_bytes()),
            'shambler': emit('shambler.glb', (ROOT / 'assets' / 'creeps' / 'shambler.glb').read_bytes()),
            'rotSovereign': emit('rot-sovereign.glb', (ROOT / 'assets' / 'bosses' / 'rot-sovereign.glb').read_bytes())}
    game_js = ('window.MM_CONTENT = ' + json.dumps(content, separators=(',', ':')) + ';\n'
               'window.MM_ASSETS = ' + json.dumps(lazy) + ';\n'
               '(function () {\n' + '\n'.join(parts) + '})();\n')
    game = emit('game.js', minify(game_js, 'game.js'))
    three = emit('three.js', (ROOT / 'vendor' / 'three.min.js').read_bytes())
    faces, fonts = font_faces()
    styles = emit('styles.css', '[hidden]{display:none!important}\n' + faces + (SRC / 'styles' / 'game.css').read_text(encoding='utf-8'))
    (DIST / 'healthz').write_text('ok\n', encoding='utf-8')

    markup = (SRC / 'index.html').read_text(encoding='utf-8')
    icon = quote(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
        '<rect width="32" height="32" rx="6" fill="#0a1418"/>'
        '<path d="M20 5a11 11 0 1 0 7 16A11 11 0 0 1 20 5Z" fill="#ffe6a8"/>'
        '</svg>', safe='')
    (DIST / 'index.html').write_text(
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="mobile-web-app-capable" content="yes">\n'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'
        '<meta name="referrer" content="no-referrer">\n<title>Moonlit Moat</title>\n'
        f'<link rel="icon" href="data:image/svg+xml,{icon}">\n'
        f'<link rel="preload" href="{fonts["400"]}" as="font" type="font/woff2" crossorigin>\n'
        f'<link rel="stylesheet" href="{styles}">\n</head>\n<body>\n' + markup +
        f'<script src="{three}"></script>\n<script src="{game}"></script>\n'
        '</body>\n</html>\n', encoding='utf-8')

    headers = json.loads((ROOT / 'deploy' / 'headers.json').read_text(encoding='utf-8'))
    cache = json.loads((ROOT / 'deploy' / 'cache.json').read_text(encoding='utf-8'))
    prefix = cache['assets']['path'].strip('/')
    vercel = {"cleanUrls": True, "headers": [
        {"source": "/(.*)", "headers": [{"key": k, "value": v} for k, v in headers.items()]},
        {"source": f"/{prefix}/(.*)", "headers": [{"key": "Cache-Control", "value": cache['assets']['cache-control']}]},
        {"source": f"/((?!{prefix}/).*)", "headers": [{"key": "Cache-Control", "value": cache['default']['cache-control']}]},
    ]}
    (DIST / 'vercel.json').write_text(json.dumps(vercel, indent=2) + '\n', encoding='utf-8')

    for f in [DIST / 'index.html', *ASSETS.glob('*.js'), *ASSETS.glob('*.css'), *ASSETS.glob('*.glb')]:
        f.with_name(f.name + '.gz').write_bytes(gzip.compress(f.read_bytes(), 9, mtime=0))

    first_load = [DIST / 'index.html', DIST / styles, DIST / three, DIST / game, DIST / fonts['400']]
    size = sum(len(gzip.compress(f.read_bytes(), 9)) for f in first_load) / 1024
    if size > BUDGET_KB:
        raise SystemExit(f'first load is {size:.1f} KB gzip, over the {BUDGET_KB} KB budget (tools/build.py BUDGET_KB)')

    if shutil.which('node'):
        r = subprocess.run(['node', '--check', str(DIST / game)], capture_output=True, encoding='utf-8')
        if r.returncode != 0:
            sys.stderr.write(r.stderr); raise SystemExit('game.js failed the syntax check')
    print(f'built dist/ from {len(manifest)} systems, {len(content["characters"])} characters, '
          f'{len(content["worlds"])} worlds, {len(content["environments"])} environments; '
          f'first load {size:.1f} KB gzip of {BUDGET_KB} KB budget')


if __name__ == '__main__':
    build()
