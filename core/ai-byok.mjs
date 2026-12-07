/**
 * Grounded BYOK (Bring-Your-Own-Key) AI answer synthesizer.
 * Runs 100% directly from the user's browser to their chosen model API; never touches any intermediary server.
 */

export async function synthesizeGroundedAnswer({
  question,
  topMatches = [],
  provider = 'openai',
  apiKey = '',
  model = '',
  baseUrl = '',
  fetchImpl = globalThis.fetch
}) {
  const key = String(apiKey || '').trim();
  if (!key) {
    return {
      ok: false,
      answer: '',
      citation: '',
      needsReview: true,
      error: 'Missing API key. Enter your OpenAI, Gemini, or DeepSeek key above.'
    };
  }
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      answer: '',
      citation: '',
      needsReview: true,
      error: 'Fetch API unavailable.'
    };
  }

  const excerpts = (topMatches || []).slice(0, 3);
  if (excerpts.length === 0) {
    return {
      ok: true,
      answer: '[NEEDS REVIEW] No matching policy excerpt found in your Compliance Vault.',
      citation: '',
      needsReview: true
    };
  }

  const contextBlock = excerpts
    .map(
      (ex, i) =>
        `[Excerpt ${i + 1} | Source: ${ex.evidenceHint || ex.title || ex.id}]\nQuestion/Topic: ${ex.title}\nApproved Policy: ${ex.answer}`
    )
    .join('\n\n');

  const sysPrompt =
    'You are an enterprise security & SOC 2 questionnaire assistant. ' +
    'Answer the customer question using ONLY factual statements supported by the APPROVED POLICY EXCERPTS provided. ' +
    'Match the format requested (e.g., concise Yes/No + 1-2 factual sentences). ' +
    'If the excerpts do NOT clearly cover the question, output EXACTLY: [NEEDS REVIEW] Not covered in approved vault. ' +
    'Never fabricate certifications, SLAs, metrics, or commitments.';

  const userPrompt = `Customer Question:\n${question}\n\nAPPROVED POLICY EXCERPTS:\n${contextBlock}`;
  const citeLabel = excerpts.map((e) => e.evidenceHint || e.title).filter(Boolean).slice(0, 2).join(' ; ');

  try {
    let rawText = '';
    if (provider === 'gemini') {
      const m = model || 'gemini-2.5-flash';
      const root = (baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
      const url = `${root}/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`;
      const resp = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 400 }
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          ok: false,
          answer: '',
          citation: '',
          needsReview: true,
          error: data?.error?.message || `Gemini HTTP ${resp.status}`
        };
      }
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else {
      const m = model || 'gpt-4o-mini';
      const root = (baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const url = `${root}/chat/completions`;
      const resp = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify({
          model: m,
          temperature: 0.1,
          max_tokens: 400,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          ok: false,
          answer: '',
          citation: '',
          needsReview: true,
          error: data?.error?.message || `API HTTP ${resp.status}`
        };
      }
      rawText = data?.choices?.[0]?.message?.content || '';
    }

    const answer = String(rawText || '').trim();
    const needsReview = !answer || answer.includes('[NEEDS REVIEW]');
    return {
      ok: true,
      answer: answer || '[NEEDS REVIEW] Empty model response.',
      citation: needsReview ? '' : `AI Grounded (${citeLabel})`,
      needsReview
    };
  } catch (err) {
    return {
      ok: false,
      answer: '',
      citation: '',
      needsReview: true,
      error: err?.message || 'Network error calling AI provider.'
    };
  }
}
