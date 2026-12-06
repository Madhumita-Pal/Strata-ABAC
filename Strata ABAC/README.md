# Strata ABAC — Secure Multi-Tenant Data Access Layer

Strata ABAC is a multi-tenant analytics data access platform and workbench that enforces **Attribute-Based Access Control (ABAC)** through a dedicated **Policy Decision Point (PDP)** and **Policy Enforcement Point (PEP)**. Instead of hard-coding static roles, every data request is evaluated dynamically against **User**, **Resource**, **Action**, and **Environment** attributes using a `DENY_OVERRIDES` combining algorithm, row-level tenant isolation, dynamic PII column masking, and immutable compliance audit logging.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Header & Global Controls](#header--global-controls)
3. [Left Sidebar Navigation & Simulation Mode](#left-sidebar-navigation--simulation-mode)
4. [Application Views Explained](#application-views-explained)
   - [Data Explorer & Attribute Workbench](#1-data-explorer--attribute-workbench)
   - [Policy Studio](#2-policy-studio)
   - [Scenario Matrix](#3-scenario-matrix)
   - [Audit Logs](#4-audit-logs)
   - [CLI Workbench](#5-cli-workbench)
5. [ABAC Policy Model & Default Rules](#abac-policy-model--default-rules)
6. [Sample Multi-Tenant Datasets](#sample-multi-tenant-datasets)
7. [Simulated User Personas](#simulated-user-personas)
8. [Verification Scenarios](#verification-scenarios)
9. [Backend API Endpoints](#backend-api-endpoints)
10. [Standalone Terminal CLI](#standalone-terminal-cli)
11. [Project Structure & Scripts](#project-structure--scripts)

---

## Architecture Overview

1. **Request Context**: A client (Dashboard UI, Scenario Suite, or CLI) sends `{ user, tableName, action, environment }` to the Express backend (`server.ts`).
2. **Policy Decision Point (`src/abac/pdp.ts`)**: `evaluateAccessRequest()` sorts enabled policies by priority descending, evaluates every condition predicate (`eq`, `neq`, `gte`, `lte`, `in`, `not_in`, `between`, `not_between`, `eq_attr`, `gte_attr`, `in_attr`, `not_in_attr`), and resolves the final verdict using `DENY_OVERRIDES`:
   - Any matching `DENY` rule wins immediately.
   - Otherwise, the highest-priority matching `ALLOW` rule wins and emits enforcement obligations.
   - If no rule matches, access falls back to **Implicit Deny**.
3. **Policy Enforcement Point (`src/abac/pdp.ts`)**: `enforcePolicyAndQuery()` executes the obligations on the dataset before returning rows:
   - `TENANT_ROW_ISOLATION`: Drops rows outside `user.tenantId` (unless `user.tenantId === 'strata-internal'`).
   - `MASK_PII_COLUMNS` / `MASK_PII_IF_NOT_RAW`: Masks sensitive columns (`email`, `full_name`, `tax_id_last4`, `account_rep_email`).
   - `AGGREGATE_ONLY` / `QUERY_AGGREGATE`: Returns grouped tenant/region averages instead of individual records.
4. **Compliance Audit Logger**: `buildAuditLogEntry()` records the full attribute snapshot, matched policy, latency, rows returned, rows suppressed, and masked columns for every decision.

---

## Header & Global Controls

Located across the top of the workspace:

- **Mobile Menu Button** *(visible on screens `< lg`)*: Opens the slide-over Navigation and Simulation Mode drawer.
- **Strata ABAC Wordmark**: Application title.
- **Active Trace Indicator**: Displays the request ID of the most recent PDP evaluation (e.g., `Active Trace / req_uexjwt3t`).
- **Run Verification Suite** (`Verify` on narrow viewports): Primary action button that runs all 8 verification scenarios via `POST /api/verify`, logs each decision to the audit trail, and navigates directly to the **Scenario Matrix** view.
- **Active Persona Avatar**: Displays the portrait of the currently selected simulation user.

---

## Left Sidebar Navigation & Simulation Mode

### Navigation Buttons

| Button | Badge | Purpose |
| :--- | :--- | :--- |
| **Data Explorer** | — | Main 3-pane interactive ABAC workbench for querying tables, mutating attributes, and inspecting PDP traces and enforced rows. |
| **Policy Studio** | Active policy count | Browse, search, filter, enable/disable, or create new ABAC rules and reset defaults. |
| **Scenario Matrix** | — | Inspect automated pass/fail verification across all 4 personas and replay any scenario in Data Explorer. |
| **Audit Logs** | Total audit log count | Searchable compliance ledger with JSON export, clear action, and full-context inspector. |
| **CLI Workbench** | — | Interactive in-browser terminal wired to `/api/cli` with command presets and keyboard history. |

### Simulation Mode (Persona Buttons)

Clicking any persona card switches the active user attributes and automatically aligns `requestRegion` and `ipZone` to that persona's baseline before re-evaluating the current query:

- **Maya Lin** (`maya`) — Internal Analyst · Level 3 · `acme-corp`
- **Jonas Weber** (`jonas`) — External Partner · Level 2 · `globex-retail`
- **Priya Nair** (`priya`) — Internal Auditor · Level 4 · `strata-internal`
- **Devon Brooks** (`devon`) — Internal Analyst · Level 1 · `acme-corp`

---

## Application Views Explained

### 1. Data Explorer & Attribute Workbench

Splits into two interactive areas alongside the sidebar:

- **Center Workspace (`Workspace / Data Explorer`)**:
  - **PDP Assessment Result Banner**:
    - Displays `ACCESS ALLOWED` (lime `#afff00`) or `ACCESS DENIED` (rose `#ffd6df`), the winning policy ID (or `IMPLICIT_DENY`), combining algorithm (`DENY_OVERRIDES`), human-readable reason, evaluation latency in milliseconds, active PEP obligations, and row count / cross-tenant suppression statistics.
  - **Enforced Dataset Table**:
    - Shows the dataset title, sensitivity classification, owner department, allowed regions, and an indicator of any masked PII columns.
    - Masked cells (such as `r***@acme-corp.io` or `****`) are highlighted in yellow (`#ffec00`) and marked with `*` in the column header.
    - When access is denied, a locked enforcement state confirms zero rows were released.

- **Right Pane (`Attribute Workbench` & `Decision PDP Trace`)**:
  - **Reset**: Restores the selected persona's default user attributes and default environment attributes.
  - **Resource Table**: Select among the 4 sample analytics tables.
  - **Action**: Select `READ`, `QUERY_AGGREGATE`, `EXPORT_CSV`, `READ_RAW_PII`, or `WRITE_ANNOTATION`.
  - **Environment Controls**:
    - `Req Region`: `us-east`, `eu-west`, `ap-south`
    - `IP Zone`: `corporate-vpn`, `partner-allowlist`, `public-internet`
    - `Device Posture`: `managed`, `byod`, `untrusted`
    - `Access Hour` slider: `00:00` to `23:00` (used for business-hour PII restrictions)
    - `Maint Window` checkbox: Simulates a platform maintenance freeze blocking writes
  - **User Attribute Overrides**:
    - `Clearance (User)`: `L1` through `L4`
    - `Tenant ID (User)`: `acme-corp`, `globex-retail`, `strata-internal`
    - `Persona Type`: `internal` or `external-partner`
    - `MFA Verified` and `Contract Active` checkboxes
  - **Re-evaluate Access**: Explicitly re-runs `POST /api/evaluate` (attribute changes also trigger live re-evaluation automatically).
  - **Decision PDP Trace**:
    - **Applicable Only / Show All** toggle: Switch between rules matching the selected action and every rule in the policy set.
    - Clicking any trace card expands the individual condition checks showing `actualValue` vs `expectedSummary`.

### 2. Policy Studio

- **Filter Tabs**: `All Rules`, `DENY`, `ALLOW`.
- **Search Input**: Filters policies by ID, name, or description.
- **Reset Defaults**: Restores the 13 built-in ABAC rules via `POST /api/policies/reset`.
- **New Policy Rule**: Opens the rule composer form with:
  - `Rule Name`, `Effect` (`DENY` or `ALLOW`), `Priority` (`1–100`), and `Description`
  - `Target Actions` toggle buttons (`READ`, `QUERY_AGGREGATE`, `EXPORT_CSV`, `READ_RAW_PII`, `WRITE_ANNOTATION`)
  - Condition builder (`Attribute Path`, `Operator`, `Comparison Value`)
  - `Save Policy Rule` button (`POST /api/policies`) and `Cancel` button
- **Policy Cards**: Each card displays effect, ID, priority, target actions, condition chips, obligations, and an **ENABLED / DISABLED** checkbox (`PATCH /api/policies/:id`).

### 3. Scenario Matrix

- **Summary KPI Strip**:
  - `Verification Pass Rate` (e.g., `8/8`)
  - `Permitted Scenarios` count
  - `Denied Scenarios` count
  - **Re-Run** button: Re-evaluates all 8 scenarios against the currently active policies (useful after toggling rules in Policy Studio).
- **Scenarios Table**: Lists Scenario ID, description, Persona, Resource & Action, Decision & Policy, Enforcement counts (`rows · filtered · masked`), `PASS`/`FAIL` status, and an **Inspect** button that loads that exact scenario's user, table, action, and environment into **Data Explorer**.

### 4. Audit Logs

- **Decision Filter Tabs**: `ALL`, `ALLOW`, `DENY`.
- **Source Dropdown**: Filter by `All Sources`, `Dashboard`, `Scenario Suite`, or `CLI Workbench`.
- **Search Input**: Search across log IDs, request IDs, user names, tenants, tables, actions, policies, and reasons.
- **Export JSON**: Downloads the currently filtered audit logs as a `.json` file.
- **Clear Logs**: Clears the server-side audit store (`DELETE /api/audit-logs`).
- **Audit Table & Audit Context Inspector**: Clicking any row populates the right-hand inspector with the decision reason, `Rows Returned`, `Rows Filtered`, `Columns Masked`, `Latency`, and the full immutable JSON snapshot.

### 5. CLI Workbench

- **Preset Command Buttons**: One-click buttons for common commands (`help`, `personas`, `tables`, `query ...`, `verify`, `audit --limit 6`).
- **Interactive Terminal**:
  - Supports `ArrowUp` / `ArrowDown` command history navigation.
  - **Clear** button empties the terminal output buffer.
  - **Run** button (or `Enter`) executes the typed command via `POST /api/cli`.

---

## ABAC Policy Model & Default Rules

### Attribute Categories

- **User Attributes**: `id`, `name`, `personaType`, `tenantId`, `department`, `clearanceLevel` (`1–4`), `mfaVerified`, `region`, `contractActive`
- **Resource Attributes**: `tableName`, `tenantScope`, `classification` (`1–4`), `containsPii`, `piiColumns`, `allowedRegions`, `ownerDepartment`
- **Action Attributes**: `READ`, `QUERY_AGGREGATE`, `EXPORT_CSV`, `READ_RAW_PII`, `WRITE_ANNOTATION`
- **Environment Attributes**: `ipZone`, `requestRegion`, `timeOfDayHour`, `deviceTrust`, `maintenanceWindow`

### Default Policy Rules (Evaluated with `DENY_OVERRIDES`)

| Policy ID | Effect | Priority | Rule Name | Summary |
| :--- | :--- | :---: | :--- | :--- |
| `POL-DENY-001` | DENY | 100 | Untrusted Device Rejection | Blocks all actions when `deviceTrust === 'untrusted'`. |
| `POL-DENY-002` | DENY | 98 | Inactive Contract Lockout | Blocks all actions when `user.contractActive === false`. |
| `POL-DENY-003` | DENY | 95 | Public Internet Confidential Guard | Blocks reads/exports/writes on Level 3+ tables from `public-internet`. |
| `POL-DENY-004` | DENY | 92 | MFA Gate for Exports and Raw PII | Requires `mfaVerified === true` for `EXPORT_CSV` and `READ_RAW_PII` on Level 2+ tables. |
| `POL-DENY-005` | DENY | 90 | External Partner Export & PII Boundary | Blocks `external-partner` from `EXPORT_CSV` or `READ_RAW_PII` on Level 2+ tables. |
| `POL-DENY-006` | DENY | 88 | Regional Data Residency Enforcement | Denies access when `requestRegion` is not in `resource.allowedRegions`. |
| `POL-DENY-007` | DENY | 85 | After-Hours Raw PII Lockout | Blocks `READ_RAW_PII` outside `07:00–19:00`. |
| `POL-DENY-008` | DENY | 84 | Maintenance Window Write Freeze | Blocks `WRITE_ANNOTATION` while `maintenanceWindow === true`. |
| `POL-ALLOW-101` | ALLOW | 60 | Compliance Unmasked PII Audit | Allows `compliance` users (`L4`, MFA, `corporate-vpn`, `managed`) to read unmasked PII across tenants. |
| `POL-ALLOW-102` | ALLOW | 50 | Internal Scoped Analytics & Masked Read | Allows internal users matching clearance and region with `TENANT_ROW_ISOLATION` + `MASK_PII_IF_NOT_RAW`. |
| `POL-ALLOW-103` | ALLOW | 45 | External Partner Allowlisted Access | Allows external partners on allowlisted networks matching clearance and region with tenant isolation + PII masking. |
| `POL-ALLOW-104` | ALLOW | 42 | Department Owner Annotation Write | Allows department owners with MFA on `corporate-vpn` to write annotations. |
| `POL-ALLOW-105` | ALLOW | 30 | Public Telemetry Aggregate Self-Service | Allows active users to run `QUERY_AGGREGATE` on Level 1 tables within their tenant. |

---

## Sample Multi-Tenant Datasets

| Table Name | Classification | PII Columns | Allowed Regions | Owner Dept |
| :--- | :---: | :--- | :--- | :--- |
| `tenant_revenue_ledger` | Level 3 · Confidential | `account_rep_email` | `us-east`, `eu-west` | `finance` |
| `customer_pii_profiles` | Level 4 · Restricted PII | `full_name`, `email`, `tax_id_last4` | `us-east`, `eu-west` | `compliance` |
| `product_telemetry_events` | Level 1 · Public | *None* | `us-east`, `eu-west`, `ap-south` | `data-science` |
| `partner_settlement_batches` | Level 2 · Internal | *None* | `us-east`, `eu-west` | `partner-ops` |

---

## Simulated User Personas

| Persona ID | Name | Title | Type | Tenant | Dept | Clearance | MFA | Home Region |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `maya` | Maya Lin | Lead Revenue Analyst | `internal` | `acme-corp` | `finance` | L3 | Yes | `us-east` |
| `jonas` | Jonas Weber | External Partner Operations | `external-partner` | `globex-retail` | `partner-ops` | L2 | Yes | `eu-west` |
| `priya` | Priya Nair | Compliance & Privacy Auditor | `internal` | `strata-internal` | `compliance` | L4 | Yes | `us-east` |
| `devon` | Devon Brooks | Junior Product Analyst | `internal` | `acme-corp` | `data-science` | L1 | No | `us-east` |

---

## Verification Scenarios

| ID | Scenario | Expected Decision | Key Policy / Enforcement |
| :--- | :--- | :---: | :--- |
| `SCN-01` | Maya reads `tenant_revenue_ledger` from VPN | `ALLOW` | `POL-ALLOW-102` (Acme rows only, masked email) |
| `SCN-02` | Maya reads `tenant_revenue_ledger` from `public-internet` | `DENY` | `POL-DENY-003` |
| `SCN-03` | Jonas reads `partner_settlement_batches` from EU-West allowlist | `ALLOW` | `POL-ALLOW-103` (Globex rows only) |
| `SCN-04` | Jonas attempts `EXPORT_CSV` on `partner_settlement_batches` | `DENY` | `POL-DENY-005` |
| `SCN-05` | Priya requests `READ_RAW_PII` on `customer_pii_profiles` at 14:00 | `ALLOW` | `POL-ALLOW-101` (unmasked cross-tenant audit) |
| `SCN-06` | Priya requests `READ_RAW_PII` at 23:00 | `DENY` | `POL-DENY-007` |
| `SCN-07` | Devon runs `QUERY_AGGREGATE` on `product_telemetry_events` | `ALLOW` | `POL-ALLOW-102` + aggregate projection |
| `SCN-08` | Devon attempts `READ` on `tenant_revenue_ledger` | `DENY` | `IMPLICIT_DENY` (insufficient clearance) |

---

## Backend API Endpoints

Defined in `server.ts` (port `3000`):

- `GET /api/health` — Health check (`{ ok: true }`)
- `GET /api/bootstrap` — Returns personas, default environment, table metadata, active policies, scenarios, and audit logs
- `POST /api/evaluate` — Runs PDP + PEP on a request and appends an audit log entry
- `POST /api/verify` — Runs the 8-scenario verification suite and logs results
- `POST /api/cli` — Executes a CLI command against the live server policy/audit state
- `PATCH /api/policies/:id` — Toggles `enabled` or updates priority/effect on a policy
- `POST /api/policies` — Adds a custom ABAC policy rule
- `POST /api/policies/reset` — Restores `DEFAULT_POLICIES`
- `GET /api/audit-logs` — Fetches current audit logs
- `DELETE /api/audit-logs` — Clears all audit logs

---

## Standalone Terminal CLI

You can also run the ABAC engine directly from your terminal using `scripts/abac-cli.ts`:

```bash
# Show help and available flags
node scripts/abac-cli.ts help

# List personas, tables, or active policies
node scripts/abac-cli.ts personas
node scripts/abac-cli.ts tables
node scripts/abac-cli.ts policies

# Run the full 8-scenario verification suite
node scripts/abac-cli.ts verify

# Simulate an access request with attribute overrides
node scripts/abac-cli.ts query tenant_revenue_ledger --as maya --action READ
node scripts/abac-cli.ts query customer_pii_profiles --as priya --action READ_RAW_PII --hour 23
node scripts/abac-cli.ts query partner_settlement_batches --as jonas --action READ --ip partner-allowlist --region eu-west
```

### Supported `query` Flags

- `--as <maya|jonas|priya|devon>`
- `--action <READ|QUERY_AGGREGATE|EXPORT_CSV|READ_RAW_PII|WRITE_ANNOTATION>`
- `--ip <corporate-vpn|partner-allowlist|public-internet>`
- `--region <us-east|eu-west|ap-south>`
- `--device <managed|byod|untrusted>`
- `--hour <0-23>`
- `--mfa <true|false>`

---

## Project Structure & Scripts

```text
├── server.ts                        # Express API + Vite middleware server (port 3000)
├── scripts/
│   └── abac-cli.ts                  # Standalone terminal CLI runner
├── src/
│   ├── App.tsx                      # Root application shell & state orchestration
│   ├── index.css                    # Tailwind CSS v4 + Variation 6 design tokens
│   ├── abac/
│   │   ├── types.ts                 # TypeScript interfaces for ABAC model & traces
│   │   ├── data.ts                  # Personas, sample tables, default policies, scenarios
│   │   ├── pdp.ts                   # PDP evaluator, PEP enforcement, audit log builder
│   │   └── cli.ts                   # Shared CLI command parser & formatter
│   └── components/
│       ├── Sidebar.tsx              # Left Navigation & Simulation Mode persona switcher
│       ├── DataExplorerView.tsx     # Verdict banner, enforced dataset table, Attribute Workbench, PDP Trace
│       ├── PolicyStudioView.tsx     # Policy filter, toggle, reset, and rule composer
│       ├── ScenarioMatrixView.tsx   # Verification matrix and context replay
│       ├── AuditLogsView.tsx        # Searchable audit ledger & JSON context inspector
│       └── CliConsoleView.tsx       # In-app interactive terminal console
└── package.json
```

### NPM Scripts

- `npm run dev` — Starts the Express + Vite development server on port `3000` (`tsx server.ts`)
- `npm run build` — Builds the frontend production bundle (`vite build`)
- `npm run start` — Starts the production Express server (`node server.ts`)
- `npm run lint` — Runs TypeScript type checking (`tsc --noEmit`)
