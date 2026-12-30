import { pool } from "../../config/database.js";
import { logAuditTrail } from "../../middleware/auditContext.js";
import { BusinessRuleError, ConflictError, NotFoundError, ValidationError } from "../../shared/errors/AppError.js";
import { isValidUuid, requireTenantId } from "../../shared/utils/tenantContext.js";

export class WorkforceService {
  // ── B1 (R08): Employee Qualifications & Certifications ────────────────────────

  async listQualifications(tenantId: string, filters?: { employeeId?: string; qualificationType?: string }) {
    const tId = requireTenantId(tenantId);
    const params: any[] = [tId];
    const conds: string[] = ["eq.tenant_id = $1::uuid"];
    if (filters?.employeeId && isValidUuid(filters.employeeId)) {
      params.push(filters.employeeId);
      conds.push(`eq.employee_id = $${params.length}::uuid`);
    }
    if (filters?.qualificationType) {
      params.push(String(filters.qualificationType).trim());
      conds.push(`LOWER(eq.qualification_type) = LOWER($${params.length})`);
    }

    const res = await pool.query(
      `SELECT eq.id, eq.tenant_id AS "tenantId", eq.plant_id AS "plantId",
              eq.employee_id AS "employeeId", s.name AS "employeeName", s.designation AS "employeeRole",
              eq.qualification_type AS "qualificationType", eq.certificate_code AS "certificateCode",
              eq.issue_date AS "issueDate", eq.expiry_date AS "expiryDate",
              eq.evidence_url AS "evidenceUrl", eq.renewal_reminder_days AS "renewalReminderDays",
              eq.notes, eq.created_at AS "createdAt",
              CASE
                WHEN eq.expiry_date < CURRENT_DATE THEN 'EXPIRED'
                WHEN eq.expiry_date <= (CURRENT_DATE + (eq.renewal_reminder_days || ' days')::interval)::date THEN 'EXPIRING_SOON'
                ELSE 'ACTIVE'
              END AS "computedStatus",
              (eq.expiry_date - CURRENT_DATE) AS "daysUntilExpiry"
         FROM public.employee_qualifications eq
         JOIN public.staff s ON s.id = eq.employee_id AND s.tenant_id = eq.tenant_id
        WHERE ${conds.join(" AND ")}
        ORDER BY eq.expiry_date ASC`,
      params
    );
    return res.rows.map((r: any) => ({
      ...r,
      status: r.computedStatus,
      daysUntilExpiry: Number(r.daysUntilExpiry),
    }));
  }

