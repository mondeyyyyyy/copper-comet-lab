# Delta Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a SaaS homework automation platform with four engines (SenAI platform automation, Google Classroom agent, AI Solver, GCSE Past Paper Vault), two frontends (website + Discord bot), tiered access via codes, and a full admin panel.

**Architecture:** Next.js 14 monolith with Discord bot sidecar. All engines share one Postgres database via Prisma ORM. Job processing via database-backed queue with background workers. Live updates via SSE. No free tier — 7-day Pro trial then complete lockout. SenAI integration via HTTP bridge: a lightweight Express sidecar maintains a persistent MCP connection to the SenAI server and exposes it as REST endpoints that the Next.js app and Discord bot consume. This decouples the web framework from the MCP protocol and lets both frontends share one SenAI connection.

**Tech Stack:** Next.js 14 (App Router), TypeScript, PostgreSQL, Prisma ORM, Vitest, NextAuth.js, Tailwind CSS + shadcn/ui, AES-256-GCM, Discord.js, Claude API, Detector Proof API, Google APIs (Classroom + Drive), SSE.

**Spec:** `docs/superpowers/specs/2026-12-25-copper-comet-design.md`

## Global Constraints

- Next.js 14 App Router — no Pages Router
- TypeScript strict mode
- All credentials encrypted AES-256-GCM with per-user derived keys (HKDF from master key + userId), decrypted only at execution time
- Tier limits enforced server-side (never trust the client)
- 1 account per platform per customer, 1 schedule per platform per customer
- Admin access via `ADMIN_EMAILS` env var, all admin routes return 403 (not redirect)
- No free tier — trial (7 days Pro) or paid, complete lockout on expiry
- All API routes validate session + tier before processing
- Platform keys: `maths`, `reader`, `science`, `learning`, `bedrock`, `mathswatch`, `tassomai`, `century`, `educake`, `carousel`, `languagenut`, `drfrost`, `sentencebuilders`, `activehub`, `kayscience`, `uplearn`, `smartrevise`
- Brand: "Delta", domain: getdelta.uk
- All API routes rate-limited (express-rate-limit or next-rate-limit): auth routes 5/min, code redemption 3/min, solver 10/min, general API 60/min
- Mobile-first responsive design — all dashboard pages must work on 375px viewport
- GDPR/UK data protection: privacy policy page, data export endpoint, cookie consent, clear retention policy
- SenAI bridge: Express sidecar at `src/bridge/` maintains persistent MCP connection, exposes REST at localhost:3001

## Review Focus

1. **Expired trial user accessing API routes** — every `/api/` route (not auth or status) must check tier expiry and return 403. Test added to Task 4: `test("API route returns 403 for expired user")`.
2. **Concurrent jobs on same platform account** — starting a second job while one is running on the same account must be blocked, not queued. Test added to Task 6: `test("rejects job when account has active job")`.
3. **Encryption key rotation** — if `ENCRYPTION_KEY` env var changes, existing credentials become unreadable. `decrypt()` must throw a clear error, not corrupt data silently. Test added to Task 2: `test("decrypt with wrong key throws descriptive error")`.
4. **Access code reuse** — a redeemed code must not be redeemable again. Test added to Task 4: `test("redeemed code returns 409 on second attempt")`.
5. **Schedule fires for downgraded user** — a user who had Pro, set a schedule, then downgraded must have their schedule disabled, not fire and fail. Test added to Task 9: `test("downgrade disables Pro-only schedules")`.

---

## File Structure

