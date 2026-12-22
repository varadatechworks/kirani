BEGIN;
ALTER TABLE farmer_listings ADD COLUMN IF NOT EXISTS expires_on date;
UPDATE farmer_listings SET expires_on=(current_date+90) WHERE expires_on IS NULL;
ALTER TABLE farmer_listings ALTER COLUMN expires_on SET DEFAULT (current_date+90);
ALTER TABLE farmer_listings ALTER COLUMN expires_on SET NOT NULL;
CREATE INDEX IF NOT EXISTS farmer_listings_expiry_idx ON farmer_listings(tenant_id,expires_on) WHERE status='APPROVED';
COMMIT;
