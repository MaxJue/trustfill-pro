/**
 * Default B2B security & vendor compliance knowledge vault (20 templates).
 * Covers SOC 2, ISO 27001, GDPR, encryption, IAM, incident response, and procurement.
 */

export const DEFAULT_VAULT_TEMPLATES = [
  {
    id: 'enc-transit',
    category: 'Encryption',
    question: 'Is all customer data encrypted in transit?',
    keywords: ['tls', 'ssl', 'https', 'transit', 'in-flight', 'cipher', 'hsts', 'transport'],
    answer:
      'Yes. All external and internal service-to-service traffic is encrypted in transit using TLS 1.2 or TLS 1.3 with strong forward-secret cipher suites and HSTS enforced.',
    evidenceHint: 'TLS configuration & SSL Labs A+ report'
  },
  {
    id: 'enc-rest',
    category: 'Encryption',
    question: 'How is customer data encrypted at rest?',
    keywords: ['aes', '256', 'kms', 'rest', 'storage', 'database', 'disk', 'volume', 'backup'],
    answer:
      'All customer data, object storage, and automated backups are encrypted at rest using AES-256 with keys managed and rotated automatically through cloud KMS.',
    evidenceHint: 'Cloud KMS key rotation policy & RDS encryption config'
  },
  {
    id: 'soc2-type2',
    category: 'Compliance',
    question: 'Do you maintain a current SOC 2 Type II report or ISO 27001 certification?',
    keywords: ['soc', 'soc2', 'type', 'audit', 'iso', '27001', 'attestation', 'certification'],
    answer:
      'Our security controls are mapped to SOC 2 Type II Trust Services Criteria (Security, Availability, Confidentiality) and ISO 27001:2022, with independent audit evidence available under NDA.',
    evidenceHint: 'SOC 2 Type II report / ISO 27001 certificate'
  },
  {
    id: 'mfa-sso',
    category: 'Access Control',
    question: 'Do you enforce Multi-Factor Authentication (MFA) and SSO for workforce access?',
    keywords: ['mfa', '2fa', 'two-factor', 'sso', 'saml', 'oidc', 'identity', 'okta', 'authentication'],
    answer:
      'Yes. Phishing-resistant MFA is strictly enforced across all production cloud consoles, source repositories, and identity providers, with SAML 2.0 / OIDC SSO supported for enterprise tenants.',
    evidenceHint: 'IdP MFA enforcement screenshot'
  },
  {
    id: 'rbac-least-priv',
    category: 'Access Control',
    question: 'How do you enforce role-based access control and least privilege?',
    keywords: ['rbac', 'least', 'privilege', 'permissions', 'role', 'quarterly', 'review', 'access'],
    answer:
      'Access follows least-privilege RBAC principles. Production permissions require documented approval and undergo formal quarterly user access reviews, with immediate deprovisioning upon offboarding.',
    evidenceHint: 'Quarterly access review log'
  },
  {
    id: 'pentest-annual',
    category: 'Vulnerability Management',
    question: 'How often do you perform third-party penetration testing and vulnerability scanning?',
    keywords: ['penetration', 'pentest', 'vulnerability', 'scan', 'sast', 'dast', 'cvss', 'remediation'],
    answer:
      'Independent third-party penetration tests are conducted at least annually and after major architectural changes. Automated SAST/DAST and dependency scans run on every CI build, with critical findings remediated within 7 days.',
    evidenceHint: 'Annual penetration test executive summary'
  },
  {
    id: 'incident-response',
    category: 'Incident Response',
    question: 'What is your security incident response plan and customer notification SLA?',
    keywords: ['incident', 'breach', 'notification', 'sla', 'ir', 'response', '72', 'hours', 'tabletop'],
    answer:
      'We maintain a documented Incident Response Plan tested via annual tabletop exercises. Verified security incidents affecting customer data are communicated within 24 to 72 hours per contractual and GDPR commitments.',
    evidenceHint: 'Incident Response Policy & tabletop summary'
  },
  {
    id: 'gdpr-dpa',
    category: 'Privacy & GDPR',
    question: 'Are you GDPR compliant and do you offer a Data Processing Addendum (DPA)?',
    keywords: ['gdpr', 'dpa', 'scc', 'privacy', 'controller', 'processor', 'eu', 'eea', 'transfer'],
    answer:
      'Yes. We act as a Data Processor under GDPR, execute a standard Data Processing Addendum incorporating EU Standard Contractual Clauses (SCCs), and support data subject access and erasure requests within 30 days.',
    evidenceHint: 'Signed DPA & Standard Contractual Clauses'
  },
  {
    id: 'data-retention',
    category: 'Privacy & GDPR',
    question: 'What is your data retention and secure deletion policy upon contract termination?',
    keywords: ['retention', 'deletion', 'purge', 'erase', 'termination', 'offboarding', 'sanitize'],
    answer:
      'Customer production data is retained only for the active subscription term and securely purged within 30 days of written termination or deletion request, with cryptographic erasure applied to expired backups.',
    evidenceHint: 'Data Retention & Disposal Standard'
  },
  {
    id: 'bcdr-backup',
    category: 'Availability & BCDR',
    question: 'What are your backup frequency, RPO, and RTO targets for disaster recovery?',
    keywords: ['backup', 'recovery', 'rpo', 'rto', 'disaster', 'continuity', 'bcdp', 'availability', 'failover'],
    answer:
      'Automated encrypted backups run daily across geographically redundant availability zones. Production recovery targets are RPO <= 1 hour and RTO <= 4 hours, validated through semi-annual restore tests.',
    evidenceHint: 'BCDR test report & restore logs'
  },
  {
    id: 'logging-siem',
    category: 'Monitoring & Logging',
    question: 'Are security audit logs centralized, immutable, and monitored?',
    keywords: ['logs', 'logging', 'audit', 'siem', 'immutable', 'trail', 'alerting', 'monitoring'],
    answer:
      'Authentication, administrative, and API audit logs are forwarded in real time to an append-only centralized logging store with automated anomaly alerting and at least 365 days of retention.',
    evidenceHint: 'SIEM retention & alerting architecture'
  },
  {
    id: 'sdlc-change',
    category: 'Secure SDLC',
    question: 'Do all production code changes go through peer review and automated CI checks?',
    keywords: ['sdlc', 'code', 'review', 'pull', 'ci', 'cd', 'deployment', 'branch', 'protection'],
    answer:
      'Yes. Main branches are protected; every production change requires independent peer code review, passing automated unit/security checks, and separation between development and production environments.',
    evidenceHint: 'Branch protection & CI/CD workflow settings'
  },
  {
    id: 'subprocessors',
    category: 'Vendor Risk',
    question: 'Do you maintain a public list of subprocessors and evaluate third-party vendor risk?',
    keywords: ['subprocessor', 'vendor', 'third-party', 'supplier', 'supply', 'chain', 'due', 'diligence'],
    answer:
      'Yes. All subprocessors undergo annual security and privacy due diligence (SOC 2 / ISO review + DPA), and customers receive advance notice of any subprocessor additions.',
    evidenceHint: 'Subprocessor register & vendor review checklist'
  },
  {
    id: 'tenant-isolation',
    category: 'Architecture',
    question: 'How is multi-tenant customer data logically isolated?',
    keywords: ['tenant', 'isolation', 'multi-tenant', 'segregation', 'namespace', 'partition', 'cross-tenant'],
    answer:
      'Customer workspaces are strictly partitioned by unique tenant identifiers enforced at the API authorization and database query layers, preventing any cross-tenant data access.',
    evidenceHint: 'Multi-tenant isolation architecture diagram'
  },
  {
    id: 'background-checks',
    category: 'HR Security',
    question: 'Do employees undergo background checks and annual security awareness training?',
    keywords: ['background', 'screening', 'training', 'awareness', 'phishing', 'employee', 'onboarding', 'nda'],
    answer:
      'All personnel sign confidentiality agreements, pass pre-employment background verification where permitted by law, and complete mandatory security awareness and phishing training at hire and annually.',
    evidenceHint: 'Security training completion report'
  },
  {
    id: 'endpoint-mdm',
    category: 'Endpoint Security',
    question: 'Are corporate endpoints managed with MDM, full-disk encryption, and EDR?',
    keywords: ['mdm', 'endpoint', 'edr', 'laptop', 'filevault', 'bitlocker', 'antivirus', 'device'],
    answer:
      'Company-issued laptops are enrolled in Mobile Device Management (MDM) enforcing full-disk encryption, automatic screen lock, OS patch compliance, and active Endpoint Detection & Response (EDR).',
    evidenceHint: 'MDM compliance dashboard export'
  },
  {
    id: 'secrets-mgmt',
    category: 'Application Security',
    question: 'How are API keys, credentials, and cryptographic secrets stored and rotated?',
    keywords: ['secret', 'secrets', 'api', 'key', 'credential', 'password', 'vault', 'rotation'],
    answer:
      'Secrets and API tokens are never committed to source control; they are stored in a dedicated secrets manager, scoped by environment, scanned via automated pre-commit hooks, and rotated regularly.',
    evidenceHint: 'Secrets management & rotation policy'
  },
  {
    id: 'ai-data-usage',
    category: 'AI Governance',
    question: 'Do you use customer data to train public or foundation AI models?',
    keywords: ['ai', 'llm', 'train', 'training', 'model', 'gpt', 'opt-out', 'ml'],
    answer:
      'No. Customer inputs, uploaded questionnaires, and vault answers are never used to train third-party or shared foundation AI models. Enterprise processing runs with zero data retention commitments.',
    evidenceHint: 'AI data handling policy'
  },
  {
    id: 'cyber-insurance',
    category: 'Corporate & Legal',
    question: 'Does your organization carry cyber liability and E&O insurance?',
    keywords: ['insurance', 'cyber', 'liability', 'coi', 'coverage', 'errors', 'omissions'],
    answer:
      'Yes. We maintain commercial general liability and cyber liability / technology E&O coverage, with Certificates of Insurance (COI) available upon vendor onboarding request.',
    evidenceHint: 'Certificate of Insurance (COI)'
  },
  {
    id: 'data-residency',
    category: 'Privacy & Hosting',
    question: 'Where is customer data hosted and can data residency be restricted?',
    keywords: ['residency', 'hosting', 'region', 'aws', 'gcp', 'us', 'eu', 'sovereignty', 'location'],
    answer:
      'Primary production workloads run in Tier-1 ISO 27001/SOC 2 certified cloud regions (US or EU selectable for enterprise plans), with regional data pinning available for regulated customers.',
    evidenceHint: 'Cloud hosting region attestation'
  }
];

export function cloneDefaultVault() {
  return DEFAULT_VAULT_TEMPLATES.map((item) => ({
    ...item,
    keywords: [...item.keywords]
  }));
}
