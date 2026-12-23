import { createHash, randomUUID } from 'node:crypto';

const MAX_BYTES = 10 * 1024 * 1024;
const SIGNATURES = {
  'application/pdf': bytes => bytes.subarray(0, 5).toString('ascii') === '%PDF-',
  'image/jpeg': bytes => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': bytes => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
};

export class PrivateDocumentError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'PrivateDocumentError';
    this.status = status;
    this.code = code;
  }
}

function validateUpload({ fileName, contentType, bytes }) {
  if (typeof fileName !== 'string' || !fileName.trim() || fileName.length > 160 ||
      fileName.includes('/') || fileName.includes(String.fromCharCode(92)) || Array.from(fileName).some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127) || fileName.trim() === '.' || fileName.trim() === '..') {
    throw new PrivateDocumentError(422, 'DOCUMENT_FILE_NAME_INVALID', 'Provide a safe file name without path components or control characters.');
  }
  if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > MAX_BYTES) {
    throw new PrivateDocumentError(413, 'DOCUMENT_SIZE_INVALID', 'The document must be between 1 byte and 10 MB.');
  }
  if (!Object.hasOwn(SIGNATURES, contentType) || !SIGNATURES[contentType](bytes)) {
    throw new PrivateDocumentError(415, 'DOCUMENT_CONTENT_INVALID', 'The file signature must match an allowed PDF, JPEG or PNG content type.');
  }
  return { fileName: fileName.trim(), contentType, sizeBytes: bytes.length };
}

async function cleanup(storage, ...keys) {
  const failed = new Set();
  for (const key of new Set(keys.filter(Boolean))) {
    try { await storage.deleteObject({ key }); }
    catch { failed.add(key); /* Provider lifecycle policy must purge any abandoned private objects. */ }
  }
  return failed;
}

export function createPrivateDocumentUploadService({ pool, storage, scanner, provider }) {
  const configured = pool && storage && scanner && typeof provider === 'string' && provider.trim() &&
    typeof storage.uploadQuarantine === 'function' &&
    typeof storage.promotePrivate === 'function' &&
    typeof storage.deleteObject === 'function' &&
    typeof scanner.scanPrivateObject === 'function';
  return {
    isConfigured: Boolean(configured),
    async upload({ tenantId, ownerId, fileName, contentType, bytes }) {
      if (!configured) throw new PrivateDocumentError(503, 'PRIVATE_DOCUMENT_UPLOAD_UNAVAILABLE', 'Private document storage and malware scanning are not configured.');
      if (typeof tenantId !== 'string' || !tenantId || typeof ownerId !== 'string' || !ownerId) {
        throw new PrivateDocumentError(401, 'DOCUMENT_OWNER_REQUIRED', 'An authenticated tenant and document owner are required.');
      }
      const metadata = validateUpload({ fileName, contentType, bytes });
      const id = randomUUID();
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      const quarantineKey = `quarantine/${tenantId}/${ownerId}/${id}`;
      const privateKey = `private/${tenantId}/${ownerId}/${id}`;
      let finalKey = null;
      let quarantineCleaned = false;
      try {
        const stored = await storage.uploadQuarantine({ key: quarantineKey, body: bytes, contentType, metadata: { tenantId, ownerId, sha256 } });
        if (!stored || stored.key !== quarantineKey) throw new PrivateDocumentError(502, 'DOCUMENT_STORAGE_FAILED', 'Private quarantine storage did not confirm the expected object key.');
        const scan = await scanner.scanPrivateObject({ key: quarantineKey, sha256, sizeBytes: metadata.sizeBytes, contentType });
        if (!scan || !['CLEAN', 'INFECTED', 'FAILED'].includes(scan.status) || scan.key !== quarantineKey || scan.sha256 !== sha256) {
          throw new PrivateDocumentError(502, 'DOCUMENT_SCAN_UNVERIFIED', 'The malware scanner returned an unverified result.');
        }
        if (scan.status !== 'CLEAN') {
          throw new PrivateDocumentError(422, scan.status === 'INFECTED' ? 'DOCUMENT_INFECTED' : 'DOCUMENT_SCAN_FAILED',
            scan.status === 'INFECTED' ? 'The document did not pass malware scanning.' : 'The document could not be verified by malware scanning.');
        }
        // Set the cleanup target before promotion: adapters may write the destination and then fail.
        finalKey = privateKey;
        const promoted = await storage.promotePrivate({ sourceKey: quarantineKey, destinationKey: privateKey, contentType });
        if (!promoted || promoted.key !== privateKey) throw new PrivateDocumentError(502, 'DOCUMENT_STORAGE_PROMOTION_FAILED', 'The scanned document could not be moved into private storage.');
        const cleanupFailures = await cleanup(storage, quarantineKey);
        quarantineCleaned = !cleanupFailures.has(quarantineKey);
        await pool.query(`INSERT INTO private_storage_objects
          (id,tenant_id,owner_id,storage_provider,object_key,file_name,content_type,size_bytes,sha256,scan_status,scanned_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'CLEAN',now())`,
        [id, tenantId, ownerId, provider.trim(), privateKey, metadata.fileName, metadata.contentType, metadata.sizeBytes, sha256]);
        return { id, fileName: metadata.fileName, contentType: metadata.contentType, sizeBytes: metadata.sizeBytes, sha256, scanStatus: 'CLEAN' };
      } catch (error) {
        await cleanup(storage, finalKey, quarantineCleaned ? null : quarantineKey);
        throw error;
      }
    }
  };
}
