-- Migration 0011: remember how much of a reservation sits on each inventory lot (R51)
-- One reservation can take stock from several lots. Without this, releasing it only freed the first lot.
-- Additive and re-runnable. NULL = older reservation, created before per-lot amounts were recorded.

ALTER TABLE public.raw_material_reservations
  ADD COLUMN IF NOT EXISTS lot_allocations jsonb;
