# SEO & GEO Implementation Report — Montaña Naturals

## Changes Implemented

| File | What Changed | Why | Verification |
| :--- | :--- | :--- | :--- |
| [robots.txt](file:///d:/montana2/robots.txt) | Added explicit policies for `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`, and separate `GPTBot` directive while keeping `/admin*`, `/checkout*`, `/api/` blocked. | Ensure search & AI crawlers index public catalog safely without exposing private/admin routes. | Verified HTTP 200 live. |
| [sitemap.xml](file:///d:/montana2/sitemap.xml) | Replaced stale product slugs with the 5 live products (`whitening-cream`, `hand-body-lotion`, `whitening-cleanser`, `acne-facial-cleanser`, `post-laser-cream`), added all 6 `/bundle/*` URLs, `guide.html`, and `llms.txt`. | Ensure Google & Bing index live revenue-generating pages. | Validated XML structure and HTTP 200 live. |
| [llms.txt](file:///d:/montana2/llms.txt) & [llms-full.txt](file:///d:/montana2/llms-full.txt) | Created bilingual structured brand, product, exact EGP pricing, MOH cosmetic licensing, COD, and FAQ files. | Provide accurate, hallucination-free facts for ChatGPT Search, Perplexity, Gemini, and Claude. | Verified HTTP 200 live. |
| [index.html](file:///d:/montana2/index.html) | Removed duplicate canonical tag; added `hreflang`, `llms.txt` discovery link, footer link to `guide.html`, and static `<script type="application/ld+json">` (`Organization`, `ItemList` of 6 products/bundles, `FAQPage`). | Allow non-JS crawlers to read structured prices, products, and FAQs immediately. | Rebuilt `en/index.html` via `npm run build:en`. |
| [category.html](file:///d:/montana2/category.html) | Added `hreflang`, `llms.txt` link, and static `CollectionPage` + `BreadcrumbList` JSON-LD. | Strengthen shop page semantic structure. | Rebuilt `en/category.html` via `npm run build:en`. |
| [js/seo.js](file:///d:/montana2/js/seo.js) | Stripped `fbclid`/`gclid`/`utm_*` from canonicals; added `bundle`, `returns`, `ingredients`, `guide` routes; added `sku`, `BreadcrumbList`, and `sameAs` social links. | Prevent duplicate-content canonicals from ad click IDs and enrich product schema. | Syntax-checked via `node -c`. |
| [guide.html](file:///d:/montana2/guide.html) | Created factual, medically responsible 6-topic skincare guide hub with `Article` + `BreadcrumbList` JSON-LD and natural product links. | Capture high-intent informational skincare searches in Egypt without fake medical claims. | Linked in `index.html` and `sitemap.xml`. |
| [googlef58ae742eae25c9f.html](file:///d:/montana2/googlef58ae742eae25c9f.html) | Added Google Search Console HTML verification file. | Verified domain ownership in Google Search Console. | Verified `200 OK` live. |

## Remaining Issues
- `product.html` and `bundle.html` remain client-rendered via Supabase due to the Vercel Hobby 12-serverless-function cap (all 12 functions in `api/*.js` are occupied).
- `window.MONTANA_GA_ID` in `js/analytics-config.js` is still empty until a GA4 property ID is added.
