import { DEFAULT_VAULT_TEMPLATES } from './core/vault-templates.mjs?v=20261207b';
import {
  normalizeTabularInput,
  parseCsv,
  stringifyCsv
} from './core/matcher.mjs?v=20261207b';
import {
  extractVaultFromRows,
  processWorkbookSheets
} from './core/workbook.mjs?v=20261207b';
import { synthesizeGroundedAnswer } from './core/ai-byok.mjs?v=20261207b';
import { CREEM_DEFAULT_CONFIG, validateCreemLicense } from './core/license.mjs?v=20261207b';

const STORAGE_VAULT_KEY = 'trustfill_web_vault_v2';
const STORAGE_LIC_KEY = 'trustfill_web_license_v1';
const SESSION_AI_KEY = 'trustfill_byok_session_v1';

function buildSigLiteSampleSheets() {
  return [
    {
      name: 'Access & Encryption',
      rows: [
        ['Control ID', 'Security Question', 'Priority'],
        ['SIG-1.1', 'Is customer data encrypted in transit using TLS 1.2 or higher?', 'High'],
        ['SIG-1.2', 'How are production databases and automated backups encrypted at rest?', 'High'],
        ['SIG-1.3', 'Do you enforce multi-factor authentication (MFA) and SAML SSO for employees?', 'High'],
        ['SIG-1.4', 'Do you enforce RBAC and least-privilege access reviews?', 'Medium'],
        ['SIG-1.5', 'How are API keys, credentials, and application secrets stored?', 'High'],
        ['SIG-1.6', 'How is multi-tenant customer data logically isolated?', 'High'],
        ['SIG-1.7', 'Are employee workstations protected with MDM, EDR, and full-disk encryption?', 'Medium'],
        ['SIG-1.8', 'How long do you retain centralized audit and SIEM security logs?', 'Medium'],
        ['SIG-1.9', 'Where is customer production data hosted and do you support EU/US residency?', 'Medium']
      ]
    },
    {
      name: 'Governance & Privacy',
      rows: [
        ['Control ID', 'Compliance Question', 'Priority'],
        ['SIG-2.1', 'Do you hold a SOC 2 Type II report or ISO 27001 certification?', 'Critical'],
        ['SIG-2.2', 'How frequently do independent third-party firms run penetration tests?', 'High'],
        ['SIG-2.3', 'What is your security breach customer notification SLA in hours?', 'Critical'],
        ['SIG-2.4', 'Are you GDPR compliant and able to execute a Data Processing Addendum (DPA)?', 'High'],
        ['SIG-2.5', 'What are your RPO and RTO disaster recovery backup targets?', 'High'],
        ['SIG-2.6', 'Do employees complete background screening and annual security training?', 'Medium'],
        ['SIG-2.7', 'Do you train public or shared generative AI models on customer inputs?', 'Critical'],
        ['SIG-2.8', 'Are pull requests peer-reviewed and vulnerability-scanned in CI/CD before merge?', 'Medium'],
        ['SIG-2.9', 'Do you maintain cyber liability insurance coverage (COI)?', 'Medium'],
        ['SIG-2.10', 'How do you handle customer data deletion upon contract termination?', 'High']
      ]
    }
  ];
}

