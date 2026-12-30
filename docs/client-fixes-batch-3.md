# Client Fixes — Batch 3

Covers the operational-truth items from the client's review: F08, F09, F12, F14, F15, F17, F18, F20, F21, F22 and the audit actor.

"Fixed" means fixed in code and tested locally. Nothing in this batch has been deployed or checked on the live site.

## 1. Status per ID

Unless another file is named, the tests are in `backend/tests/client-fixes-batch-3.test.ts`.

| ID | Status | What changed | Main files | Test |
| --- | --- | --- | --- | --- |
| **F08** | Fixed | The planning summary returns `mrpEvaluation` (evaluated or not, with a reason). Planner screens show "Not evaluated" instead of implying there are no shortages, and Safety Stock shows "No data" instead of 0.0%. | `planning.service.ts`, `PlannerDashboard.jsx`, `MaterialShortages.jsx`, `SafetyStock.jsx` | `F08: …` |
| **F09** | Fixed | Batches without a production order, or with another company's order, are rejected. A created batch can be found by its number. The sample genealogy generator is deleted; traceability uses database rows only. | `warehouse.service.ts`, `Traceability.jsx`, `genealogyEngine.ts` (deleted) | `F09: …`; `api.test.ts` (genealogy from real rows, tenant scoped) |
| **F12** | Fixed in code; live data check open | Operator, Line Lead and Plant Manager views show only RUNNING / IN_PROGRESS orders as active. The query for locating `ORD-2026-9920` and similar orders has not been run on live data. | `dashboards.service.ts`, `CommandCenter.jsx`, `find-sample-running-orders.sql` | `F12: …` |
| **F14** | Fixed | The CCP inspector comes from the signed-in user, not the form. Only approved specifications are used. An out-of-limit result creates a hold and a deviation. Release review shows the recorded checks. | `quality.service.ts`, `CCPChecks.jsx`, `ReleaseReview.jsx` | `F14 & F15: …` |
| **F15** | Fixed | Quality lists show the active filter. Company Admin cannot release a batch (segregation of duties). | `BatchHistory.jsx`, `ReleaseQueue.jsx`, `AuditTrail.jsx` | `F14 & F15: …` (release rule); the filter display has no automated test |
| **F17** | Fixed; see limits 1 and 2 | Notifications are limited by company, plant, user and role. Every `targetRole` value the backend sends reaches the intended role (section 2). Barcode scans report UNKNOWN, HELD, EXPIRED, DUPLICATE or DEMO. | `notifications.routes.ts`, `dashboards.service.ts`, `BarcodeScan.jsx` | `F17: …`; `notification-target-roles.test.ts` |
| **F18** | Fixed | Reliability figures are empty when there is no data, instead of 720 h / 100% / 95%. | `maintenance.service.ts`, `SparePartsInventory.jsx` | `F18: …` |
| **F20** | Fixed; see limit 4 | Quick Action shows "Guided Troubleshooting Wizard" only to roles that can open `/maintenance/troubleshooting`. No permission was widened. | `QuickActionDrawer.jsx`, `BreakdownList.jsx` | Browser check (section 3) |
| **F21** | Tested end to end | Fault, assign, issue and return part, complete, sign-off by a different person, close; PM schedule and calibration due dates. | `maintenance.service.ts` | `F21: …` |
| **F22** | Tested end to end | An investigation cannot close without evidence and a CAPA marked Effective. Savings are counted once. | `ci.service.ts` | `F22: …` |
| **Audit actor** | Fixed | Audit rows show name, email and role, or "Unknown user" when the user is missing. | `admin.service.ts`, `AuditLogsPage.jsx` | `Audit Log Actor: …` |

## 2. Who receives each notification target

| `targetRole` | Roles that see it |
| --- | --- |
| `ALL` | Every role |
| `CI` | `ci_engineer` |
| `LINELEAD` | `line_lead` |
| `MAINTENANCE` | `maintenance` |
| `PLANNER` | `planner` |
| `PRODUCTION` | `supervisor`, `line_lead`, `plant_manager` |
| `QUALITY` | `quality` (and the `qa_manager`, `qa_lead`, `qa_analyst` codes) |
| `SUPERVISOR` | `supervisor` |
| `WAREHOUSE` | `warehouse` |

`notification-target-roles.test.ts` scans `backend/src` for `targetRole` values. It fails if a new value is added without deciding who receives it.

## 3. Test results

@@RESULTS@@

## 4. Known limits

1. **Read status is shared.** `notifications.is_read` is one flag per row. When one person marks a role notification as read, it is read for everyone in that role; clearing it removes it for everyone too. Per-user status needs a new table.
2. **Expiry date.** A lot that expires today already counts as expired.
3. **Audit display IDs.** The short `AUD-` IDs use the first four characters of the record ID, so two records can show the same one.
4. **"Execute PM Checklist" in Quick Action.** It is still shown to a Plant Manager, who cannot open `/maintenance/pm-execute`. This is the same problem F20 had with the wizard and was outside this batch's scope.
5. **Test data.** `audit_logs` is append-only by design, so the batch 3 test leaves its audit rows, and the test company, plant and users they refer to, in the local `_test` database. Its IDs (`…3bxx`, `…3cxx`, `…3dxx`) are used by no other test. Any other cleanup failure now fails the test file.

## 5. Read-only diagnostic queries

Both files contain only `SELECT` statements and are now tracked in Git:

- `backend/src/scripts/check-legacy-roles-and-items.sql`
- `backend/src/scripts/find-sample-running-orders.sql`
