import { matchQuestion, tokenize } from './matcher.mjs';

const QUESTION_HEADER_PATTERNS = [/question/, /prompt/, /requirement/, /inquiry/, /description/, /item/, /control/];
const ANSWER_HEADER_PATTERNS = [/^answer/, /response/, /vendor.*reply/, /reply/, /comment/, /details/];
const CONF_HEADER_PATTERNS = [/confidence/, /match.*score/];
const CITE_HEADER_PATTERNS = [/citation/, /source/, /evidence/];
const ID_LIKE_HEADER_RX = /(?:^|[\s_-])(id|code|#|no\.?|num|number)(?:$|[\s_-])/;

function detectHeaderColumn(headers, patterns, fallback = -1, { preferNonId = false } = {}) {
  const normalized = headers.map((h) => String(h || '').trim().toLowerCase());
  if (preferNonId) {
    for (const rx of patterns) {
      for (let i = 0; i < normalized.length; i += 1) {
        const h = normalized[i];
        if (h && rx.test(h) && !ID_LIKE_HEADER_RX.test(h)) return i;
      }
    }
  }
  for (const rx of patterns) {
    for (let i = 0; i < normalized.length; i += 1) {
      const h = normalized[i];
      if (h && rx.test(h)) return i;
    }
  }
  return fallback;
}

function findHeaderRowIndex(rows) {
  let firstNonEmpty = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const row = rows[i] || [];
    const nonEmptyCount = row.filter((c) => String(c ?? '').trim() !== '').length;
    if (nonEmptyCount === 0) continue;
    if (firstNonEmpty === -1) firstNonEmpty = i;
    const qIdx = detectHeaderColumn(row, QUESTION_HEADER_PATTERNS, -1);
    const aIdx = detectHeaderColumn(row, ANSWER_HEADER_PATTERNS, -1);
    if (qIdx !== -1 || aIdx !== -1 || nonEmptyCount >= 2) {
      return i;
    }
  }
  return firstNonEmpty;
}

/**
 * Extract reusable compliance vault entries with exact row citations from a past completed questionnaire.
 */
