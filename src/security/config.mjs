export function productionSecurityConfigErrors(env = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  const errors = [];
  if (typeof env.AUTH_JWT_SECRET !== 'string' || Buffer.byteLength(env.AUTH_JWT_SECRET) < 32) errors.push('AUTH_JWT_SECRET must contain at least 32 bytes.');
  if (typeof env.AUTH_ISSUER !== 'string' || !env.AUTH_ISSUER.trim()) errors.push('AUTH_ISSUER is required.');
  else {
    try { if (new URL(env.AUTH_ISSUER).protocol !== 'https:') errors.push('AUTH_ISSUER must use HTTPS.'); }
    catch { errors.push('AUTH_ISSUER must be a valid HTTPS URL.'); }
  }
  if (typeof env.AUTH_AUDIENCE !== 'string' || !env.AUTH_AUDIENCE.trim()) errors.push('AUTH_AUDIENCE is required.');
  if (typeof env.DATABASE_URL !== 'string' || !env.DATABASE_URL.trim()) errors.push('DATABASE_URL is required.');
  else {
    try {
      const databaseUrl = new URL(env.DATABASE_URL);
      if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) errors.push('DATABASE_URL must use PostgreSQL.');
      const sslMode = databaseUrl.searchParams.get('sslmode');
      if (sslMode && !['verify-ca', 'verify-full'].includes(sslMode)) errors.push('DATABASE_URL sslmode must verify the server certificate.');
    } catch { errors.push('DATABASE_URL must be a valid PostgreSQL URL.'); }
  }
  if (env.DATABASE_SSL !== 'true') errors.push('DATABASE_SSL=true is required.');
  if (env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false') errors.push('DATABASE_SSL_REJECT_UNAUTHORIZED=false is not permitted.');
  if (env.PUBLIC_APP_URL) {
    try { if (new URL(env.PUBLIC_APP_URL).protocol !== 'https:') errors.push('PUBLIC_APP_URL must use HTTPS in production.'); }
    catch { errors.push('PUBLIC_APP_URL must be a valid HTTPS URL.'); }
  }
  if (env.TRUST_PROXY === 'true' && env.TRUST_PROXY_HEADER_POLICY !== 'overwrite') errors.push('A trusted proxy must overwrite inbound X-Forwarded-* headers; set TRUST_PROXY_HEADER_POLICY=overwrite only after configuring the proxy.');
  const limit = Number(env.API_RATE_LIMIT_PER_MINUTE ?? 120);
  const windowMs = Number(env.API_RATE_WINDOW_MS ?? 60_000);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100_000) errors.push('API_RATE_LIMIT_PER_MINUTE must be an integer between 1 and 100000.');
  if (!Number.isSafeInteger(windowMs) || windowMs < 1000 || windowMs > 3_600_000) errors.push('API_RATE_WINDOW_MS must be an integer between 1000 and 3600000.');
  return errors;
}

export function assertProductionSecurityConfig(env = process.env) {
  const errors = productionSecurityConfigErrors(env);
  if (errors.length) throw new Error('Production security configuration is incomplete: ' + errors.join(' '));
  return true;
}
