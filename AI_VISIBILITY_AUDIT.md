# AI Search Visibility Audit (Phase 2) — Montaña Naturals

**Target Domain:** `https://www.montana.com.eg/`  
**Feature Branch:** `feat/ai-visibility-phase2` (backup at `backup/pre-ai-visibility-phase2`)  
**Scope:** Pre-deployment audit of product catalog, brand page, bilingual educational guides, structured data, and AI crawler directives for ChatGPT Search, Google AI Overviews, Gemini, and Perplexity.

---

## 1. Product Catalog Audit (Supabase Live Data)
Audited all 6 active records in Supabase `products`:
1. `whitening-cream` (249 EGP, 50ml, stock 438)
2. `acne-facial-cleanser` (329 EGP, 200ml, stock 632)
3. `whitening-cleanser` (299 EGP, 200ml, stock 758)
4. `post-laser-cream` (369 EGP, 50ml, stock 725)
5. `hand-body-lotion` (229 EGP, **DB says `50مل` vs storefront `200ml`**, stock 626 — logged in [PRODUCT_CONTENT_GAPS.md](file:///d:/montana2/PRODUCT_CONTENT_GAPS.md))
6. `anti-scar-silicone-gel` (950 EGP, 50ml, **stock 0** — intentionally excluded from proactive promotion & `sitemap.xml`)

## 2. Crawler & Discovery Files Consistency
| File | Status | Findings & Phase 2 Alignment |
| :--- | :--- | :--- |
| [robots.txt](file:///d:/montana2/robots.txt) | **Aligned** | Explicitly allows `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`, `Googlebot`, `Bingbot`; separates `GPTBot`; blocks `/admin*`, `/checkout*`, `/api/`. |
| [sitemap.xml](file:///d:/montana2/sitemap.xml) | **Updated** | Added `https://www.montana.com.eg/en/guide.html` with `hreflang`; excludes non-HTML files and out-of-stock/admin pages. |
| [llms.txt](file:///d:/montana2/llms.txt) | **Updated** | Conservative cosmetic positioning; `3–4 days` delivery; replaced `"bikini line"` with `"external sensitive skin areas"`; removed unverified MOH claims from summary. |
| [llms-full.txt](file:///d:/montana2/llms-full.txt) | **Updated** | Removed `"أفضل كريم"` ("best" claim) and `"bikini brightening"`; aligned to `3–4 days` delivery via Bosta and conservative cosmetic FAQs. |

## 3. Content & Claims Compliance Audit
- Removed unverified `"مصرحة من هيئة الدواء المصرية (EDA)"` / `"تركيبة صيدلانية"` phrasing from `product.html` active ingredients header, using conservative cosmetic-care phrasing instead.
- Updated `about.html` to reflect Montaña Naturals' actual 5-product cosmetic brand identity rather than generic multi-brand reseller template text.
- Created English educational guide (`en/guide.html`) alongside Arabic `guide.html` with mutual `hreflang` and internal links across products, categories, ingredients, and FAQs.
- Added verified `FAQPage` JSON-LD on pre-rendered product pages **strictly matching** the visible FAQ questions/answers rendered in static HTML.
