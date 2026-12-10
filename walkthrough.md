# Security Summary

During this production readiness audit and repair, the following security hardening measures were implemented and verified across the WealthTerminal API and Python Quantitative Engine runtime:

1. **Async Backtest Job Ownership Enforcement (`src/server/routes/quantV1.ts`)**:
   - Closed an unauthorized job inspection bypass in `GET /api/v1/backtest/:run_id` where an unauthenticated caller (`!req.dbUser`) could bypass the job ownership check and poll another user's async simulation status and result.
   - Ownership is now enforced strictly with `if (job.userId && (!req.dbUser || job.userId !== req.dbUser.id))`, returning HTTP `403` for both unauthenticated callers and cross-user requests.

2. **Strict Bearer Authentication Mode (`src/middleware/auth.ts`)**:
   - Added `REQUIRE_STRICT_AUTH=true` enforcement across both `requireAuth` and `optionalAuth` middlewares so that unverified `X-Workspace-User` headers are ignored/rejected when deployed in strict single-tenant or authenticated multi-tenant environments, requiring verified Firebase ID Bearer tokens.

3. **Origin-Allowlist CORS & Non-Leaking Production Errors (`server.ts`)**:
   - Enforced same-origin and explicit `ALLOWED_ORIGINS` allowlist verification on `/api/*` instead of wildcard `Access-Control-Allow-Origin: *`, rejecting disallowed preflight requests with HTTP `403`.
   - Suppressed raw stack trace / exception detail payloads inside `buildErrorEnvelope()` when `NODE_ENV=production`.
   - Verified `GEMINI_API_KEY` and other server secrets remain strictly server-side and excluded from the `dist/` frontend bundle.

4. **Safe Subprocess Execution (`src/server/services/pythonQuantRunner.ts`)**:
   - Consolidated all Python Quant Engine invocations through `execFile`/`spawn(..., { shell: false })` with structured JSON stdin/stdout IPC and bounded execution timeouts (`SIGKILL` on timeout), eliminating ad-hoc shell invocation or relative path drift.

---

## PoC Verification

### 1. Async Backtest Job Ownership Verification (Automated Test)
- **Target**: `GET /api/v1/backtest/:run_id`
- **Steps Executed**:
  1. Sent `POST /api/v1/backtest/run` with `async: true` and `X-Workspace-User: owner-alice-001` (received HTTP `202` and `runId`).
  2. Polled `GET /api/v1/backtest/:runId` with **no authentication/workspace headers** -> Observed HTTP `403`.
  3. Polled `GET /api/v1/backtest/:runId` with **`X-Workspace-User: attacker-bob-002`** -> Observed HTTP `403`.
  4. Polled `GET /api/v1/backtest/:runId` with **`X-Workspace-User: owner-alice-001`** -> Observed HTTP `200` and job completion (`COMPLETED`).
- **Verification**: Covered by automated test `GET /api/v1/backtest/:run_id rejects unauthenticated and cross-user access with 403 while permitting owner` in `src/server/quantV1.test.ts`.

### 2. Strict Authentication Header Rejection
- **Target**: `src/middleware/auth.ts` (`requireAuth` and `optionalAuth`)
- **Behavior Verified**:
  - When `REQUIRE_STRICT_AUTH=true`, `requireAuth` returns HTTP `401` if no valid `Authorization: Bearer <token>` header is provided, ignoring `X-Workspace-User`.
  - When `REQUIRE_STRICT_AUTH=true`, `optionalAuth` skips workspace header provisioning so `req.dbUser` remains `undefined` unless a verified Firebase Bearer token is presented.

### 3. Build-Time Secret Exclusion
- **Target**: Vite production build output (`dist/`)
- **Verification**: Inspected built assets for server secret variables (`GEMINI_API_KEY`) to confirm zero server credentials are bundled into client JavaScript.