function loadVault() {
  try {
    const raw = localStorage.getItem(STORAGE_VAULT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_VAULT_TEMPLATES.map((e) => ({
    ...e,
    keywords: [...(e.keywords || [])],
    evidenceHint: e.evidenceHint || `Default Template · ${e.id}`
  }));
}

function saveVault(vault) {
  localStorage.setItem(STORAGE_VAULT_KEY, JSON.stringify(vault));
}

function loadLicenseState() {
  try {
    const raw = localStorage.getItem(STORAGE_LIC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.valid === 'boolean') return parsed;
    }
  } catch {
    // Ignore
  }
  return { valid: false, key: '', plan: 'free' };
}

function saveLicenseState(state) {
  localStorage.setItem(STORAGE_LIC_KEY, JSON.stringify(state));
}

let vaultEntries = loadVault();
let licenseState = loadLicenseState();
let activeWorkbookSheets = buildSigLiteSampleSheets();
let activeFilename = 'SIG_Lite_Sample.xlsx';
let lastProcessed = null;

const csvInput = document.getElementById('csvInput');
const fillStats = document.getElementById('fillStats');
const resultTbody = document.querySelector('#resultTable tbody');
const vaultTbody = document.querySelector('#vaultTable tbody');
const vaultCountEl = document.getElementById('vaultCount');
const planBadge = document.getElementById('planStatusBadge');
const licInput = document.getElementById('licenseKeyInput');
const activateBtn = document.getElementById('activateLicenseBtn');
const clearLicBtn = document.getElementById('clearLicenseBtn');
const licMsg = document.getElementById('licenseMsg');

const aiProviderEl = document.getElementById('aiProvider');
const aiBaseUrlEl = document.getElementById('aiBaseUrl');
const aiModelEl = document.getElementById('aiModel');
const aiApiKeyEl = document.getElementById('aiApiKey');
const byokStatusEl = document.getElementById('byokStatus');

function wireCheckout() {
  const proUrl = CREEM_DEFAULT_CONFIG.checkoutUrl;
  const teamUrl = CREEM_DEFAULT_CONFIG.teamCheckoutUrl || proUrl;
  const proBtn = document.getElementById('appProBtn');
  const teamBtn = document.getElementById('appTeamBtn');
  if (proBtn && proUrl) proBtn.href = proUrl;
  if (teamBtn && teamUrl) teamBtn.href = teamUrl;
}

function renderLicenseUi() {
  if (licenseState.valid) {
    planBadge.className = 'tag filled';
    planBadge.textContent = `${String(licenseState.plan || 'Pro').toUpperCase()} Unlocked · Unlimited Workbook`;
    licInput.value = licenseState.key || '';
    clearLicBtn.style.display = 'inline-flex';
  } else {
    planBadge.className = 'tag locked';
    planBadge.textContent = 'Free Tier · 15 answers / workbook';
    clearLicBtn.style.display = 'none';
  }
}

function getTargetSheetRef(sheetName) {
  return lastProcessed?.sheets.find((s) => s.name === sheetName);
}

function renderProcessedResults() {
  if (!lastProcessed) return;
  fillStats.textContent =
    `File: ${activeFilename} (${lastProcessed.sheets.length} sheet${lastProcessed.sheets.length > 1 ? 's' : ''}) · ` +
    `Questions: ${lastProcessed.totalQuestions} · Matched: ${lastProcessed.matchedCount} · Auto-Filled: ${lastProcessed.filledCount}` +
    (lastProcessed.lockedCount > 0 ? ` · Pro-Locked: ${lastProcessed.lockedCount} (activate Creem key above to unlock)` : '');

  resultTbody.innerHTML = '';
  for (const item of lastProcessed.results) {
    const tr = document.createElement('tr');

    const tdLoc = document.createElement('td');
    tdLoc.innerHTML = '';
    const sheetPill = document.createElement('div');
    sheetPill.style.fontWeight = '600';
    sheetPill.textContent = item.sheetName;
    const rowPill = document.createElement('div');
    rowPill.className = 'micro-note';
    rowPill.style.textAlign = 'left';
    rowPill.textContent = `Row ${item.rowIndex + 1}`;
    tdLoc.append(sheetPill, rowPill);

    const tdQ = document.createElement('td');
    tdQ.textContent = item.question;

    const tdStatus = document.createElement('td');
    const tag = document.createElement('span');
    tag.className = `tag ${item.status}`;
    tag.textContent =
      item.status === 'filled'
        ? `Filled (${Math.round(item.score * 100)}%)`
        : item.status === 'locked'
        ? 'Pro Locked'
        : 'Unmatched';
    tdStatus.appendChild(tag);

    if (item.citation) {
      const cite = document.createElement('div');
      cite.className = 'micro-note';
      cite.style.textAlign = 'left';
      cite.style.marginTop = '6px';
      cite.textContent = item.citation;
      tdStatus.appendChild(cite);
    }

    const tdAns = document.createElement('td');
    if (item.status === 'locked') {
      tdAns.textContent = 'Upgrade to TrustFill Pro ($29/mo) or enter a Creem License Key to unlock answer 16+.';
    } else {
      const box = document.createElement('textarea');
      box.rows = 2;
      box.className = 'cell-edit';
      const sh = getTargetSheetRef(item.sheetName);
      box.value = sh?.rows?.[item.rowIndex]?.[item.answerColIndex] ?? item.answer ?? '';
      box.addEventListener('input', () => {
        if (sh?.rows?.[item.rowIndex]) {
          sh.rows[item.rowIndex][item.answerColIndex] = box.value;
        }
        item.answer = box.value;
      });
      tdAns.appendChild(box);
    }

    tr.append(tdLoc, tdQ, tdStatus, tdAns);
    resultTbody.appendChild(tr);
  }
}

function runWorkbookFill() {
  lastProcessed = processWorkbookSheets(activeWorkbookSheets, vaultEntries, {
    isPro: Boolean(licenseState.valid),
    maxFreeRows: 15
  });
  renderProcessedResults();
}

function syncFromTextareaIfTyped() {
  const txt = csvInput.value.trim();
  if (!txt) return;
  const rows = parseCsv(normalizeTabularInput(txt));
  if (rows.length >= 2) {
    activeFilename = 'Pasted_Questionnaire.csv';
    activeWorkbookSheets = [{ name: 'Sheet1', rows }];
    runWorkbookFill();
  }
}

function readSheetsFromFile(file, callback) {
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const XLSX = window.XLSX;
      if (!XLSX) {
        fillStats.textContent = 'Error: SheetJS library not loaded.';
        return;
      }
      const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
      const sheets = wb.SheetNames.map((name) => ({
        name,
        rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' })
      }));
      callback(sheets);
    };
    reader.readAsArrayBuffer(file);
  } else {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      csvInput.value = text;
      const rows = parseCsv(normalizeTabularInput(text));
      callback([{ name: 'Sheet1', rows }]);
    };
    reader.readAsText(file);
  }
}

