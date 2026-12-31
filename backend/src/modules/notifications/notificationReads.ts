import { pool } from "../../config/database.js";
import { ValidationError } from "../../shared/errors/AppError.js";
import { isValidUuid, requireTenantId } from "../../shared/utils/tenantContext.js";

/**
 * Per-user read and dismissed state helpers for public.notifications (F17).
 * Never mutates shared notifications.is_read or deletes shared notification rows.
 */
export function requireValidUserId(userId?: string | null): string {
  if (!userId || !isValidUuid(userId)) {
    throw new ValidationError("Authenticated user context is required.");
  }
  return userId;
}

export async function markNotificationReadForUser(
  tenantId: string,
  userId: string,
  notificationId: string
): Promise<void> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  await pool.query(
    `INSERT INTO public.notification_reads (notification_id, user_id, tenant_id, read_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, NOW())
     ON CONFLICT (notification_id, user_id)
     DO UPDATE SET read_at = COALESCE(public.notification_reads.read_at, NOW())`,
    [notificationId, validUser, validTenant]
  );
}

export async function markNotificationsReadForUser(
  tenantId: string,
  userId: string,
  notificationIds: string[]
): Promise<number> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  const ids = notificationIds.filter((id) => isValidUuid(id));
  if (ids.length === 0) return 0;
  const res = await pool.query(
    `INSERT INTO public.notification_reads (notification_id, user_id, tenant_id, read_at)
     SELECT unnest($1::uuid[]), $2::uuid, $3::uuid, NOW()
     ON CONFLICT (notification_id, user_id)
     DO UPDATE SET read_at = COALESCE(public.notification_reads.read_at, NOW())`,
    [ids, validUser, validTenant]
  );
  return res.rowCount ?? ids.length;
}

export async function dismissNotificationForUser(
  tenantId: string,
  userId: string,
  notificationId: string
): Promise<void> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  await pool.query(
    `INSERT INTO public.notification_reads (notification_id, user_id, tenant_id, read_at, dismissed_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, NOW(), NOW())
     ON CONFLICT (notification_id, user_id)
     DO UPDATE SET
       read_at = COALESCE(public.notification_reads.read_at, NOW()),
       dismissed_at = NOW()`,
    [notificationId, validUser, validTenant]
  );
}

export async function dismissNotificationsForUser(
  tenantId: string,
  userId: string,
  notificationIds: string[]
): Promise<number> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  const ids = notificationIds.filter((id) => isValidUuid(id));
  if (ids.length === 0) return 0;
  const res = await pool.query(
    `INSERT INTO public.notification_reads (notification_id, user_id, tenant_id, read_at, dismissed_at)
     SELECT unnest($1::uuid[]), $2::uuid, $3::uuid, NOW(), NOW()
     ON CONFLICT (notification_id, user_id)
     DO UPDATE SET
       read_at = COALESCE(public.notification_reads.read_at, NOW()),
       dismissed_at = NOW()`,
    [ids, validUser, validTenant]
  );
  return res.rowCount ?? ids.length;
}

/**
 * Per-user read and dismissed state helpers for public.qa_notifications (integer id).
 */
export async function markQaNotificationReadForUser(
  tenantId: string,
  userId: string,
  qaNotificationId: number
): Promise<void> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  await pool.query(
    `INSERT INTO public.qa_notification_reads (qa_notification_id, user_id, tenant_id, read_at)
     VALUES ($1::integer, $2::uuid, $3::uuid, NOW())
     ON CONFLICT (qa_notification_id, user_id)
     DO UPDATE SET read_at = COALESCE(public.qa_notification_reads.read_at, NOW())`,
    [qaNotificationId, validUser, validTenant]
  );
}

export async function markQaNotificationsReadForUser(
  tenantId: string,
  userId: string,
  qaNotificationIds: number[]
): Promise<number> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  if (qaNotificationIds.length === 0) return 0;
  const res = await pool.query(
    `INSERT INTO public.qa_notification_reads (qa_notification_id, user_id, tenant_id, read_at)
     SELECT unnest($1::integer[]), $2::uuid, $3::uuid, NOW()
     ON CONFLICT (qa_notification_id, user_id)
     DO UPDATE SET read_at = COALESCE(public.qa_notification_reads.read_at, NOW())`,
    [qaNotificationIds, validUser, validTenant]
  );
  return res.rowCount ?? qaNotificationIds.length;
}

export async function dismissQaNotificationForUser(
  tenantId: string,
  userId: string,
  qaNotificationId: number
): Promise<void> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  await pool.query(
    `INSERT INTO public.qa_notification_reads (qa_notification_id, user_id, tenant_id, read_at, dismissed_at)
     VALUES ($1::integer, $2::uuid, $3::uuid, NOW(), NOW())
     ON CONFLICT (qa_notification_id, user_id)
     DO UPDATE SET
       read_at = COALESCE(public.qa_notification_reads.read_at, NOW()),
       dismissed_at = NOW()`,
    [qaNotificationId, validUser, validTenant]
  );
}

export async function dismissQaNotificationsForUser(
  tenantId: string,
  userId: string,
  qaNotificationIds: number[]
): Promise<number> {
  const validTenant = requireTenantId(tenantId);
  const validUser = requireValidUserId(userId);
  if (qaNotificationIds.length === 0) return 0;
  const res = await pool.query(
    `INSERT INTO public.qa_notification_reads (qa_notification_id, user_id, tenant_id, read_at, dismissed_at)
     SELECT unnest($1::integer[]), $2::uuid, $3::uuid, NOW(), NOW()
     ON CONFLICT (qa_notification_id, user_id)
     DO UPDATE SET
       read_at = COALESCE(public.qa_notification_reads.read_at, NOW()),
       dismissed_at = NOW()`,
    [qaNotificationIds, validUser, validTenant]
  );
  return res.rowCount ?? qaNotificationIds.length;
}
