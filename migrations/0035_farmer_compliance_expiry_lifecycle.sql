BEGIN;

ALTER TABLE farmer_compliance_documents
 DROP CONSTRAINT IF EXISTS farmer_compliance_documents_status_check;
ALTER TABLE farmer_compliance_documents
 ADD CONSTRAINT farmer_compliance_documents_status_check
 CHECK(status IN ('PENDING','APPROVED','REJECTED','WITHDRAWN','EXPIRED'));

ALTER TABLE farmer_compliance_document_events
 DROP CONSTRAINT IF EXISTS farmer_compliance_document_events_event_type_check;
ALTER TABLE farmer_compliance_document_events
 ADD CONSTRAINT farmer_compliance_document_events_event_type_check
 CHECK(event_type IN ('SUBMITTED','APPROVED','REJECTED','WITHDRAWN','EXPIRED'));

ALTER TABLE farmer_compliance_document_events
 ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE farmer_compliance_document_events
 ADD COLUMN IF NOT EXISTS actor_type text NOT NULL DEFAULT 'USER'
 CHECK(actor_type IN ('USER','SYSTEM'));

CREATE INDEX IF NOT EXISTS farmer_compliance_documents_due_expiry_idx
 ON farmer_compliance_documents(expires_on,id)
 WHERE status='APPROVED' AND expires_on IS NOT NULL;

COMMIT;
