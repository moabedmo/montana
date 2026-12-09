/**
 * Pre-render static SEO/GEO HTML for:
 *   - /product/<slug>/index.html (AR)
 *   - /en/product/<slug>/index.html (EN)
 *   - /bundle/<slug>/index.html (AR)
 *   - /ingredients.html (static catalog fallback inside #ingRoot)
 *
 * Uses live Supabase catalog (anon read-only) + js/bundles.js + js/i18n/en.js.
 * Preserves all client-side hydration, Meta Pixel, CAPI, cart, and COD checkout.
 *
 * Run: node scripts/prerender-pages.mjs
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SITE = 'https://www.montana.com.eg';

function loadEsmData(relPath, exportNames) {
  let code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  code = code.replace(/^\s*export\s+(const|let|var|function)\s+/gm, '$1 ');
  const sandbox = {};
  vm.runInNewContext(`${code}\n;Object.assign(this, { ${exportNames.join(', ')} });`, sandbox);
  return sandbox;
}

const { BUNDLES, resolveBundle } = loadEsmData('js/bundles.js', ['BUNDLES', 'resolveBundle']);
const { PRODUCT_COPY } = loadEsmData('js/i18n/en.js', ['PRODUCT_COPY']);
const { PRODUCT_INDICATIONS, PRODUCT_DETAILS, PRODUCT_NAMES } = loadEsmData('js/indications-data.js', [
  'PRODUCT_INDICATIONS',
  'PRODUCT_DETAILS',
  'PRODUCT_NAMES',
]);

const SUPABASE_URL = 'https://ikryeyqrithikabwidov.supabase.co';
const SUPABASE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcnlleXFyaXRoaWthYndpZG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MzY1ODcsImV4cCI6MjA5NzMxMjU4N30.kNfHPxV4fq67cOF8uFsTrLOxPYcLcmmDO3ScIHzI9Uo';

async function sbGet(endpoint) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Supabase fetch failed (${res.status}) for ${endpoint}`);
  }
  return res.json();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return `${SITE}/images/logo.png`;
  if (/^https?:\/\//i.test(raw)) return raw;
  const clean = raw.replace(/^\.\.\//, '').replace(/^\/+/, '');
  return `${SITE}/${clean}`;
}

function verifyLocalImage(url) {
  const raw = String(url || '').trim();
  if (!raw || /^https?:\/\//i.test(raw)) return;
  const rel = raw.replace(/^\.\.\//, '').replace(/^\/+/, '');
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing local product image: ${full} (from "${raw}")`);
  }
}

function upsertHeadMeta(html, { title, description, canonical, ogType = 'website', ogUrl, ogLocale, ogImage, hreflangAr, hreflangEn, jsonLd }) {
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);

  const tags = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    hreflangAr ? `<link rel="alternate" hreflang="ar" href="${escapeHtml(hreflangAr)}">` : '',
    hreflangEn ? `<link rel="alternate" hreflang="en" href="${escapeHtml(hreflangEn)}">` : '',
    hreflangAr ? `<link rel="alternate" hreflang="x-default" href="${escapeHtml(hreflangAr)}">` : '',
    `<meta property="og:type" content="${escapeHtml(ogType)}">`,
    `<meta property="og:site_name" content="Montana">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(ogUrl || canonical)}">`,
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}">` : '',
    ogLocale ? `<meta property="og:locale" content="${escapeHtml(ogLocale)}">` : '',
    `<script type="application/ld+json" id="montana-jsonld">${JSON.stringify(jsonLd)}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ');

  // Remove any existing pre-rendered tags if re-running
  out = out
    .replace(/<meta name="description"[^>]*>\s*/gi, '')
    .replace(/<link rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<link rel="alternate" hreflang="[^"]*"[^>]*>\s*/gi, '')
    .replace(/<meta property="og:[^"]*"[^>]*>\s*/gi, '')
    .replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/gi, '');

  out = out.replace('</head>', `    ${tags}\n</head>`);
  return out;
}

