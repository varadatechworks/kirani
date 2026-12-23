import {isIP} from 'node:net';

export function createRateLimiter({limit=120,windowMs=60_000,maxKeys=10_000,trustProxy=false,trustedProxyAddresses=[]}={}){
 if(!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(windowMs)||windowMs<1000||!Number.isSafeInteger(maxKeys)||maxKeys<100||typeof trustProxy!=='boolean'||!Array.isArray(trustedProxyAddresses)||trustedProxyAddresses.some(x=>typeof x!=='string'||!isIP(x)))throw new TypeError('Invalid rate limiter configuration');
 const buckets=new Map();
 const trustedProxies=new Set(trustedProxyAddresses);
 function clientKey(req){
  const remote=typeof req?.socket?.remoteAddress==='string'&&req.socket.remoteAddress.trim()?req.socket.remoteAddress.trim():'unknown';
  if(!trustProxy||!trustedProxies.has(remote))return remote;
  // Production proxy policy must overwrite the header with exactly one validated
  // client IP. Never trust a comma-separated chain or arbitrary forwarded value.
  const forwarded=req?.headers?.['x-forwarded-for'];
  if(typeof forwarded!=='string')return remote;
  const candidate=forwarded.trim();
  return candidate&&!candidate.includes(',')&&isIP(candidate)?candidate:remote;
 }
 function consume(req,now=Date.now()){
  if(!Number.isFinite(now))throw new TypeError('Rate limiter clock must be finite');
  const key=clientKey(req);
  let bucket=buckets.get(key);
  if(!bucket||now-bucket.startedAt>=windowMs){bucket={startedAt:now,count:0};buckets.set(key,bucket);}
  if(bucket.count>=limit)return {allowed:false,limit,remaining:0,resetAt:bucket.startedAt+windowMs,retryAfterSeconds:Math.max(1,Math.ceil((bucket.startedAt+windowMs-now)/1000))};
  bucket.count++;
  if(buckets.size>maxKeys){for(const [k,v] of buckets){if(now-v.startedAt>=windowMs)buckets.delete(k);if(buckets.size<=maxKeys)break;}while(buckets.size>maxKeys)buckets.delete(buckets.keys().next().value);}
  return {allowed:true,limit,remaining:Math.max(0,limit-bucket.count),resetAt:bucket.startedAt+windowMs,retryAfterSeconds:0};
 }
 return Object.freeze({consume,clear:()=>buckets.clear(),size:()=>buckets.size});
}