```
prisma/schema.prisma
src/
  lib/
    db.ts                          # Prisma client singleton
    crypto.ts                      # AES-256-GCM encrypt/decrypt
    tiers.ts                       # Tier definitions, limits, checks
    platforms.ts                   # Platform key → display name map
    settings.ts                    # Platform settings cascade resolver
    senai.ts                       # SenAI bridge HTTP client (calls bridge sidecar)
    rate-limit.ts                  # Rate limiting middleware
    queue.ts                       # Job queue: enqueue, dequeue, priority
    capacity.ts                    # SenAI capacity tracking + alerts
    score-matching.ts              # Historical score analysis
    anti-detection.ts              # Submission timing, proxy rotation, conflict check
    classroom.ts                   # Google Classroom API client
    style.ts                       # Writing style analysis + profile
    drafts.ts                      # AI draft generation + Detector Proof
    solver.ts                      # Photo solver via Claude vision
    papers.ts                      # Past paper browsing + solution gen
    exam-predictor.ts              # Topic frequency analysis
    calendar.ts                    # Unified calendar event aggregation
    referrals.ts                   # Referral codes + credit tracking
    totp.ts                        # 2FA via TOTP
  app/
    layout.tsx                     # Root layout (theme provider, fonts)
    page.tsx                       # Landing page
    status/page.tsx                # Public status page (no auth)
    (auth)/login/page.tsx
    (auth)/register/page.tsx
    (auth)/expired/page.tsx        # Lockout page (code entry)
    (dashboard)/layout.tsx         # Dashboard shell (sidebar, trial banner)
    (dashboard)/page.tsx           # Overview
    (dashboard)/accounts/page.tsx  # Connected accounts
    (dashboard)/jobs/page.tsx      # Jobs list + controls
    (dashboard)/schedules/page.tsx # Schedule management (Pro)
    (dashboard)/settings/page.tsx  # Per-platform settings
    (dashboard)/activity/page.tsx  # Activity log
    (dashboard)/answers/page.tsx   # Bookwork check lookup
    (dashboard)/calendar/page.tsx  # Homework calendar
    (dashboard)/solver/page.tsx    # AI solver chat
    (dashboard)/papers/page.tsx    # Past paper vault
    (dashboard)/classroom/page.tsx # Classroom assignments
    (dashboard)/referrals/page.tsx # Referral code + stats
    (admin)/admin/page.tsx         # Admin overview
    (admin)/admin/customers/page.tsx
    (admin)/admin/codes/page.tsx
    (admin)/admin/jobs/page.tsx
    (admin)/admin/analytics/page.tsx
    (admin)/admin/waitlist/page.tsx
    api/auth/[...nextauth]/route.ts
    api/auth/register/route.ts
    api/accounts/route.ts          # CRUD connected accounts
    api/jobs/route.ts              # Start, list, Run All
    api/jobs/[id]/route.ts         # Pause, resume, cancel, retry
    api/jobs/sse/route.ts          # SSE live progress
    api/schedules/route.ts         # CRUD schedules
    api/settings/route.ts          # Get/update settings
    api/codes/route.ts             # Admin: generate codes
    api/codes/redeem/route.ts      # Redeem access code
    api/answers/route.ts           # Bookwork answer log
    api/stats/route.ts             # Hours saved, heatmap, weekly report
    api/solver/route.ts            # Photo + chat
    api/solver/[chatId]/route.ts   # Solver follow-up
    api/classroom/route.ts         # Assignments, drafts, toggle
    api/classroom/auth/route.ts    # Google OAuth callback
    api/classroom/style/route.ts   # Style profile
    api/classroom/drafts/route.ts  # Draft CRUD
    api/papers/route.ts            # Browse, search, solutions
    api/papers/predictions/route.ts
    api/papers/revision/route.ts
    api/calendar/route.ts          # Unified calendar data
    api/calendar/ical/route.ts     # iCal feed
    api/referrals/route.ts         # Referral code + stats
    api/credits/route.ts           # Credit spending
    api/admin/[...path]/route.ts   # Admin API catch-all
    api/cron/expire-tiers/route.ts # Tier expiry worker
    api/cron/process-jobs/route.ts # Job processing worker
    api/cron/check-schedules/route.ts
  workers/
    job-worker.ts                  # Processes job queue via SenAI MCP
    schedule-worker.ts             # Fires due schedules
    expiry-worker.ts               # Checks tier expiry
    classroom-worker.ts            # Scans Classroom for assignments
  discord/
    bot.ts                         # Bot entry, client setup
    index.ts                       # Standalone entry point
    lib/notify.ts                  # DM notification helper
    commands/link.ts
    commands/accounts.ts
    commands/jobs.ts
    commands/status.ts
    commands/settings.ts
    commands/schedules.ts
    commands/holiday.ts
    commands/solver.ts
    commands/answers.ts
    commands/admin.ts
    commands/classroom.ts
    events/ready.ts
    events/interaction.ts
  components/ui/                   # shadcn primitives
  components/dashboard/            # Dashboard-specific components
  components/admin/                # Admin components
  components/landing/              # Landing page sections
  middleware.ts                    # Protect routes, redirect expired
  bridge/
    server.ts                      # Express sidecar: MCP → REST bridge
    mcp-client.ts                  # Persistent MCP connection to SenAI
    routes.ts                      # REST endpoints wrapping MCP tools
tests/
  lib/crypto.test.ts
  lib/tiers.test.ts
  lib/settings.test.ts
  lib/queue.test.ts
  lib/capacity.test.ts
  lib/score-matching.test.ts
  lib/anti-detection.test.ts
  lib/solver.test.ts
  lib/exam-predictor.test.ts
  lib/referrals.test.ts
  lib/totp.test.ts
  workers/expiry-worker.test.ts
  workers/schedule-worker.test.ts
```

---

## Phase 1: Core Platform

### Task 1: Project Setup + Database Schema

**Files:**
- Modify: `package.json` (add deps)
- Create: `prisma/schema.prisma`, `src/lib/db.ts`, `src/lib/platforms.ts`, `vitest.config.ts`, `.env.example`
- Modify: `tsconfig.json` (paths alias `@/`)

**Interfaces:**
- Produces: Prisma client via `db` export from `src/lib/db.ts`. All models: `User`, `ConnectedAccount`, `Job`, `Schedule`, `AccessCode`, `PlatformSettings`, `ActivityLog`, `AnswerMemory`, `SolverChat`, `SolverMessage`, `ClassroomConnection`, `ClassroomAssignment`, `ClassroomDraft`, `StyleProfile`, `PastPaper`, `PastPaperSolution`, `CalendarEvent`, `ReferralCredit`, `WaitlistEntry`. `PLATFORMS` array and `PlatformKey` type from `src/lib/platforms.ts`.

