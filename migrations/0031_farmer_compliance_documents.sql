BEGIN;

CREATE TABLE IF NOT EXISTS farmer_compliance_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 farmer_id uuid NOT NULL REFERENCES users(id),
 farmer_profile_id uuid NOT NULL REFERENCES farmer_profiles(id),
 document_type text NOT NULL CHECK(document_type IN ('LAND_RECORD','FARM_REGISTRATION','FPO_REGISTRATION','BANK_PROOF','TAX_REGISTRATION','OTHER')),
 storage_object_id uuid NOT NULL,
 file_name text NOT NULL CHECK(length(trim(file_name)) BETWEEN 1 AND 160),
 content_type text NOT NULL CHECK(content_type IN ('application/pdf','image/jpeg','image/png')),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 1 AND 10485760),
 expires_on date,
 notes text,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','WITHDRAWN')),
 review_note text,
 reviewed_by uuid REFERENCES users(id),
 reviewed_at timestamptz,
 submitted_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),
 CHECK((status='PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status<>'PENDING' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS farmer_compliance_documents_queue_idx
 ON farmer_compliance_documents(tenant_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS farmer_compliance_documents_farmer_idx
 ON farmer_compliance_documents(tenant_id,farmer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS farmer_compliance_documents_expiry_idx
 ON farmer_compliance_documents(tenant_id,expires_on) WHERE status='APPROVED' AND expires_on IS NOT NULL;

CREATE TABLE IF NOT EXISTS farmer_compliance_document_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 document_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES users(id),
 event_type text NOT NULL CHECK(event_type IN ('SUBMITTED','APPROVED','REJECTED','WITHDRAWN')),
 reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,document_id) REFERENCES farmer_compliance_documents(tenant_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS farmer_compliance_document_events_history_idx
 ON farmer_compliance_document_events(tenant_id,document_id,created_at);

COMMIT;
