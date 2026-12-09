# Chrome Web Store 上架文案（直接复制）

**Name**: TrustFill Pro — SOC 2 & Security Questionnaire Auto-Filler
**Category**: Productivity
**Language**: English
**Single purpose**: Fill vendor security questionnaires (web forms and CSV) using answers the user stores locally in their browser.

**Short description (≤132)**:
Autofill SOC 2, ISO 27001 & GDPR vendor security questionnaires from your own local answer vault. No uploads, no AI guessing.

**Detailed description**:
Stop copy-pasting the same answers into every customer's security questionnaire.

TrustFill Pro keeps your standard compliance answers (encryption, access control, incident response, backups, privacy, HR security) in your browser, matches each incoming question to the closest answer, and fills web forms or CSV spreadsheets in seconds.

• Local-first: your vault stays in Chrome storage. Nothing is uploaded.
• No AI-generated answers: it only reuses answers you wrote, so it can't invent a policy you don't have. You review before you submit.
• Minimal permissions: only reads the page when you click the extension (activeTab).
• 20 built-in SOC 2 / ISO 27001 / GDPR answer templates to edit.
• Free: up to 15 auto-filled answers per run. Pro (\$29/mo) and Team (\$79/mo, 5 seats) unlock unlimited fills and CSV export via a Creem license key.

Website & privacy: https://trustfill.top/  ·  Support: pengzhangyuyan@gmail.com / https://github.com/MaxJue/trustfill-pro/issues

**Privacy policy URL**: https://trustfill.top/privacy.html
**Homepage URL**: https://trustfill.top/
**Support email**: pengzhangyuyan@gmail.com  ·  **Support URL**: https://github.com/MaxJue/trustfill-pro/issues

**Permission justifications**
- activeTab: read question labels on the current page only after the user clicks the extension.
- scripting: inject the fill script into that active tab.
- storage: save the user's local answer vault and license state.
- Remote code: none. Data collection: none (license key is sent only to Creem API for validation).

**Screenshot**: assets/store-banner.png (1280×800)
**Package**: dist/trustfill-pro-v1.0.1.zip
