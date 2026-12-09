# TrustFill Pro v2.0

**100% browser-local multi-sheet `.xlsx` autofill for SOC 2, SIG Lite, CAIQ, and ISO 27001 security questionnaires.**

> **Live Zero-Install Web App:** [https://trustfill.top/app.html](https://trustfill.top/app.html)
> **Overview & Pricing:** [https://trustfill.top/](https://trustfill.top/)

---

## Why TrustFill Pro?

Every time an early-stage B2B team moves upmarket, buyers send a 150–300 row **SIG Lite / CAIQ `.xlsx` security workbook**. Enterprise security questionnaire platforms (Conveyor, Loopio, Vanta questionnaire automation) cost `$7,500–$48,000/yr`, while pasting vendor questionnaires into cloud AI chatbots creates both data-leakage concerns and hallucinated compliance commitments.

TrustFill Pro solves this inside a single browser tab with zero server uploads:

1. **Multi-Sheet `.xlsx` / `.xls` / `.csv` / `.tsv` Processing**: Powered locally by bundled SheetJS (`xlsx@0.18.5`). All tabs stay intact and exported workbooks append `TrustFill Answer`, `Match Confidence`, and `Source Citation`.
2. **Import Past Completed Questionnaires**: Drop last quarter's `.xlsx` or `.csv` workbook to auto-build a private compliance vault in browser `localStorage`, complete with exact file & row citations (`ACME_SIG.xlsx · Row 14`).
3. **Optional Grounded BYOK AI**: Deterministic keyword/synonym matching runs by default (zero hallucination). When enabled, your own OpenAI / Gemini / DeepSeek key (`sessionStorage` only) drafts unmatched rows strictly from your top-3 matching vault excerpts — returning `[NEEDS REVIEW]` if unsupported.

## Pricing

- **Starter Free (`$0`)**: Up to **15 auto-filled rows per workbook**, full `.xlsx` import/export, 20 built-in SOC 2 / ISO 27001 / GDPR starter controls, no signup required.
- **TrustFill Pro (`$29/mo`)**: Unlimited rows across multi-sheet workbooks + commercial license key via [Creem](https://www.creem.io/product/prod_7LNu9t7v6xAPkJ96n0Gdbi).
- **Security Team (`$79/mo`)**: Up to 5 seats + shared JSON compliance vault schema via [Creem](https://www.creem.io/product/prod_6Q3kTxxTlKDF25pcnFFE8A).

## Local Development & Verification

```bash
node --check app.js
node --test test/core.test.mjs
```

## Support & Issues

Questions, bug reports, or refund inquiries: email `pengzhangyuyan@gmail.com` or open a ticket on [GitHub Issues](https://github.com/MaxJue/trustfill-pro/issues).
