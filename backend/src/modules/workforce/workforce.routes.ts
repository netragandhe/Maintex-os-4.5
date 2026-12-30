import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRoles } from "../../middleware/authorize.js";
import { workforceService } from "./workforce.service.js";
import { formatSuccess } from "../../shared/utils/responseFormatter.js";

const workforceReadRoles = authorizeRoles([
  "supervisor", "line_lead", "planner", "plant_manager", "quality", "qa_manager", "executive",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);
const workforceWriteRoles = authorizeRoles([
  "supervisor", "planner", "plant_manager",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);

export async function workforceRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", async (request, reply) => {
    if (request.method === "GET") return workforceReadRoles(request, reply);
    return workforceWriteRoles(request, reply);
  });

  // B1 (R08): Qualifications
  fastify.get("/qualifications", { schema: { tags: ["Workforce & Labour"], summary: "List Employee Qualifications (R08)" } }, async (req, reply) => {
    const q = (req.query as any) || {};
    const data = await workforceService.listQualifications(req.user.tenantId, { employeeId: q.employeeId, qualificationType: q.qualificationType });
    return reply.send(formatSuccess(data));
  });

  fastify.post("/qualifications", { schema: { tags: ["Workforce & Labour"], summary: "Create Employee Qualification Record (R08)" } }, async (req, reply) => {
    const data = await workforceService.createQualification(req.user.tenantId, req.body || {}, req.user.userId);
    return reply.status(201).send(formatSuccess(data, "Qualification recorded"));
  });

  fastify.get("/qualifications/reminders", { schema: { tags: ["Workforce & Labour"], summary: "List Expiring/Expired Qualification Renewal Reminders (R08)" } }, async (req, reply) => {
    const data = await workforceService.getRenewalReminders(req.user.tenantId);
    return reply.send(formatSuccess(data));
  });

  // B2 (R18): Worker-Level Shift Assignments & Capacity Checks
  fastify.get("/assignments", { schema: { tags: ["Workforce & Labour"], summary: "List Worker Shift Assignments (R18)" } }, async (req, reply) => {
    const q = (req.query as any) || {};
    const data = await workforceService.listShiftAssignments(req.user.tenantId, { shiftId: q.shiftId, employeeId: q.employeeId });
    return reply.send(formatSuccess(data));
  });

  fastify.post("/assignments", { schema: { tags: ["Workforce & Labour"], summary: "Assign Worker to Shift/Station with Qualification, Double-Booking & Capacity Checks (R08/R18)" } }, async (req, reply) => {
    const data = await workforceService.assignWorkerToShift(req.user.tenantId, req.body || {}, req.user.userId);
    return reply.status(201).send(formatSuccess(data, "Worker assigned to shift"));
  });

  // B4 (R38): Attendance & Batch Labour KPI
  fastify.get("/attendance", { schema: { tags: ["Workforce & Labour"], summary: "List Tenant & Plant-Scoped Employee Attendance (R38)" } }, async (req, reply) => {
    const q = (req.query as any) || {};
    const plantId = q.plantId || (req.user as any)?.plantId || null;
    const data = await workforceService.listAttendance(req.user.tenantId, plantId, {
      employeeId: q.employeeId,
      fromDate: q.fromDate,
      toDate: q.toDate,
    });
    return reply.send(formatSuccess(data));
  });

  fastify.post("/attendance", { schema: { tags: ["Workforce & Labour"], summary: "Record Employee Attendance with Break Deduction (R38)" } }, async (req, reply) => {
    const data = await workforceService.recordAttendance(req.user.tenantId, req.body || {});
    return reply.status(201).send(formatSuccess(data, "Attendance recorded"));
  });

  fastify.get("/labour-kpi", { schema: { tags: ["Workforce & Labour"], summary: "Get Real Batch Labour Hours & Cost KPI (R38)" } }, async (req, reply) => {
    const q = (req.query as any) || {};
    const data = await workforceService.getBatchLabourKpi(req.user.tenantId, { fromDate: q.fromDate, toDate: q.toDate });
    return reply.send(formatSuccess(data));
  });

  // B5 (R39): Shift Staffing Forecast
  fastify.get("/staffing-forecast", { schema: { tags: ["Workforce & Labour"], summary: "Get Shift Staffing Forecast vs Demand (R39)" } }, async (req, reply) => {
    const q = (req.query as any) || {};
    const data = await workforceService.getShiftStaffingForecast(req.user.tenantId, q.plantId);
    return reply.send(formatSuccess(data));
  });
}