- [ ] **Step 1:** Install dependencies: `prisma`, `@prisma/client`, `vitest`, `next-auth@4`, `bcryptjs`, `@types/bcryptjs`, `uuid`.

- [ ] **Step 2:** Init shadcn/ui: `npx shadcn@latest init`. Add components: button, card, input, label, table, badge, dialog, select, tabs, separator, dropdown-menu, avatar, sheet, toast, form, switch, progress.

- [ ] **Step 3:** Write `prisma/schema.prisma` with all models. Key fields:
  - `User`: id, email, passwordHash, name, tier (`TRIAL`/`BASIC`/`PRO`/`EXPIRED`), tierExpiresAt, trialUsed, referralCode (unique 8-char), credits (Int default 0), holidayMode (Boolean default false), twoFactorSecret (nullable), twoFactorEnabled (Boolean default false), onboardingComplete (Boolean default false), theme (Json nullable), deviceFingerprint, registrationIp, discordId (nullable), classroomEnabled (Boolean default true), createdAt, updatedAt
  - `ConnectedAccount`: id, userId, platform, encryptedUsername, encryptedPassword, alias, favourite (Boolean), settingsOverrides (Json nullable), createdAt. Unique: `@@unique([userId, platform])`
  - `Job`: id, userId, accountId, platform, status (`QUEUED`/`RUNNING`/`PAUSED`/`COMPLETED`/`FAILED`/`CANCELLED`), priority (Int default 0), rush (Boolean default false), progress (Json nullable), result (Json nullable), proxyIp (nullable), hoursSaved (Float default 0), startedAt, completedAt, createdAt, updatedAt
  - `Schedule`: id, userId, accountId, platform, dayOfWeek (Int 0-6), hour, minute, randomTime (Boolean default false), taskFilter (nullable), independentLearning (Json nullable), runsLimit (Int nullable), runsCompleted (Int default 0), enabled (Boolean default true), settingsOverrides (Json nullable), createdAt. Unique: `@@unique([userId, platform])`
  - `AccessCode`: id, code (unique), tier, type (`STANDARD`/`SEASONAL`/`CREDIT`), durationDays, creditAmount (Int nullable), redeemedAt (nullable), redeemedById (nullable), createdAt, expiresAt (nullable)
  - `PlatformSettings`: id, userId, platform (nullable), scope (`GLOBAL`/`PLATFORM`/`ACCOUNT`/`SCHEDULE`), scopeId (nullable), data (Json)
  - `ActivityLog`: id, userId, action, details (Json nullable), createdAt
  - `AnswerMemory`: id, userId, platform, questionHash, questionText, answer, createdAt
  - `SolverChat`: id, userId, createdAt. `SolverMessage`: id, chatId, role, content, imageUrl (nullable), createdAt
  - `ClassroomConnection`: id, userId, encryptedRefreshToken, createdAt
  - `ClassroomAssignment`: id, userId, courseId, courseName, assignmentId (unique), title, description, dueDate (nullable), rubric (nullable), automationEnabled (Boolean default true), status (`PENDING`/`DRAFTED`/`APPROVED`/`DISMISSED`), createdAt
  - `ClassroomDraft`: id, assignmentId, content, humanizedContent, version (Int), createdAt
  - `StyleProfile`: id, userId, source (`SUBMISSION`/`PASTED`), data (Json), createdAt
  - `PastPaper`: id, examBoard, subject, year (Int), paperNumber, topicTags (String[]), createdAt
  - `PastPaperSolution`: id, paperId, questionNumber, solution, markScheme (nullable), createdAt
  - `CalendarEvent`: id, userId, title, source (`PLATFORM`/`CLASSROOM`/`MANUAL`), sourceId (nullable), dueDate, platform (nullable), color (nullable), createdAt
  - `ReferralCredit`: id, referrerId, refereeId, amount (Float), reason, createdAt
  - `WaitlistEntry`: id, email, createdAt, admittedAt (nullable)

- [ ] **Step 4:** Write `src/lib/db.ts` — Prisma client singleton (global in dev).

- [ ] **Step 5:** Write `src/lib/platforms.ts` — `PLATFORMS` array of `{key, label}` for all 17. Export `PlatformKey` type.

- [ ] **Step 6:** Write `vitest.config.ts` with path aliases. Write `.env.example`.

- [ ] **Step 7:** Run `npx prisma generate`. Expected: no errors.

- [ ] **Step 8:** Commit.
```bash
git add -A && git commit -m "project setup: prisma schema, vitest, shadcn/ui, dependencies"
```

---

### Task 2: Encryption Utilities

**Files:**
- Create: `src/lib/crypto.ts`, `tests/lib/crypto.test.ts`

**Interfaces:**
- Produces: `deriveKey(userId: string): Buffer` (HKDF from master + userId), `encrypt(plaintext: string, userId: string): string`, `decrypt(ciphertext: string, userId: string): string`. Format: `iv:authTag:ciphertext` (hex).