export function extractVaultFromRows(rows = [], sourceLabel = 'Past Questionnaire') {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headerIdx = findHeaderRowIndex(rows);
  if (headerIdx === -1 || headerIdx >= rows.length - 1) return [];

  const headers = rows[headerIdx].map((c) => String(c ?? '').trim());
  const qCol = detectHeaderColumn(headers, QUESTION_HEADER_PATTERNS, 0, { preferNonId: true });
  let aCol = detectHeaderColumn(headers, ANSWER_HEADER_PATTERNS, -1);
  if (aCol === -1) {
    aCol = qCol + 1 < headers.length ? qCol + 1 : -1;
  }
  if (aCol === -1 || aCol === qCol) return [];

  const catCol = detectHeaderColumn(headers, [/category/, /domain/, /section/, /topic/], -1);
  const entries = [];
  const seen = new Set();

  for (let r = headerIdx + 1; r < rows.length; r += 1) {
    const row = rows[r] || [];
    const qText = String(row[qCol] ?? '').trim();
    const aText = String(row[aCol] ?? '').trim();
    if (!qText || !aText) continue;
    if (/^\[PRO LOCKED/i.test(aText) || /^\[NEEDS REVIEW\]/i.test(aText)) continue;

    const dedupKey = `${qText.toLowerCase()}::${aText.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const category = catCol !== -1 ? (String(row[catCol] ?? '').trim() || 'Imported') : 'Imported';
    const kw = Array.from(new Set(tokenize(qText))).slice(0, 12);
    entries.push({
      id: `imp-${entries.length + 1}-${r + 1}`,
      category,
      title: qText.slice(0, 140),
      keywords: kw,
      answer: aText,
      evidenceHint: `${sourceLabel} · Row ${r + 1}`
    });
  }

  return entries;
}

/**
 * Return top-K vault matches with non-zero lexical overlap for grounded AI context.
 */
export function findTopMatches(questionText, vaultEntries = [], topK = 3) {
  const scored = [];
  for (const entry of vaultEntries) {
    const m = matchQuestion(questionText, [entry], { minScore: 0.05 });
    if (m.matched) {
      scored.push({
        id: entry.id,
        category: entry.category || '',
        title: entry.title || '',
        answer: entry.answer || '',
        evidenceHint: entry.evidenceHint || entry.title || entry.id,
        score: m.score
      });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

/**
 * Process multi-sheet workbooks ({ name, rows }[]) against a compliance vault with a global free-tier cap.
 */
export function processWorkbookSheets(sheetList = [], vaultEntries = [], options = {}) {
  const isPro = Boolean(options.isPro);
  const maxFreeRows = options.maxFreeRows ?? 15;
  const minScore = options.minScore ?? 0.24;

  const outSheets = [];
  const results = [];
  let totalQuestions = 0;
  let matchedCount = 0;
  let filledCount = 0;
  let lockedCount = 0;

  for (const sheet of sheetList) {
    const name = String(sheet?.name || 'Sheet1');
    const rawRows = Array.isArray(sheet?.rows) ? sheet.rows : [];
    if (rawRows.length === 0) {
      outSheets.push({ name, rows: [] });
      continue;
    }

    const headerIdx = findHeaderRowIndex(rawRows);
    if (headerIdx === -1) {
      outSheets.push({ name, rows: rawRows.map((r) => [...r]) });
      continue;
    }

    const outRows = rawRows.map((r) => (Array.isArray(r) ? r.map((c) => (c == null ? '' : String(c))) : []));
    const headers = outRows[headerIdx];
    const qCol = detectHeaderColumn(headers, QUESTION_HEADER_PATTERNS, 0, { preferNonId: true });

    let aCol = detectHeaderColumn(headers, ANSWER_HEADER_PATTERNS, -1);
    if (aCol === -1) {
      headers.push('TrustFill Answer');
      aCol = headers.length - 1;
    }
    let confCol = detectHeaderColumn(headers, CONF_HEADER_PATTERNS, -1);
    if (confCol === -1) {
      headers.push('Match Confidence');
      confCol = headers.length - 1;
    }
    let citeCol = detectHeaderColumn(headers, CITE_HEADER_PATTERNS, -1);
    if (citeCol === -1) {
      headers.push('Source Citation');
      citeCol = headers.length - 1;
    }

    for (let r = headerIdx + 1; r < outRows.length; r += 1) {
      const row = outRows[r];
      while (row.length < headers.length) row.push('');

      const qText = String(row[qCol] || '').trim();
      if (!qText) continue;

      totalQuestions += 1;
      const match = matchQuestion(qText, vaultEntries, { minScore });
      const topMatches = findTopMatches(qText, vaultEntries, 3);

      if (match.matched) {
        matchedCount += 1;
        const citation = match.evidenceHint || match.entry?.title || match.entry?.id || 'Vault Match';
        const canFill = isPro || filledCount < maxFreeRows;
        if (canFill) {
          row[aCol] = match.answer;
          row[confCol] = `${match.confidence} (${Math.round(match.score * 100)}%)`;
          row[citeCol] = citation;
          filledCount += 1;
          results.push({
            sheetName: name,
            rowIndex: r,
            question: qText,
            status: 'filled',
            answer: match.answer,
            score: match.score,
            confidence: match.confidence,
            citation,
            topMatches,
            answerColIndex: aCol,
            confColIndex: confCol,
            citeColIndex: citeCol
          });
        } else {
          row[aCol] = `[PRO LOCKED — Upgrade to TrustFill Pro to auto-fill beyond ${maxFreeRows} answers]`;
          row[confCol] = `${match.confidence} (locked)`;
          row[citeCol] = citation;
          lockedCount += 1;
          results.push({
            sheetName: name,
            rowIndex: r,
            question: qText,
            status: 'locked',
            answer: '',
            score: match.score,
            confidence: match.confidence,
            citation,
            topMatches,
            answerColIndex: aCol,
            confColIndex: confCol,
            citeColIndex: citeCol
          });
        }
      } else {
        row[confCol] = 'no-match';
        row[citeCol] = '';
        results.push({
          sheetName: name,
          rowIndex: r,
          question: qText,
          status: 'unmatched',
          answer: '',
          score: match.score,
          confidence: 'none',
          citation: '',
          topMatches,
          answerColIndex: aCol,
          confColIndex: confCol,
          citeColIndex: citeCol
        });
      }
    }

    outSheets.push({ name, rows: outRows });
  }

  return {
    sheets: outSheets,
    totalQuestions,
    matchedCount,
    filledCount,
    lockedCount,
    results
  };
}
