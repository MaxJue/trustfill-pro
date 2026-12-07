import { DEFAULT_VAULT_TEMPLATES } from './core/vault-templates.mjs';
import {
  normalizeTabularInput,
  parseCsv,
  processCsvQuestionnaire,
  stringifyCsv
} from './core/matcher.mjs';
import { CREEM_DEFAULT_CONFIG, validateCreemLicense } from './core/license.mjs';

const STORAGE_VAULT_KEY = 'trustfill_web_vault_v1';
const STORAGE_LIC_KEY = 'trustfill_web_license_v1';

const SAMPLE_18_CSV = [
  'ID,Question,Category',
  '1,"Is customer data encrypted in transit using TLS 1.2 or higher?",Encryption',
  '2,"How are databases and automated backups encrypted at rest?",Encryption',
  '3,"Do you hold a SOC 2 Type II report or ISO 27001 certification?",Compliance',
  '4,"Do you enforce MFA and SAML SSO for workforce access?",IAM',
  '5,"How often do independent third-party firms run penetration tests?",AppSec',
  '6,"What is your security breach customer notification SLA in hours?",Incident Response',
  '7,"Are you GDPR compliant and able to execute a Data Processing Addendum (DPA)?",Privacy',
  '8,"What are your RPO and RTO disaster recovery backup targets?",BCDR',
  '9,"Do employees complete background screening and annual security training?",HR',
  '10,"Do you train public or shared generative AI models on customer inputs?",AI',
  '11,"How is multi-tenant customer data isolated logically?",Architecture',
  '12,"How are API keys, credentials, and secrets stored?",AppSec',
  '13,"Do you enforce RBAC and least-privilege access reviews?",IAM',
  '14,"Are pull requests peer-reviewed and scanned in CI/CD before merge?",SDLC',
  '15,"Are employee laptops protected with MDM, EDR, and full-disk encryption?",Endpoint',
  '16,"How long do you retain audit and SIEM security logs?",Logging',
  '17,"Do you maintain cyber liability insurance coverage (COI)?",Governance',
  '18,"How do you handle customer data deletion upon contract termination?",Privacy'
].join('\n');

function loadVault() {
  try {
    const raw = localStorage.getItem(STORAGE_VAULT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fall back to default vault
  }
  return DEFAULT_VAULT_TEMPLATES.map((e) => ({ ...e, keywords: [...(e.keywords || [])] }));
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
    // Ignore storage error
  }
  return { valid: false, key: '', plan: 'free' };
}

function saveLicenseState(state) {
  localStorage.setItem(STORAGE_LIC_KEY, JSON.stringify(state));
}

let vaultEntries = loadVault();
let licenseState = loadLicenseState();
let currentRows = [];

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
    planBadge.textContent = `${String(licenseState.plan || 'Pro').toUpperCase()} Unlocked · Unlimited Fills`;
    licInput.value = licenseState.key || '';
    clearLicBtn.style.display = 'inline-flex';
  } else {
    planBadge.className = 'tag locked';
    planBadge.textContent = 'Free Tier · 15 answers / run';
    clearLicBtn.style.display = 'none';
  }
}

function runAutoFill() {
  const normalized = normalizeTabularInput(csvInput.value);
  const res = processCsvQuestionnaire(normalized, vaultEntries, {
    isPro: Boolean(licenseState.valid),
    maxFreeRows: 15
  });

  currentRows = res.rows.map((r) => [...r]);
  fillStats.textContent =
    `Questions: ${res.totalQuestions} · Matched: ${res.matchedCount} · Auto-Filled: ${res.filledCount}` +
    (res.lockedCount > 0 ? ` · Pro-Locked: ${res.lockedCount} (activate Creem key above to unlock)` : '');

  resultTbody.innerHTML = '';
  const headers = res.headers || [];
  const ansCol = Math.max(0, headers.indexOf('TrustFill Answer'));
  const altAnsCol = ansCol !== -1 ? ansCol : Math.max(0, headers.findIndex((h) => /answer|response|reply/i.test(h)));

  for (const item of res.results) {
    const tr = document.createElement('tr');
    const tdIdx = document.createElement('td');
    tdIdx.textContent = String(item.rowIndex);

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

    const tdAns = document.createElement('td');
    if (item.status === 'locked') {
      tdAns.textContent = 'Upgrade to TrustFill Pro ($29/mo) or enter a valid Creem License Key to unlock row 16+.';
    } else {
      const box = document.createElement('textarea');
      box.rows = 2;
      box.className = 'cell-edit';
      box.value = item.status === 'filled' ? item.answer : (currentRows[item.rowIndex]?.[altAnsCol] || '');
      box.addEventListener('input', () => {
        if (currentRows[item.rowIndex] && altAnsCol >= 0) {
          currentRows[item.rowIndex][altAnsCol] = box.value;
        }
      });
      tdAns.appendChild(box);
    }

    tr.append(tdIdx, tdQ, tdStatus, tdAns);
    resultTbody.appendChild(tr);
  }
}

function getExportCsv() {
  if (!currentRows.length) runAutoFill();
  return stringifyCsv(currentRows);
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
    kw.textContent = (entry.keywords || []).join(', ');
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

// File upload & drag-drop
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
function loadFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    csvInput.value = String(reader.result || '');
    runAutoFill();
  };
  reader.readAsText(file);
}
fileInput.addEventListener('change', (e) => loadFile(e.target.files?.[0]));
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  loadFile(e.dataTransfer?.files?.[0]);
});

// Actions
document.getElementById('loadSampleBtn').addEventListener('click', () => {
  csvInput.value = SAMPLE_18_CSV;
  runAutoFill();
});
document.getElementById('autoFillBtn').addEventListener('click', runAutoFill);
document.getElementById('copyCsvBtn').addEventListener('click', async () => {
  await navigator.clipboard?.writeText(getExportCsv());
  const btn = document.getElementById('copyCsvBtn');
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy Output CSV'; }, 1500);
});
document.getElementById('downloadCsvBtn').addEventListener('click', () => {
  const blob = new Blob([getExportCsv()], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'trustfill-completed-questionnaire.csv';
  a.click();
  URL.revokeObjectURL(url);
});

// Vault controls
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
    evidenceHint: 'Custom Vault'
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
      // Ignore malformed JSON
    }
  };
  r.readAsText(f);
});
document.getElementById('resetVaultBtn').addEventListener('click', () => {
  vaultEntries = DEFAULT_VAULT_TEMPLATES.map((e) => ({ ...e, keywords: [...(e.keywords || [])] }));
  saveVault(vaultEntries);
  renderVault();
});

// Creem License validation
activateBtn.addEventListener('click', async () => {
  const key = licInput.value.trim();
  licMsg.textContent = 'Validating with Creem...';
  const res = await validateCreemLicense(key, 'trustfill-web');
  if (res.valid) {
    licenseState = { valid: true, key, plan: res.plan || 'pro' };
    saveLicenseState(licenseState);
    licMsg.textContent = 'License active — unlimited fills unlocked.';
    renderLicenseUi();
    runAutoFill();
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
  runAutoFill();
});

wireCheckout();
renderLicenseUi();
renderVault();
csvInput.value = SAMPLE_18_CSV;
runAutoFill();