- [ ] **Step 1:** Write failing tests:
```typescript
test("encrypt returns iv:tag:ciphertext format with 3 hex parts")
test("decrypt reverses encrypt for arbitrary input")
test("decrypt with wrong key throws descriptive error")
test("encrypt with missing ENCRYPTION_KEY throws")
test("decrypt with tampered ciphertext throws")
test("different userIds produce different derived keys")
test("same userId always produces same derived key")
```

- [ ] **Step 2:** Run `npx vitest run tests/lib/crypto.test.ts`. Expected: FAIL.

- [ ] **Step 3:** Implement using Node `crypto`. `deriveKey` uses HKDF (SHA-256) with `ENCRYPTION_KEY` as IKM and userId as salt to produce a 32-byte key. AES-256-GCM, random 16-byte IV, per-user derived key. Decrypt catches `ERR_OSSL_*` and throws `"Decryption failed — ENCRYPTION_KEY may have changed"`.

- [ ] **Step 4:** Run tests. Expected: PASS.

- [ ] **Step 5:** Commit.
```bash
git add src/lib/crypto.ts tests/lib/crypto.test.ts && git commit -m "add AES-256-GCM encryption utilities"
```

---

### Task 3: Auth System

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/app/api/auth/register/route.ts`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/register/page.tsx`, `src/app/(auth)/expired/page.tsx`, `src/middleware.ts`

**Interfaces:**
- Consumes: `db` from Task 1.
- Produces: `requireAuth(req): Promise<User>` (401), `requireAdmin(req): Promise<User>` (403), `requireActiveTier(req): Promise<User>` (403 if expired). `POST /api/auth/register`.

- [ ] **Step 1:** Configure NextAuth with CredentialsProvider in `src/lib/auth.ts`. JWT strategy. Callbacks add `userId`, `tier`, `tierExpiresAt`, `email` to token/session.

- [ ] **Step 2:** Write NextAuth route handler.

- [ ] **Step 3:** Write register route — validates email uniqueness + password ≥ 8. Creates User with `tier: "TRIAL"`, `tierExpiresAt: now + 7 days`, `trialUsed: true`, 8-char `referralCode`. Stores `registrationIp`. Returns 201/409.

- [ ] **Step 4:** Write `src/middleware.ts` — protects `/(dashboard)` and `/(admin)`. No session → `/login`. Expired tier → `/expired`.

- [ ] **Step 5:** Write `requireAuth`, `requireAdmin` (checks `ADMIN_EMAILS`), `requireActiveTier`.

- [ ] **Step 6:** Build login, register, and expired pages.

- [ ] **Step 7:** Run `npm run build`. Expected: compiles.

- [ ] **Step 8:** Commit.
```bash
git add -A && git commit -m "auth: NextAuth credentials, register, login, expired lockout"
```

---

### Task 4: Tier System + Access Codes

**Files:**
- Create: `src/lib/tiers.ts`, `tests/lib/tiers.test.ts`, `src/app/api/codes/route.ts`, `src/app/api/codes/redeem/route.ts`, `src/workers/expiry-worker.ts`, `tests/workers/expiry-worker.test.ts`

**Interfaces:**
- Consumes: `db` from Task 1, auth helpers from Task 3.
- Produces: `TIER_LIMITS: Record<Tier, TierLimits>`, `getEffectiveTier(user): string`, `checkTierLimit(user, feature): boolean`, `redeemCode(userId, code): {tier, expiresAt}`.

```typescript
export const TIER_LIMITS = {
  TRIAL: { platformCount: 17, scheduling: true, rush: true, classroomWeekly: Infinity, solverDaily: Infinity, examPredictor: true, revisionGuides: true, settingsDepth: "full" },
  BASIC: { platformCount: 8, scheduling: false, rush: false, classroomWeekly: 5, solverDaily: 25, examPredictor: false, revisionGuides: false, settingsDepth: "platform" },
  PRO:   { platformCount: 17, scheduling: true, rush: true, classroomWeekly: Infinity, solverDaily: Infinity, examPredictor: true, revisionGuides: true, settingsDepth: "full" },
  EXPIRED: { platformCount: 0, scheduling: false, rush: false, classroomWeekly: 0, solverDaily: 0, examPredictor: false, revisionGuides: false, settingsDepth: "none" },
};
```

