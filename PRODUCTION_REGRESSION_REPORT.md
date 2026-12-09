# Production Regression Report — Montaña Cosmetics

**Website:** `https://www.montana.com.eg/`  
**Deployment Commits:** `c65cccb`, `127a4c3`, `31a65b3` (GA4 + `3–4 days` shipping), `572c9b9` (`bundle-landing.js?v=5`), `147f381` (CSP `analytics.google.com`)  
**Backup Branch:** `backup/pre-seo-qa-fixes` (`abdaa31`)  
**Feature Branch:** `fix/seo-qa-post-deploy`  
**Audit Date:** 2026-12-09

---

## 1. Build & Local Pre-Deployment Checks

| Check | Command | Result |
| --- | --- | --- |
| English Site Build | `npm run build:en` | **PASS** (exit 0; all `/en/*.html` rebuilt with self-referencing canonicals and `seo.js?v=2`) |
| Static Pre-Render | `node scripts/prerender-pages.mjs` | **PASS** (19 targets: 6 AR products, 6 EN products, 6 bundles, `ingredients.html`; all local product images verified) |
| Static SEO & JSON-LD Regression | `node scripts/test-seo-regression.mjs` | **PASS** (31/31 HTML targets, JSON-LD `JSON.parse`, canonicals, H1, zero `${...}` placeholders, zero banned claims) |
| JS Syntax & Chat Engine Safety | `node --check js/seo.js` & `node scripts/test-live-path-not-dead-code.js` | **PASS** (exit 0; all 12 chat engine live-path checks passed) |

---

## 2. Live Production Regression Results (`https://www.montana.com.eg/`, commit `127a4c3`)

### A. Live HTTP & Static HTML Verification (`node scripts/test-seo-regression.mjs --live`)
- **Result:** **PASS — 31/31 HTML targets** returned HTTP `200`, exact self-referencing `<link rel="canonical">`, non-empty static `<h1>`, zero `${...}` placeholders outside `<script>`, valid `JSON.parse` on all JSON-LD blocks, zero `//images/` URLs, zero unverified `aggregateRating`, and zero banned claims:
  - **5 Core Products (AR + EN):** `/product/whitening-cream`, `/en/product/whitening-cream`, `/product/hand-body-lotion`, `/en/product/hand-body-lotion`, `/product/whitening-cleanser`, `/en/product/whitening-cleanser`, `/product/acne-facial-cleanser`, `/en/product/acne-facial-cleanser`, `/product/post-laser-cream`, `/en/product/post-laser-cream`
  - **6 Routine Bundles:** `/bundle/post-laser-glow`, `/bundle/body-brightening-duo`, `/bundle/face-brightening-duo`, `/bundle/clear-skin-duo`, `/bundle/brightening-routine`, `/bundle/face-and-body`
  - **Category & Hub Pages:** `/`, `/en/`, `/category.html`, `/en/category.html`, `/ingredients.html`, `/en/ingredients.html`, `/guide.html`
  - **Trust & Policy Pages:** `/about.html`, `/en/about.html`, `/contact.html`, `/en/contact.html`, `/faq.html`, `/en/faq.html`, `/returns.html`, `/en/returns.html`
- **Root SEO & AI Files:**
  - `/sitemap.xml`: HTTP `200` (`llms.txt` removed; `returns.html` and `/en/returns.html` included)
  - `/robots.txt`: HTTP `200` (`OAI-SearchBot` and `GPTBot` configured separately)
  - `/llms.txt`: HTTP `200`
  - `/llms-full.txt`: HTTP `200`

### B. Live Browser Verification (Headless Browser on `https://www.montana.com.eg/`, No Fake Orders Submitted)
- **`/product/whitening-cream`:**
  - Canonical: `https://www.montana.com.eg/product/whitening-cream`
  - H1: `كريم التفتيح - 50مل`
  - Price: `٢٤٩ ج.م` (crossed-out `٣٠٠ ج.م`, `-17%`)
  - Rating UI: Old `4.5 (312)` removed; displays `التقييمات (0)` / `لا توجد تقييمات بعد — كن الأول!`; `#reviewForm` is present and visible.
  - JSON-LD: `Product` + `BreadcrumbList` valid; `image` = `https://www.montana.com.eg/images/p3.png` (no `//images/`); `aggregateRating` omitted.
- **`/bundle/post-laser-glow`:**
  - Canonical: `https://www.montana.com.eg/bundle/post-laser-glow`
  - H1: `تهدئة فورية + تفتيح آمن بعد الليزر بدون اسمرار`
  - JSON-LD: `Product` (`ثنائي عناية ما بعد الليزر`, `sku: "post-laser-glow"`, `price: "549"`, `priceCurrency: "EGP"`, `InStock`) + `BreadcrumbList`.
  - CTA (`اطلبي دلوقتي — الدفع عند الاستلام`): Navigates cleanly to `/checkout.html`.
- **`/checkout.html` (Cart, COD, Meta Pixel & Meta CAPI):**
  - Cart calculation verified cleanly (`المجموع الفرعي (6 منتج)` `١٬٦٤٧ ج.م`, `الشحن: مجاني`, `الإجمالي: ١٬٦٤٧ ج.م`, 0 `NaN`).
  - COD (`الدفع عند الاستلام`) selectable and toggles cleanly.
  - Meta tracking verified: `GET /api/meta-public-config` (`200`, `pixelId: "2248337339345160"`) and `POST /api/meta-capi` (`200`, `events_received: 1`).
  - Console errors: `0`. HTTP `>= 400` responses: `0`.
  - Order submission form was **not** submitted (avoiding fake production orders).
- **GA4 (`G-789RKX3R49`):** Verified live in headless Chrome (Puppeteer) on `https://www.montana.com.eg/`:
  - `window.MONTANA_GA_ID === "G-789RKX3R49"` and `window.dataLayer` contains `config` (`send_page_view: true`).
  - `GET https://www.googletagmanager.com/gtag/js?id=G-789RKX3R49` → HTTP `200`.
  - `https://analytics.google.com/g/collect?v=2&tid=G-789RKX3R49&...&en=page_view...` → HTTP `204`.
- **Shipping Delivery Time (`3–4 أيام` / `3–4 days`):** Verified live on `/product/whitening-cream`, `/faq.html`, `/bundle/post-laser-glow` (`.bl-trust` via `bundle-landing.js?v=5`), `/checkout.html`, and `/llms.txt`.
