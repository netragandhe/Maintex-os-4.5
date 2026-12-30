import { FastifyInstance } from "fastify";
import { exceptionsController } from "./exceptions.controller.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRoles } from "../../middleware/authorize.js";

const exceptionManageGuard = authorizeRoles([
  "supervisor", "line_lead", "maintenance", "maintenance_supervisor",
  "quality", "qa_manager", "qa_lead", "plant_manager",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);

export async function exceptionsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get("", { schema: { tags: ["Exceptions & Alerts"], summary: "List Exceptions" } }, exceptionsController.getExceptions.bind(exceptionsController));
  fastify.post("", { schema: { tags: ["Exceptions & Alerts"], summary: "Create Exception" } }, exceptionsController.createException.bind(exceptionsController));
  fastify.get("/:id", { schema: { tags: ["Exceptions & Alerts"], summary: "Get Exception Details" } }, exceptionsController.getException.bind(exceptionsController));
  fastify.patch<{ Params: { id: string } }>("/:id/assign", { preHandler: [exceptionManageGuard], schema: { tags: ["Exceptions & Alerts"], summary: "Assign and Escalate Exception" } }, exceptionsController.assignException.bind(exceptionsController));
  fastify.patch<{ Params: { id: string } }>("/:id/resolve", { preHandler: [exceptionManageGuard], schema: { tags: ["Exceptions & Alerts"], summary: "Resolve Exception" } }, exceptionsController.resolveException.bind(exceptionsController));
}
