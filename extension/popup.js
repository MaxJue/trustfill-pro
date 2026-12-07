import { cloneDefaultVault } from './core/vault-templates.mjs';
import { matchQuestion, processCsvQuestionnaire } from './core/matcher.mjs';
import { validateCreemLicense } from './core/license.mjs';

const STORAGE_KEYS = {
  VAULT: 'trustfill_vault_v1',
  LICENSE: 'trustfill_license_v1'
};

const FREE_LIMIT = 15;

const state = {
  vault: cloneDefaultVault(),
  license: { valid: false, plan: 'free', licenseKey: '' },
  lastCsvOutput: ''
};

async function storageGet(key) {
  if (globalThis.chrome?.storage?.local) {
    const res = await chrome.storage.local.get(key);
    return res[key];
  }
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

async function storageSet(key, value) {
  if (globalThis.chrome?.storage?.local) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  localStorage.setItem(key, JSON.stringify(value));
}

function setStatus(el, message, tone = 'ok') {
  el.textContent = message;
  el.className = `status-box ${tone}`;
}

function renderPlanBadge() {
  const statusEl = document.getElementById('planStatus');
  const topLink = document.getElementById('upgradeTopLink');
  if (state.license.valid) {
    statusEl.textContent = `Pro Active (${state.license.plan}) · Unlimited`;
    topLink.textContent = 'Pro Active';
  } else {
    statusEl.textContent = `Free Plan · ${FREE_LIMIT} answers/run`;
    topLink.textContent = 'Pro $29/mo';
  }
}

async function init() {
  const savedVault = await storageGet(STORAGE_KEYS.VAULT);
  if (Array.isArray(savedVault) && savedVault.length > 0) {
    state.vault = savedVault;
  } else {
    await storageSet(STORAGE_KEYS.VAULT, state.vault);
  }

  const savedLic = await storageGet(STORAGE_KEYS.LICENSE);
  if (savedLic && typeof savedLic === 'object') {
    state.license = savedLic;
    if (savedLic.licenseKey) {
      document.getElementById('licenseKeyInput').value = savedLic.licenseKey;
    }
  }

  document.getElementById('vaultJsonInput').value = JSON.stringify(state.vault, null, 2);
  renderPlanBadge();
  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  document.getElementById('scanFillBtn').addEventListener('click', handleScanAndFill);
  document.getElementById('csvFileInput').addEventListener('change', handleCsvUpload);
  document.getElementById('runCsvBtn').addEventListener('click', handleRunCsv);
  document.getElementById('downloadCsvBtn').addEventListener('click', handleDownloadCsv);
  document.getElementById('saveVaultBtn').addEventListener('click', handleSaveVault);
  document.getElementById('resetVaultBtn').addEventListener('click', handleResetVault);
  document.getElementById('activateLicenseBtn').addEventListener('click', handleActivateLicense);
  document.getElementById('clearLicenseBtn').addEventListener('click', handleClearLicense);
}

async function handleScanAndFill() {
  const summaryEl = document.getElementById('fillSummary');
  const listEl = document.getElementById('fillResults');
  listEl.innerHTML = '';

  if (!globalThis.chrome?.tabs || !globalThis.chrome?.scripting) {
    setStatus(summaryEl, 'Run inside Chrome Extension popup on any vendor form tab.', 'warn');
    return;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      setStatus(summaryEl, 'No active tab detected.', 'warn');
      return;
    }

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    const [{ result: fields }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__trustfillDom?.scanFillableFields() || []
    });

    if (!fields || fields.length === 0) {
      setStatus(summaryEl, 'No fillable questionnaire text fields detected on this page.', 'warn');
      return;
    }

    const isPro = Boolean(state.license.valid);
    const assignments = [];
    let matchedCount = 0;
    let lockedCount = 0;

    for (const field of fields) {
      const m = matchQuestion(field.question, state.vault);
      if (!m.matched) continue;
      matchedCount += 1;
      if (isPro || assignments.length < FREE_LIMIT) {
        assignments.push({ id: field.id, answer: m.answer });
        appendResultItem(listEl, field.question, `Filled (${Math.round(m.score * 100)}%) · ${m.entry.category}`);
      } else {
        lockedCount += 1;
        appendResultItem(listEl, field.question, `Pro Locked (${Math.round(m.score * 100)}%) · Upgrade to unlock`);
      }
    }

    if (assignments.length > 0) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (items) => window.__trustfillDom?.applyAnswers(items) || 0,
        args: [assignments]
      });
    }

    const lockNote = lockedCount > 0 ? ` ${lockedCount} more matched fields require Pro.` : '';
    setStatus(
      summaryEl,
      `Scanned ${fields.length} fields · Matched ${matchedCount} · Auto-filled ${assignments.length}.${lockNote}`,
      assignments.length > 0 ? 'ok' : 'warn'
    );
  } catch (err) {
    setStatus(summaryEl, `Cannot inspect this tab (${err?.message || 'restricted page'}).`, 'warn');
  }
}

