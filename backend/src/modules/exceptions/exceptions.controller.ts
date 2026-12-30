import { FastifyReply, FastifyRequest } from "fastify";
import { exceptionsService } from "./exceptions.service.js";
import { formatSuccess } from "../../shared/utils/responseFormatter.js";

export class ExceptionsController {
  async getExceptions(request: FastifyRequest, reply: FastifyReply) {
    const { plantId, severity, category } = request.query as any;
    const tenantId = (request.user as any)?.tenantId;
    const data = await exceptionsService.listExceptions(tenantId, plantId || request.user?.plantId, severity, category);
    return reply.send(formatSuccess(data));
  }

  async getException(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const tenantId = (request.user as any)?.tenantId;
    const data = await exceptionsService.getException(request.params.id, tenantId);
    return reply.send(formatSuccess(data));
  }

  async createException(request: FastifyRequest, reply: FastifyReply) {
    const body = request.body as any;
    const tenantId = (request.user as any)?.tenantId;
    const data = await exceptionsService.createException({
      tenantId,
      title: body.title,
      severity: body.severity,
      category: body.category,
      stage: body.stage,
      assetOrOrder: body.assetOrOrder,
      impactDescription: body.impactDescription || body.description,
      owner: body.owner,
      escalationLevel: body.escalationLevel,
      plantId: body.plantId || request.user?.plantId,
      actorUserId: (request.user as any)?.userId || (request.user as any)?.id,
      ipAddress: request.ip,
    });
    return reply.status(201).send(formatSuccess(data, "Exception alert logged in Control Tower"));
  }

  async assignException(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const body = request.body as any;
    const user = (request as any).user || {};
    const data = await exceptionsService.assignException(request.params.id, body, user.tenantId, {
      userId: user.userId || user.id,
      role: user.role,
      ipAddress: request.ip,
    });
    return reply.send(formatSuccess(data, "Exception assigned & escalated"));
  }

  async resolveException(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const body = request.body as any;
    const user = (request as any).user || {};
    const data = await exceptionsService.resolveException(request.params.id, {
      resolutionNotes: body.resolutionNotes || body.notes || "Resolved successfully by Plant Manager",
    }, user.tenantId, {
      userId: user.userId || user.id,
      role: user.role,
      ipAddress: request.ip,
    });
    return reply.send(formatSuccess(data, "Exception marked as resolved"));
  }
}

export const exceptionsController = new ExceptionsController();
