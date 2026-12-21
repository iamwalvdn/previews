#!/usr/bin/env node
// Export Claude Design (.dc.html) pages to static HTML for the previews site.
//
// Usage:  node _tools/export.mjs <client-folder> <design-folder>
// e.g.    node _tools/export.mjs air-technologie /pad/naar/project
//
// <client-folder>/pages.json lists the pages:
//   {"title": "Klant", "blobs": "https://<canvas>.frame.claudeusercontent.com",
//    "pages": {"index.html": "Home", "projecten/index.html": "Projecten"}}
// The template (<sc-if>, <sc-for>, <dc-import>, {{ }}) is rendered in a headless browser with each
// component's renderVals(). Stylesheets are inlined; images (/_blob/<id>) are downloaded once into
// <client-folder>/assets/. Components with componentDidMount() keep that behaviour via a small script.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [client, src] = process.argv.slice(2);
if (!client || !src) { console.error('usage: node _tools/export.mjs <client-folder> <design-folder>'); process.exit(1); }
const cfg = JSON.parse(fs.readFileSync(path.join(client, 'pages.json'), 'utf8'));
const sources = Object.fromEntries(fs.readdirSync(src).filter(f => f.endsWith('.dc.html'))
  .map(f => [f.slice(0, -8), fs.readFileSync(path.join(src, f), 'utf8')]));

// Runs inside the browser: renders one component tree to HTML.
function renderPage({ sources, entry }) {
  class DCLogic { constructor(props) { this.props = props || {}; } }
  const comps = {}, helmets = [], heads = [], mounts = [], icons = [];
  const HOLE = /\{\{\s*([\w.$]+)\s*\}\}/g;
  const ONE = /^\s*\{\{\s*([\w.$]+)\s*\}\}\s*$/;
  const get = (scope, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
  const raw = (scope, v) => { const m = ONE.exec(v); return m ? get(scope, m[1]) : v.replace(HOLE, (_, p) => get(scope, p) ?? ''); };
  const text = (scope, v) => v.replace(HOLE, (_, p) => { const x = get(scope, p); return x == null ? '' : String(x); });
  const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

  function load(name) {
    if (comps[name]) return comps[name];
    if (!(name in sources)) throw new Error('missing component ' + name);
    const doc = new DOMParser().parseFromString(sources[name], 'text/html');
    const script = doc.querySelector('script[data-dc-script]');
    const code = script ? script.textContent : 'class Component extends DCLogic { renderVals() { return {}; } }';
    const Cls = new Function('DCLogic', code + '\nreturn Component;')(DCLogic);
    const xdc = doc.querySelector('x-dc');
    const helmet = xdc.querySelector(':scope > helmet');
    if (helmet) { helmets.push(helmet.innerHTML); helmet.remove(); }
    doc.head.querySelectorAll('link[rel=stylesheet]').forEach(l => heads.push(l.getAttribute('href')));
    doc.head.querySelectorAll('link[rel=icon]').forEach(l => icons.push(l.outerHTML));
    if (Cls.prototype.componentDidMount) mounts.push(code);
    return (comps[name] = { Cls, xdc });
  }

  function walk(node, scope, out) {
    if (node.nodeType === 3) { out.push(document.createTextNode(text(scope, node.data))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName;
    const kids = (sc) => { const o = []; node.childNodes.forEach(c => walk(c, sc, o)); return o; };
    if (tag === 'sc-if') { if (raw(scope, node.getAttribute('value') || '')) out.push(...kids(scope)); return; }
    if (tag === 'sc-for') {
      const list = raw(scope, node.getAttribute('list') || '') || [];
      const as = node.getAttribute('as') || 'item';
      list.forEach((item, i) => out.push(...kids({ ...scope, [as]: item, $index: i })));
      return;
    }
    if (tag === 'dc-import') {
      const props = {};
      for (const a of node.attributes) if (a.name !== 'name' && !a.name.startsWith('hint-')) props[camel(a.name)] = raw(scope, a.value);
      out.push(...component(node.getAttribute('name'), props));
      return;
    }
    const el = document.createElement(tag);
    for (const a of node.attributes) el.setAttribute(a.name, text(scope, a.value));
    // <svg> children keep their namespace when copied as markup
    if (node.namespaceURI === 'http://www.w3.org/2000/svg' || tag === 'svg') { el.innerHTML = text(scope, node.innerHTML); out.push(el); return; }
    kids(scope).forEach(k => el.appendChild(k));
    out.push(el);
  }

  function component(name, props) {
    const { Cls, xdc } = load(name);
    const vals = new Cls(props).renderVals() || {};
    const o = []; xdc.childNodes.forEach(c => walk(c, { ...vals }, o));
    return o;
  }

  const box = document.createElement('div');
  component(entry, {}).forEach(n => box.appendChild(n));
  const body = box.innerHTML;
  if (/\{\{/.test(body)) throw new Error('unresolved {{ }} in ' + entry);
  return { body, helmets: [...new Set(helmets.map(h => h.trim()))], heads: [...new Set(heads)], mounts, icon: icons[0] };
}

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/svg+xml': '.svg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif' };
async function blob(id, assets) {
  fs.mkdirSync(assets, { recursive: true });
  const have = fs.readdirSync(assets).find(f => f.startsWith(id));
  if (have) return have;
  const r = await fetch(`${cfg.blobs}/_blob/${id}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`blob ${id}: HTTP ${r.status}`);
  const name = id + (EXT[(r.headers.get('content-type') || '').split(';')[0]] || '');
  fs.writeFileSync(path.join(assets, name), Buffer.from(await r.arrayBuffer()));
  return name;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [out, entry] of Object.entries(cfg.pages)) {
    const r = await page.evaluate(renderPage, { sources, entry });
    const css = r.heads.map(h => `<style>\n${fs.readFileSync(path.join(src, h), 'utf8').trim()}\n</style>`).join('\n');
    // favicon: the entry's <link rel=icon>, its file copied next to the page
    let icon = '';
    if (r.icon) {
      const href = r.icon.match(/href="([^"]+)"/)[1];
      fs.copyFileSync(path.join(src, href), path.join(client, path.dirname(out), path.basename(href)));
      icon = r.icon.replace(href, path.basename(href)) + '\n';
    }
    const mounts = r.mounts.map(c => `{\n${c}\nnew Component({}).componentDidMount();\n}`).join('\n');
    let html = `<!doctype html>\n<html lang="nl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex, nofollow">\n<title>${cfg.title}</title>\n${icon}${css}\n${r.helmets.join('\n')}\n</head>\n<body>\n${r.body}\n<script>\nclass DCLogic { constructor(p) { this.props = p || {}; } }\n${mounts}\n</script>\n</body>\n</html>\n`;
    const up = '../'.repeat(out.split('/').length - 1);
    const ids = [...new Set([...html.matchAll(/\/_blob\/([0-9a-f]{32})/g)].map(m => m[1]))];
    for (const id of ids) html = html.replaceAll(`/_blob/${id}`, up + 'assets/' + await blob(id, path.join(client, 'assets')));
    const file = path.join(client, out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
    console.log('wrote', file, `(${ids.length} images)`);
  }
} finally {
  await browser.close();
}
