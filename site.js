import { DEFAULT_VAULT_TEMPLATES } from './core/vault-templates.mjs';
import { processCsvQuestionnaire } from './core/matcher.mjs';
import { CREEM_DEFAULT_CONFIG } from './core/license.mjs';

const SAMPLE_CSV = [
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
  '10,"Do you train public or shared generative AI models on customer inputs?",AI'
].join('\n');

const inputEl = document.getElementById('demoCsvInput');
const toggleEl = document.getElementById('demoProToggle');
const statsEl = document.getElementById('demoStats');
const tbodyEl = document.querySelector('#demoTable tbody');
const runBtn = document.getElementById('runDemoBtn');
const downloadBtn = document.getElementById('downloadDemoBtn');

let latestCsv = '';

function renderDemo() {
  const isPro = Boolean(toggleEl.checked);
  const res = processCsvQuestionnaire(inputEl.value, DEFAULT_VAULT_TEMPLATES, {
    isPro,
    maxFreeRows: 5
  });

  latestCsv = res.outputCsv;
  statsEl.textContent = `Questions: ${res.totalQuestions} · Matched: ${res.matchedCount} · Auto-Filled: ${res.filledCount} · Pro-Locked: ${res.lockedCount}`;

  tbodyEl.innerHTML = '';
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
    tdAns.textContent =
      item.status === 'filled'
        ? item.answer
        : item.status === 'locked'
        ? 'Upgrade to TrustFill Pro ($29/mo) to unlock answers 6+ in this demo.'
        : 'No high-confidence vault match found.';

    tr.append(tdIdx, tdQ, tdStatus, tdAns);
    tbodyEl.appendChild(tr);
  }
}

function wireCheckoutLinks() {
  const proUrl = CREEM_DEFAULT_CONFIG.checkoutUrl;
  const teamUrl = CREEM_DEFAULT_CONFIG.teamCheckoutUrl || proUrl;
  const proBtn = document.getElementById('proCheckoutBtn');
  const teamBtn = document.getElementById('teamCheckoutBtn');
  if (proBtn && proUrl) {
    proBtn.href = proUrl;
    proBtn.target = '_blank';
    proBtn.rel = 'noopener noreferrer';
  }
  if (teamBtn && teamUrl) {
    teamBtn.href = teamUrl;
    teamBtn.target = '_blank';
    teamBtn.rel = 'noopener noreferrer';
  }
}

inputEl.value = SAMPLE_CSV;
runBtn.addEventListener('click', renderDemo);
toggleEl.addEventListener('change', renderDemo);
downloadBtn.addEventListener('click', () => {
  if (!latestCsv) renderDemo();
  const blob = new Blob([latestCsv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'trustfill-demo-output.csv';
  a.click();
  URL.revokeObjectURL(url);
});

wireCheckoutLinks();
renderDemo();
