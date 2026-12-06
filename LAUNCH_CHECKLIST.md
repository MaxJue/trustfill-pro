# TrustFill Pro — Creem MoR + Chrome Web Store Launch Checklist

> Live URL: https://maxjue.github.io/trustfill-pro/
> Extension ZIP: `dist/trustfill-pro-v1.0.0.zip`

## 1. Creem (creem.io) Checkout & Alipay Payout Setup (Human KYC Gate)
1. Register/log in at https://www.creem.io/ and complete Mainland China Individual ID KYC + Alipay payout binding.
2. Submit Store Review using the live verified site: `https://maxjue.github.io/trustfill-pro/` (contains Pricing, Privacy, Terms, Refund Policy, and working interactive demo).
3. Create 2 subscription products in Creem Dashboard with License Key generation enabled:
   - `TrustFill Pro Monthly` — **$29/mo**
   - `TrustFill Team Monthly` — **$79/mo**
4. Set `CREEM_DEFAULT_CONFIG.checkoutUrl` in `core/license.mjs` (and sync `extension/core/license.mjs`) to the live Creem Checkout URL, then push & re-release `v1.0.1`.

## 2. Chrome Web Store Developer Registration ($5 Gate)
1. Sign in to Chrome Web Store Developer Dashboard (Google 2FA required) and pay the one-time **$5 USD** registration fee.
2. Upload `dist/trustfill-pro-v1.0.0.zip`.
3. Store Listing Assets:
   - Banner/Screenshot (`1280x800`): `assets/store-banner.png`
   - Icons (`16/48/128`): `extension/icons/`
   - Privacy Policy URL: `https://maxjue.github.io/trustfill-pro/privacy.html`
4. Permission Justification (Minimal Scope):
   - `activeTab` & `scripting`: Triggered solely by user click to read form labels on the active vendor portal and inject matched answers.
   - `storage`: Persists the user's local compliance JSON vault and Creem license activation state.
