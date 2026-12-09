# Google Search Console & Analytics Setup & Measurement Plan

## Current Integration Status (Verified in Codebase)
- **Google Search Console:** Verified via `googlef58ae742eae25c9f.html` (`200 OK` live on `https://www.montana.com.eg/googlef58ae742eae25c9f.html`).
- **XML Sitemap:** Live at `https://www.montana.com.eg/sitemap.xml` (submit `sitemap.xml` in Search Console -> Sitemaps).
- **Meta Pixel + CAPI:** Active via `js/meta-pixel.js`, `js/metaEvents.js`, and `/api/meta-public-config` (preserved untouched).
- **Google Analytics 4 (GA4):** Ready in `js/analytics.js`, currently **inactive** because `window.MONTANA_GA_ID` in `js/analytics-config.js` is `''`.

## Setup Steps for Missing Integrations (GA4)
1. Create a GA4 Property at `analytics.google.com` for `https://www.montana.com.eg`.
2. Copy the Measurement ID (`G-XXXXXXXXXX`).
3. Set `window.MONTANA_GA_ID = 'G-XXXXXXXXXX';` in `js/analytics-config.js` and deploy.

## Measurement Plan (Once GA4 + Search Console Are Active)
1. **Google Search Console (Weekly):**
   - Organic impressions & clicks (total and per `/product/*`, `/bundle/*`, `/guide.html`).
   - Non-branded vs branded query split (e.g., "كريم تفتيح المناطق الحساسة" vs "مونتانيا").
   - Indexing coverage & Rich Result validation (`Product`, `FAQPage`, `BreadcrumbList`).
2. **GA4 & E-Commerce Events (Weekly):**
   - Organic search conversion rate (`purchase` events on `/order-confirmation.html`).
   - AI referral traffic (`session_source` matching `chatgpt.com`, `perplexity.ai`, `gemini.google.com`, `claude.ai`).
