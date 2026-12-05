import pg from 'pg';

if (process.env.NODE_ENV === 'production' && process.env.DATABASE_SSL !== 'true') {
  throw new Error('Production database connections require DATABASE_SSL=true.');
}
if (process.env.NODE_ENV === 'production' && process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false') {
  throw new Error('Production database TLS certificate verification cannot be disabled.');
}
const ssl = process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : false;
export const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl, max: Number(process.env.DB_POOL_MAX ?? 10), idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 })
  : null;

if (pool) {
  pool.on('error', error => process.stderr.write(JSON.stringify({ event: 'db_pool_error', errorCode: error?.code ?? 'DB_POOL_ERROR', errorType: error?.name ?? 'Error' }) + '\n'));
}
