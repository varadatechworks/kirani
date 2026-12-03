BEGIN;

ALTER TABLE procurement_orders DROP CONSTRAINT IF EXISTS procurement_orders_status_check;
ALTER TABLE procurement_orders ADD CONSTRAINT procurement_orders_status_check
 CHECK(status IN ('PENDING_APPROVAL','ISSUED','ACCEPTED','REJECTED','PARTIALLY_RECEIVED','RECEIVED','CANCELLED'));

CREATE TABLE IF NOT EXISTS procurement_approval_policies (
 tenant_id uuid PRIMARY KEY REFERENCES tenants(id),
 enabled boolean NOT NULL DEFAULT false,
 threshold_minor bigint NOT NULL DEFAULT 100000 CHECK(threshold_minor>0),
 updated_by uuid REFERENCES users(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS procurement_orders_approval_queue_idx
 ON procurement_orders(tenant_id,created_at DESC) WHERE status='PENDING_APPROVAL';

COMMIT;
