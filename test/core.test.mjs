import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_VAULT_TEMPLATES } from '../core/vault-templates.mjs';
import { matchQuestion, normalizeTabularInput, parseCsv, processCsvQuestionnaire } from '../core/matcher.mjs';
import { validateCreemLicense } from '../core/license.mjs';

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
