import {isIP} from 'node:net';
export function productionSecurityConfigErrors(env = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  const errors = [];
  if (typeof env.AUTH_JWT_SECRET !== 'string' || Buffer.byteLength(env.AUTH_JWT_SECRET) < 32 || /replace|change.?me|example|development|test|sample|placeholder/i.test(env.AUTH_JWT_SECRET)) errors.push('AUTH_JWT_SECRET must be a unique random secret of at least 32 bytes, not a placeholder.');
  if (env.AUTH_JWT_SECRET_PREVIOUS !== undefined && env.AUTH_JWT_SECRET_PREVIOUS !== '') {
    if (typeof env.AUTH_JWT_SECRET_PREVIOUS !== 'string' || Buffer.byteLength(env.AUTH_JWT_SECRET_PREVIOUS) < 32 || /replace|change.?me|example|development|test|sample|placeholder/i.test(env.AUTH_JWT_SECRET_PREVIOUS)) errors.push('AUTH_JWT_SECRET_PREVIOUS must be a real prior secret of at least 32 bytes.');
    if (env.AUTH_JWT_SECRET_PREVIOUS === env.AUTH_JWT_SECRET) errors.push('AUTH_JWT_SECRET_PREVIOUS must differ from AUTH_JWT_SECRET.');
  }
  if (typeof env.AUTH_ISSUER !== 'string' || !env.AUTH_ISSUER.trim()) errors.push('AUTH_ISSUER is required.');
  else {
    try { const issuerUrl = new URL(env.AUTH_ISSUER);
      if (issuerUrl.protocol !== 'https:' || /(^|\.)example(\.|$)|\.test$/i.test(issuerUrl.hostname)) errors.push('AUTH_ISSUER must be a real HTTPS identity-provider URL, not an example host.'); }
    catch { errors.push('AUTH_ISSUER must be a valid HTTPS URL.'); }
  }
  if (typeof env.AUTH_AUDIENCE !== 'string' || !env.AUTH_AUDIENCE.trim()) errors.push('AUTH_AUDIENCE is required.');
  if (typeof env.DATABASE_URL !== 'string' || !env.DATABASE_URL.trim()) errors.push('DATABASE_URL is required.');
  else {
    try {
      const databaseUrl = new URL(env.DATABASE_URL);
      if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) errors.push('DATABASE_URL must use PostgreSQL.');
      const sslMode = databaseUrl.searchParams.get('sslmode');
      if (sslMode && sslMode !== 'verify-full') errors.push('DATABASE_URL sslmode must verify the server certificate.');
    } catch { errors.push('DATABASE_URL must be a valid PostgreSQL URL.'); }
  }
  if (env.DATABASE_SSL !== 'true') errors.push('DATABASE_SSL=true is required.');
  if (env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false') errors.push('DATABASE_SSL_REJECT_UNAUTHORIZED=false is not permitted.');
  if (typeof env.PUBLIC_APP_URL !== 'string' || !env.PUBLIC_APP_URL.trim()) errors.push('PUBLIC_APP_URL is required.');
  else {
    try {
      const publicUrl = new URL(env.PUBLIC_APP_URL);
      if (publicUrl.protocol !== 'https:' || /(^|\.)example(\.|$)|\.test$/i.test(publicUrl.hostname)) errors.push('PUBLIC_APP_URL must be a real HTTPS application URL, not an example host.');
    } catch { errors.push('PUBLIC_APP_URL must be a valid HTTPS URL.'); }
  }
  if (env.TRUST_PROXY === 'true' && env.TRUST_PROXY_HEADER_POLICY !== 'overwrite') errors.push('A trusted proxy must overwrite inbound X-Forwarded-* headers; set TRUST_PROXY_HEADER_POLICY=overwrite only after configuring the proxy.');
  if (env.TRUST_PROXY === 'true') {
    const proxies = typeof env.TRUSTED_PROXY_IPS === 'string' ? env.TRUSTED_PROXY_IPS.split(',').map(x => x.trim()).filter(Boolean) : [];
    if (!proxies.length || proxies.some(address => !isIP(address))) errors.push('TRUSTED_PROXY_IPS must list the exact trusted proxy IP addresses when TRUST_PROXY=true.');
  }
  const port = Number(env.PORT ?? 3000);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) errors.push('PORT must be an integer between 1 and 65535.');
  const maintenanceInterval = Number(env.KIRANI_MAINTENANCE_INTERVAL_MS ?? 60000);
  if (!Number.isSafeInteger(maintenanceInterval) || maintenanceInterval < 15000 || maintenanceInterval > 86400000) errors.push('KIRANI_MAINTENANCE_INTERVAL_MS must be an integer between 15000 and 86400000.');
  const statementTimeout = Number(env.DB_STATEMENT_TIMEOUT_MS ?? 15000);
  const idleTransactionTimeout = Number(env.DB_IDLE_TRANSACTION_TIMEOUT_MS ?? 30000);
  if (!Number.isSafeInteger(statementTimeout) || statementTimeout < 1000 || statementTimeout > 120000) errors.push('DB_STATEMENT_TIMEOUT_MS must be an integer between 1000 and 120000.');
  if (!Number.isSafeInteger(idleTransactionTimeout) || idleTransactionTimeout < 1000 || idleTransactionTimeout > 300000) errors.push('DB_IDLE_TRANSACTION_TIMEOUT_MS must be an integer between 1000 and 300000.');
  const poolMax = Number(env.DB_POOL_MAX ?? 10);
  if (!Number.isSafeInteger(poolMax) || poolMax < 1 || poolMax > 100) errors.push('DB_POOL_MAX must be an integer between 1 and 100.');
  if (env.API_RATE_LIMIT_STORE !== 'postgres') errors.push('API_RATE_LIMIT_STORE=postgres is required for shared production rate limiting.');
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
