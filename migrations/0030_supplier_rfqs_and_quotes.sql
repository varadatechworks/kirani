BEGIN;

CREATE TABLE IF NOT EXISTS procurement_rfqs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 rfq_number text NOT NULL CHECK(length(trim(rfq_number)) BETWEEN 3 AND 60),
 product_id uuid NOT NULL REFERENCES products(id),
 requested_quantity numeric(12,3) NOT NULL CHECK(requested_quantity>0),
 unit_code text NOT NULL CHECK(length(trim(unit_code)) BETWEEN 1 AND 20),
 expected_delivery_date date NOT NULL,
 quote_deadline timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','AWARDED','CANCELLED','EXPIRED')),
 notes text,
 created_by uuid NOT NULL REFERENCES users(id),
 awarded_quote_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,rfq_number),
 UNIQUE(tenant_id,id),
 CHECK(quote_deadline>created_at)
);
CREATE INDEX IF NOT EXISTS procurement_rfqs_open_idx
 ON procurement_rfqs(tenant_id,status,quote_deadline);

CREATE TABLE IF NOT EXISTS procurement_rfq_quotes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 rfq_id uuid NOT NULL REFERENCES procurement_rfqs(id) ON DELETE CASCADE,
 farmer_id uuid NOT NULL REFERENCES users(id),
 listing_id uuid NOT NULL REFERENCES farmer_listings(id),
 offered_quantity numeric(12,3) NOT NULL CHECK(offered_quantity>0),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor>=0),
 expected_delivery_date date NOT NULL,
 valid_until date,
 notes text,
 status text NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','AWARDED','DECLINED','WITHDRAWN')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,rfq_id,farmer_id),
 UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,rfq_id) REFERENCES procurement_rfqs(tenant_id,id),
 FOREIGN KEY(tenant_id,listing_id) REFERENCES farmer_listings(tenant_id,id)
);
CREATE INDEX IF NOT EXISTS procurement_rfq_quotes_compare_idx
 ON procurement_rfq_quotes(tenant_id,rfq_id,status,unit_price_minor,created_at);

ALTER TABLE procurement_rfqs
 ADD CONSTRAINT procurement_rfqs_awarded_quote_fk
 FOREIGN KEY(tenant_id,awarded_quote_id)
 REFERENCES procurement_rfq_quotes(tenant_id,id);

COMMIT;
