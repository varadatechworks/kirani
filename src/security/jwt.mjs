import {createHmac,timingSafeEqual} from 'node:crypto';

export function verifyAccessToken(token,{secret,secrets,issuer,audience,now=Math.floor(Date.now()/1000)}={}){
  const verificationSecrets=Array.isArray(secrets)?secrets:[secret];
  if(typeof token!=='string'||token.length>8192||verificationSecrets.length<1||verificationSecrets.length>2||
     verificationSecrets.some(key=>typeof key!=='string'||Buffer.byteLength(key)<32))throw new Error('Invalid authentication configuration');
  const parts=token.split('.');
  if(parts.length!==3||parts.some(part=>!part||!/^[A-Za-z0-9_-]+$/.test(part)))throw new Error('Invalid token');
  // Buffer's base64url decoder is intentionally permissive. Require canonical
  // unpadded base64url so malformed encodings cannot have ambiguous parses.
  const decodeSegment=part=>{
    const decoded=Buffer.from(part,'base64url');
    if(decoded.toString('base64url')!==part)throw new Error('Invalid token encoding');
    return decoded;
  };
  let header,claims;
  try{
    header=JSON.parse(decodeSegment(parts[0]).toString('utf8'));
    claims=JSON.parse(decodeSegment(parts[1]).toString('utf8'));
  }catch{throw new Error('Invalid token')}
  if(!header||typeof header!=='object'||Array.isArray(header)||header.alg!=='HS256'||header.typ!=='JWT'||
     !claims||typeof claims!=='object'||Array.isArray(claims))throw new Error('Unsupported token');
  const supplied=decodeSegment(parts[2]);
  if(supplied.length!==32)throw new Error('Invalid token signature');
  // Evaluate every configured key to support a bounded rotation overlap without
  // revealing which key matched through an early-return timing difference.
  let signatureValid=false;
  for(const key of verificationSecrets){
    const expected=createHmac('sha256',key).update(parts[0]+'.'+parts[1]).digest();
    const matches=expected.length===supplied.length&&timingSafeEqual(expected,supplied);
    signatureValid=signatureValid||matches;
  }
  if(!signatureValid)throw new Error('Invalid token');
  if(typeof claims.sub!=='string'||!claims.sub.trim()||typeof claims.tenant_id!=='string'||!claims.tenant_id.trim()||
     !Number.isSafeInteger(claims.exp)||claims.exp<=now||
     claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>now))throw new Error('Expired or incomplete token');
  if(issuer&&claims.iss!==issuer)throw new Error('Invalid issuer');
  if(audience&&!(claims.aud===audience||Array.isArray(claims.aud)&&claims.aud.includes(audience)))throw new Error('Invalid audience');
  if(!Array.isArray(claims.roles)||claims.roles.some(role=>typeof role!=='string'||!role.trim()))throw new Error('Invalid roles');
  if(claims.sid!==undefined&&(typeof claims.sid!=='string'||!claims.sid.trim()))throw new Error('Invalid session');
  return Object.freeze({verified:true,userId:claims.sub,tenantId:claims.tenant_id,roles:[...new Set(claims.roles)],sessionId:claims.sid??null});
}
export function bearerToken(header){
  const match=typeof header==='string'&&/^Bearer ([A-Za-z0-9._~-]+)$/.exec(header);
  return match?.[1]??null;
}
