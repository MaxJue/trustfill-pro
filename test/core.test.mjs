import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_VAULT_TEMPLATES } from '../core/vault-templates.mjs';
import { matchQuestion, normalizeTabularInput, parseCsv, processCsvQuestionnaire } from '../core/matcher.mjs';
import { extractVaultFromRows, processWorkbookSheets } from '../core/workbook.mjs';
import { synthesizeGroundedAnswer } from '../core/ai-byok.mjs';
import { validateCreemLicense } from '../core/license.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('matches 8 paraphrased enterprise security & compliance questions accurately', () => {
  const cases = [
    ['Do you enforce TLS 1.2+ and HTTPS for data in motion?', 'enc-transit'],
    ['Are database backups and disk volumes encrypted with AES-256 at rest?', 'enc-rest'],
    ['Can you share your latest SOC2 Type 2 attestation or ISO27001 certificate?', 'soc2-type2'],
    ['Is two-factor authentication mandatory for employees alongside SAML SSO?', 'mfa-sso'],
    ['How frequently do external security firms run penetration tests?', 'pentest-annual'],
    ['Within how many hours do you notify customers after a security breach?', 'incident-response'],
    ['Do you sign a GDPR Data Processing Addendum with EU SCCs?', 'gdpr-dpa'],
    ['Will you train public generative AI or LLM models on our questionnaire inputs?', 'ai-data-usage']
  ];

  for (const [prompt, expectedId] of cases) {
    const res = matchQuestion(prompt, DEFAULT_VAULT_TEMPLATES);
    assert.equal(res.matched, true, `Expected match for: ${prompt}`);
    assert.equal(res.entry.id, expectedId, `Wrong template for "${prompt}": got ${res.entry.id}`);
    assert.ok(res.score >= 0.24, `Score too low (${res.score}) for: ${prompt}`);
  }
});

test('rejects unrelated non-compliance questions with matched=false', () => {
  const res = matchQuestion('What is your favorite pizza topping on Friday evenings?', DEFAULT_VAULT_TEMPLATES);
  assert.equal(res.matched, false);
  assert.equal(res.answer, '');
});

test('parses RFC-4180 CSV with quoted commas and enforces 5-row free gate vs Pro unlock', () => {
  const csv = [
    'ID,Question,Notes',
    '1,"Is customer data encrypted in transit, including internal services?",Required',
    '2,"How is data encrypted at rest in databases and backups?",Required',
    '3,"Do you hold a SOC 2 Type II report or ISO 27001 certification?",Audit',
    '4,"Do employees require MFA and SSO to access production?",IAM',
    '5,"How often are independent third-party penetration tests conducted?",AppSec',
    '6,"What is your breach notification SLA in hours?",IR',
    '7,"Are you GDPR compliant and able to execute a DPA?",Legal',
    '8,"Do you use customer uploads to train foundation AI models?",AI'
  ].join('\n');

  const parsed = parseCsv(csv);
  assert.equal(parsed.length, 9);
  assert.equal(parsed[1][1], 'Is customer data encrypted in transit, including internal services?');

  const freeResult = processCsvQuestionnaire(csv, DEFAULT_VAULT_TEMPLATES, { isPro: false, maxFreeRows: 5 });
  assert.equal(freeResult.totalQuestions, 8);
  assert.equal(freeResult.matchedCount, 8);
  assert.equal(freeResult.filledCount, 5);
  assert.equal(freeResult.lockedCount, 3);
  assert.match(freeResult.rows[6][3], /PRO LOCKED/);

  const proResult = processCsvQuestionnaire(csv, DEFAULT_VAULT_TEMPLATES, { isPro: true, maxFreeRows: 5 });
  assert.equal(proResult.filledCount, 8);
  assert.equal(proResult.lockedCount, 0);
  assert.match(proResult.rows[6][3], /24 to 72 hours/);
  assert.match(proResult.rows[8][3], /never used to train/i);
});

test('validateCreemLicense verifies active, invalid, empty, and offline responses cleanly', async () => {
  const emptyRes = await validateCreemLicense('   ');
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.status, 'missing_key');

  const activeRes = await validateCreemLicense('CREEM-PRO-TEST-KEY', 'chrome-ext', {
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.creem.io/v1/licenses/validate');
      const body = JSON.parse(init.body);
      assert.equal(body.key, 'CREEM-PRO-TEST-KEY');
      assert.equal(body.instance_name, 'chrome-ext');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'active',
          plan: 'pro',
          instance: { id: 'inst_123' },
          expires_at: null
        })
      };
    }
  });
  assert.equal(activeRes.valid, true);
  assert.equal(activeRes.plan, 'pro');
  assert.equal(activeRes.instanceId, 'inst_123');

  const revokedRes = await validateCreemLicense('CREEM-REVOKED', 'chrome-ext', {
    fetchImpl: async () => ({
      ok: false,
      status: 404,
      json: async () => ({ status: 'not_found', message: 'License key not found' })
    })
  });
  assert.equal(revokedRes.valid, false);
  assert.equal(revokedRes.plan, 'free');
  assert.match(revokedRes.error, /not found/i);

  const offlineRes = await validateCreemLicense('CREEM-ANY', 'chrome-ext', {
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    }
  });
  assert.equal(offlineRes.valid, false);
  assert.equal(offlineRes.status, 'network_error');
});