- [ ] **Step 1:** Write failing tests:
```typescript
test("TIER_LIMITS.BASIC.platformCount === 8")
test("TIER_LIMITS.PRO.scheduling === true")
test("getEffectiveTier returns EXPIRED when tierExpiresAt is past")
test("getEffectiveTier returns tier when not expired")
test("redeemCode activates tier and sets expiry")
test("redeemed code returns 409 on second attempt")
test("API route returns 403 for expired user")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement `src/lib/tiers.ts`.

- [ ] **Step 4:** Implement code generation (admin POST) and redemption (user POST, transaction: validate → update user → mark code).

- [ ] **Step 5:** Implement `expiry-worker.ts` — finds expired users, sets tier `EXPIRED`, disables schedules.

- [ ] **Step 6:** Write expiry worker tests:
```typescript
test("expires users past tierExpiresAt")
test("does not expire users with future expiry")
test("expiry disables all user schedules")
```

- [ ] **Step 7:** Run all tests. Expected: PASS.

- [ ] **Step 8:** Commit.
```bash
git add -A && git commit -m "tier system: access codes, redemption, auto-expiry worker"
```

---

### Task 5: Connected Accounts (Credential Vault)

**Files:**
- Create: `src/app/api/accounts/route.ts`, `tests/api/accounts.test.ts`, `src/app/(dashboard)/accounts/page.tsx`, `src/components/dashboard/account-card.tsx`

**Interfaces:**
- Consumes: `encrypt`/`decrypt` from Task 2, `requireActiveTier` from Task 3, `TIER_LIMITS` from Task 4, `db` from Task 1.
- Produces: `POST /api/accounts`, `GET /api/accounts`, `DELETE /api/accounts/[id]`. Response never includes credentials.

- [ ] **Step 1:** Write failing tests:
```typescript
test("create account encrypts credentials")
test("create duplicate platform returns 409")
test("create account over tier platform limit returns 403")
test("list accounts never includes encrypted fields")
test("delete account removes from DB")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement API. POST validates platform key, uniqueness, tier limit. Encrypts username + password.

- [ ] **Step 4:** Build accounts page — card grid, "Add Account" dialog, delete with confirmation.

- [ ] **Step 5:** Run tests. Expected: PASS.

- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "connected accounts: encrypted vault, tier-limited"
```

---

### Task 6: Job System + SenAI Integration

**Files:**
- Create: `src/lib/senai.ts`, `src/lib/queue.ts`, `tests/lib/queue.test.ts`, `src/app/api/jobs/route.ts`, `src/app/api/jobs/[id]/route.ts`, `src/workers/job-worker.ts`, `tests/workers/job-worker.test.ts`, `src/app/(dashboard)/jobs/page.tsx`, `src/components/dashboard/job-card.tsx`

**Interfaces:**
- Consumes: `decrypt` from Task 2, `requireActiveTier` from Task 3, `db` from Task 1.
- Produces: `enqueueJob(userId, accountId, opts?)`, `dequeueJob()`, `processNextJob()`. API: POST `/api/jobs`, POST `/api/jobs/run-all`, PATCH `/api/jobs/[id]`.

- [ ] **Step 1:** Write failing tests:
```typescript
test("enqueueJob creates QUEUED job with correct priority")
test("rush job gets higher priority")
test("rejects job when account has active job")
test("dequeueJob returns highest priority QUEUED job")
test("processNextJob calls SenAI sign_in then start_tasks")
test("failed SenAI call sets job to FAILED")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement `senai.ts` — wraps MCP tools: `signIn`, `startTasks`, `getJobStatus`, `pauseJob`, `cancelJob`, `resumeJob`.

- [ ] **Step 4:** Implement `queue.ts` — `enqueueJob` (blocks if active job on account, priority: rush=100, Pro=10, Basic=0), `dequeueJob` (atomic select + mark RUNNING).

- [ ] **Step 5:** Implement `job-worker.ts` — dequeue → decrypt → signIn → startTasks → poll status → update row.

- [ ] **Step 6:** Implement API routes: single start, Run All, pause/resume/cancel/retry.

- [ ] **Step 7:** Build jobs page — active jobs, Run All button, history table, per-job controls.

- [ ] **Step 8:** Run tests. Expected: PASS.

- [ ] **Step 9:** Commit.
```bash
git add -A && git commit -m "job system: queue, SenAI MCP, Run All, controls"
```

---

### Task 7: Platform Settings + Activity Log

**Files:**
- Create: `src/lib/settings.ts`, `tests/lib/settings.test.ts`, `src/app/api/settings/route.ts`, `src/app/(dashboard)/settings/page.tsx`, `src/app/(dashboard)/activity/page.tsx`, `src/app/api/activity/route.ts`

**Interfaces:**
- Consumes: `db` from Task 1, `requireActiveTier` from Task 3, `TIER_LIMITS` from Task 4.
- Produces: `resolveSettings(userId, platform, accountId?, scheduleId?): ResolvedSettings`. `logActivity(userId, action, details)`.

- [ ] **Step 1:** Write failing tests:
```typescript
test("resolveSettings returns global defaults when no overrides")
test("platform override merges over global")
test("account override merges over platform")
test("schedule override merges over account")
test("Basic tier blocked from per-account overrides")
test("logActivity creates ActivityLog row")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement cascade: load all PlatformSettings for user, filter by scope chain, deep-merge. Per-platform schema map for valid keys.

- [ ] **Step 4:** Implement APIs and pages.

- [ ] **Step 5:** Run tests. Expected: PASS.

- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "platform settings cascade, activity log"
```

---

### Task 8: Dashboard + Admin + Landing + Status

**Files:**
- Create: `src/app/(dashboard)/layout.tsx`, `src/components/dashboard/sidebar.tsx`, admin pages (overview, customers, codes, jobs), `src/lib/capacity.ts`, `tests/lib/capacity.test.ts`, landing page components, `src/app/status/page.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `requireAdmin` from Task 3, `db` from Task 1.
- Produces: `checkCapacity(): {jobsToday, schedulesUsed, warnings[]}`. Dashboard layout. Admin panel. Landing page. Status page.

- [ ] **Step 1:** Write failing capacity tests:
```typescript
test("checkCapacity warns at 40 jobs/day")
test("checkCapacity critical at 48 jobs/day")
test("checkCapacity ok under thresholds")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement `capacity.ts`.

