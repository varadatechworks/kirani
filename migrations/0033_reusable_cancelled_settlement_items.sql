BEGIN;
ALTER TABLE farmer_settlement_items
  ADD COLUMN IF NOT EXISTS released_at timestamptz;
ALTER TABLE farmer_settlement_items
  DROP CONSTRAINT IF EXISTS farmer_settlement_items_tenant_id_payable_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS farmer_settlement_items_active_payable_uidx
  ON farmer_settlement_items(tenant_id,payable_id)
  WHERE released_at IS NULL;
COMMIT;
