import test from 'node:test';
import assert from 'node:assert/strict';
import {createRateLimiter} from '../src/security/rate-limit.mjs';

test('rate limiter allows configured requests then returns retry window',()=>{
 const limiter=createRateLimiter({limit:2,windowMs:10_000});
 const req={headers:{},socket:{remoteAddress:'127.0.0.1'}};
 assert.equal(limiter.consume(req,1000).allowed,true);
 assert.equal(limiter.consume(req,1001).remaining,0);
 const blocked=limiter.consume(req,1002);
 assert.equal(blocked.allowed,false);assert.equal(blocked.retryAfterSeconds,10);
 assert.equal(limiter.consume(req,11_001).allowed,true);
});
test('rate limiter keys trusted forwarded addresses only when proxy trust is enabled',()=>{
 const req={headers:{'x-forwarded-for':'203.0.113.8, 10.0.0.1'},socket:{remoteAddress:'10.0.0.2'}};
 const trusted=createRateLimiter({limit:1,windowMs:1000,trustProxy:true});
 const untrusted=createRateLimiter({limit:1,windowMs:1000,trustProxy:false});
 assert.equal(trusted.consume(req,1000).allowed,true);
 // A proxy must overwrite X-Forwarded-For with one address. A chain is not trusted.
 assert.equal(trusted.consume({...req,socket:{remoteAddress:'10.0.0.3'}},1001).allowed,true);
 assert.equal(untrusted.consume(req,1000).allowed,true);
 assert.equal(untrusted.consume({...req,socket:{remoteAddress:'10.0.0.3'}},1001).allowed,true);
 assert.equal(untrusted.consume({...req,socket:{remoteAddress:'10.0.0.2'}},1002).allowed,false);
});

test('rate limiter bounds key growth and rejects unsafe configuration',()=>{
 const limiter=createRateLimiter({limit:1,windowMs:1000,maxKeys:100});
 for(let i=0;i<150;i++)limiter.consume({headers:{},socket:{remoteAddress:'10.0.0.'+i}},1000);
 assert.ok(limiter.size()<=100);
 assert.throws(()=>createRateLimiter({limit:0}));
 assert.throws(()=>createRateLimiter({windowMs:10}));
 assert.throws(()=>createRateLimiter({maxKeys:10}));
});

test('rate limiter handles missing request metadata and ignores untrusted forwarded headers',()=>{
 const limiter=createRateLimiter({limit:2,windowMs:5000,trustProxy:true});
 assert.equal(limiter.consume({},1000).allowed,true);
 assert.equal(limiter.consume({headers:{'x-forwarded-for':42},socket:{}},1001).allowed,true);
 assert.equal(limiter.consume({headers:{'x-forwarded-for':'   '},socket:{remoteAddress:'unknown'}},1002).allowed,false);
});

test('rate limiter removes expired buckets before enforcing its key cap',()=>{
 const limiter=createRateLimiter({limit:3,windowMs:1000,maxKeys:100});
 for(let i=0;i<100;i++) limiter.consume({socket:{remoteAddress:'stale-'+i}},1000);
 assert.equal(limiter.size(),100);
 const result=limiter.consume({socket:{remoteAddress:'fresh-client'}},2500);
 assert.equal(result.allowed,true);
 assert.equal(limiter.size(),100);
});

test('trusted proxy accepts only a single valid forwarded IP address',()=>{
 const limiter=createRateLimiter({limit:1,windowMs:5000,trustProxy:true,trustedProxyAddresses:['10.0.0.2']});
 const request=(forwarded,remote='10.0.0.2')=>({headers:{'x-forwarded-for':forwarded},socket:{remoteAddress:remote}});
 assert.equal(limiter.consume(request('203.0.113.8'),1000).allowed,true);
 // An untrusted remote cannot spoof the forwarded client address.
 assert.equal(limiter.consume(request('203.0.113.8','10.0.0.3'),1001).allowed,true);
 // The configured proxy's same forwarded client remains rate limited.
 assert.equal(limiter.consume(request('203.0.113.8','10.0.0.2'),1002).allowed,false);
 // Chains, hostnames and malformed addresses fall back to the socket peer.
 assert.equal(limiter.consume(request('198.51.100.9, 10.0.0.1','10.0.0.4'),1003).allowed,true);
 assert.equal(limiter.consume(request('attacker.example','10.0.0.4'),1004).allowed,false);
 assert.equal(limiter.consume(request(' 203.0.113.8 '),1005).allowed,true);
});
test('rate limiter rejects non-finite clock input and invalid proxy option',()=>{
 const limiter=createRateLimiter();
 assert.throws(()=>limiter.consume({},NaN));
 assert.throws(()=>createRateLimiter({trustProxy:'true'}));
});
