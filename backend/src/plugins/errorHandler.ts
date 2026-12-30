import { randomUUID } from "node:crypto";
import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AppError } from "../shared/errors/AppError.js";
import { formatError } from "../shared/utils/responseFormatter.js";

export function errorHandler(error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) {
  request.log.error(error);

  // 1. Zod Validation Errors
  if (error instanceof ZodError) {
    const formattedIssues = error.issues.map((i) => ({
      field: i.path.join("."),
      message: i.message,
      code: i.code,
    }));

    return reply.status(400).send(
      formatError("Request validation failed", "VALIDATION_ERROR", formattedIssues)
    );
  }

  // 2. Insufficient Inventory Error (Task 19)
  if ((error as any).code === "INSUFFICIENT_INVENTORY") {
    const availableQuantity = (error as any).availableQuantity ?? (error as any).details?.availableQuantity;
    const requestedQuantity = (error as any).requestedQuantity ?? (error as any).details?.requestedQuantity;
    const uom = (error as any).uom ?? (error as any).details?.uom;
    return reply.status(400).send({
      success: false,
      code: "INSUFFICIENT_INVENTORY",
      message: error.message,
      availableQuantity,
      requestedQuantity,
      uom,
      error: {
        code: "INSUFFICIENT_INVENTORY",
        message: error.message,
        availableQuantity,
        requestedQuantity,
        uom,
      }
    });
  }

  // 3. Custom AppError Domain Errors (also check statusCode property for ESM/subclassing compatibility)
  if (error instanceof AppError || (error as any).statusCode) {
    const statusCode = (error as any).statusCode || 400;
    return reply.status(statusCode).send(
      formatError(error.message, (error as any).code || "APP_ERROR", (error as any).details)
    );
  }

  // 3. Fastify Schema Validation Errors
  if ("validation" in error && error.validation) {
    return reply.status(400).send(
      formatError(error.message, "VALIDATION_ERROR", error.validation)
    );
  }

  // 4. JWT Errors
  if (error.name === "JsonWebTokenError" || error.message.includes("jwt")) {
    return reply.status(401).send(
      formatError("Invalid or expired authentication token", "UNAUTHORIZED")
    );
  }

  // 5. Empty JSON Body Error Handling for DELETE / POST requests
  if ((error as any).code === "FST_ERR_CTP_EMPTY_JSON_BODY") {
    return reply.status(200).send(
      formatError("Action completed successfully", "SUCCESS")
    );
  }

  // 6. PostgreSQL Error Normalization (prevent leaking SQL/schema/constraint internals)
  const pgCode = String((error as any)?.code || (error as any)?.cause?.code || "");
  if (pgCode === "22P02") {
    return reply.status(400).send(formatError("Invalid identifier or parameter format.", "INVALID_INPUT"));
  }
  if (pgCode === "23505") {
    return reply.status(409).send(formatError("A record with the same unique identifier already exists.", "CONFLICT"));
  }
  if (pgCode === "23503") {
    return reply.status(400).send(formatError("Referenced record does not exist or cannot be removed while in use.", "REFERENCE_ERROR"));
  }
  if (pgCode === "23514") {
    return reply.status(409).send(formatError("Operation violates a data integrity constraint.", "CONSTRAINT_VIOLATION"));
  }

  // 7. Fallback Internal Server Error (Never leak raw DB/internal errors in any environment)
  const referenceId = randomUUID().slice(0, 8).toUpperCase();
  request.log.error({ err: error, referenceId }, "Unhandled server error");
  return reply.status(500).send(
    formatError(
      `An unexpected server error occurred. Reference: ${referenceId}`,
      "INTERNAL_SERVER_ERROR",
      { referenceId }
    )
  );
}

