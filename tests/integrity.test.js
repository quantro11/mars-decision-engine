// Run:  node tests/integrity.test.js
// Verifies bundle hygiene, asset references, metadata sync, syntax, DOM IDs, CSP, and zero global symbol collisions.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const WEB = path.join(ROOT, 'web');

const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');

// 1. Synchronous layers_data.js must NOT block HTTP page load (only loaded dynamically under file://)
assert.ok(!/<script[^>]+src=["']layers_data\.js["']/.test(html), 'index.html must not block-load 12 MB layers_data.js');
assert.ok(/<script[^>]+src=["']layers\/meta\.js["']/.test(html), 'index.html must load lightweight layers/meta.js');
assert.ok(!fs.existsSync(path.join(WEB, 'layers_meta.js')), 'duplicate web/layers_meta.js must not exist alongside web/layers/meta.js');

// 2. Unused legacy stylesheet premium.css must stay absent from active links and disk
assert.ok(!html.includes('premium.css'), 'index.html must not link premium.css');
assert.ok(!fs.existsSync(path.join(WEB, 'premium.css')), 'unused legacy web/premium.css must be removed');
const cssFiles = fs.readdirSync(WEB).filter(f => f.endsWith('.css'));
assert.deepStrictEqual(cssFiles, ['style.css'], 'only active stylesheet(s) should live in web/');

// 3. Every local script & stylesheet referenced in index.html must exist and compile cleanly
const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(m => m[1]);
const styles = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"'http][^"']+)["']/g)].map(m => m[1]);
for (const s of [...scripts, ...styles]) {
  assert.ok(fs.existsSync(path.join(WEB, s)), `Missing asset referenced by index.html: ${s}`);
}

for (const s of [...scripts, 'worker.js', 'sw.js']) {
  if (s === 'layers_data.js') continue;
  assert.ok(fs.existsSync(path.join(WEB, s)), `Missing worker/script asset: ${s}`);
  const code = fs.readFileSync(path.join(WEB, s), 'utf8');
  new vm.Script(code, { filename: s });
}
for (const apiFile of ['api/wms.js', 'api/earth_feed.js']) {
  assert.ok(fs.existsSync(path.join(ROOT, apiFile)), `Missing serverless proxy: ${apiFile}`);
  const apiSrc = fs.readFileSync(path.join(ROOT, apiFile), 'utf8');
  new vm.Script(apiSrc, { filename: apiFile });
  assert.ok(!apiSrc.includes('2025-05-01'), `Hardcoded 2025-05-01 date cap must not exist in ${apiFile}`);
}
// Serverless proxy input validation & parser hardening checks (offline, no network calls)
{
  const wms = require('../api/wms.js');
  const earthFeed = require('../api/earth_feed.js');
  const makeRes = () => {
    const out = { statusCode: 200, body: null, headers: {} };
    out.setHeader = (k, v) => { out.headers[k] = v; };
    out.status = (c) => { out.statusCode = c; return out; };
    out.json = (b) => { out.body = b; return out; };
    return out;
  };
  const rBadLayer = makeRes();
  wms({ query: { layer: 'evil_layer', bbox: '0,0,1,1' } }, rBadLayer);
  assert.strictEqual(rBadLayer.statusCode, 400, 'api/wms rejects unsupported layer');
  const rBadBox = makeRes();
  wms({ query: { layer: 'mola_hrsc_blend_topo_v2', bbox: '0,0,20,20' } }, rBadBox);
  assert.strictEqual(rBadBox.statusCode, 400, 'api/wms rejects oversized bbox (>5 deg)');
  assert.throws(() => wms.parseVicar(Buffer.from("LBLSIZE=64 FORMAT='REAL' NS=10 NL=10")), /Truncated|Invalid/, 'parseVicar rejects truncated payload');

  const rBadOsrm = makeRes();
  earthFeed({ query: { mode: 'osrm', sLat: '999', sLon: '36', gLat: '37', gLon: '37' } }, rBadOsrm);
  assert.strictEqual(rBadOsrm.statusCode, 400, 'api/earth_feed rejects out-of-range OSRM coordinates');
  const poly = earthFeed.decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.strictEqual(poly.length, 3, 'decodePolyline decodes standard Google polyline');
  assert.ok(Math.abs(poly[0].lat - 38.5) < 1e-3 && Math.abs(poly[0].lon - (-120.2)) < 1e-3, 'decodePolyline first coordinate matches');
  assert.deepStrictEqual(earthFeed.decodePolyline(''), [], 'decodePolyline handles empty input');
}
assert.ok(fs.readFileSync(path.join(WEB, 'app.js'), 'utf8').includes("serviceWorker.register('./sw.js')"), 'web/app.js registers offline service worker sw.js');
assert.ok(fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8').includes('./layers/elev.png'), 'web/sw.js caches planetary raster layers');
{
  // Every service-worker core asset must exist (one 404 makes cache.addAll fail and breaks offline mode),
  // and every <script> the page loads must be cached.
  const swSrc = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
  const core = [...swSrc.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  for (const rel of core) assert.ok(fs.existsSync(path.join(WEB, rel)), `sw.js CORE_ASSETS entry exists on disk: ${rel}`);
  const pageHtml = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  for (const m of pageHtml.matchAll(/<script src="([^"]+)"/g)) assert.ok(core.includes(m[1]), `sw.js caches page script ${m[1]}`);
}

// 4. layers/meta.js must stay synchronized with layers/meta.json
const metaJson = JSON.parse(fs.readFileSync(path.join(WEB, 'layers/meta.json'), 'utf8'));
const metaSandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(WEB, 'layers/meta.js'), 'utf8'), metaSandbox);
assert.deepStrictEqual(JSON.parse(JSON.stringify(metaSandbox.window.LAYER_META)), metaJson, 'layers/meta.js matches web/layers/meta.json');

// 5. No missing DOM IDs, zero duplicate top-level globals, & no calls to removed uncalibrated functions
const htmlIds = new Set([...html.matchAll(/id=["']([^"']+)["']/g)].map(m => m[1]));
const jsFiles = scripts.filter(s => s !== 'layers_data.js' && s !== 'layers/meta.js');
const topDecls = {};
for (const jf of jsFiles) {
  const code = fs.readFileSync(path.join(WEB, jf), 'utf8');
  for (const m of code.matchAll(/(?:\$|document\.getElementById)\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g)) {
    assert.ok(htmlIds.has(m[1]), `Missing DOM element #${m[1]} referenced in web/${jf}`);
  }
  for (const removed of ['calcISRU', 'calcMicroHazard', 'yieldLitersSol', 'boulderRiskPct']) {
    assert.ok(!code.includes(removed), `Removed uncalibrated symbol ${removed} still referenced in web/${jf}`);
  }
  for (const m of code.matchAll(/^(?:const|let|var|function)\s+([a-zA-Z_$][\w$]*)/gm)) {
    (topDecls[m[1]] ??= []).push(jf);
  }
}
const dups = Object.entries(topDecls).filter(([, files]) => files.length > 1);
assert.deepStrictEqual(dups, [], `Duplicate top-level declarations: ${JSON.stringify(dups)}`);

// 6. Accessibility, light/high-contrast theme, modular size, & design-system consistency
assert.ok(/<canvas[^>]+id=["']map["'][^>]+role=["']img["'][^>]+tabindex=["']0["'][^>]+aria-label=/.test(html), 'map canvas must be keyboard accessible');
assert.ok(html.includes('class="skip-link"') && html.includes('id="sr-status"') && html.includes('id="btn-theme"') && html.includes('id="btn-lang"') && html.includes('id="btn-dl-geojson"'), 'skip-link, sr-status live region, language/theme switchers, and GeoJSON export present');
assert.ok((html.match(/aria-modal=["']true["']/g) || []).length >= 2, 'modals must declare aria-modal="true"');
assert.ok(fs.readFileSync(path.join(WEB, 'app.js'), 'utf8').split(/\r?\n/).length <= 480, 'web/app.js coordinator stays compact (<= 480 lines)');
assert.ok(fs.existsSync(path.join(ROOT, 'CONTRIBUTING.md')) && fs.existsSync(path.join(ROOT, 'docs/yarisma_raporu_tr.md')), 'CONTRIBUTING.md and competition guide exist');
for (const f of ['index.html', 'ui/brief.js', 'ui/i18n.js', 'ui/landing_site.js', 'ui/panels.js', 'ui/overlays.js', 'ui/charts.js', 'ui/format.js', 'ui/map2d.js', 'ui/layers.js', 'app.js']) {
  const src = fs.readFileSync(path.join(WEB, f), 'utf8');
  assert.ok(!/style=/.test(src), `Inline HTML style= attribute found in web/${f} (strict style-src 'self' violation)`);
  for (const hex of ['#38bdf8', '#a3e635', '#f97316']) {
    assert.ok(!src.includes(hex), `Out-of-theme color ${hex} found in web/${f}`);
  }
}

// 6b. Production web metadata/favicon assets & editorial/scientific hygiene
for (const asset of ['robots.txt', 'sitemap.xml', 'favicon.svg', 'favicon.ico']) {
  assert.ok(fs.existsSync(path.join(WEB, asset)) && fs.statSync(path.join(WEB, asset)).size > 0, `web/${asset} exists and is non-empty`);
}
for (const rel of ['index.html', 'style.css', 'ui/i18n.js']) {
  const txt = fs.readFileSync(path.join(WEB, rel), 'utf8');
  assert.ok(!/J2000/.test(txt), `Unsupported J2000 starfield claim in web/${rel}`);
  assert.ok(!/(?:45\+|≥\s*45)\s*L\/sol/.test(txt), `Invented L/sol extraction claim in web/${rel}`);
  assert.ok(!/empty-reticle/.test(txt), `Orphan empty-reticle selector in web/${rel}`);
}
for (const rel of ['app.js', 'globe3d.js', 'style.css', 'scoring.js', 'ignorance.js', 'earth_roads.js', 'ui/landing_site.js', 'ui/map2d.js', 'ui/charts.js', 'ui/panels.js', 'ui/overlays.js', 'ui/brief.js', 'ui/i18n.js']) {
  const txt = fs.readFileSync(path.join(WEB, rel), 'utf8');
  assert.ok(!/[ \t]+$/m.test(txt), `Trailing whitespace found in web/${rel}`);
}
const pagesYml = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8');
assert.ok(pagesYml.includes('node tools/build.js') && pagesYml.includes('path: dist'), 'GitHub Pages workflow builds and deploys clean dist/ bundle');
assert.ok(/viewport-fit=cover/.test(html), 'index.html viewport supports notched/safe-area devices cleanly');
assert.ok(html.includes('id="welcome-guide"') && html.includes('id="guide-dismiss"'), 'index.html provides dismissible quick-start onboarding guide');
assert.ok(fs.readFileSync(path.join(WEB, 'ui/panels.js'), 'utf8').includes('plain-verdict'), 'panels.js includes plain-language verdict summary card');
const cssSrc = fs.readFileSync(path.join(WEB, 'style.css'), 'utf8');
for (const mq of ['max-width: 1360px', 'max-width: 960px', 'max-width: 680px', 'pointer: coarse', 'prefers-contrast: more', '--hud-bg', '--tip-bg']) {
  assert.ok(cssSrc.includes(mq), `style.css defines responsive/accessible rule (${mq})`);
}
const { SCORING } = require('../web/scoring.js');
for (const p of Object.values(SCORING.PRESETS)) {
  assert.ok(!('icon' in p), 'Unused PRESETS icon property removed');
}

// 7. Vercel deployment security (strict CSP with ZERO 'unsafe-inline' & worker-src 'self') & cache headers
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const hdrs = (vercel.headers || []).flatMap(h => h.headers || []);
const hdrKeys = new Set(hdrs.map(x => x.key));
const csp = (hdrs.find(x => x.key === 'Content-Security-Policy') || {}).value || '';
assert.ok(hdrKeys.has('Content-Security-Policy') && !csp.includes("'unsafe-inline'") && csp.includes("worker-src 'self'"), 'vercel.json enforces strict CSP without unsafe-inline and allows worker-src self');
assert.ok(hdrKeys.has('X-Content-Type-Options'), 'vercel.json sets X-Content-Type-Options');
assert.ok(hdrKeys.has('Cache-Control'), 'vercel.json sets asset Cache-Control');

// 8. dist/ build synchronization check (when dist/ exists, core web scripts must match web/)
const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(DIST)) {
  for (const rel of ['index.html', 'style.css', 'app.js', 'planet_profiles.js', 'scoring.js', 'ignorance.js', 'earth_roads.js', 'astar.js', 'storm.js', 'globe3d.js', 'sw.js', 'ui/landing_site.js', 'ui/panels.js', 'ui/brief.js']) {
    assert.ok(fs.existsSync(path.join(DIST, rel)), `dist/${rel} exists in production bundle`);
    assert.strictEqual(
      fs.readFileSync(path.join(DIST, rel), 'utf8'),
      fs.readFileSync(path.join(WEB, rel), 'utf8'),
      `dist/${rel} is synchronized with web/${rel}`
    );
  }
}

console.log(`All integrity / sync / CSP / accessibility / asset tests passed (${scripts.length} scripts checked).`);
