import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';

/**
 * Shared fixed-window limiter. Every instance uses the same PostgreSQL row,
 * so limits are consistent across application replicas. The caller must fail
 * closed if the database is unavailable; do not silently fall back to memory.
 */
export function createPostgresRateLimiter({db,limit=120,windowMs=60_000,trustProxy=false,trustedProxyAddresses=[],keySecret}={}){
 if(!db||typeof db.query!=='function')throw new TypeError('A PostgreSQL query client is required');
 if(typeof keySecret!=='string'||Buffer.byteLength(keySecret)<32)throw new TypeError('A rate-limit key secret of at least 32 bytes is required');
 if(!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(windowMs)||windowMs<1000||typeof trustProxy!=='boolean'||!Array.isArray(trustedProxyAddresses)||trustedProxyAddresses.some(x=>typeof x!=='string'||!isIP(x)))throw new TypeError('Invalid PostgreSQL rate limiter configuration');
 const trustedProxies=new Set(trustedProxyAddresses);
 const clientAddress=req=>{
  const remote=typeof req?.socket?.remoteAddress==='string'&&req.socket.remoteAddress.trim()?req.socket.remoteAddress.trim():'unknown';
  if(!trustProxy||!trustedProxies.has(remote))return remote;
  const forwarded=req?.headers?.['x-forwarded-for'];
  if(typeof forwarded!=='string')return remote;
  const value=forwarded.trim();
  return value&&!value.includes(',')&&isIP(value)?value:remote;
 };
 async function consume(req){
  const address=clientAddress(req);
  const keyHash=createHmac('sha256',keySecret).update(address).digest('hex');
  const result=await db.query(`INSERT INTO api_rate_limit_buckets(key_hash,window_started_at,request_count,updated_at)
   VALUES($1,clock_timestamp(),1,clock_timestamp())
   ON CONFLICT(key_hash) DO UPDATE SET
    window_started_at=CASE WHEN api_rate_limit_buckets.window_started_at <= clock_timestamp()-($2::bigint * interval '1 millisecond') THEN clock_timestamp() ELSE api_rate_limit_buckets.window_started_at END,
    request_count=CASE WHEN api_rate_limit_buckets.window_started_at <= clock_timestamp()-($2::bigint * interval '1 millisecond') THEN 1 ELSE api_rate_limit_buckets.request_count+1 END,
    updated_at=clock_timestamp()
   RETURNING request_count,window_started_at,extract(epoch FROM (window_started_at+($2::bigint * interval '1 millisecond')))*1000 AS reset_at`,[keyHash,windowMs]);
  if(!result.rowCount)throw new Error('Rate limiter did not return a bucket');
  const row=result.rows[0],count=Number(row.request_count),resetAt=Number(row.reset_at);
  if(!Number.isSafeInteger(count)||!Number.isFinite(resetAt))throw new Error('Rate limiter returned invalid bucket state');
  return {allowed:count<=limit,limit,remaining:Math.max(0,limit-count),resetAt,retryAfterSeconds:count<=limit?0:Math.max(1,Math.ceil((resetAt-Date.now())/1000))};
 }
 async function prune({olderThanMs=86_400_000,batchSize=1000}={}){
  if(!Number.isSafeInteger(olderThanMs)||olderThanMs<windowMs||!Number.isSafeInteger(batchSize)||batchSize<1||batchSize>10_000)throw new TypeError('Invalid rate limiter cleanup bounds');
  const result=await db.query(`DELETE FROM api_rate_limit_buckets WHERE key_hash IN (SELECT key_hash FROM api_rate_limit_buckets WHERE updated_at < now()-($1::bigint * interval '1 millisecond') ORDER BY updated_at LIMIT $2) RETURNING key_hash`,[olderThanMs,batchSize]);
  return result.rowCount;
 }
 return Object.freeze({consume,prune});
}
