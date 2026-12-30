export interface GenealogyNode {
  id: string;
  type: "SUPPLIER" | "RAW_LOT" | "BATCH" | "FINISHED_LOT" | "PALLET" | "SHIPMENT" | "CUSTOMER";
  label: string;
  code: string;
  status: string;
  details?: Record<string, any>;
  children?: GenealogyNode[];
}

export function buildSampleTraceabilityTree(_lotNumber: string): never {
  throw new Error("Sample traceability data is disabled; query tenant-scoped database batches instead.");
}