- [ ] **Step 4:** Build dashboard layout — sidebar, trial banner, hours counter, dark/light toggle.

- [ ] **Step 5:** Build dashboard overview — stat cards, quick actions, recent jobs.

- [ ] **Step 6:** Build admin: overview, customers (tier management), codes (generator + table), jobs (all, filters).

- [ ] **Step 7:** Build landing page — hero, platforms grid, how it works, pricing, user counter, FAQ.

- [ ] **Step 8:** Build status page — SenAI `get_platform_status`, no auth.

- [ ] **Step 9:** Run tests + `npm run build`. Expected: PASS, compiles.

- [ ] **Step 10:** Commit.
```bash
git add -A && git commit -m "dashboard, admin panel, landing page, status page"
```

---

## Phase 2: Scheduling + Live Updates

### Task 9: Schedule System

**Files:**
- Create: `src/app/api/schedules/route.ts`, `tests/api/schedules.test.ts`, `src/workers/schedule-worker.ts`, `tests/workers/schedule-worker.test.ts`, `src/app/(dashboard)/schedules/page.tsx`

**Interfaces:**
- Consumes: `requireActiveTier` from Task 3, `TIER_LIMITS` from Task 4, `enqueueJob` from Task 6.
- Produces: CRUD `/api/schedules` (Pro only, 1 per platform). `checkDueSchedules()`.

- [ ] **Step 1:** Write failing tests:
```typescript
test("create schedule enforces Pro tier")
test("create duplicate platform schedule returns 409")
test("checkDueSchedules enqueues job for due schedule")
test("runsLimit stops after N runs")
test("disabled schedule does not fire")
test("holidayMode prevents firing")
test("downgrade disables Pro-only schedules")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement schedule API + worker.

- [ ] **Step 4:** Build schedules page — Pro gate, list, create form, holiday toggle.

- [ ] **Step 5:** Run tests. Expected: PASS.

- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "scheduling: Pro-only, 1 per platform, holiday mode"
```

---

### Task 10: SSE Live Updates

**Files:**
- Create: `src/app/api/jobs/sse/route.ts`, `src/components/dashboard/job-progress.tsx`
- Modify: `src/workers/job-worker.ts`, `src/app/(dashboard)/jobs/page.tsx`, `src/app/(dashboard)/page.tsx`

**Interfaces:**
- Produces: `GET /api/jobs/sse` — SSE stream with `job:progress`, `job:status`, `capacity:update` events.

- [ ] **Step 1:** Implement SSE endpoint — `ReadableStream`, `text/event-stream`, heartbeat 15s, filtered to user.

- [ ] **Step 2:** Modify job worker — write progress to DB, SSE picks up via polling.

- [ ] **Step 3:** Build `job-progress.tsx` — animated progress bar.

- [ ] **Step 4:** Wire SSE into jobs page and overview.

- [ ] **Step 5:** Run `npm run build`. Expected: compiles.

- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "SSE live updates: real-time job progress"
```

---

### Task 11: Stats + Score Matching

**Files:**
- Create: `src/app/api/stats/route.ts`, `src/components/dashboard/heatmap.tsx`, `src/components/dashboard/weekly-report.tsx`, `src/lib/score-matching.ts`, `tests/lib/score-matching.test.ts`

**Interfaces:**
- Produces: `getTargetAccuracy(userId, platform): {min, max}`. `GET /api/stats`.

- [ ] **Step 1:** Write failing tests:
```typescript
test("getTargetAccuracy returns range from historical scores")
test("no history returns platform defaults")
test("range stays within ±5% of mean")
```

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement score matching + stats API + heatmap + weekly report components.

- [ ] **Step 4:** Run tests. Expected: PASS.

- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "stats: hours saved, heatmap, weekly report, score matching"
```

---

## Phase 3: Anti-Detection + Security

### Task 12: Anti-Detection + 2FA + Wipe

**Files:**
- Create: `src/lib/anti-detection.ts`, `tests/lib/anti-detection.test.ts`, `src/app/api/answers/route.ts`, `src/app/(dashboard)/answers/page.tsx`, `src/lib/totp.ts`, `tests/lib/totp.test.ts`, `src/app/api/auth/2fa/route.ts`, `src/app/api/account/wipe/route.ts`
- Modify: `src/workers/job-worker.ts`

**Interfaces:**
- Produces: `shouldRunNow(userId, platform): {allowed, reason?}`. `getProxyIp(): string`. `rememberAnswer`/`lookupAnswer`. `generate2FASecret()`. `verify2FAToken()`. `wipeUserData()`.

- [ ] **Step 1:** Write failing tests for anti-detection, TOTP, and wipe.

- [ ] **Step 2:** Run tests. Expected: FAIL.

- [ ] **Step 3:** Implement anti-detection (timing, conflict, proxy, answer memory), TOTP, wipe.

