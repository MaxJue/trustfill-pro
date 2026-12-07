/**
 * Creem (creem.io) License Key verification helper.
 * Supports configurable endpoint & dependency-injected fetch for testing.
 */

export const CREEM_DEFAULT_CONFIG = {
  validateEndpoint: 'https://api.creem.io/v1/licenses/validate',
  // Live Creem Checkout URLs for Pro ($29/mo) and Team ($79/mo) plans.
  checkoutUrl: 'https://www.creem.io/product/prod_7LNu9t7v6xAPkJ96n0Gdbi',
  teamCheckoutUrl: 'https://www.creem.io/product/prod_6Q3kTxxTlKDF25pcnFFE8A',
  productSlug: 'trustfill-pro'
};

/**
 * Validate a Creem license key against Creem's /v1/licenses/validate API.
 * @param {string} licenseKey
 * @param {string} instanceName
 * @param {object} [options]
 * @returns {Promise<{valid:boolean, status:string, licenseKey:string, plan:string, instanceId?:string, expiresAt?:string|null, error?:string}>}
 */
export async function validateCreemLicense(
  licenseKey,
  instanceName = 'trustfill-extension',
  options = {}
) {
  const key = String(licenseKey || '').trim();
  if (!key) {
    return {
      valid: false,
      status: 'missing_key',
      licenseKey: '',
      plan: 'free',
      error: 'Please enter a valid Creem license key.'
    };
  }

  const endpoint = options.apiEndpoint || CREEM_DEFAULT_CONFIG.validateEndpoint;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      valid: false,
      status: 'offline',
      licenseKey: key,
      plan: 'free',
      error: 'Fetch API unavailable in this environment.'
    };
  }

  const headers = { 'Content-Type': 'application/json' };
  if (options.apiKey) {
    headers['x-api-key'] = options.apiKey;
  }

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        key,
        instance_name: String(instanceName || 'trustfill-extension')
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        valid: false,
        status: data?.status || `http_${response.status}`,
        licenseKey: key,
        plan: 'free',
        error: data?.message || data?.error || `License check failed (${response.status}).`
      };
    }

    const active =
      data?.status === 'active' ||
      data?.valid === true ||
      Boolean(data?.license?.status === 'active');

    return {
      valid: active,
      status: data?.status || (active ? 'active' : 'inactive'),
      licenseKey: key,
      plan: active ? (data?.plan || 'pro') : 'free',
      instanceId: data?.instance?.id || data?.instance_id || undefined,
      expiresAt: data?.expires_at || null,
      error: active ? undefined : (data?.message || 'License is not active.')
    };
  } catch (err) {
    return {
      valid: false,
      status: 'network_error',
      licenseKey: key,
      plan: 'free',
      error: err?.message || 'Unable to reach Creem license server.'
    };
  }
}
