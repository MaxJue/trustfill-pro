/**
 * Deterministic semantic-token + synonym compliance questionnaire matcher
 * and RFC-4180 CSV parser / gated batch processor.
 */

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for',
  'from', 'has', 'have', 'how', 'in', 'into', 'is', 'it', 'its', 'of', 'on',
  'or', 'our', 'per', 'please', 'provide', 'describe', 'explain', 'that', 'the',
  'their', 'this', 'to', 'use', 'using', 'we', 'what', 'when', 'where', 'which',
  'who', 'will', 'with', 'you', 'your', 'any', 'all', 'organization', 'company',
  'vendor', 'system', 'systems', 'customer', 'data', 'run', 'conduct', 'conducted',
  'perform', 'performed', 'frequently', 'often', 'share', 'latest', 'current',
  'able', 'firms', 'firm', 'external'
]);

const SYNONYMS = new Map([
  ['2fa', 'mfa'],
  ['twofactor', 'mfa'],
  ['multifactor', 'mfa'],
  ['authenticator', 'mfa'],
  ['saml', 'sso'],
  ['oidc', 'sso'],
  ['single', 'sso'],
  ['pentest', 'penetration'],
  ['pentesting', 'penetration'],
  ['testing', 'test'],
  ['tests', 'test'],
  ['vuln', 'vulnerability'],
  ['vulnerabilities', 'vulnerability'],
  ['cve', 'vulnerability'],
  ['encrypt', 'encrypted'],
  ['encryption', 'encrypted'],
  ['cryptographic', 'encrypted'],
  ['cipher', 'encrypted'],
  ['ssl', 'tls'],
  ['https', 'tls'],
  ['flight', 'transit'],
  ['motion', 'transit'],
  ['storage', 'rest'],
  ['disk', 'rest'],
  ['database', 'rest'],
  ['breach', 'incident'],
  ['compromise', 'incident'],
  ['notify', 'notification'],
  ['purge', 'deletion'],
  ['erase', 'deletion'],
  ['erasure', 'deletion'],
  ['delete', 'deletion'],
  ['dispose', 'deletion'],
  ['backups', 'backup'],
  ['failover', 'recovery'],
  ['resilience', 'recovery'],
  ['continuity', 'bcdp'],
  ['bcdr', 'bcdp'],
  ['dr', 'recovery'],
  ['logging', 'logs'],
  ['audit', 'audit'],
  ['siem', 'logs'],
  ['monitoring', 'logs'],
  ['train', 'training'],
  ['llm', 'ai'],
  ['generative', 'ai'],
  ['ml', 'ai'],
  ['subprocessors', 'subprocessor'],
  ['suppliers', 'vendor'],
  ['thirdparty', 'vendor'],
  ['screened', 'background'],
  ['screening', 'background'],
  ['laptops', 'endpoint'],
  ['workstations', 'endpoint'],
  ['mdm', 'endpoint'],
  ['edr', 'endpoint'],
  ['filevault', 'endpoint'],
  ['bitlocker', 'endpoint'],
  ['secrets', 'secret'],
  ['credentials', 'secret'],
  ['apikey', 'secret'],
  ['tokens', 'secret'],
  ['tenant', 'isolation'],
  ['multitenant', 'isolation'],
  ['segregated', 'isolation'],
  ['segregation', 'isolation'],
  ['partitioned', 'isolation'],
  ['coi', 'insurance'],
  ['coverage', 'insurance'],
  ['gdpr', 'gdpr'],
  ['dpa', 'gdpr'],
  ['scc', 'gdpr'],
  ['sccs', 'gdpr'],
  ['soc2', 'soc'],
  ['iso27001', 'iso'],
  ['27001', 'iso'],
  ['rbac', 'privilege'],
  ['leastprivilege', 'privilege'],
  ['permissions', 'privilege'],
  ['residency', 'hosting'],
  ['region', 'hosting'],
  ['sovereignty', 'hosting'],
  ['sdlc', 'review'],
  ['cicd', 'review'],
  ['pr', 'review']
]);