function buildProductFaqs(p, { isEn, fullName }) {
  const details = PRODUCT_DETAILS[p.slug];
  const priceText = `${Math.round(Number(p.price) || 0)} ${isEn ? 'EGP' : 'ج.م'}`;
  const ings = (isEn ? PRODUCT_COPY[p.slug]?.ingredients : p.ingredients) || '';
  if (isEn) {
    return [
      {
        q: `What is ${fullName} used for?`,
        a: PRODUCT_COPY[p.slug]?.description || `A cosmetic skincare formula from Montaña Naturals priced at ${priceText}.`,
      },
      ...(ings
        ? [
            {
              q: `What are the key ingredients in ${fullName}?`,
              a: `Key listed ingredients: ${ings}.`,
            },
          ]
        : []),
      {
        q: `How is ${fullName} delivered and paid for in Egypt?`,
        a: `Nationwide delivery in 3–4 days via Bosta with 100% Cash on Delivery upon inspection (zero deposit). Free shipping applies on routine bundles or 3+ items.`,
      },
    ];
  }
  return [
    {
      q: `ما هي دواعي استعمال ${fullName}؟`,
      a: PRODUCT_INDICATIONS[p.slug]?.usage || p.description || `مستحضر عناية تجميلية من Montaña Naturals بسعر ${priceText}.`,
    },
    ...(details?.howToUse?.frequency
      ? [
          {
            q: `ما هي طريقة استخدام ${fullName}؟`,
            a: `${details.howToUse.frequency} ${(details.howToUse.steps || []).slice(0, 2).join(' ')}`.trim(),
          },
        ]
      : []),
    {
      q: `ما هي سياسة التوصيل والدفع عند طلب ${fullName}؟`,
      a: `سعر المنتج ${priceText}، والتوصيل خلال 3–4 أيام عبر شركة بوسطة مع الدفع 100% كاش عند الاستلام بعد المعاينة وبدون أي مقدم.`,
    },
  ];
}

