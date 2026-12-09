import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SITE = 'https://www.montana.com.eg';

const TARGETS = [
  { file: 'index.html', canonical: `${SITE}/` },
  { file: 'en/index.html', canonical: `${SITE}/en/` },
  { file: 'category.html', canonical: `${SITE}/category.html` },
  { file: 'en/category.html', canonical: `${SITE}/en/category.html` },
  { file: 'about.html', canonical: `${SITE}/about.html` },
  { file: 'en/about.html', canonical: `${SITE}/en/about.html` },
  { file: 'contact.html', canonical: `${SITE}/contact.html` },
  { file: 'en/contact.html', canonical: `${SITE}/en/contact.html` },
  { file: 'faq.html', canonical: `${SITE}/faq.html` },
  { file: 'en/faq.html', canonical: `${SITE}/en/faq.html` },
  { file: 'returns.html', canonical: `${SITE}/returns.html` },
  { file: 'en/returns.html', canonical: `${SITE}/en/returns.html` },
  { file: 'ingredients.html', canonical: `${SITE}/ingredients.html` },
  { file: 'en/ingredients.html', canonical: `${SITE}/en/ingredients.html` },
  { file: 'guide.html', canonical: `${SITE}/guide.html` },
  { file: 'en/guide.html', canonical: `${SITE}/en/guide.html` },
  // 5 core products (AR + EN)
  ...['whitening-cream', 'hand-body-lotion', 'whitening-cleanser', 'acne-facial-cleanser', 'post-laser-cream'].flatMap((slug) => [
    { file: `product/${slug}/index.html`, canonical: `${SITE}/product/${slug}` },
    { file: `en/product/${slug}/index.html`, canonical: `${SITE}/en/product/${slug}` },
  ]),
  // 6 bundles
  ...['post-laser-glow', 'body-brightening-duo', 'face-brightening-duo', 'clear-skin-duo', 'brightening-routine', 'face-and-body'].map((slug) => ({
    file: `bundle/${slug}/index.html`,
    canonical: `${SITE}/bundle/${slug}`,
  })),
];

const BANNED_CLAIMS = ['Clinically Proven Results', 'نتائج سريرية مثبتة', 'صيدلية مونتانيا للعناية المركزة', '+50,000', '+500'];

const IS_LIVE = process.argv.includes('--live');

let failures = 0;
function fail(msg) {
  console.error('FAIL:', msg);
  failures++;
}

async function readTarget(t) {
  if (IS_LIVE) {
    const urlPath = t.file === 'index.html' ? '/'
      : t.file === 'en/index.html' ? '/en/'
      : t.file.endsWith('/index.html') ? '/' + t.file.slice(0, -'/index.html'.length)
      : '/' + t.file;
    const res = await fetch(SITE + urlPath);
    if (res.status !== 200) throw new Error(`HTTP ${res.status} for ${SITE + urlPath}`);
    return res.text();
  }
  const full = path.join(ROOT, t.file);
  if (!fs.existsSync(full)) throw new Error('missing file');
  return fs.readFileSync(full, 'utf8');
}

for (const t of TARGETS) {
  let html;
  try {
    html = await readTarget(t);
  } catch (e) {
    fail(`${t.file}: ${e.message}`);
    continue;
  }

  // Canonical check
  const canonMatches = [...html.matchAll(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/gi)];
  if (canonMatches.length !== 1) {
    fail(`${t.file}: expected 1 canonical tag, found ${canonMatches.length}`);
  } else if (canonMatches[0][1] !== t.canonical) {
    fail(`${t.file}: canonical mismatch -> got "${canonMatches[0][1]}", expected "${t.canonical}"`);
  }

  // Strip <script> and <style> for static HTML checks
  const visibleHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  // H1 check
  const h1Match = visibleHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (!h1Match || !h1Match[1].replace(/<[^>]+>/g, '').trim()) {
    fail(`${t.file}: missing or empty static <h1>`);
  }

  // Template placeholder check outside <script>
  if (/\$\{[^}]+\}/.test(visibleHtml)) {
    fail(`${t.file}: raw template placeholder \${...} found in static HTML`);
  }

  // Banned claims check
  for (const claim of BANNED_CLAIMS) {
    if (html.includes(claim)) {
      fail(`${t.file}: banned unverified claim found: "${claim}"`);
    }
  }

  // JSON-LD check
  const ldMatches = [...html.matchAll(/<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (ldMatches.length < 1) {
    fail(`${t.file}: missing JSON-LD script`);
  } else {
    for (let i = 0; i < ldMatches.length; i++) {
      try {
        const parsed = JSON.parse(ldMatches[i][1]);
        const str = JSON.stringify(parsed);
        if (str.includes('//images/')) {
          fail(`${t.file}: JSON-LD[${i}] contains double-slash //images/`);
        }
        if (str.includes('aggregateRating')) {
          fail(`${t.file}: JSON-LD[${i}] contains unverified aggregateRating`);
        }
      } catch (e) {
        fail(`${t.file}: invalid JSON-LD[${i}] -> ${e.message}`);
      }
    }
  }
}

// Sitemap check
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
if (sitemap.includes('llms.txt')) fail('sitemap.xml still contains llms.txt');
if (!sitemap.includes('returns.html')) fail('sitemap.xml missing returns.html');
if (!sitemap.includes('/en/returns.html')) fail('sitemap.xml missing /en/returns.html');

// robots.txt & llms.txt check
const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
if (!robots.includes('OAI-SearchBot') || !robots.includes('GPTBot')) {
  fail('robots.txt missing OAI-SearchBot or GPTBot directives');
}
for (const f of ['llms.txt', 'llms-full.txt']) {
  if (!fs.existsSync(path.join(ROOT, f))) fail(`missing ${f}`);
}

// GA4 check
const gaCfg = fs.readFileSync(path.join(ROOT, 'js/analytics-config.js'), 'utf8');
if (!/MONTANA_GA_ID\s*=\s*window\.MONTANA_GA_ID\s*\|\|\s*'G-789RKX3R49'/.test(gaCfg)) {
  fail('js/analytics-config.js missing configured GA4 ID G-789RKX3R49');
}

if (failures > 0) {
  console.error(`\nRegression suite failed with ${failures} issue(s).`);
  process.exit(1);
}
console.log(`PASS: All ${TARGETS.length} HTML targets, JSON-LD blocks, sitemap.xml, robots.txt, llms.txt, and GA4 config verified.`);