test('normalizeTabularInput converts Excel/Sheets pasted TSV into RFC-4180 CSV transparently', () => {
  const tsv = [
    'ID\tQuestion\tCategory',
    '1\tIs customer data encrypted in transit, including TLS 1.2+?\tEncryption',
    '2\tHow are databases encrypted at rest?\tEncryption'
  ].join('\n');

  const csv = normalizeTabularInput(tsv);
  const parsed = parseCsv(csv);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1][1], 'Is customer data encrypted in transit, including TLS 1.2+?');

  const processed = processCsvQuestionnaire(tsv, DEFAULT_VAULT_TEMPLATES, { isPro: false, maxFreeRows: 15 });
  assert.equal(processed.totalQuestions, 2);
  assert.equal(processed.matchedCount, 2);
  assert.equal(processed.filledCount, 2);
  assert.equal(processed.lockedCount, 0);
});

test('extractVaultFromRows extracts cited Q&A entries from past questionnaires', () => {
  const pastRows = [
    ['Section', 'Vendor Security Question', 'Approved Response'],
    ['SOC2', 'Do you maintain an external SOC 2 Type II audit report?', 'Yes, audited annually by Big4 CPA firm.'],
    ['AI', 'Do you train foundation models on customer PII?', '[PRO LOCKED — skip]'],
    ['Backup', 'What is your RPO and RTO?', 'RPO <= 1 hour, RTO <= 4 hours across multi-AZ RDS.']
  ];
  const entries = extractVaultFromRows(pastRows, 'ACME_Q3_2026.xlsx');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].evidenceHint, 'ACME_Q3_2026.xlsx · Row 2');
  assert.equal(entries[1].evidenceHint, 'ACME_Q3_2026.xlsx · Row 4');
  assert.match(entries[0].answer, /Big4 CPA/);
});

test('processWorkbookSheets round-trips multi-sheet .xlsx via local SheetJS with global 15-row free gate vs Pro unlock', () => {
  const xlsxCode = fs.readFileSync(path.join(__dirname, '../vendor/xlsx.full.min.js'), 'utf8');
  const ctx = { window: {}, globalThis: {} };
  vm.createContext(ctx);
  vm.runInContext(xlsxCode, ctx);
  const XLSX = ctx.XLSX || ctx.window.XLSX;
  assert.ok(XLSX && XLSX.utils, 'Local SheetJS bundle loaded');

  const sheetA = [
    ['ID', 'Question'],
    ['1', 'Is customer data encrypted in transit using TLS 1.2+?'],
    ['2', 'How are databases encrypted at rest with AES-256?'],
    ['3', 'Do you hold a SOC 2 Type II report?'],
    ['4', 'Do employees use MFA and SAML SSO?'],
    ['5', 'How often do third-party firms run penetration tests?'],
    ['6', 'What is your breach notification SLA?'],
    ['7', 'Are you GDPR compliant with a DPA?'],
    ['8', 'What are your RPO and RTO disaster recovery targets?'],
    ['9', 'Do employees receive background checks and annual training?'],
    ['10', 'Do you train generative AI models on customer data?']
  ];
  const sheetB = [
    ['ID', 'Question'],
    ['11', 'How is multi-tenant data isolated?'],
    ['12', 'How are API keys and secrets stored?'],
    ['13', 'Do you enforce RBAC and least privilege?'],
    ['14', 'Are PRs peer-reviewed and scanned in CI/CD?'],
    ['15', 'Are laptops protected with MDM and EDR?'],
    ['16', 'How long are SIEM audit logs retained?'],
    ['17', 'Do you carry cyber liability insurance coverage?'],
    ['18', 'How is customer data deleted upon termination?']
  ];

  const srcWb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(srcWb, XLSX.utils.aoa_to_sheet(sheetA), 'Security');
  XLSX.utils.book_append_sheet(srcWb, XLSX.utils.aoa_to_sheet(sheetB), 'Compliance');
  const buf = XLSX.write(srcWb, { type: 'buffer', bookType: 'xlsx' });

  const readWb = XLSX.read(buf, { type: 'buffer' });
  const parsedSheets = readWb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json(readWb.Sheets[name], { header: 1, defval: '' })
  }));

  const freeRes = processWorkbookSheets(parsedSheets, DEFAULT_VAULT_TEMPLATES, { isPro: false, maxFreeRows: 15 });
  assert.equal(freeRes.totalQuestions, 18);
  assert.equal(freeRes.filledCount, 15);
  assert.equal(freeRes.lockedCount, 3);

  const proRes = processWorkbookSheets(parsedSheets, DEFAULT_VAULT_TEMPLATES, { isPro: true, maxFreeRows: 15 });
  assert.equal(proRes.filledCount, 18);
  assert.equal(proRes.lockedCount, 0);

  // Write Pro sheets back to .xlsx binary and verify re-read retains both sheets & Source Citation column
  const outWb = XLSX.utils.book_new();
  for (const s of proRes.sheets) {
    XLSX.utils.book_append_sheet(outWb, XLSX.utils.aoa_to_sheet(s.rows), s.name);
  }
  const outBuf = XLSX.write(outWb, { type: 'buffer', bookType: 'xlsx' });
  const finalWb = XLSX.read(outBuf, { type: 'buffer' });
  assert.deepEqual([...finalWb.SheetNames], ['Security', 'Compliance']);
  const compRows = XLSX.utils.sheet_to_json(finalWb.Sheets.Compliance, { header: 1, defval: '' });
  assert.ok(compRows[0].includes('TrustFill Answer'));
  assert.ok(compRows[0].includes('Source Citation'));
  assert.ok(String(compRows[8][2]).length > 10);
});