function renderProductStaticHtml(p, { isEn, imgAbs, faqs }) {
  const copy = isEn ? PRODUCT_COPY[p.slug] : null;
  const name = copy?.name || p.name;
  const size = copy?.size || p.size || '';
  const desc = copy?.description || p.description || '';
  const ings = copy?.ingredients || p.ingredients || '';
  const fullName = `${name}${size ? ' - ' + size : ''}`;
  const priceText = `${Math.round(Number(p.price) || 0)} ${isEn ? 'EGP' : 'ج.م'}`;
  const imgRel = imgAbs.replace(SITE, '');
  const ind = PRODUCT_INDICATIONS[p.slug];
  const details = PRODUCT_DETAILS[p.slug];

  const skinTypesHtml = isEn
    ? copy?.concerns
      ? `<div class="pd-section"><h2>Suitable Skin Types &amp; Concerns</h2><p>${escapeHtml(copy.concerns)}</p></div>`
      : ''
    : ind?.tags?.length
      ? `<div class="pd-section"><h2>مناسب للبشرة والحالات التجميلية</h2><ul class="pd-features pd-indication-tags">${ind.tags
          .map((t) => `<li>${escapeHtml(t)}</li>`)
          .join('')}</ul></div>`
      : '';

  const ingredientsHtml = !isEn && details?.activeIngredients?.length
    ? `<div class="pd-section"><h2>المكونات الفعالة</h2><ul>${details.activeIngredients
        .map((a) => `<li><strong>${escapeHtml(a.name)}:</strong> ${escapeHtml(a.benefit)}</li>`)
        .join('')}</ul></div>`
    : ings
      ? `<div class="pd-section"><h2>${isEn ? 'Key Ingredients' : 'المكونات الفعالة'}</h2><p>${escapeHtml(ings)}</p></div>`
      : '';

  const directionsHtml = !isEn && details?.howToUse
    ? `<div class="pd-section"><h2>طريقة الاستعمال</h2><p>${escapeHtml(details.howToUse.frequency)}</p><ol>${(
        details.howToUse.steps || []
      )
        .map((s) => `<li>${escapeHtml(s)}</li>`)
        .join('')}</ol></div>`
    : '';

  const precautionsHtml = `<div class="pd-section"><h2>${isEn ? 'Precautions &amp; Cosmetic Notice' : 'الاحتياطات والتنويه التجميلي'}</h2><p>${
    isEn
      ? 'For external cosmetic use only. Perform a patch test on a small skin area for 24–48 hours before regular use. Do not apply to broken or actively irritated skin. Discontinue use and consult a dermatologist if irritation occurs.'
      : 'للاستخدام التجميلي الخارجي فقط. يُنصح باختبار الحساسية على مساحة صغيرة من الجلد لمدة 24–48 ساعة قبل الاستخدام المنتظم، وعدم وضعه على جلد متهيج أو مجروح. توقفي عن الاستخدام واستشيري الطبيب عند حدوث تهيج.'
  }</p></div>`;

  const faqsHtml = faqs?.length
    ? `<div class="pd-section"><h2>${isEn ? 'Frequently Asked Questions' : 'الأسئلة الشائعة'}</h2>${faqs
        .map((f) => `<div style="margin-bottom:10px"><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`)
        .join('')}</div>`
    : '';

  const comboLinks = (ind?.combo || [])
    .filter((s) => s !== 'anti-scar-gel')
    .map(
      (s) =>
        `<a href="${isEn ? '/en/product/' : '/product/'}${encodeURIComponent(s)}">${escapeHtml(
          isEn ? PRODUCT_COPY[s]?.name || s : PRODUCT_NAMES[s] || s
        )}</a>`
    );

  const internalLinksHtml = `<div class="pd-section"><h2>${isEn ? 'Explore More' : 'روابط ذات صلة'}</h2><p>${[
    `<a href="${isEn ? '/en/category.html' : '/category.html'}">${isEn ? 'All Products &amp; Bundles' : 'جميع المنتجات والروتينات'}</a>`,
    `<a href="${isEn ? '/en/guide.html' : '/guide.html'}">${isEn ? 'Skincare Guide' : 'دليل العناية بالبشرة'}</a>`,
    `<a href="${isEn ? '/en/ingredients.html' : '/ingredients.html'}">${isEn ? 'Ingredients Guide' : 'دليل المكونات'}</a>`,
    ...comboLinks,
  ].join(' · ')}</p></div>`;

  return `
    <div class="pd-page-layout">
      <div class="pd-gallery">
        <div class="pd-gallery-main"><img src="${escapeHtml(imgRel)}" alt="${escapeHtml(name)}"></div>
      </div>
      <div class="pd-info">
        <span class="pd-brand">Montaña</span>
        <h1 class="pd-title">${escapeHtml(fullName)}</h1>
        <div class="pd-price-row">
          <div class="pd-prices">
            <span class="pd-price-current">${escapeHtml(priceText)}</span>
          </div>
        </div>
        <p class="pd-desc">${escapeHtml(desc)}</p>
        ${skinTypesHtml}
        ${ingredientsHtml}
        ${directionsHtml}
        ${precautionsHtml}
        ${faqsHtml}
        ${internalLinksHtml}
        <p class="pd-indication-note">${
          isEn
            ? 'Cosmetic skincare use only. Does not replace medical consultation.'
            : 'دواعي استعمال تجميلية للعناية بالبشرة — لا يغني عن استشارة المختص.'
        }</p>
      </div>
    </div>`;
}

function renderBundleStaticHtml(resolved) {
  const { bundle, products, bundlePrice, originalTotal, savings, inStock } = resolved;
  const saveHtml =
    savings > 0
      ? `<span class="bl-save">وفري ${Math.round(savings).toLocaleString('ar-EG')} جنيه</span>`
      : `<span class="bl-save">شحن مجاني على العرض</span>`;

  return `
    <header class="bl-top">
      <a href="/" class="bl-logo" aria-label="Montana الرئيسية">
        <img src="/images/logo.png" alt="Montana" width="120" height="40" decoding="async">
      </a>
    </header>
    <main class="bl-main">
      <section class="bl-hero">
        <h1 class="bl-headline">${escapeHtml(bundle.headline)}</h1>
        <p class="bl-bundle-name">${escapeHtml(bundle.name)}</p>
        <p class="bl-includes">${products.map((p) => escapeHtml(p.name)).join(' + ')}</p>
        <div class="bl-price-block">
          <div class="bl-prices">
            ${originalTotal > bundlePrice ? `<span class="bl-old">${Math.round(originalTotal)} ج.م</span>` : ''}
            <span class="bl-new">${Math.round(bundlePrice)} ج.م</span>
          </div>
          ${saveHtml}
          <button type="button" class="bl-cta" ${inStock ? '' : 'disabled'}>${
            inStock ? 'اطلبي دلوقتي — الدفع عند الاستلام' : 'نفذت الكمية حالياً'
          }</button>
          <p class="bl-trust">شحن مجاني لكل المحافظات · توصيل 3–4 أيام</p>
        </div>
      </section>
      <section class="bl-section">
        <h2>إيه اللي جوه البندل؟</h2>
        ${products
          .map(
            (p) => `
          <article class="bl-product">
            <div class="bl-product-body">
              <h2>${escapeHtml(p.name)}</h2>
              <p>${escapeHtml(bundle.blurbs?.[p.slug] || p.description || '')}</p>
            </div>
          </article>`
          )
          .join('')}
      </section>
      <p class="bl-disclaimer">عناية تجميلية بالبشرة — وليست ادعاءات علاجية. استشيري متخصص البشرة عند الحاجة.</p>
    </main>`;
}