export function normalizeText(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/soc\s*2/g, 'soc2')
    .replace(/iso\s*27001/g, 'iso27001')
    .replace(/two[\s-]*factor/g, 'twofactor')
    .replace(/multi[\s-]*factor/g, 'multifactor')
    .replace(/least[\s-]*privilege/g, 'leastprivilege')
    .replace(/multi[\s-]*tenant/g, 'multitenant')
    .replace(/third[\s-]*party/g, 'thirdparty')
    .replace(/api[\s-]*key(s)?/g, 'apikey')
    .replace(/ci\s*\/\s*cd/g, 'cicd')
    .replace(/[^a-z0-9\s]/g, ' ');
}

export function tokenize(input, { keepStopWords = false } = {}) {
  const words = normalizeText(input).split(/\s+/).filter(Boolean);
  const tokens = new Set();
  for (const raw of words) {
    if (!keepStopWords && STOP_WORDS.has(raw)) continue;
    const mapped = SYNONYMS.get(raw) || raw;
    tokens.add(mapped);
    if (mapped.endsWith('s') && mapped.length > 4) {
      const singular = mapped.slice(0, -1);
      tokens.add(SYNONYMS.get(singular) || singular);
    }
  }
  return tokens;
}

/**
 * Match a single questionnaire question against vault entries.
 * Returns ranked result with confidence [0..1] and boolean `matched`.
 */
export function matchQuestion(question, vaultEntries = [], options = {}) {
  const minScore = options.minScore ?? 0.24;
  const qText = String(question || '').trim();
  if (!qText || !Array.isArray(vaultEntries) || vaultEntries.length === 0) {
    return { matched: false, score: 0, confidence: 'none', entry: null, answer: '', evidenceHint: '' };
  }

  const qTokens = tokenize(qText);
  if (qTokens.size === 0) {
    return { matched: false, score: 0, confidence: 'none', entry: null, answer: '', evidenceHint: '' };
  }

  let bestEntry = null;
  let bestScore = 0;

  for (const entry of vaultEntries) {
    if (!entry || !entry.answer) continue;
    const refQuestionTokens = tokenize(entry.question || '');
    const keywordTokens = tokenize((entry.keywords || []).join(' '));
    const categoryTokens = tokenize(entry.category || '');

    let weightedHits = 0;
    let totalWeight = 0;

    for (const kw of keywordTokens) {
      totalWeight += 1.6;
      if (qTokens.has(kw)) weightedHits += 1.6;
    }
    for (const rq of refQuestionTokens) {
      if (keywordTokens.has(rq)) continue;
      totalWeight += 1.0;
      if (qTokens.has(rq)) weightedHits += 1.0;
    }
    for (const cat of categoryTokens) {
      if (qTokens.has(cat)) weightedHits += 0.6;
    }

    if (totalWeight === 0) continue;

    // Combine query coverage and vault entry coverage so short questions still score high.
    let qMatchedCount = 0;
    for (const qt of qTokens) {
      if (keywordTokens.has(qt) || refQuestionTokens.has(qt) || categoryTokens.has(qt)) {
        qMatchedCount += 1;
      }
    }
    const queryRecall = qMatchedCount / qTokens.size;
    const entryRecall = Math.min(1, weightedHits / Math.max(totalWeight * 0.45, 1));
    const score = Number((0.62 * queryRecall + 0.38 * entryRecall).toFixed(4));

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (!bestEntry || bestScore < minScore) {
    return {
      matched: false,
      score: bestScore,
      confidence: 'low',
      entry: null,
      answer: '',
      evidenceHint: ''
    };
  }

  const confidence = bestScore >= 0.55 ? 'high' : bestScore >= 0.35 ? 'medium' : 'low';
  return {
    matched: true,
    score: bestScore,
    confidence,
    entry: bestEntry,
    answer: bestEntry.answer,
    evidenceHint: bestEntry.evidenceHint || ''
  };
}

/**
 * Convert tab-separated values (pasted from Excel/Google Sheets) to RFC-4180 CSV.
 * Leaves standard CSV text untouched.
 */
export function normalizeTabularInput(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  const firstNonEmpty = lines.find((l) => l.trim() !== '') || '';
  if (!firstNonEmpty.includes('\t')) {
    return text;
  }
  const rows = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    rows.push(line.split('\t').map((cell) => cell.trim()));
  }
  return stringifyCsv(rows);
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes, and newlines inside quotes.
 */
export function parseCsv(text) {
  const input = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => String(cell).trim() !== ''));
}

