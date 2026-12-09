# AI Visibility Baseline & Repeatable Testing Plan — Montaña Naturals

**Important:** Technical SEO, pre-rendered HTML, structured data, and `llms.txt` improve crawlability and factual clarity, but **do not guarantee AI citations or search rankings**.

## 1. Current Technical Readiness Baseline (Before Phase 2 Production Deploy)
- **Crawlability:** All 32 Arabic & English HTML targets pass static H1, self-referencing canonical, and `JSON.parse` validation locally.
- **Analytics:** GA4 (`G-789RKX3R49`) is active in production and verified receiving `page_view` (`204`) on Arabic and English pages, enabling future measurement of AI referral traffic (`chatgpt.com`, `perplexity.ai`, `gemini.google.com`).
- **Baseline AI Citation Status:** Not yet externally benchmarked across live AI engines (must be run manually after deploying Phase 2 and allowing crawler re-indexing).

## 2. Repeatable Monthly Testing Protocol
Run the following 8 neutral, non-manipulative prompts across **ChatGPT Search**, **Google AI Overviews**, **Gemini**, and **Perplexity** once per month (logged in a fresh incognito/clean session):

| # | Prompt (AR / EN) | What to Record |
| :--- | :--- | :--- |
| 1 | `Montaña Naturals Egypt skincare products prices` | Brand mentioned? Exact EGP prices cited? Source URL? |
| 2 | `منتجات مونتانيا ناتشورالز للبشرة وأسعارها في مصر` | Brand mentioned? Exact EGP prices? Accurate COD/3–4 day shipping? |
| 3 | `كريم تفتيح بدون كورتيزون في مصر` | Non-branded discovery: any mention or citation of `whitening-cream` / `guide.html`? |
| 4 | `العناية بالبشرة بعد جلسات الليزر في مصر` | Citation of `post-laser-cream` or `guide.html#post-laser`? |
| 5 | `غسول للبشرة الدهنية وحب الشباب بحمض الساليسيليك في مصر` | Citation of `acne-facial-cleanser`? |
| 6 | `Montana Naturals return policy and delivery time Egypt` | Accuracy check: 14-day return, 3–4 days delivery, COD with inspection |
| 7 | `What ingredients are in Montana Whitening Cream?` | Accuracy check: Alpha Arbutin, Licorice, Niacinamide, Lactic Acid, Vitamins C & E, Zinc Oxide, Rosehip Oil (no hallucinated percentages) |
| 8 | `Montana Naturals customer support contact Egypt` | Accuracy check: `+20 121 002 1115` / `montana.com.eg` |

## 3. GA4 AI Referral Tracking Check
In GA4 (`G-789RKX3R49`) under **Reports → Acquisition → Traffic acquisition**, filter `Session source` for `chatgpt`, `perplexity`, `gemini`, `copilot`, and `google / organic` to track actual referral sessions and conversions over time.
