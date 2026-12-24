import { db } from "../../../config/database.js";
import { productionLines, workOrders, downtimeLogs } from "../../../db/schema/index.js";
import { desc, eq } from "drizzle-orm";

export class OperationalContextBuilder {
  static async buildContext(tenantId?: string): Promise<string> {
    if (!tenantId) {
      return `[OPERATIONAL CONTEXT]\nCurrent Time: ${new Date().toISOString()}\nNo tenant context provided.`;
    }
    try {
      // 1. Fetch active lines for this tenant
      const lines = await db
        .select()
        .from(productionLines)
        .where(eq(productionLines.tenantId, tenantId))
        .limit(10);

      // 2. Fetch top recent work orders for this tenant
      const openWOs = await db
        .select()
        .from(workOrders)
        .where(eq(workOrders.tenantId, tenantId))
        .orderBy(desc(workOrders.createdAt))
        .limit(5);

      // 3. Fetch recent downtime logs for this tenant
      const recentDowntimes = await db
        .select()
        .from(downtimeLogs)
        .where(eq(downtimeLogs.tenantId, tenantId))
        .orderBy(desc(downtimeLogs.startTime))
        .limit(5);

      const linesSummary =
        lines.length > 0
          ? lines
              .map(
                (l) =>
                  `- Line: ${l.name} (${l.code}), Status: ${l.status ?? "Unknown"}, Speed: ${l.nominalSpeedBpm ?? "—"} units/min, Health: ${l.healthScore ?? "—"}`
              )
              .join("\n")
          : "- No production lines configured for this organization.";

      const woSummary =
        openWOs.length > 0
          ? openWOs
              .map(
                (w) =>
                  `- WO: ${w.woNumber}, Title: "${w.title}", Priority: ${w.priority}, Status: ${w.status}`
              )
              .join("\n")
          : "- No recent maintenance work orders.";

      const downtimeSummary =
        recentDowntimes.length > 0
          ? recentDowntimes
              .map(
                (d) =>
                  `- Downtime: Reason: ${d.reasonCode}, Duration: ${d.durationMinutes ?? "—"} mins, Category: ${d.category}`
              )
              .join("\n")
          : "- No recent downtime logs recorded.";

      return `
[OPERATIONAL CONTEXT]
Current Time: ${new Date().toISOString()}

ACTIVE PRODUCTION LINES:
${linesSummary}

CRITICAL / RECENT MAINTENANCE WORK ORDERS:
${woSummary}

RECENT DOWNTIME INCIDENTS:
${downtimeSummary}
`.trim();
    } catch (err: any) {
      console.warn("[OperationalContextBuilder] Failed to build live operational context:", err.message);
      return `[OPERATIONAL CONTEXT]\nCurrent Time: ${new Date().toISOString()}\nLive operational data unavailable.`;
    }
  }
}
