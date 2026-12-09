# Product Content Gaps Report (Phase 2) — Montaña Naturals

**Rule:** No facts, concentrations, sizes, certifications, or reviews were invented. The gaps below require owner confirmation before publishing on the storefront:

1. **`hand-body-lotion` Size Discrepancy (`50مل` vs `200ml`) — RESOLVED:**
   - **Verified:** Both Supabase `products.size` (`"50مل"`) and the actual bottle packaging (`images/p4.png` and `images/p4-premium.webp` showing `50 ml / 1.69 fl. oz.`) confirm `50 ml`. Storefront copy (`index.html`, `category.html`, `en/index.html`, `en/category.html`, `js/bundles.js`, `llms.txt`, `llms-full.txt`, and JSON-LD) was standardized to `50 ml` / `50 مل`.
2. **Product SKUs / GTIN / EAN Barcodes:**
   - **Observed:** `sku` is not populated in the public `products` response (schema falls back to `slug`).
   - **Action Needed:** Provide internal SKUs or GS1/EAN barcodes if available for Google Merchant / `Product` schema enrichment.
3. **Exact Ingredient Concentrations & Full INCI Lists:**
   - **Observed:** Key active ingredients are documented (e.g., Alpha Arbutin, Licorice Extract, Niacinamide, Salicylic Acid, Panthenol), but percentage concentrations and full INCI excipient lists are not published.
   - **Action Needed:** Provide label-verified INCI lists and concentrations if intended for public disclosure.
4. **MOH / EDA Notification Numbers Per SKU:**
   - **Observed:** Individual SKU registration/notification numbers are not stored in `products`.
   - **Action Needed:** Provide exact notification numbers per SKU if you want them cited on `product.html` and `about.html`.
5. **Official Contact Email (`info@montana.com`):**
   - **Observed:** `contact.html` uses `info@montana.com` while the domain is `montana.com.eg`.
   - **Action Needed:** Confirm whether to keep `info@montana.com` or update to an `@montana.com.eg` address.
6. **Verified Customer Reviews:**
   - **Observed:** `reviews` table currently has `0` published rows; unverified static ratings remain suppressed.
   - **Action Needed:** Encourage real buyers to submit reviews via `#reviewForm` after delivery.
