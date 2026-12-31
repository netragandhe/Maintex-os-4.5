/** Quantity a reservation still holds on one inventory lot. */
export interface LotAllocation {
  lotId: string;
  quantity: number;
}

const round4 = (n: number) => Number(n.toFixed(4));

/** Reads raw_material_reservations.lot_allocations. Returns null for older rows that never recorded it. */
export function parseLotAllocations(value: unknown): LotAllocation[] | null {
  if (!Array.isArray(value)) return null;
  return value
    .map((a: any) => ({ lotId: String(a?.lotId || ""), quantity: Number(a?.quantity) || 0 }))
    .filter((a) => a.lotId && a.quantity > 0);
}

export function allocatedOnLot(allocations: LotAllocation[], lotId: string): number {
  return round4(allocations.filter((a) => a.lotId === lotId).reduce((sum, a) => sum + a.quantity, 0));
}

export function totalAllocated(allocations: LotAllocation[]): number {
  return round4(allocations.reduce((sum, a) => sum + a.quantity, 0));
}

export function addToLot(allocations: LotAllocation[], lotId: string, quantity: number): LotAllocation[] {
  const next = round4(allocatedOnLot(allocations, lotId) + quantity);
  return [...allocations.filter((a) => a.lotId !== lotId), { lotId, quantity: next }];
}

/** Removes up to `quantity` from one lot and drops the lot once nothing is left on it. */
export function takeFromLot(
  allocations: LotAllocation[],
  lotId: string,
  quantity: number
): { allocations: LotAllocation[]; taken: number } {
  const held = allocatedOnLot(allocations, lotId);
  const taken = round4(Math.min(held, Math.max(0, quantity)));
  const left = round4(held - taken);
  const others = allocations.filter((a) => a.lotId !== lotId);
  return { allocations: left > 0 ? [...others, { lotId, quantity: left }] : others, taken };
}