function appendResultItem(listEl, question, meta) {
  const li = document.createElement('li');
  li.className = 'result-item';
  const qDiv = document.createElement('div');
  qDiv.className = 'result-q';
  qDiv.textContent = question.slice(0, 120);
  const mDiv = document.createElement('div');
  mDiv.className = 'result-meta';
  mDiv.textContent = meta;
  li.append(qDiv, mDiv);
  listEl.appendChild(li);
}

async function handleCsvUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  document.getElementById('csvTextInput').value = text;
}

function handleRunCsv() {
  const csvText = document.getElementById('csvTextInput').value;
  const summaryEl = document.getElementById('csvSummary');
  const dlBtn = document.getElementById('downloadCsvBtn');

  const res = processCsvQuestionnaire(csvText, state.vault, {
    isPro: Boolean(state.license.valid),
    maxFreeRows: FREE_LIMIT
  });

  if (res.totalQuestions === 0) {
    dlBtn.disabled = true;
    setStatus(summaryEl, 'Provide a CSV with a header row and at least one question row.', 'warn');
    return;
  }

  state.lastCsvOutput = res.outputCsv;
  dlBtn.disabled = false;
  const lockNote = res.lockedCount > 0 ? ` (${res.lockedCount} Pro-locked)` : '';
  setStatus(
    summaryEl,
    `Questions: ${res.totalQuestions} · Matched: ${res.matchedCount} · Filled: ${res.filledCount}${lockNote}.`,
    res.lockedCount > 0 ? 'warn' : 'ok'
  );
}

function handleDownloadCsv() {
  if (!state.lastCsvOutput) return;
  const blob = new Blob([state.lastCsvOutput], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'trustfill-completed-questionnaire.csv';
  a.click();
  URL.revokeObjectURL(url);
}

async function handleSaveVault() {
  const statusEl = document.getElementById('vaultStatus');
  try {
    const parsed = JSON.parse(document.getElementById('vaultJsonInput').value);
    if (!Array.isArray(parsed)) throw new Error('Vault JSON must be an array.');
    state.vault = parsed;
    await storageSet(STORAGE_KEYS.VAULT, parsed);
    setStatus(statusEl, `Saved ${parsed.length} compliance entries locally.`, 'ok');
  } catch (err) {
    setStatus(statusEl, `Invalid JSON: ${err.message}`, 'warn');
  }
}

async function handleResetVault() {
  state.vault = cloneDefaultVault();
  document.getElementById('vaultJsonInput').value = JSON.stringify(state.vault, null, 2);
  await storageSet(STORAGE_KEYS.VAULT, state.vault);
  setStatus(document.getElementById('vaultStatus'), 'Restored 20 default SOC 2 / ISO / GDPR entries.', 'ok');
}

async function handleActivateLicense() {
  const key = document.getElementById('licenseKeyInput').value.trim();
  const statusEl = document.getElementById('licenseStatus');
  setStatus(statusEl, 'Validating license with Creem...', 'ok');

  const result = await validateCreemLicense(key, 'trustfill-chrome-ext');
  state.license = result;
  await storageSet(STORAGE_KEYS.LICENSE, result);
  renderPlanBadge();

  if (result.valid) {
    setStatus(statusEl, `Activated (${result.plan}). Unlimited fills & CSV export unlocked.`, 'ok');
  } else {
    setStatus(statusEl, result.error || 'License could not be activated.', 'warn');
  }
}

async function handleClearLicense() {
  state.license = { valid: false, plan: 'free', licenseKey: '' };
  document.getElementById('licenseKeyInput').value = '';
  await storageSet(STORAGE_KEYS.LICENSE, state.license);
  renderPlanBadge();
  setStatus(document.getElementById('licenseStatus'), 'Reverted to Free plan.', 'ok');
}

init();
