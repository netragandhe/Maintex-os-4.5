# Technical Handover Inventory — PlanForge / MaintenX OS v4.5 (R54)

> **Scope Notice:** This document provides the **technical handover inventory** (source code layout, dependencies, environment variables, migrations, security architecture, and test verification commands). Contractual ownership transfer, commercial licensing, domain/hosting account transfer, and third-party vendor account transfers require separate legal and client execution under **Stefan Crawford's** authority.

---

## 1. Repository & Branch Architecture

| Component | Path | Tech Stack |
|---|---|---|
| Backend API | `backend/` | Node.js 24, Fastify 5, TypeScript, Drizzle ORM, PostgreSQL 18 (`pg`) |
| Frontend Web App | `frontend/` | React 18, Vite 8, React Router, Lucide Icons |
| Database Migrations | `backend/drizzle/migrations/` | `0000_baseline.sql` through `0009_mp2_business_workflows.sql` |
| Security & Static Checks | `backend/scripts/`, `frontend/scripts/` | `check-tenant.mjs`, `check-nav.mjs`, `backup-db.sh`, `restore-verify-db.mjs` |
| Automated Test Suite | `backend/tests/` | Vitest (MP-1 P0 security/isolation/RBAC/MRP/food-safety + MP-2 business workflow & 100-case simulation suites) |

---

## 2. Backend Modules Mounted (`/api/v1/*`)

1. `auth` — JWT login, refresh, entitlements, 21 CFR Part 11 e-signature PIN setup (`PUT /me/signature-pin`)
2. `admin` — Tenants, plants, companies, roles/RBAC, users, data migration reconciliation (`R44`), observability metrics (`R53`)
3. `master-data` — SKUs, Product Families, BOMs, Routings, Production Lines, Assets, Quality Specs, immutable approval audit history (`R05`)
4. `documents` — SOP & Specification lifecycle (`DRAFT -> REVIEW -> PUBLISHED -> SUPERSEDED`, `R07`)
5. `workforce` — Employee qualifications (`R08`), worker shift scheduling & double-booking/capacity constraints (`R18`), attendance & batch labour KPI (`R38`), staffing forecast (`R39`)
6. `planning` — Customer Orders (`R09`), Forecasting (`R10`), MRP Net Material Needs (`R11`), APS Schedule validation/versioning/publishing (`R17`, `R19`)
7. `production` — Processing & Packaging Orders (`R06` immutable BOM snapshot, `R20` shift dispatch, `R21` sanitation gate, `R23` eBR steps, `R24` routing step gate, `R27` packaging setup & execution, `R29` mass balance)
8. `quality` — CCP & Product/Process checks with server-side spec eval (`R28`), Quality Holds (`R25`), Dual-Signature QA Release & Approval History (`R31`), Deviations & Pre-Op Sanitation
9. `warehouse` — PR→PO conversion (`R12`), atomic partial receipts (`R13`), QA supplier returns (`R14`), barcode transfers (`R15`), FEFO & audited cycle counts (`R16`), raw material returns (`R22`), lot split/combine (`R26`), palletized dispatch & idempotent shipments (`R32`)
10. `traceability` — Multi-level recursive forward/backward genealogy (`R33`) & real recall analytics (`R34`)
11. `maintenance` — Breakdowns & independent return-to-service sign-off (`R35`), PM trigger-once schedules & evidence (`R36`), calibrations & reliability (`R37`), spare parts
12. `executive` — Actual vs standard costing with configurable overhead (`R40`), OEE (`R41`), executive KPIs
13. `ci` — RCA investigations with evidence gate (`R42`), CAPA actions with closure & independent verification gates (`R43`)
14. `iot` — Gateway-authenticated simulated telemetry ingestion with `event_id` dedup, staleness, and `Last-Event-ID` catch-up (`R49`/`R50` simulated)
15. `billing` — Sandbox-only subscription lifecycle (`R04` sandbox simulation; live payment gateway blocked pending approval)

---

## 3. Required Environment Variables

### Backend (`backend/.env` — never committed)
- `NODE_ENV` (`development` | `test` | `staging` | `production`)
- `PORT` (default `4000`), `HOST` (`0.0.0.0`)
- `DATABASE_URL` (PostgreSQL 18 connection string)
- `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`
- `CORS_ORIGIN` (comma-separated allowed origins)
- `IOT_SIMULATOR_ENABLED` (`true` | `false`), `IOT_DB_INGEST_ENABLED` (`true` | `false`)

### Frontend (`frontend/.env` — never committed)
- `VITE_API_BASE_URL` (e.g., `http://localhost:4000/api/v1`)

---

## 4. Database Migrations Inventory (`0000`–`0009`)

- `0000_baseline.sql` — Baseline schema (154 tables)
- `0004_companies_tenant_id.sql` — Multi-tenant company isolation
- `0005_mp1_tenant_isolation.sql` — Tenant scoping across master-data tables & constraints
- `0006_mp1_food_safety_and_audit.sql` — `audit_logs` immutability triggers (`UPDATE`/`DELETE` blocked), `qa_release_approvals` dual-signature table, e-signature columns
- `0007_mp1_mrp_expedite_and_idempotency.sql` — Persistent `mrp_expedite_decisions` & inventory transaction idempotency index
- `0008_mp1_r02_unique_and_holds.sql` — Unique constraints & quality hold integrity
- `0009_mp2_business_workflows.sql` — `bom_snapshot`/`sop_document_id`/`shift_id`, document revision lifecycle columns, `employee_qualifications`, `employee_shift_assignments`, `employee_attendance`, `purchase_orders.purchase_requisition_id`, `packaging_runs`, `pm_executions`, `machine_telemetry` (`event_id`, `sequence_number`, `unit`)

---

## 5. Verification Commands

```bash
# Backend typecheck & tenant-isolation static lint
npx --prefix backend tsc -p backend/tsconfig.json --noEmit
npm --prefix backend run check:tenant

# Frontend navigation integrity & production build
npm --prefix frontend run check:nav
npm --prefix frontend run build

# Full automated test suite (runs strictly against isolated maintenx_os_45_test)
cd backend && npm test

# Backup & Post-Restore Verification (isolated DB only)
./backend/scripts/backup-db.sh ./backups
node backend/scripts/restore-verify-db.mjs
```
