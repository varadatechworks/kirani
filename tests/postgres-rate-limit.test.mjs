import test from 'node:test';
import assert from 'node:assert/strict';
import {createPostgresRateLimiter} from '../src/security/postgres-rate-limit.mjs';

const secret='a-strong-test-secret-with-at-least-32-bytes';
test('PostgreSQL rate limiter enforces a shared fixed window and hashes client identity',async()=>{
 const calls=[];
 const db={async query(sql,params){calls.push({sql,params});return {rowCount:1,rows:[{request_count:calls.length,reset_at:Date.now()+60_000}]};}};
 const limiter=createPostgresRateLimiter({db,limit:2,windowMs:60_000,keySecret:secret});
 const req={headers:{},socket:{remoteAddress:'203.0.113.8'}};
 assert.equal((await limiter.consume(req)).allowed,true);
 assert.equal((await limiter.consume(req)).remaining,0);
 const blocked=await limiter.consume(req);
 assert.equal(blocked.allowed,false);
 assert.equal(blocked.retryAfterSeconds>=1,true);
 assert.match(calls[0].params[0],/^[a-f0-9]{64}$/);
 assert.notEqual(calls[0].params[0],'203.0.113.8');
 assert.match(calls[0].sql,/ON CONFLICT/);
});
test('PostgreSQL rate limiter respects trusted proxy overwrite contract and ignores chains',async()=>{
 const keys=[];
 const db={async query(sql,params){keys.push(params[0]);return {rowCount:1,rows:[{request_count:1,reset_at:Date.now()+5000}]};}};
 const limiter=createPostgresRateLimiter({db,limit:5,windowMs:5000,keySecret:secret,trustProxy:true,trustedProxyAddresses:['10.0.0.1']});
 await limiter.consume({headers:{'x-forwarded-for':'198.51.100.2'},socket:{remoteAddress:'10.0.0.1'}});
 await limiter.consume({headers:{'x-forwarded-for':'198.51.100.2, 10.0.0.1'},socket:{remoteAddress:'10.0.0.1'}});
 await limiter.consume({headers:{'x-forwarded-for':'198.51.100.2'},socket:{remoteAddress:'10.0.0.2'}});
 assert.notEqual(keys[0],keys[1]);
 assert.notEqual(keys[0],keys[2]);
});
test('PostgreSQL rate limiter fails closed on storage errors and validates configuration',async()=>{
 assert.throws(()=>createPostgresRateLimiter({db:{query(){}},keySecret:'short'}));
 assert.throws(()=>createPostgresRateLimiter({db:{query(){}},keySecret:secret,limit:0}));
 const limiter=createPostgresRateLimiter({db:{async query(){throw new Error('database down');}},keySecret:secret});
 await assert.rejects(limiter.consume({}),/database down/);
});
test('PostgreSQL rate limiter cleanup is bounded and validates its limits',async()=>{
 let call;
 const limiter=createPostgresRateLimiter({db:{async query(sql,params){call={sql,params};return {rowCount:2,rows:[]};}},keySecret:secret});
 assert.equal(await limiter.prune({olderThanMs:86_400_000,batchSize:20}),2);
 assert.equal(call.params[1],20);
 await assert.rejects(limiter.prune({batchSize:20_000}),/Invalid rate limiter cleanup bounds/);
});