function exportFirstSheetCsv() {
  if (!lastProcessed) runWorkbookFill();
  const sheets = lastProcessed?.sheets || [];
  if (sheets.length === 1) return stringifyCsv(sheets[0].rows);
  const combined = [];
  for (const s of sheets) {
    combined.push([`=== SHEET: ${s.name} ===`]);
    combined.push(...s.rows);
  }
  return stringifyCsv(combined);
}

function downloadFilledXlsx() {
  if (!lastProcessed) runWorkbookFill();
  const XLSX = window.XLSX;
  if (!XLSX) return;
  const wb = XLSX.utils.book_new();
  for (const sheet of lastProcessed.sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet1');
  }
  const outName = activeFilename.replace(/\.(xlsx|xls|csv|tsv)$/i, '') + '-trustfill.xlsx';
  XLSX.writeFile(wb, outName);
}

function renderVault() {
  vaultCountEl.textContent = String(vaultEntries.length);
  vaultTbody.innerHTML = '';
  vaultEntries.forEach((entry, idx) => {
    const tr = document.createElement('tr');

    const tdCat = document.createElement('td');
    tdCat.textContent = entry.category || 'General';

    const tdTitle = document.createElement('td');
    const strong = document.createElement('div');
    strong.style.fontWeight = '600';
    strong.textContent = entry.title || '';
    const kw = document.createElement('div');
    kw.className = 'micro-note';
    kw.style.textAlign = 'left';
    kw.textContent = entry.evidenceHint ? `${entry.evidenceHint} · ${(entry.keywords || []).slice(0, 6).join(', ')}` : (entry.keywords || []).join(', ');
    tdTitle.append(strong, kw);

    const tdAns = document.createElement('td');
    const ta = document.createElement('textarea');
    ta.rows = 2;
    ta.className = 'cell-edit';
    ta.value = entry.answer || '';
    ta.addEventListener('change', () => {
      vaultEntries[idx].answer = ta.value;
      saveVault(vaultEntries);
    });
    tdAns.appendChild(ta);

    const tdAct = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn secondary';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      vaultEntries.splice(idx, 1);
      saveVault(vaultEntries);
      renderVault();
    });
    tdAct.appendChild(delBtn);

    tr.append(tdCat, tdTitle, tdAns, tdAct);
    vaultTbody.appendChild(tr);
  });
}

