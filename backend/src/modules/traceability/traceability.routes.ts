import { FastifyInstance } from "fastify";
import { traceabilityController } from "./traceability.controller.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRoles } from "../../middleware/authorize.js";
import { requireModule } from "../../middleware/requireModule.js";

const traceabilityReadGuard = authorizeRoles([
  "warehouse", "quality", "qa_manager", "qa_lead", "planner", "supervisor", "line_lead",
  "plant_manager", "executive", "ci_engineer",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);
const recallSimulationGuard = authorizeRoles([
  "quality", "qa_manager", "qa_lead", "warehouse", "plant_manager",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);

export async function traceabilityRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireModule("move"));

  fastify.get<{ Params: { lotNumber: string } }>("/genealogy/:lotNumber", { preHandler: [traceabilityReadGuard], schema: { tags: ["360° Traceability"], summary: "Get 360° Forward/Backward Lot Genealogy Graph" } }, traceabilityController.getGenealogy.bind(traceabilityController));
  fastify.post("/recall/simulate", { preHandler: [recallSimulationGuard], schema: { tags: ["360° Traceability"], summary: "Execute Digital Recall Simulation" } }, traceabilityController.runRecallSimulation.bind(traceabilityController));
}