test('synthesizeGroundedAnswer supports OpenAI, Gemini, and strict anti-hallucination [NEEDS REVIEW]', async () => {
  const noKey = await synthesizeGroundedAnswer({ question: 'TLS?', topMatches: [] });
  assert.equal(noKey.ok, false);

  const noEvidence = await synthesizeGroundedAnswer({
    question: 'Do you support quantum key distribution?',
    topMatches: [],
    apiKey: 'sk-test'
  });
  assert.equal(noEvidence.ok, true);
  assert.equal(noEvidence.needsReview, true);
  assert.match(noEvidence.answer, /\[NEEDS REVIEW\]/);

  const openaiRes = await synthesizeGroundedAnswer({
    question: 'Do you enforce TLS 1.3?',
    topMatches: [{ id: 'enc', title: 'Encryption in Transit', answer: 'TLS 1.2+ enforced everywhere.', evidenceHint: 'ACME.xlsx · Row 2' }],
    provider: 'openai',
    apiKey: 'sk-test',
    fetchImpl: async (url, init) => {
      assert.match(url, /chat\/completions$/);
      const body = JSON.parse(init.body);
      assert.match(body.messages[1].content, /TLS 1\.2\+ enforced/);
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'Yes, TLS 1.2+ is enforced across all external endpoints.' } }] })
      };
    }
  });
  assert.equal(openaiRes.ok, true);
  assert.equal(openaiRes.needsReview, false);
  assert.match(openaiRes.citation, /ACME\.xlsx · Row 2/);

  const geminiRes = await synthesizeGroundedAnswer({
    question: 'Are you FedRAMP High authorized?',
    topMatches: [{ id: 'soc', title: 'SOC 2', answer: 'SOC 2 Type II audited.', evidenceHint: 'Default · soc2' }],
    provider: 'gemini',
    apiKey: 'AIza-test',
    fetchImpl: async (url) => {
      assert.match(url, /generateContent\?key=AIza-test/);
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: '[NEEDS REVIEW] Not covered in approved vault.' }] } }] })
      };
    }
  });
  assert.equal(geminiRes.ok, true);
  assert.equal(geminiRes.needsReview, true);
});

test('processWorkbookSheets picks Security/Compliance Question column ahead of Control ID column', () => {
  const sheets = [
    {
      name: 'Access & Encryption',
      rows: [
        ['Control ID', 'Security Question', 'Priority'],
        ['SIG-1.1', 'Is customer data encrypted in transit using TLS 1.2 or higher?', 'High'],
        ['SIG-1.2', 'How are production databases and automated backups encrypted at rest?', 'High']
      ]
    },
    {
      name: 'Governance & Privacy',
      rows: [
        ['Control ID', 'Compliance Question', 'Priority'],
        ['SIG-2.1', 'Do you hold a SOC 2 Type II report or ISO 27001 certification?', 'Critical']
      ]
    }
  ];
  const res = processWorkbookSheets(sheets, DEFAULT_VAULT_TEMPLATES, { isPro: false, maxFreeRows: 15 });
  assert.equal(res.totalQuestions, 3);
  assert.equal(res.matchedCount, 3);
  assert.equal(res.filledCount, 3);
  assert.match(res.results[0].question, /^Is customer data encrypted/);
  assert.match(res.results[2].question, /^Do you hold a SOC 2 Type II/);
});