// Tabs
document.querySelectorAll('.app-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.app-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.app-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`panel-${btn.dataset.panel}`).classList.add('active');
  });
});

// Drag & Drop / File Upload
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
function handleWorkbookFile(file) {
  if (!file) return;
  activeFilename = file.name;
  readSheetsFromFile(file, (sheets) => {
    activeWorkbookSheets = sheets;
    runWorkbookFill();
  });
}
fileInput.addEventListener('change', (e) => handleWorkbookFile(e.target.files?.[0]));
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  handleWorkbookFile(e.dataTransfer?.files?.[0]);
});

csvInput.addEventListener('paste', () => {
  setTimeout(syncFromTextareaIfTyped, 50);
});

// Actions
document.getElementById('loadSigSampleBtn').addEventListener('click', () => {
  activeFilename = 'SIG_Lite_Sample.xlsx';
  activeWorkbookSheets = buildSigLiteSampleSheets();
  csvInput.value = '';
  runWorkbookFill();
});
document.getElementById('autoFillBtn').addEventListener('click', () => {
  if (csvInput.value.trim()) {
    syncFromTextareaIfTyped();
  } else {
    runWorkbookFill();
  }
});
document.getElementById('downloadXlsxBtn').addEventListener('click', downloadFilledXlsx);
document.getElementById('downloadCsvBtn').addEventListener('click', () => {
  const blob = new Blob([exportFirstSheetCsv()], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = activeFilename.replace(/\.(xlsx|xls|csv|tsv)$/i, '') + '-trustfill.csv';
  a.click();
  URL.revokeObjectURL(url);
});
document.getElementById('copyCsvBtn').addEventListener('click', async () => {
  await navigator.clipboard?.writeText(exportFirstSheetCsv());
  const btn = document.getElementById('copyCsvBtn');
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy CSV'; }, 1500);
});

// Optional BYOK Grounded AI Synthesis
try {
  const savedAi = JSON.parse(sessionStorage.getItem(SESSION_AI_KEY) || '{}');
  if (savedAi.provider) aiProviderEl.value = savedAi.provider;
  if (savedAi.baseUrl) aiBaseUrlEl.value = savedAi.baseUrl;
  if (savedAi.model) aiModelEl.value = savedAi.model;
  if (savedAi.apiKey) aiApiKeyEl.value = savedAi.apiKey;
} catch {
  // Ignore
}

[aiProviderEl, aiBaseUrlEl, aiModelEl, aiApiKeyEl].forEach((el) => {
  el.addEventListener('change', () => {
    try {
      sessionStorage.setItem(
        SESSION_AI_KEY,
        JSON.stringify({
          provider: aiProviderEl.value,
          baseUrl: aiBaseUrlEl.value.trim(),
          model: aiModelEl.value.trim(),
          apiKey: aiApiKeyEl.value.trim()
        })
      );
    } catch {
      // Ignore
    }
  });
});

document.getElementById('runByokBtn').addEventListener('click', async () => {
  if (!lastProcessed) runWorkbookFill();
  const key = aiApiKeyEl.value.trim();
  if (!key) {
    byokStatusEl.textContent = 'Please enter your OpenAI, DeepSeek, or Gemini API key first (kept in sessionStorage only).';
    return;
  }
  const targets = lastProcessed.results.filter((r) => r.status === 'unmatched' || (r.status === 'filled' && r.score < 0.35));
  if (targets.length === 0) {
    byokStatusEl.textContent = 'All rows already matched with >=35% vault confidence.';
    return;
  }
  byokStatusEl.textContent = `Synthesizing ${targets.length} unmatched/low-confidence row(s) with vault citations...`;
  let updated = 0;
  for (const item of targets) {
    const res = await synthesizeGroundedAnswer({
      question: item.question,
      topMatches: item.topMatches,
      provider: aiProviderEl.value,
      apiKey: key,
      model: aiModelEl.value.trim(),
      baseUrl: aiBaseUrlEl.value.trim()
    });
    if (!res.ok) {
      byokStatusEl.textContent = `Stopped: ${res.error}`;
      break;
    }
    const sh = getTargetSheetRef(item.sheetName);
    if (sh?.rows?.[item.rowIndex]) {
      sh.rows[item.rowIndex][item.answerColIndex] = res.answer;
      sh.rows[item.rowIndex][item.confColIndex] = res.needsReview ? 'ai-needs-review' : 'ai-grounded';
      sh.rows[item.rowIndex][item.citeColIndex] = res.citation;
    }
    item.answer = res.answer;
    item.status = res.needsReview ? 'unmatched' : 'filled';
    item.score = res.needsReview ? 0 : 0.75;
    item.citation = res.citation || 'No vault evidence';
    updated += 1;
  }
  renderProcessedResults();
  byokStatusEl.textContent = `Completed BYOK Grounded AI pass across ${updated} row(s).`;
});

// Vault Import from Past Completed Questionnaire (.xlsx / .csv)
document.getElementById('importPastInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  readSheetsFromFile(file, (sheets) => {
    let added = 0;
    const existingKeys = new Set(vaultEntries.map((v) => `${v.title.toLowerCase()}::${v.answer.toLowerCase()}`));
    for (const s of sheets) {
      const extracted = extractVaultFromRows(s.rows, `${file.name} (${s.name})`);
      for (const entry of extracted) {
        const k = `${entry.title.toLowerCase()}::${entry.answer.toLowerCase()}`;
        if (!existingKeys.has(k)) {
          existingKeys.add(k);
          vaultEntries.unshift(entry);
          added += 1;
        }
      }
    }
    saveVault(vaultEntries);
    renderVault();
    runWorkbookFill();
    alert(`Imported ${added} cited Q&A entries from ${file.name} into your local Compliance Vault.`);
  });
});

