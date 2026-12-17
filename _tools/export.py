#!/usr/bin/env python3
"""Export Claude Design (.dc.html) pages to static HTML for the previews site.

Usage:  python3 _tools/export.py <client-folder> <design-folder>
e.g.    python3 _tools/export.py klant /pad/naar/ontwerp

<client-folder>/pages.json lists the pages:
  {"title": "Klant", "blobs": "https://<canvas>.frame.claudeusercontent.com",
   "pages": {"index.html": "Home", "projecten/index.html": "Projecten"}}
Images (/_blob/<id>) are downloaded once into <client-folder>/assets/.
"""
import json, os, re, sys, urllib.request

IMPORT = re.compile(r'<dc-import\s+name="([^"]+)"[^>]*>\s*</dc-import>')
BLOB = re.compile(r'/_blob/([0-9a-f]{32})')
EXT = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/svg+xml': '.svg', 'image/webp': '.webp', 'image/gif': '.gif'}


def between(s, a, b):
    i = s.find(a)
    if i < 0:
        return ''
    i += len(a)
    return s[i:s.find(b, i)]


def load(src, name, heads, scripts, seen):
    raw = open(os.path.join(src, name + '.dc.html'), encoding='utf-8').read()
    helmet = between(raw, '<helmet>', '</helmet>')
    body = between(raw, '</helmet>', '</x-dc>') if helmet else between(raw, '<x-dc>', '</x-dc>')
    # shortcut: every <sc-if> is dropped (only the hero's facet uses one and Home turns it off); add real prop evaluation when a page needs one on.
    body = re.sub(r'<sc-if\b.*?</sc-if>', '', body, flags=re.S)
    if name not in seen:
        seen.add(name)
        heads.append(helmet)
        js = raw[raw.find('data-dc-script'):]
        m = re.search(r'componentDidMount\(\)\s*\{(.*?)\n\}\nrenderVals', js, re.S)
        if m:
            scripts.append('/* %s */\n(function(){%s\n})();' % (name, m.group(1)))
    body = IMPORT.sub(lambda m: load(src, m.group(1), heads, scripts, seen), body)
    assert '{{' not in body, 'unresolved template value in ' + name
    return body.strip()


def fetch_blob(host, bid, assets):
    os.makedirs(assets, exist_ok=True)
    for f in os.listdir(assets):
        if f.startswith(bid):
            return f
    req = urllib.request.Request(host + '/_blob/' + bid, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req) as r:
        name = bid + EXT.get(r.headers.get_content_type(), '')
        open(os.path.join(assets, name), 'wb').write(r.read())
    return name


def head(heads, title):
    links, styles = [], []
    for h in heads:
        for l in re.findall(r'<link\b[^>]*>', h):
            if l not in links:
                links.append(l)
        for s in re.findall(r'<style>(.*?)</style>', h, re.S):
            if s.strip() not in styles:
                styles.append(s.strip())
    return ('<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<meta name="robots" content="noindex, nofollow">\n<title>%s</title>\n%s\n<style>\n%s\n</style>'
            % (title, '\n'.join(links), '\n'.join(styles)))


def main(client, src):
    cfg = json.load(open(os.path.join(client, 'pages.json'), encoding='utf-8'))
    assets = os.path.join(client, 'assets')
    for out, page in cfg['pages'].items():
        heads, scripts = [], []
        body = load(src, page, heads, scripts, set())
        html = '<!doctype html>\n<html lang="nl">\n<head>\n%s\n</head>\n<body>\n%s\n<script>\n%s\n</script>\n</body>\n</html>\n' % (
            head(heads, cfg['title']), body, '\n'.join(scripts))
        up = '../' * out.count('/')
        html = BLOB.sub(lambda m: up + 'assets/' + fetch_blob(cfg['blobs'], m.group(1), assets), html)
        path = os.path.join(client, out)
        os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
        open(path, 'w', encoding='utf-8').write(html)
        print('wrote', path)


if __name__ == '__main__':
    main(*sys.argv[1:3])