  async createQualification(tenantId: string, input: any, actorId?: string) {
    const tId = requireTenantId(tenantId);
    const employeeId = String(input.employeeId || "").trim();
    if (!isValidUuid(employeeId)) throw new ValidationError("Valid employeeId is required.");

    const empRes = await pool.query(
      `SELECT id, name, plant_id FROM public.staff WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
      [employeeId, tId]
    );
    if (!empRes.rows[0]) throw new NotFoundError("Employee", `Employee ${employeeId} not found for this organization.`);

    const qualificationType = String(input.qualificationType || "").trim();
    if (!qualificationType) throw new ValidationError("qualificationType is required.");

    const issueDate = new Date(input.issueDate);
    const expiryDate = new Date(input.expiryDate);
    if (Number.isNaN(issueDate.getTime()) || Number.isNaN(expiryDate.getTime())) {
      throw new ValidationError("Valid issueDate and expiryDate are required.");
    }
    if (expiryDate.getTime() <= issueDate.getTime()) {
      throw new ValidationError("expiryDate must be after issueDate.");
    }

    const reminderDays = Number(input.renewalReminderDays ?? 30);
    const now = new Date();
    const status = expiryDate.getTime() < new Date(now.toISOString().slice(0, 10)).getTime()
      ? "EXPIRED"
      : expiryDate.getTime() <= now.getTime() + reminderDays * 86400000
        ? "EXPIRING_SOON"
        : "ACTIVE";

    const plantId = isValidUuid(input.plantId) ? input.plantId : empRes.rows[0].plant_id || null;
    const { rows } = await pool.query(
      `INSERT INTO public.employee_qualifications (
         tenant_id, plant_id, employee_id, qualification_type, certificate_code,
         issue_date, expiry_date, evidence_url, status, renewal_reminder_days, notes, created_by
       ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::date, $7::date, $8, $9, $10, $11, $12::uuid)
       RETURNING id, tenant_id AS "tenantId", plant_id AS "plantId", employee_id AS "employeeId",
                 qualification_type AS "qualificationType", certificate_code AS "certificateCode",
                 issue_date AS "issueDate", expiry_date AS "expiryDate", evidence_url AS "evidenceUrl",
                 status, renewal_reminder_days AS "renewalReminderDays", notes, created_at AS "createdAt"`,
      [
        tId,
        plantId,
        employeeId,
        qualificationType,
        input.certificateCode || null,
        issueDate.toISOString().slice(0, 10),
        expiryDate.toISOString().slice(0, 10),
        input.evidenceUrl || null,
        status,
        Number.isFinite(reminderDays) && reminderDays >= 0 ? reminderDays : 30,
        input.notes || null,
        isValidUuid(actorId) ? actorId : null,
      ]
    );

    await logAuditTrail({
      tenantId: tId,
      plantId: plantId || undefined,
      userId: isValidUuid(actorId) ? actorId : undefined,
      action: "QUALIFICATION_CREATED",
      entityType: "EmployeeQualification",
      entityId: rows[0].id,
      newValues: rows[0],
    });

    return rows[0];
  }

  async getRenewalReminders(tenantId: string) {
    const all = await this.listQualifications(tenantId);
    return all.filter((q) => q.status === "EXPIRED" || q.status === "EXPIRING_SOON");
  }

  /**
   * R08: Blocks assignment when an employee lacks an active, non-expired qualification.
   */
  async assertEmployeeQualified(tenantId: string, employeeId: string, requiredQualification: string): Promise<void> {
    const tId = requireTenantId(tenantId);
    if (!isValidUuid(employeeId)) throw new ValidationError("Valid employeeId is required.");
    const reqQual = String(requiredQualification || "").trim();
    if (!reqQual) return;

    const res = await pool.query(
      `SELECT id, qualification_type, expiry_date
         FROM public.employee_qualifications
        WHERE tenant_id = $1::uuid
          AND employee_id = $2::uuid
          AND LOWER(qualification_type) = LOWER($3)
        ORDER BY expiry_date DESC
        LIMIT 1`,
      [tId, employeeId, reqQual]
    );

    const row = res.rows[0];
    if (!row) {
      throw new BusinessRuleError(
        `Qualification gate blocked (R08): employee does not hold required qualification '${reqQual}'.`
      );
    }

    const expDate = new Date(row.expiry_date);
    const todayStart = new Date(new Date().toISOString().slice(0, 10));
    if (expDate.getTime() < todayStart.getTime()) {
      throw new BusinessRuleError(
        `Qualification gate blocked (R08): employee's '${reqQual}' qualification expired on ${expDate.toISOString().slice(0, 10)}. Renewal is required before assignment.`
      );
    }
  }

  // ── B2 (R18): Worker-Level Scheduling, Double-Booking & Packaging Capacity ──

  async assignWorkerToShift(tenantId: string, input: any, actorId?: string) {
    const tId = requireTenantId(tenantId);
    const employeeId = String(input.employeeId || "").trim();
    if (!isValidUuid(employeeId)) throw new ValidationError("Valid employeeId is required.");

    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || endTime <= startTime) {
      throw new ValidationError("Valid startTime and endTime (endTime > startTime) are required.");
    }

    const empRes = await pool.query(
      `SELECT id, name, plant_id FROM public.staff WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
      [employeeId, tId]
    );
    if (!empRes.rows[0]) throw new NotFoundError("Employee", `Employee ${employeeId} not found.`);

    const requiredSkill = String(input.requiredSkill || input.qualificationType || "").trim() || null;
    if (requiredSkill) {
      await this.assertEmployeeQualified(tId, employeeId, requiredSkill);
    }

    // 1. Worker double-booking detection
    const overlapRes = await pool.query(
      `SELECT id, production_order_id AS "productionOrderId", line_id AS "lineId",
              station_name AS "stationName", start_time AS "startTime", end_time AS "endTime"
         FROM public.employee_shift_assignments
        WHERE tenant_id = $1::uuid
          AND employee_id = $2::uuid
          AND UPPER(status) <> 'CANCELLED'
          AND start_time < $4::timestamptz
          AND end_time > $3::timestamptz`,
      [tId, employeeId, startTime.toISOString(), endTime.toISOString()]
    );

    if (overlapRes.rows.length > 0) {
      // Find valid alternative workers (free during [startTime, endTime] and qualified if requiredSkill set)
      const altRes = await pool.query(
        `SELECT s.id, s.name, s.designation AS role
           FROM public.staff s
          WHERE s.tenant_id = $1::uuid
            AND s.id <> $2::uuid
            AND NOT EXISTS (
              SELECT 1 FROM public.employee_shift_assignments esa
               WHERE esa.tenant_id = s.tenant_id
                 AND esa.employee_id = s.id
                 AND UPPER(esa.status) <> 'CANCELLED'
                 AND esa.start_time < $4::timestamptz
                 AND esa.end_time > $3::timestamptz
            )
            AND (
              $5::text IS NULL OR EXISTS (
                SELECT 1 FROM public.employee_qualifications eq
                 WHERE eq.tenant_id = s.tenant_id
                   AND eq.employee_id = s.id
                   AND LOWER(eq.qualification_type) = LOWER($5::text)
                   AND eq.expiry_date >= CURRENT_DATE
              )
            )
          ORDER BY s.name ASC
          LIMIT 5`,
        [tId, employeeId, startTime.toISOString(), endTime.toISOString(), requiredSkill]
      );

      throw new ConflictError(
        `Worker double-booking detected (R18): ${empRes.rows[0].name} is already assigned during ${startTime.toISOString()} – ${endTime.toISOString()}.`,
        {
          conflictType: "WORKER_DOUBLE_BOOKING",
          conflicts: overlapRes.rows,
          suggestedAlternatives: altRes.rows,
        }
      );
    }

    // 2. Packaging line capacity overload detection
    const lineId = isValidUuid(input.lineId) ? String(input.lineId) : null;
    const requestedUnits = Number(input.plannedUnits ?? input.quantity ?? 0);
    if (lineId && requestedUnits > 0) {
      const lineRes = await pool.query(
        `SELECT id, name, code, nominal_speed_bpm
           FROM public.production_lines
          WHERE id = $1::uuid AND tenant_id = $2::uuid
          LIMIT 1`,
        [lineId, tId]
      );
      const line = lineRes.rows[0];
      const maxUnitsPerHour = Number(input.maxCapacityUnitsPerHour || (line?.nominal_speed_bpm ? Number(line.nominal_speed_bpm) * 60 : 0));
      const durationHours = (endTime.getTime() - startTime.getTime()) / 3600000;
      const maxCapacityForWindow = maxUnitsPerHour > 0 ? maxUnitsPerHour * durationHours : 0;

      if (maxCapacityForWindow > 0 && requestedUnits > maxCapacityForWindow) {
        const altLinesRes = await pool.query(
          `SELECT id, name, code, nominal_speed_bpm
             FROM public.production_lines
            WHERE tenant_id = $1::uuid
              AND id <> $2::uuid
              AND UPPER(COALESCE(status, 'ACTIVE')) IN ('ACTIVE', 'RUNNING', 'IDLE', 'OPERATIONAL')
              AND COALESCE(nominal_speed_bpm, 0) * 60 * $3 >= $4
            ORDER BY nominal_speed_bpm DESC
            LIMIT 5`,
          [tId, lineId, durationHours, requestedUnits]
        );
        throw new BusinessRuleError(
          `Packaging capacity overload detected (R18): requested ${requestedUnits} units exceeds line '${line?.name || lineId}' window capacity (${Math.floor(maxCapacityForWindow)} units).`,
          {
            conflictType: "PACKAGING_CAPACITY_OVERLOAD",
            requestedUnits,
            maxCapacityForWindow: Math.floor(maxCapacityForWindow),
            suggestedAlternativeLines: altLinesRes.rows,
          }
        );
      }
    }

    const plantId = isValidUuid(input.plantId) ? input.plantId : empRes.rows[0].plant_id || null;
    const { rows } = await pool.query(
      `INSERT INTO public.employee_shift_assignments (
         tenant_id, plant_id, employee_id, production_order_id, line_id, shift_id,
         station_name, required_skill, start_time, end_time, status, notes, created_by
       ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, $8, $9::timestamptz, $10::timestamptz, 'SCHEDULED', $11, $12::uuid)
       RETURNING id, tenant_id AS "tenantId", employee_id AS "employeeId",
                 production_order_id AS "productionOrderId", line_id AS "lineId", shift_id AS "shiftId",
                 station_name AS "stationName", required_skill AS "requiredSkill",
                 start_time AS "startTime", end_time AS "endTime", status`,
      [
        tId,
        plantId,
        employeeId,
        isValidUuid(input.productionOrderId) ? input.productionOrderId : null,
        lineId,
        isValidUuid(input.shiftId) ? input.shiftId : null,
        input.stationName || null,
        requiredSkill,
        startTime.toISOString(),
        endTime.toISOString(),
        input.notes || null,
        isValidUuid(actorId) ? actorId : null,
      ]
    );

    await logAuditTrail({
      tenantId: tId,
      plantId: plantId || undefined,
      userId: isValidUuid(actorId) ? actorId : undefined,
      action: "WORKER_SHIFT_ASSIGNED",
      entityType: "EmployeeShiftAssignment",
      entityId: rows[0].id,
      newValues: rows[0],
    });

    return rows[0];
  }

  async listShiftAssignments(tenantId: string, filters?: { shiftId?: string; employeeId?: string }) {
    const tId = requireTenantId(tenantId);
    const params: any[] = [tId];
    const conds: string[] = ["esa.tenant_id = $1::uuid", "UPPER(esa.status) <> 'CANCELLED'"];
    if (filters?.shiftId && isValidUuid(filters.shiftId)) {
      params.push(filters.shiftId);
      conds.push(`esa.shift_id = $${params.length}::uuid`);
    }
    if (filters?.employeeId && isValidUuid(filters.employeeId)) {
      params.push(filters.employeeId);
      conds.push(`esa.employee_id = $${params.length}::uuid`);
    }
    const res = await pool.query(
      `SELECT esa.id, esa.employee_id AS "employeeId", s.name AS "employeeName",
              esa.production_order_id AS "productionOrderId", esa.line_id AS "lineId",
              esa.shift_id AS "shiftId", sh.name AS "shiftName",
              esa.station_name AS "stationName", esa.required_skill AS "requiredSkill",
              esa.start_time AS "startTime", esa.end_time AS "endTime", esa.status
         FROM public.employee_shift_assignments esa
         JOIN public.staff s ON s.id = esa.employee_id AND s.tenant_id = esa.tenant_id
         LEFT JOIN public.shifts sh ON sh.id = esa.shift_id AND sh.tenant_id = esa.tenant_id
        WHERE ${conds.join(" AND ")}
        ORDER BY esa.start_time ASC`,
      params
    );
    return res.rows;
  }

  // ── B4 (R38): Attendance, Break Deductions & Batch Labour KPI ───────────────

  async recordAttendance(tenantId: string, input: any) {
    const tId = requireTenantId(tenantId);
    const employeeId = String(input.employeeId || "").trim();
    if (!isValidUuid(employeeId)) throw new ValidationError("Valid employeeId is required.");

    const empRes = await pool.query(
      `SELECT id, plant_id FROM public.staff WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
      [employeeId, tId]
    );
    if (!empRes.rows[0]) throw new NotFoundError("Employee", `Employee ${employeeId} not found.`);

    const workDate = input.workDate || (typeof input.clockIn === "string" && /^\d{4}-\d{2}-\d{2}/.test(input.clockIn) ? input.clockIn.slice(0, 10) : new Date().toISOString().slice(0, 10));
    const parseClock = (raw: any, baseDate: string) => {
      const s = String(raw || "").trim();
      if (/^\d{2}:\d{2}(:\d{2})?$/.test(s)) {
        return new Date(`${baseDate}T${s.length === 5 ? `${s}:00` : s}Z`);
      }
      return new Date(s);
    };
    const clockIn = parseClock(input.clockIn, workDate);
    let clockOut = parseClock(input.clockOut, workDate);
    if (
      typeof input.clockOut === "string" &&
      /^\d{2}:\d{2}(:\d{2})?$/.test(input.clockOut.trim()) &&
      !Number.isNaN(clockIn.getTime()) &&
      !Number.isNaN(clockOut.getTime()) &&
      clockOut <= clockIn
    ) {
      // Shift crosses midnight (e.g. 22:00 -> 06:00)
      clockOut = new Date(clockOut.getTime() + 24 * 3600000);
    }
    if (Number.isNaN(clockIn.getTime()) || Number.isNaN(clockOut.getTime()) || clockOut <= clockIn) {
      throw new ValidationError("Valid clockIn and clockOut (clockOut > clockIn) are required.");
    }
    const breakMinutes = Number(input.breakMinutes ?? 0);
    if (!Number.isFinite(breakMinutes) || breakMinutes < 0) {
      throw new ValidationError("breakMinutes must be >= 0.");
    }
    const grossHours = (clockOut.getTime() - clockIn.getTime()) / 3600000;
    const actualHours = Math.max(0, Number((grossHours - breakMinutes / 60).toFixed(2)));
    const hourlyRate = Number(input.hourlyRate ?? 0);

    const { rows } = await pool.query(
      `INSERT INTO public.employee_attendance (
         tenant_id, plant_id, employee_id, shift_id, work_date, clock_in, clock_out,
         break_minutes, actual_hours, hourly_rate, status, notes
       ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::date, $6::timestamptz, $7::timestamptz, $8, $9::numeric, $10::numeric, 'RECORDED', $11)
       RETURNING id, employee_id AS "employeeId", work_date AS "workDate",
                 clock_in AS "clockIn", clock_out AS "clockOut",
                 break_minutes AS "breakMinutes", actual_hours AS "actualHours", hourly_rate AS "hourlyRate"`,
      [
        tId,
        isValidUuid(input.plantId) ? input.plantId : empRes.rows[0].plant_id || null,
        employeeId,
        isValidUuid(input.shiftId) ? input.shiftId : null,
        workDate,
        clockIn.toISOString(),
        clockOut.toISOString(),
        Math.round(breakMinutes),
        actualHours.toFixed(2),
        Number.isFinite(hourlyRate) && hourlyRate >= 0 ? hourlyRate.toFixed(2) : "0.00",
        input.notes || null,
      ]
    );
    const r = rows[0];
    return {
      ...r,
      actualHours: Number(r.actualHours),
      hourlyRate: Number(r.hourlyRate),
      labourCost: Number((Number(r.actualHours) * Number(r.hourlyRate)).toFixed(2)),
    };
  }

  async listAttendance(
    tenantId: string,
    plantId?: string | null,
    filters?: { employeeId?: string; fromDate?: string; toDate?: string }
  ) {
    const tId = requireTenantId(tenantId);
    const params: any[] = [tId];
    const conds: string[] = ["a.tenant_id = $1::uuid"];
    if (plantId && isValidUuid(plantId)) {
      params.push(plantId);
      conds.push(`(a.plant_id IS NULL OR a.plant_id = $${params.length}::uuid)`);
    }
    if (filters?.employeeId && isValidUuid(filters.employeeId)) {
      params.push(filters.employeeId);
      conds.push(`a.employee_id = $${params.length}::uuid`);
    }
    if (filters?.fromDate) {
      params.push(filters.fromDate);
      conds.push(`a.work_date >= $${params.length}::date`);
    }
    if (filters?.toDate) {
      params.push(filters.toDate);
      conds.push(`a.work_date <= $${params.length}::date`);
    }

    const { rows } = await pool.query(
      `SELECT a.id, a.plant_id AS "plantId", a.employee_id AS "employeeId",
              s.name AS "employeeName", s.employee_code AS "employeeCode",
              a.shift_id AS "shiftId", sh.name AS "shiftName",
              a.work_date::text AS "workDate", a.clock_in AS "clockIn", a.clock_out AS "clockOut",
              a.break_minutes AS "breakMinutes", a.actual_hours AS "actualHours",
              a.hourly_rate AS "hourlyRate", a.status, a.notes
         FROM public.employee_attendance a
         LEFT JOIN public.staff s ON s.id = a.employee_id AND s.tenant_id = a.tenant_id
         LEFT JOIN public.shifts sh ON sh.id = a.shift_id AND sh.tenant_id = a.tenant_id
        WHERE ${conds.join(" AND ")}
        ORDER BY a.work_date DESC, a.clock_in DESC
        LIMIT 200`,
      params
    );

    return rows.map((r: any) => ({
      ...r,
      actualHours: Number(r.actualHours || 0),
      hourlyRate: Number(r.hourlyRate || 0),
      labourCost: Number((Number(r.actualHours || 0) * Number(r.hourlyRate || 0)).toFixed(2)),
    }));
  }

  async getBatchLabourKpi(tenantId: string, filters?: { fromDate?: string; toDate?: string }) {
    const tId = requireTenantId(tenantId);
    const attParams: any[] = [tId];
    const attConds = ["tenant_id = $1::uuid"];
    if (filters?.fromDate) {
      attParams.push(filters.fromDate);
      attConds.push(`work_date >= $${attParams.length}::date`);
    }
    if (filters?.toDate) {
      attParams.push(filters.toDate);
      attConds.push(`work_date <= $${attParams.length}::date`);
    }

    const attRes = await pool.query(
      `SELECT COUNT(*)::int AS "attendanceRecords",
              COALESCE(SUM(actual_hours), 0) AS "totalActualHours",
              COALESCE(SUM(break_minutes), 0)::int AS "totalBreakMinutes",
              COALESCE(SUM(actual_hours * COALESCE(hourly_rate, 0)), 0) AS "totalLabourCost"
         FROM public.employee_attendance
        WHERE ${attConds.join(" AND ")}`,
      attParams
    );

    const batchRes = await pool.query(
      `SELECT COUNT(*)::int AS "completedBatches"
         FROM public.batches
        WHERE tenant_id = $1::uuid
          AND UPPER(COALESCE(status, '')) IN ('COMPLETED', 'RELEASED', 'QA_PENDING', 'PENDING_SECOND_APPROVAL')`,
      [tId]
    );

    const totalActualHours = Number(attRes.rows[0]?.totalActualHours || 0);
    const totalLabourCost = Number(attRes.rows[0]?.totalLabourCost || 0);
    const completedBatches = Number(batchRes.rows[0]?.completedBatches || 0);

    return {
      attendanceRecords: Number(attRes.rows[0]?.attendanceRecords || 0),
      totalActualHours: Number(totalActualHours.toFixed(2)),
      totalBreakMinutes: Number(attRes.rows[0]?.totalBreakMinutes || 0),
      totalLabourCost: Number(totalLabourCost.toFixed(2)),
      completedBatches,
      hoursPerCompletedBatch: completedBatches > 0 && totalActualHours > 0
        ? Number((totalActualHours / completedBatches).toFixed(2))
        : null,
      costPerCompletedBatch: completedBatches > 0 && totalLabourCost > 0
        ? Number((totalLabourCost / completedBatches).toFixed(2))
        : null,
    };
  }

  // ── B5 (R39): Staffing Forecast vs Scheduled Capacity by Shift ──────────────

  async getShiftStaffingForecast(tenantId: string, plantId?: string) {
    const tId = requireTenantId(tenantId);
    const params: any[] = [tId];
    let plantFilter = "";
    if (plantId && isValidUuid(plantId)) {
      params.push(plantId);
      plantFilter = `AND sh.plant_id = $${params.length}::uuid`;
    }

    const res = await pool.query(
      `SELECT sh.id AS "shiftId", sh.code AS "shiftCode", sh.name AS "shiftName",
              sh.start_time AS "startTime", sh.end_time AS "endTime",
              COALESCE(dem.required_hours, 0) AS "requiredHours",
              COALESCE(dem.orders_count, 0)::int AS "ordersCount",
              COALESCE(dem.orders_without_crew, 0)::int AS "ordersWithoutCrewStandard",
              COALESCE(cap.scheduled_hours, 0) AS "scheduledHours",
              COALESCE(cap.workers_count, 0)::int AS "workersCount"
         FROM public.shifts sh
         LEFT JOIN (
           -- R39: required person-hours = planned order hours x the standard crew configured for the
           -- order's line (Labour Standards). No crew is assumed when none is configured: such orders
           -- are counted in orders_without_crew and left out of the requirement.
           SELECT po.shift_id,
                  COUNT(*) AS orders_count,
                  COUNT(*) FILTER (WHERE ls.crew IS NULL) AS orders_without_crew,
                  SUM(CASE WHEN ls.crew IS NOT NULL
                           THEN GREATEST(0, EXTRACT(EPOCH FROM (po.planned_end - po.planned_start)) / 3600.0) * ls.crew
                           ELSE 0 END) AS required_hours
             FROM public.production_orders po
             LEFT JOIN LATERAL (
               SELECT NULLIF(l.standard_crew, 0) AS crew
                 FROM public.labour_standards l
                WHERE l.tenant_id = po.tenant_id
                  AND l.line_id = po.line_id::text
                  AND UPPER(COALESCE(l.status, 'ACTIVE')) = 'ACTIVE'
                ORDER BY l.updated_at DESC NULLS LAST
                LIMIT 1
             ) ls ON TRUE
            WHERE po.tenant_id = $1::uuid
              AND po.shift_id IS NOT NULL
              AND UPPER(COALESCE(po.status, '')) NOT IN ('CANCELLED', 'COMPLETED', 'CLOSED', 'RELEASED_TO_WAREHOUSE')
            GROUP BY po.shift_id
         ) dem ON dem.shift_id = sh.id
         LEFT JOIN (
           SELECT shift_id,
                  COUNT(DISTINCT employee_id) AS workers_count,
                  SUM(GREATEST(0, EXTRACT(EPOCH FROM (end_time - start_time)) / 3600.0)) AS scheduled_hours
             FROM public.employee_shift_assignments
            WHERE tenant_id = $1::uuid
              AND shift_id IS NOT NULL
              AND UPPER(COALESCE(status, '')) <> 'CANCELLED'
            GROUP BY shift_id
         ) cap ON cap.shift_id = sh.id
        WHERE sh.tenant_id = $1::uuid
          ${plantFilter}
        ORDER BY sh.code ASC`,
      params
    );

    const shifts = res.rows.map((r: any) => {
      const requiredHours = Number(Number(r.requiredHours || 0).toFixed(2));
      const scheduledHours = Number(Number(r.scheduledHours || 0).toFixed(2));
      const shortageHours = Number(Math.max(0, requiredHours - scheduledHours).toFixed(2));
      return {
        shiftId: r.shiftId,
        shiftCode: r.shiftCode,
        shiftName: r.shiftName,
        shiftDurationHours: shiftHours(r.startTime, r.endTime),
        ordersCount: Number(r.ordersCount || 0),
        ordersWithoutCrewStandard: Number(r.ordersWithoutCrewStandard || 0),
        workersCount: Number(r.workersCount || 0),
        requiredHours,
        scheduledHours,
        shortageHours,
        isUnderstaffed: requiredHours > 0 && shortageHours > 0.01,
      };
    });

    const understaffedShifts = shifts.filter((s) => s.isUnderstaffed);
    const ordersWithoutCrewStandard = shifts.reduce((n, s) => n + s.ordersWithoutCrewStandard, 0);
    return {
      shifts,
      hasShortage: understaffedShifts.length > 0,
      understaffedShifts,
      ordersWithoutCrewStandard,
      warnings: ordersWithoutCrewStandard > 0
        ? [`${ordersWithoutCrewStandard} order(s) are on lines without a standard crew in Labour Standards and are not included in required hours.`]
        : [],
    };
  }
}

/** Shift length in hours from "HH:MM" start/end; an end at or before the start runs past midnight. */
function shiftHours(start?: string | null, end?: string | null): number | null {
  const toMin = (t?: string | null) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "").trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const s = toMin(start);
  const e = toMin(end);
  if (s === null || e === null) return null;
  const mins = e > s ? e - s : e + 1440 - s;
  return Number((mins / 60).toFixed(2));
}

export const workforceService = new WorkforceService();
