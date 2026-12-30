-- MP-1 P0-05: Concurrent Material Reservation Safety & DB Constraints (R51)
-- Ensures non-negative stock, reserved_quantity <= current_quantity, and idempotency keys.

-- Safely normalize any legacy over-reserved rows without deleting records
UPDATE public.inventory_lots
   SET reserved_quantity = LEAST(GREATEST(COALESCE(reserved_quantity, 0), 0), GREATEST(COALESCE(current_quantity, 0), 0)),
       current_quantity = GREATEST(COALESCE(current_quantity, 0), 0)
 WHERE current_quantity < 0
    OR reserved_quantity < 0
    OR reserved_quantity > current_quantity;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_inventory_lots_non_negative_qty'
  ) THEN
    ALTER TABLE public.inventory_lots
      ADD CONSTRAINT chk_inventory_lots_non_negative_qty CHECK (current_quantity >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_inventory_lots_non_negative_reserved'
  ) THEN
    ALTER TABLE public.inventory_lots
      ADD CONSTRAINT chk_inventory_lots_non_negative_reserved CHECK (reserved_quantity >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_inventory_lots_reserved_lte_current'
  ) THEN
    ALTER TABLE public.inventory_lots
      ADD CONSTRAINT chk_inventory_lots_reserved_lte_current CHECK (reserved_quantity <= current_quantity);
  END IF;
END $$;

ALTER TABLE public.raw_material_reservations
  ADD COLUMN IF NOT EXISTS idempotency_key varchar(120);

CREATE UNIQUE INDEX IF NOT EXISTS uq_raw_material_reservations_tenant_idempotency
  ON public.raw_material_reservations (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
