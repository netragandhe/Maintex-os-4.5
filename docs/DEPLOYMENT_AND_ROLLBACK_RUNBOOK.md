# Deployment, Environment Isolation & Rollback Runbook (R55)

> **Release Governance:** Production deployment and release sign-off remain under **Stefan Crawford's** sole authority. No automated job or developer script may deploy directly to production without a signed release approval.

---

## 1. Environment Separation Policy

| Environment | Database | Purpose | Write Policy |
|---|---|---|---|
| Local Automated Test | `maintenx_os_45_test` | Vitest integration & E2E acceptance suites | Resettable isolated test DB |
| Local Development | `maintenx_os_45` | Developer inspection & manual verification | Never used by automated test suites |
| Staging | Isolated Staging DB | Client UAT, 100-case simulation, pre-release smoke tests | Deploy release candidate tag first |
| Production | Protected Production DB | Live operations | Restricted; requires signed release approval + verified pre-deploy backup |

---

## 2. Pre-Deployment Checklist

1. Confirm target commit is tagged (`v4.5.x-rc.N`) on an approved release branch.
2. Confirm all automated quality gates pass with zero failures:
   - `npx --prefix backend tsc -p backend/tsconfig.json --noEmit`
   - `npm --prefix backend run check:tenant`
   - `npm --prefix frontend run check:nav`
   - `npm --prefix frontend run build`
   - `cd backend && npm test` (100% pass against isolated `maintenx_os_45_test`)
3. Take a verified database backup of the target environment using `backend/scripts/backup-db.sh` and confirm the `.sha256` checksum.
4. Review all pending SQL migrations (`backend/drizzle/migrations/0005`–`0009`) to confirm they are additive and non-destructive.

---

## 3. Staging / Production Deployment Procedure

1. Put maintenance banner / drain active write traffic if running schema migrations.
2. Apply SQL migrations in strict numeric order inside transactions against the target database.
3. Run post-migration integrity check: `node backend/scripts/restore-verify-db.mjs`.
4. Deploy backend container/artifact at the exact release Git SHA and restart service.
5. Verify live health endpoint:
   ```bash
   curl -fsS http://<host>:4000/health
   ```
   Confirm `status === "ok"` and `database.connected === true`.
6. Deploy built frontend static assets (`frontend/dist/`).
7. Run read-only smoke verification: login, `/api/v1/me/entitlements`, `/api/v1/admin/observability/metrics`.

---

## 4. Rollback Procedure

### Application Rollback (Zero-Data-Loss)
1. Because migrations `0005`–`0009` are strictly additive (new tables and nullable/defaulted columns), the previous application release artifact can be redeployed immediately without dropping tables or losing newly recorded transactions.
2. Redeploy the previous known-good Git tag/image for backend and frontend.
3. Verify `GET /health` returns HTTP `200` (`database.connected: true`).

### Full Database Point-in-Time / Snapshot Rollback (Only if Data Corruption Confirmed)
1. Stop backend write traffic immediately.
2. Restore the pre-deployment `.dump` artifact into a fresh staging/recovery database first:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-privileges -d "$RECOVERY_DATABASE_URL" planforge_backup_<STAMP>.dump
   ```
3. Run `VERIFY_DATABASE_URL="$RECOVERY_DATABASE_URL" node backend/scripts/restore-verify-db.mjs` and confirm `passed: true` (`negativeInventoryLotCount: 0`, `auditImmutabilityTriggers` active).
4. Cut over connection string only after verification passes and incident lead approves.
