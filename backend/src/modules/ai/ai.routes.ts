import { FastifyInstance } from "fastify";
import { aiController } from "./ai.controller.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRoles } from "../../middleware/authorize.js";
import { requireModule } from "../../middleware/requireModule.js";

const aiAccessGuard = authorizeRoles([
  "executive", "plant_manager", "planner", "supervisor", "ci_engineer",
  "quality", "qa_manager", "qa_lead", "maintenance", "warehouse",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);
const aiDecisionGuard = authorizeRoles([
  "executive", "plant_manager", "planner",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);

export async function aiRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireModule("intelligence"));
  fastify.addHook("preHandler", aiAccessGuard);

  fastify.get("/insights", { schema: { tags: ["AI & Operations Intelligence"], summary: "List AI Insights" } }, aiController.getInsights.bind(aiController));
  fastify.post<{ Params: { id: string } }>("/insights/:id/approve", { preHandler: [aiDecisionGuard], schema: { tags: ["AI & Operations Intelligence"], summary: "Approve AI Recommendation" } }, aiController.approveInsight.bind(aiController));
  fastify.post<{ Params: { id: string } }>("/insights/:id/reject", { preHandler: [aiDecisionGuard], schema: { tags: ["AI & Operations Intelligence"], summary: "Reject AI Recommendation" } }, aiController.rejectInsight.bind(aiController));
  fastify.post("/chat", { schema: { tags: ["AI & Operations Intelligence"], summary: "AI Operational Assistant Query" } }, aiController.chat.bind(aiController));
}
