BEGIN;

CREATE TABLE IF NOT EXISTS private_storage_objects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 owner_id uuid NOT NULL REFERENCES users(id),
 storage_provider text NOT NULL CHECK(length(trim(storage_provider)) BETWEEN 1 AND 80),
 object_key text NOT NULL CHECK(length(trim(object_key)) BETWEEN 1 AND 1024),
 file_name text NOT NULL CHECK(length(trim(file_name)) BETWEEN 1 AND 160),
 content_type text NOT NULL CHECK(content_type IN ('application/pdf','image/jpeg','image/png')),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 1 AND 10485760),
 sha256 char(64) NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 scan_status text NOT NULL DEFAULT 'PENDING' CHECK(scan_status IN ('PENDING','CLEAN','INFECTED','FAILED')),
 scanned_at timestamptz,
 consumed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),
 UNIQUE(storage_provider,object_key),
 CHECK((scan_status='CLEAN' AND scanned_at IS NOT NULL) OR scan_status<>'CLEAN')
);
CREATE INDEX IF NOT EXISTS private_storage_objects_owner_idx
 ON private_storage_objects(tenant_id,owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS private_storage_objects_scan_idx
 ON private_storage_objects(tenant_id,scan_status,created_at)
 WHERE consumed_at IS NULL;

COMMIT;