async function main() {
  const [productsList, ingredientsList, reviewsList] = await Promise.all([
    sbGet('products?is_active=eq.true&order=sort_order'),
    sbGet('ingredients?order=name'),
    sbGet('reviews?select=product_id,rating').catch(() => []),
  ]);

  if (!Array.isArray(productsList) || !productsList.length) {
    throw new Error('No active products returned from Supabase');
  }

  for (const p of productsList) {
    verifyLocalImage(p.image_url);
  }

  const reviewsByProduct = new Map();
  for (const r of reviewsList || []) {
    if (!r || !r.product_id || !(Number(r.rating) > 0)) continue;
    if (!reviewsByProduct.has(r.product_id)) reviewsByProduct.set(r.product_id, []);
    reviewsByProduct.get(r.product_id).push(Number(r.rating));
  }

  const arTemplate = fs.readFileSync(path.join(ROOT, 'product.html'), 'utf8');
  const enTemplate = fs.readFileSync(path.join(ROOT, 'en', 'product.html'), 'utf8');
  const bundleTemplate = fs.readFileSync(path.join(ROOT, 'bundle.html'), 'utf8');

  let count = 0;

  // 1. Pre-render AR + EN product pages
  for (const p of productsList) {
    const imgAbs = normalizeImageUrl(p.image_url);
    const revs = reviewsByProduct.get(p.id) || [];
    const avg = revs.length ? (revs.reduce((a, b) => a + b, 0) / revs.length).toFixed(1) : null;

    for (const isEn of [false, true]) {
      const copy = isEn ? PRODUCT_COPY[p.slug] : null;
      const name = copy?.name || p.name;
      const size = copy?.size || p.size || '';
      const fullName = `${name}${size ? ' - ' + size : ''}`;
      const desc = (copy?.description || p.description || '').slice(0, 155);
      const urlPath = `${isEn ? '/en/product/' : '/product/'}${encodeURIComponent(p.slug)}`;
      const canonical = `${SITE}${urlPath}`;

      const productNode = {
        '@type': 'Product',
        name: fullName,
        sku: p.sku || p.slug,
        description: copy?.description || p.description || desc,
        image: imgAbs,
        brand: { '@type': 'Brand', name: 'Montaña Naturals' },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'EGP',
          price: String(Math.round(Number(p.price) || 0)),
          availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          url: canonical,
        },
      };
      if (revs.length > 0) {
        productNode.aggregateRating = {
          '@type': 'AggregateRating',
          ratingValue: String(avg),
          reviewCount: String(revs.length),
        };
      }

      const faqs = buildProductFaqs(p, { isEn, fullName });
      const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
          productNode,
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: isEn ? 'Home' : 'الرئيسية', item: `${SITE}${isEn ? '/en/' : '/'}` },
              { '@type': 'ListItem', position: 2, name: isEn ? 'Shop' : 'المتجر', item: `${SITE}${isEn ? '/en/category.html' : '/category.html'}` },
              { '@type': 'ListItem', position: 3, name: fullName, item: canonical },
            ],
          },
          ...(faqs.length
            ? [
                {
                  '@type': 'FAQPage',
                  mainEntity: faqs.map((f) => ({
                    '@type': 'Question',
                    name: f.q,
                    acceptedAnswer: { '@type': 'Answer', text: f.a },
                  })),
                },
              ]
            : []),
        ],
      };

      const tpl = isEn ? enTemplate : arTemplate;
      let html = upsertHeadMeta(tpl, {
        title: `${fullName} | Montana`,
        description: desc,
        canonical,
        ogType: 'product',
        ogUrl: canonical,
        ogLocale: isEn ? 'en_US' : 'ar_EG',
        ogImage: imgAbs,
        hreflangAr: `${SITE}/product/${encodeURIComponent(p.slug)}`,
        hreflangEn: `${SITE}/en/product/${encodeURIComponent(p.slug)}`,
        jsonLd,
      });

      // Fix relative asset paths in en/product/<slug>/index.html (2 levels deep vs 1 level)
      if (isEn) {
        html = html.replace(/(href|src)="\.\.\//g, '$1="/');
      }

      html = html.replace(
        /<div id="pdRoot">[\s\S]*?<\/div>\s*(?=<div class="pd-bottom-bar"|<script)/,
        `<div id="pdRoot">${renderProductStaticHtml(p, { isEn, imgAbs, faqs })}\n</div>\n`
      );

      const outDir = isEn
        ? path.join(ROOT, 'en', 'product', p.slug)
        : path.join(ROOT, 'product', p.slug);
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
      count++;
    }
  }

  // 2. Pre-render 6 Bundle pages
  const bySlug = Object.fromEntries(productsList.map((p) => [p.slug, p]));
  for (const b of BUNDLES) {
    const resolved = resolveBundle(b, bySlug, { allowOos: true });
    if (!resolved) continue;
    const firstProd = resolved.products[0] || {};
    const imgAbs = normalizeImageUrl(firstProd.image_url);
    const canonical = `${SITE}/bundle/${encodeURIComponent(b.slug)}`;
    const desc = `${b.headline} — ${b.name} من Montaña. شحن مجاني والدفع عند الاستلام.`.slice(0, 155);

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Product',
          name: b.name,
          sku: b.slug,
          description: desc,
          image: imgAbs,
          brand: { '@type': 'Brand', name: 'Montaña Naturals' },
          offers: {
            '@type': 'Offer',
            priceCurrency: 'EGP',
            price: String(Math.round(Number(resolved.bundlePrice) || 0)),
            availability: resolved.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: canonical,
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${SITE}/` },
            { '@type': 'ListItem', position: 2, name: 'المتجر', item: `${SITE}/category.html` },
            { '@type': 'ListItem', position: 3, name: b.name, item: canonical },
          ],
        },
      ],
    };

    let html = upsertHeadMeta(bundleTemplate, {
      title: `${b.name} | Montana`,
      description: desc,
      canonical,
      ogType: 'product',
      ogUrl: canonical,
      ogLocale: 'ar_EG',
      ogImage: imgAbs,
      jsonLd,
    });

    html = html.replace(
      /<div id="blRoot">[\s\S]*?<\/div>/,
      `<div id="blRoot">${renderBundleStaticHtml(resolved)}</div>`
    );

    const outDir = path.join(ROOT, 'bundle', b.slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
    count++;
  }

  // 3. Pre-render static catalog in ingredients.html
  if (Array.isArray(ingredientsList) && ingredientsList.length) {
    const ingPath = path.join(ROOT, 'ingredients.html');
    let ingHtml = fs.readFileSync(ingPath, 'utf8');
    const staticIngBody = `
      <h1 class="ing-name">دليل المكونات الفعالة — Montaña Naturals</h1>
      <p class="ing-desc">تعرفي على المكونات التجميلية الفعالة المستخدمة في مستحضرات Montaña Naturals.</p>
      <div class="pd-divider"></div>
      ${ingredientsList
        .map(
          (ing) => `
        <div style="padding:14px 0;border-bottom:1px solid var(--border)">
          <h2 style="font-size:17px;font-weight:800;margin:0 0 6px"><a href="?slug=${encodeURIComponent(ing.slug)}" style="color:var(--text);text-decoration:none">${escapeHtml(ing.name)}</a></h2>
          <p class="ing-desc" style="margin:0;font-size:14px">${escapeHtml(ing.description || '')}</p>
        </div>`
        )
        .join('')}`;

    ingHtml = ingHtml.replace(
      /<div id="ingRoot" class="ing-page">[\s\S]*?<\/div>(?=\s*<script src="components\.js">)/,
      `<div id="ingRoot" class="ing-page">${staticIngBody}\n</div>`
    );
    fs.writeFileSync(ingPath, ingHtml, 'utf8');
    count++;
  }

  console.log(`Pre-rendered ${count} static SEO/GEO targets successfully (${productsList.length} AR products, ${productsList.length} EN products, ${BUNDLES.length} bundles, ingredients.html).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
