(() => {
  function classifyApiError(error) {
    const status = Number(error?.status || 0);
    if (status === 401 || status === 403) return { state: 'access', label: 'Access issue' };
    if (status === 400 || status === 404 || status === 409 || status === 422) return { state: 'action', label: 'Action needs attention' };
    if (status === 429) return { state: 'throttled', label: 'Too many requests' };
    if (status >= 500) return { state: 'service', label: 'Service issue' };
    return { state: 'connection', label: 'Connection issue' };
  }
  globalThis.KiraniUiFeedback = Object.freeze({ classifyApiError });
})();