export function stringifyCsv(rows) {
  const escapeCell = (val) => {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return rows.map((row) => row.map(escapeCell).join(',')).join('\n');
}

function detectColumnIndex(headers, patterns, fallback = -1) {
  for (let i = 0; i < headers.length; i += 1) {
    const h = String(headers[i] || '').trim().toLowerCase();
    if (patterns.some((rx) => rx.test(h))) return i;
  }
  return fallback;
}

/**
 * Fill a security questionnaire CSV using the user's vault.
 * Free mode fills up to `maxFreeRows` matched rows (default 15); Pro unlocks all rows.
 */
export function processCsvQuestionnaire(csvText, vaultEntries = [], options = {}) {
  const isPro = Boolean(options.isPro);
  const maxFreeRows = options.maxFreeRows ?? 15;
  const minScore = options.minScore ?? 0.24;

  const parsed = parseCsv(normalizeTabularInput(csvText));
  if (parsed.length === 0) {
    return {
      headers: [],
      rows: [],
      outputCsv: '',
      totalQuestions: 0,
      matchedCount: 0,
      filledCount: 0,
      lockedCount: 0,
      results: []
    };
  }

  const headers = [...parsed[0]];
  const qCol = detectColumnIndex(headers, [/question/, /prompt/, /control/, /requirement/, /inquiry/, /item/], 0);
  let aCol = detectColumnIndex(headers, [/^answer/, /response/, /vendor.*reply/, /comment/], -1);
  if (aCol === -1) {
    headers.push('TrustFill Answer');
    aCol = headers.length - 1;
  }
  let confCol = detectColumnIndex(headers, [/confidence/, /match.*score/], -1);
  if (confCol === -1) {
    headers.push('Match Confidence');
    confCol = headers.length - 1;
  }

  const outputRows = [headers];
  const results = [];
  let totalQuestions = 0;
  let matchedCount = 0;
  let filledCount = 0;
  let lockedCount = 0;

  for (let r = 1; r < parsed.length; r += 1) {
    const row = [...parsed[r]];
    while (row.length < headers.length) row.push('');

    const questionText = String(row[qCol] || '').trim();
    if (!questionText) {
      outputRows.push(row);
      continue;
    }

    totalQuestions += 1;
    const match = matchQuestion(questionText, vaultEntries, { minScore });

    if (match.matched) {
      matchedCount += 1;
      const canFill = isPro || filledCount < maxFreeRows;
      if (canFill) {
        row[aCol] = match.answer;
        row[confCol] = `${match.confidence} (${Math.round(match.score * 100)}%)`;
        filledCount += 1;
        results.push({ rowIndex: r, question: questionText, status: 'filled', ...match });
      } else {
        row[aCol] = '[PRO LOCKED — Upgrade to TrustFill Pro to auto-fill beyond 15 answers]';
        row[confCol] = `${match.confidence} (locked)`;
        lockedCount += 1;
        results.push({ rowIndex: r, question: questionText, status: 'locked', ...match });
      }
    } else {
      row[confCol] = 'no-match';
      results.push({ rowIndex: r, question: questionText, status: 'unmatched', ...match });
    }

    outputRows.push(row);
  }

  return {
    headers,
    rows: outputRows,
    outputCsv: stringifyCsv(outputRows),
    totalQuestions,
    matchedCount,
    filledCount,
    lockedCount,
    results
  };
}