document.getElementById('addVaultBtn').addEventListener('click', () => {
  const category = document.getElementById('vCategory').value.trim() || 'Custom';
  const title = document.getElementById('vTitle').value.trim();
  const keywords = document.getElementById('vKeywords').value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const answer = document.getElementById('vAnswer').value.trim();
  if (!title || !answer) return;
  vaultEntries.unshift({
    id: `custom-${Date.now()}`,
    category,
    title,
    keywords: keywords.length ? keywords : title.toLowerCase().split(/\s+/).slice(0, 5),
    answer,
    evidenceHint: 'Custom Vault Entry'
  });
  saveVault(vaultEntries);
  renderVault();
  document.getElementById('vTitle').value = '';
  document.getElementById('vKeywords').value = '';
  document.getElementById('vAnswer').value = '';
});
document.getElementById('exportVaultBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(vaultEntries, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'trustfill-vault.json';
  a.click();
  URL.revokeObjectURL(url);
});
document.getElementById('importVaultInput').addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const arr = JSON.parse(String(r.result || '[]'));
      if (Array.isArray(arr) && arr.length > 0) {
        vaultEntries = arr;
        saveVault(vaultEntries);
        renderVault();
      }
    } catch {
      // Ignore
    }
  };
  r.readAsText(f);
});
document.getElementById('resetVaultBtn').addEventListener('click', () => {
  vaultEntries = DEFAULT_VAULT_TEMPLATES.map((e) => ({
    ...e,
    keywords: [...(e.keywords || [])],
    evidenceHint: e.evidenceHint || `Default Template · ${e.id}`
  }));
  saveVault(vaultEntries);
  renderVault();
  runWorkbookFill();
});

// Creem License validation
activateBtn.addEventListener('click', async () => {
  const key = licInput.value.trim();
  licMsg.textContent = 'Validating with Creem...';
  const res = await validateCreemLicense(key, 'trustfill-web');
  if (res.valid) {
    licenseState = { valid: true, key, plan: res.plan || 'pro' };
    saveLicenseState(licenseState);
    licMsg.textContent = 'License active — unlimited multi-sheet .xlsx fills unlocked.';
    renderLicenseUi();
    runWorkbookFill();
  } else {
    licMsg.textContent = res.error || 'Invalid license key.';
  }
});
clearLicBtn.addEventListener('click', () => {
  licenseState = { valid: false, key: '', plan: 'free' };
  saveLicenseState(licenseState);
  licInput.value = '';
  licMsg.textContent = 'Reverted to Starter Free tier.';
  renderLicenseUi();
  runWorkbookFill();
});

wireCheckout();
renderLicenseUi();
renderVault();
runWorkbookFill();
