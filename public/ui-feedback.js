(() => {
  const observedRoots = new WeakSet();
  const statusSelector = '[id$="Status"],[id$="Feedback"],[id$="Facilities"],[id$="Listings"],[id$="Packages"],[id$="Receipts"],[id$="Payables"],[id$="Settlements"],[id$="Rows"],[id$="Orders"],[id$="Assignments"],[id$="Slots"],[id$="Lines"],[id$="Preview"],[id$="List"],[id$="Plan"],[id$="Profiles"],[id$="Jobs"],[id$="Detail"],.kc-empty,.kf-empty,.ap-empty,.dw-empty';
  const dialogStyles = [
    'dialog.kirani-dialog{border:0;border-radius:18px;padding:0;width:min(440px,calc(100vw - 28px));max-width:440px;color:#202b25;background:#fffefa;box-shadow:0 24px 80px #10251c40}',
    'dialog.kirani-dialog::backdrop{background:#10251c80;backdrop-filter:blur(3px)}',
    '.kd-body{padding:22px}.kd-eyebrow{font-size:10px;letter-spacing:1.2px;text-transform:uppercase;color:#718b5d;font-weight:800}',
    '.kd-title{font-size:19px;margin:6px 0}.kd-description{font-size:12px;line-height:1.5;color:#68766e;margin:0 0 15px}',
    '.kd-label{display:grid;gap:6px;font-size:11px;font-weight:750;color:#526158}.kd-input{width:100%;min-width:0;border:1px solid #dfe5d9;border-radius:10px;padding:11px;font:inherit;font-size:13px;color:#202b25;background:white}',
    '.kd-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.kd-button{border:1px solid #dfe5d9;border-radius:9px;padding:9px 13px;background:white;color:#174c3c;font:inherit;font-size:12px;font-weight:800;cursor:pointer}',
    '.kd-button.primary{background:#174c3c;border-color:#174c3c;color:white}.kd-button.danger{background:#9c4438;border-color:#9c4438;color:white}',
    '.kd-button:focus-visible,.kd-input:focus-visible{outline:3px solid #9fc66b;outline-offset:2px}'
  ].join('');
  function classifyApiError(error) {
    const status = Number(error?.status || 0);
    if (status === 401 || status === 403) return { state: 'access', label: 'Access issue' };
    if (status === 400 || status === 404 || status === 409 || status === 422) return { state: 'action', label: 'Action needs attention' };
    if (status === 429) return { state: 'throttled', label: 'Too many requests' };
    if (status >= 500) return { state: 'service', label: 'Service issue' };
    const message = String(error?.message || '').toLowerCase();
    if (/fetch|network|connection|offline|load failed/.test(message)) return { state: 'connection', label: 'Connection issue' };
    if (/connect.*api|sign in|token|access/.test(message)) return { state: 'access', label: 'Access issue' };
    return { state: 'action', label: 'Action needs attention' };
  }
  function markStatus(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.matches(statusSelector)) {
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      node.setAttribute('aria-atomic', 'true');
    }
    node.querySelectorAll?.(statusSelector).forEach(markStatus);
  }
  function observe(root) {
    if (!root || observedRoots.has(root) || typeof MutationObserver === 'undefined') return;
    observedRoots.add(root);
    markStatus(root);
    const observer = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) markStatus(node);
    });
    observer.observe(root, { childList: true, subtree: true });
  }
  function ensureDialogStyles() {
    if (document.getElementById('kiraniDialogStyles')) return;
    const style = document.createElement('style');
    style.id = 'kiraniDialogStyles';
    style.textContent = dialogStyles;
    document.head.append(style);
  }
  function escapeAttribute(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function openDialog({ title, description = '', label = '', placeholder = '', defaultValue = '', inputType = 'text', minLength = 0, confirmLabel = 'Continue', cancelLabel = 'Cancel', danger = false, withInput = true, fields = null }) {
    if (typeof document === 'undefined' || typeof HTMLDialogElement === 'undefined') return Promise.resolve(null);
    ensureDialogStyles();
    const dialog = document.createElement('dialog');
    dialog.className = 'kirani-dialog';
    const fieldMarkup = Array.isArray(fields)
      ? fields.map(field => '<label class="kd-label">' + escapeAttribute(field.label) + '<input class="kd-input" name="' + escapeAttribute(field.name) + '" type="' + escapeAttribute(field.type || 'text') + '" placeholder="' + escapeAttribute(field.placeholder || '') + '" value="' + escapeAttribute(field.defaultValue || '') + '" ' + (field.minLength ? 'minlength="' + Number(field.minLength) + '"' : '') + (field.min !== undefined ? ' min="' + escapeAttribute(field.min) + '"' : '') + (field.max !== undefined ? ' max="' + escapeAttribute(field.max) + '"' : '') + (field.step !== undefined ? ' step="' + escapeAttribute(field.step) + '"' : '') + (field.required === false ? '' : ' required') + '></label>').join('')
      : withInput
        ? '<label class="kd-label">' + escapeAttribute(label) + '<input class="kd-input" name="value" type="' + escapeAttribute(inputType) + '" placeholder="' + escapeAttribute(placeholder) + '" value="' + escapeAttribute(defaultValue) + '" ' + (minLength ? 'minlength="' + minLength + '"' : '') + ' required></label>'
        : '';
    dialog.innerHTML = '<form method="dialog" class="kd-body"><div class="kd-eyebrow">Kirani confirmation</div><h2 class="kd-title">' + escapeAttribute(title) + '</h2>' + (description ? '<p class="kd-description">' + escapeAttribute(description) + '</p>' : '') + fieldMarkup + '<div class="kd-actions"><button class="kd-button" type="button" data-cancel>' + escapeAttribute(cancelLabel) + '</button><button class="kd-button ' + (danger ? 'danger' : 'primary') + '" type="submit" value="confirm">' + escapeAttribute(confirmLabel) + '</button></div></form>';
    const form = dialog.querySelector('form');
    const inputs = [...dialog.querySelectorAll('input')];
    let settled = false;
    return new Promise(resolve => {
      const finish = value => { if (settled) return; settled = true; dialog.close(); dialog.remove(); resolve(value); };
      form.addEventListener('submit', event => {
        event.preventDefault();
        for (const input of inputs) {
          const config = Array.isArray(fields) ? fields.find(field => field.name === input.name) : null;
          if (!input.reportValidity()) return;
          const minimumTrimmedLength = config?.minLength ?? (!Array.isArray(fields) ? minLength : 0);
          if (minimumTrimmedLength && input.value.trim().length < minimumTrimmedLength) {
            input.setCustomValidity('Enter at least ' + minimumTrimmedLength + ' non-space characters.');
            input.reportValidity();
            input.setCustomValidity('');
            return;
          }
        }
        const value = Array.isArray(fields)
          ? Object.fromEntries(inputs.map(input => [input.name, input.value.trim()]))
          : withInput ? inputs[0]?.value.trim() ?? '' : true;
        finish(value);
      });
      dialog.querySelector('[data-cancel]').addEventListener('click', () => finish(null));
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
      inputs[0]?.focus();
    });
  }
  function requestText(options) { return openDialog({ ...options, withInput: true }); }
  function confirmAction(options) { return openDialog({ ...options, withInput: false }); }
  function requestFields(options) { return openDialog({ ...options, fields: options.fields || [], withInput: true }); }
  if (typeof document !== 'undefined' && document.body) observe(document.body);
  globalThis.KiraniUiFeedback = Object.freeze({ classifyApiError, markStatus, observe, requestText, confirmAction, requestFields });
})();