- [ ] **Step 4:** Integrate into job worker. Build bookwork lookup page.

- [ ] **Step 5:** Run tests. Expected: PASS.

- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "anti-detection, 2FA, activity wipe, bookwork lookup"
```

---

## Phase 4: Discord Bot

### Task 13: Discord Bot Core

**Files:**
- Create: `src/discord/bot.ts`, `src/discord/index.ts`, `src/discord/lib/notify.ts`, command and event files for link, accounts, jobs, status.

**Interfaces:**
- Produces: `/link`, `/accounts`, `/jobs start|run-all|status`, `/status`. `notifyUser(userId, message)`.

- [ ] **Step 1:** Set up Discord.js client, command registration.
- [ ] **Step 2:** Implement `/link`, `/accounts`, `/jobs`, `/status`.
- [ ] **Step 3:** Implement `notify.ts` — DM on job complete/fail, deadline approaching.
- [ ] **Step 4:** Standalone entry at `src/discord/index.ts`.
- [ ] **Step 5:** Run `npm run build`. Expected: compiles.
- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "Discord bot: core commands, linking, notifications"
```

---

### Task 14: Discord Bot Full Features

**Files:**
- Create: settings, schedules, holiday, solver, answers, admin, classroom commands.
- Modify: interaction handler, job worker, capacity.

**Interfaces:**
- Produces: Full command set mirroring website. Admin alerts to Discord channel.

- [ ] **Step 1:** Implement `/settings`, `/schedules`, `/holiday`, `/solver`, `/answers`, `/classroom`.
- [ ] **Step 2:** Implement `/admin` with capacity alerts to `DISCORD_ADMIN_CHANNEL`.
- [ ] **Step 3:** Job worker sends Discord progress updates.
- [ ] **Step 4:** Run `npm run build`. Expected: compiles.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "Discord bot: full features, admin alerts"
```

---

## Phase 5: Classroom Engine

### Task 15: Google OAuth + Assignment Scanning

**Files:**
- Create: `src/app/api/classroom/auth/route.ts`, `src/app/api/classroom/route.ts`, `src/lib/classroom.ts`, `src/app/(dashboard)/classroom/page.tsx`

**Interfaces:**
- Produces: `getAssignments(userId)`, `syncClassroom(userId)`. Google OAuth flow.

- [ ] **Step 1:** Google OAuth flow — consent, store encrypted refresh token.
- [ ] **Step 2:** Implement classroom client — `listCourses`, `listAssignments`, `getSubmissions`.
- [ ] **Step 3:** `syncClassroom` — fetch → store assignments → extract due dates to CalendarEvent.
- [ ] **Step 4:** API and classroom page with toggle controls.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "Classroom: Google OAuth, assignment scanning, toggleable"
```

---

### Task 16: Style Learning + AI Drafts

**Files:**
- Create: `src/lib/style.ts`, `src/lib/drafts.ts`, `tests/lib/style.test.ts`, `src/app/api/classroom/style/route.ts`, `src/app/api/classroom/drafts/route.ts`

**Interfaces:**
- Produces: `analyzeStyle(texts): StyleProfile`. `generateDraft(assignment, profile): string`. `humanizeDraft(draft): string`.

- [ ] **Step 1:** Write failing tests for style analysis and draft generation.
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement style learning (Claude API), draft generation, Detector Proof humanization.
- [ ] **Step 4:** Implement APIs.
- [ ] **Step 5:** Run tests. Expected: PASS.
- [ ] **Step 6:** Commit.
```bash
git add -A && git commit -m "Classroom: style learning, AI drafts, Detector Proof"
```

---

### Task 17: Classroom Worker + Review Workflow

**Files:**
- Create: `src/workers/classroom-worker.ts`, `tests/workers/classroom-worker.test.ts`
- Modify: classroom page (review UI), Discord classroom command.

**Interfaces:**
- Produces: `classroomWorker` — scans every 30 min, generates drafts for toggled-on assignments.

- [ ] **Step 1:** Write failing tests (skip disabled, generate for enabled, respect tier limits, skip global off).
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement worker + review UI + Discord command.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "Classroom: worker, review workflow, Discord"
```

---

## Phase 6: Homework Calendar

### Task 18: Calendar + iCal + Google Sync

**Files:**
- Create: `src/app/api/calendar/route.ts`, `src/app/api/calendar/ical/route.ts`, `src/app/(dashboard)/calendar/page.tsx`, `src/lib/calendar.ts`, `tests/lib/calendar.test.ts`

**Interfaces:**
- Produces: `getCalendarEvents(userId, start, end)`. JSON + iCal endpoints.

- [ ] **Step 1:** Write failing tests (merge sources, valid iCal, color by source).
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement calendar lib, APIs, iCal feed, page.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "homework calendar: unified view, iCal, Google Calendar sync"
```

---

## Phase 7: AI Solver

### Task 19: Photo Solver + Chat

**Files:**
- Create: `src/app/api/solver/route.ts`, `src/app/api/solver/[chatId]/route.ts`, `src/app/(dashboard)/solver/page.tsx`, `src/lib/solver.ts`, `tests/lib/solver.test.ts`

