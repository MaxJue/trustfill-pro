/**
 * On-demand DOM scanner & framework-safe field filler for TrustFill Pro.
 * Injected via chrome.scripting.executeScript with activeTab permission only.
 */

(() => {
  if (window.__trustfillBridgeLoaded) return;
  window.__trustfillBridgeLoaded = true;

  function isVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function extractQuestionLabel(el) {
    if (el.id) {
      const explicitLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicitLabel && explicitLabel.innerText.trim()) {
        return explicitLabel.innerText.trim();
      }
    }

    const parentLabel = el.closest('label');
    if (parentLabel && parentLabel.innerText.trim()) {
      return parentLabel.innerText.trim();
    }

    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const refText = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText?.trim() || '')
        .filter(Boolean)
        .join(' ');
      if (refText) return refText;
    }

    const row = el.closest('tr');
    if (row) {
      const cells = Array.from(row.querySelectorAll('td, th'))
        .filter((cell) => !cell.contains(el))
        .map((cell) => cell.innerText.trim())
        .filter((txt) => txt.length >= 6);
      if (cells.length > 0) return cells.join(' — ');
    }

    const container = el.closest('fieldset, [role="listitem"], .question, .form-group, .field, div');
    if (container) {
      const heading = container.querySelector('legend, h1, h2, h3, h4, p, label, span');
      const txt = heading?.innerText?.trim();
      if (txt && txt.length >= 8 && txt.length <= 400) return txt;
    }

    return (el.getAttribute('placeholder') || el.getAttribute('name') || '').trim();
  }

  function scanFillableFields() {
    const candidates = Array.from(
      document.querySelectorAll('textarea, input[type="text"], input:not([type]), select')
    ).filter(isVisible);

    const fields = [];
    candidates.forEach((el, index) => {
      const trustfillId = `tf-field-${index}`;
      el.setAttribute('data-trustfill-id', trustfillId);
      const question = extractQuestionLabel(el);
      if (question && question.length >= 4) {
        fields.push({
          id: trustfillId,
          tag: el.tagName.toLowerCase(),
          question,
          currentValue: el.value || ''
        });
      }
    });
    return fields;
  }

  function setNativeValue(el, value) {
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : el.tagName === 'SELECT'
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function applyAnswers(assignments) {
    let applied = 0;
    for (const item of assignments || []) {
      const el = document.querySelector(`[data-trustfill-id="${CSS.escape(item.id)}"]`);
      if (!el) continue;
      setNativeValue(el, item.answer);
      el.style.outline = '2px solid #10b981';
      applied += 1;
    }
    return applied;
  }

  window.__trustfillDom = {
    scanFillableFields,
    applyAnswers
  };
})();
