(() => {
  const observedRoots = new WeakSet();
  const statusSelector = '[id$="Status"],[id$="Feedback"],[id$="Rows"],[id$="Orders"],[id$="Assignments"],[id$="Slots"],[id$="Lines"],[id$="Preview"],[id$="List"],[id$="Plan"],[id$="Profiles"],[id$="Jobs"],[id$="Detail"],.kc-empty,.kf-empty,.ap-empty,.dw-empty';
  function classifyApiError(error) {
    const status = Number(error?.status || 0);
    if (status === 401 || status === 403) return { state: 'access', label: 'Access issue' };
    if (status === 400 || status === 404 || status === 409 || status === 422) return { state: 'action', label: 'Action needs attention' };
    if (status === 429) return { state: 'throttled', label: 'Too many requests' };
    if (status >= 500) return { state: 'service', label: 'Service issue' };
    return { state: 'connection', label: 'Connection issue' };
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
  if (typeof document !== 'undefined' && document.body) observe(document.body);
  globalThis.KiraniUiFeedback = Object.freeze({ classifyApiError, markStatus, observe });
})();