**Interfaces:**
- Produces: `solveFromImage(userId, imageBuffer)`, `solveFollowUp(userId, chatId, message)`. API + chat UI.

- [ ] **Step 1:** Write failing tests (vision call, daily limit, follow-up context).
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement solver + API + chat page.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "AI solver: photo input, chat interface, daily limits"
```

---

## Phase 8: Past Paper Vault

### Task 20: Paper Library + AI Solutions

**Files:**
- Create: `src/app/api/papers/route.ts`, `src/app/(dashboard)/papers/page.tsx`, `src/lib/papers.ts`, `prisma/seed-papers.ts`

**Interfaces:**
- Produces: Browse, search, and solution endpoints. Paper seeder.

- [ ] **Step 1:** Create seeder (5 subjects × 3 boards × 3 years sample).
- [ ] **Step 2:** Implement `papers.ts` — `generateSolution` (Claude, cached), `searchByTopic`.
- [ ] **Step 3:** APIs + papers page (browse tree, topic search, solution view).
- [ ] **Step 4:** Commit.
```bash
git add -A && git commit -m "past paper vault: library, AI solutions, topic search"
```

---

### Task 21: Exam Predictor + Revision Guides

**Files:**
- Create: `src/lib/exam-predictor.ts`, `tests/lib/exam-predictor.test.ts`, `src/app/api/papers/predictions/route.ts`, `src/app/api/papers/revision/route.ts`
- Modify: papers page (predictor + revision tabs)

**Interfaces:**
- Produces: `predictTopics(board, subject): Prediction[]`. `getRevisionGuide(board, subject): string`. Pro-only.

- [ ] **Step 1:** Write failing tests (frequency calc, recency boost, guide caching).
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement predictor + revision guide generator + APIs + UI tabs.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "exam predictor, revision guides (Pro-only)"
```

---

## Phase 9: Business Features

### Task 22: Referrals + Credits + Passes

**Files:**
- Create: `src/app/api/referrals/route.ts`, `src/app/api/credits/route.ts`, `src/app/(dashboard)/referrals/page.tsx`, `src/lib/referrals.ts`, `tests/lib/referrals.test.ts`

**Interfaces:**
- Produces: `applyReferralCredit`, `spendCredits`. Referral page with QR code.

- [ ] **Step 1:** Write failing tests (referral credit, credit deduction, seasonal pass, bulk codes).
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement referrals, credits, seasonal passes, bulk codes, QR code generation.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit.
```bash
git add -A && git commit -m "referrals, credits, seasonal passes, QR sharing"
```

---

### Task 23: Waitlist + Admin Analytics

**Files:**
- Create: `src/app/api/waitlist/route.ts`, `src/app/(admin)/admin/analytics/page.tsx`, `src/app/(admin)/admin/waitlist/page.tsx`

**Interfaces:**
- Produces: Waitlist system + admin analytics dashboard.

- [ ] **Step 1:** Implement waitlist (join, admin admit).
- [ ] **Step 2:** Build analytics (signups, active users, jobs/day, platforms, churn).
- [ ] **Step 3:** Build waitlist admin page.
- [ ] **Step 4:** Commit.
```bash
git add -A && git commit -m "waitlist, admin analytics"
```

---

### Task 24: Onboarding + Themes + PWA + QR Login + Changelog

**Files:**
- Create: `src/components/dashboard/onboarding-wizard.tsx`, `src/app/api/theme/route.ts`, `src/app/manifest.ts`, `src/app/api/qr-login/route.ts`, `src/components/dashboard/changelog.tsx`
- Modify: dashboard and root layouts.

**Interfaces:**
- Produces: Onboarding wizard. Theme system (presets: midnight, ocean, sunset, forest). PWA. QR login. Changelog.

- [ ] **Step 1:** Build onboarding wizard (Welcome → Connect → Run → Schedule → Done).
- [ ] **Step 2:** Implement themes (CSS variables, preset selector, persist to User.theme).
- [ ] **Step 3:** Add PWA manifest + service worker + meta tags.
- [ ] **Step 4:** Implement QR login (generate token, verify from scanned device).
- [ ] **Step 5:** Build changelog panel with unread badge.
- [ ] **Step 6:** Run `npm run build`. Expected: compiles.
- [ ] **Step 7:** Commit.
```bash
git add -A && git commit -m "onboarding, themes, PWA, QR login, changelog"
```

---

## Closing

### Full Test Suite

Run: `npx vitest run`
Expected: All tests pass.

Run: `npm run build`
Expected: Next.js builds without errors.

### Manual Smoke Test

1. Register → 7-day Pro trial starts
2. Connect a platform account → credentials encrypted in DB
3. Start a job → SenAI MCP called, progress via SSE
4. Redeem access code → tier changes
5. Let trial expire → complete lockout
6. Admin panel → non-admin gets 403
7. Discord `/link` + `/jobs start` works
8. Status page accessible without auth
9. Holiday mode pauses schedules
10. Run All triggers all platforms

### Final Commit

```bash
git add -A && git commit -m "Delta v1: full platform ready for deployment"
```
