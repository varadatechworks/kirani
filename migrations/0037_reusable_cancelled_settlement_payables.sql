BEGIN;

-- A cancelled draft releases its payables. Preserve the historical settlement
-- items, but allow those payables to be attached to a later settlement batch.
ALTER TABLE farmer_settlement_items
  DROP CONSTRAINT IF EXISTS farmer_settlement_items_tenant_id_payable_id_key;

UPDATE farmer_settlement_items i
SET released_at=COALESCE(i.released_at,now())
FROM farmer_settlement_batches s
WHERE s.id=i.settlement_id
  AND s.tenant_id=i.tenant_id
  AND s.status='CANCELLED'
  AND i.released_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS farmer_settlement_items_active_payable_uq
  ON farmer_settlement_items(tenant_id,payable_id)
  WHERE released_at IS NULL;

COMMIT;
