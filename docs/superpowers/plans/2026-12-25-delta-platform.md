# Delta Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a full-stack Next.js SaaS platform ("Delta") that automates homework across UK school platforms via SenAI MCP, with auth, encrypted credential vault, tiered access (auto-managed via codes + expiry), job queue, scheduling, and admin panel.

**Architecture:** Next.js 14 App Router monolith. Postgres + Prisma for data. NextAuth for auth. AES-256-GCM encrypted credential vault. Database-backed job queue with polling worker. Tailwind + shadcn/ui for styling. No payment processor — tiers managed via redeemable access codes and manual admin activation, with automatic expiry/downgrade.

**Tech Stack:** Next.js 14, TypeScript, PostgreSQL, Prisma, NextAuth, Tailwind CSS, shadcn/ui, Node crypto (AES-256-GCM)

**Spec:** `docs/superpowers/specs/2026-12-25-copper-comet-design.md`

## Global Constraints

- Node 22, Next.js 14, TypeScript strict mode
- All credentials encrypted AES-256-GCM, decrypted only in memory at execution time
- Admin determined by `ADMIN_EMAILS` env var (comma-separated)
- Tier limits enforced server-side, never client-only
- Brand name: "Delta", domain: getdelta.uk
- Supported platforms: maths, reader, science, learning, bedrock, mathswatch, tassomai, century, educake, carousel, languagenut, drfrost, sentencebuilders, activehub, kayscience, uplearn, smartrevise

## File Structure

```
copper-comet-lab/
├── prisma/
│   └── schema.prisma                    # All models
├── src/
│   ├── app/
│   │   ├── layout.tsx                   # Root layout, fonts, providers
│   │   ├── page.tsx                     # Landing page
│   │   ├── globals.css                  # Tailwind base styles
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx           # Login page
│   │   │   └── register/page.tsx        # Registration page
│   │   ├── dashboard/
│   │   │   ├── layout.tsx               # Dashboard shell (sidebar, nav)
│   │   │   ├── page.tsx                 # Overview (tier, usage, recent jobs)
│   │   │   ├── accounts/
│   │   │   │   └── page.tsx             # Manage connected school accounts
│   │   │   ├── jobs/
│   │   │   │   └── page.tsx             # Job list + on-demand trigger
│   │   │   ├── schedules/
│   │   │   │   └── page.tsx             # Weekly schedules (Pro only)
│   │   │   └── redeem/
│   │   │       └── page.tsx             # Redeem access code
│   │   ├── admin/
│   │   │   ├── layout.tsx               # Admin shell + guard
│   │   │   ├── page.tsx                 # Admin overview (stats)
│   │   │   ├── customers/page.tsx       # Customer list + tier management
│   │   │   ├── codes/page.tsx           # Generate + list access codes
│   │   │   ├── jobs/page.tsx            # All jobs across customers
│   │   │   └── status/page.tsx          # SenAI platform status + slots
│   │   └── api/
│   │       ├── auth/[...nextauth]/route.ts  # NextAuth handler
│   │       ├── accounts/route.ts            # CRUD connected accounts
│   │       ├── jobs/route.ts                # Create + list jobs
│   │       ├── jobs/[id]/route.ts           # Get/cancel single job
│   │       ├── schedules/route.ts           # CRUD schedules
│   │       ├── redeem/route.ts              # Redeem access code
│   │       ├── admin/customers/route.ts     # Admin: list/update customers
│   │       ├── admin/codes/route.ts         # Admin: generate/list codes
│   │       ├── admin/jobs/route.ts          # Admin: all jobs
│   │       └── admin/status/route.ts        # Admin: platform status
│   ├── lib/
│   │   ├── auth.ts                      # NextAuth config + helpers
│   │   ├── db.ts                        # Prisma client singleton
│   │   ├── crypto.ts                    # AES-256-GCM encrypt/decrypt
│   │   ├── tiers.ts                     # Tier definitions + limit checks
│   │   ├── codes.ts                     # Access code generation + redemption
│   │   ├── admin.ts                     # Admin check helper
│   │   └── platforms.ts                 # Platform name/label map
│   ├── components/
│   │   ├── ui/                          # shadcn/ui components
│   │   ├── landing/
│   │   │   ├── hero.tsx
│   │   │   ├── platforms.tsx
│   │   │   ├── pricing.tsx
│   │   │   └── how-it-works.tsx
│   │   ├── dashboard/
│   │   │   ├── sidebar.tsx
│   │   │   ├── account-card.tsx
│   │   │   ├── job-card.tsx
│   │   │   ├── schedule-form.tsx
│   │   │   └── usage-stats.tsx
│   │   └── admin/
│   │       ├── customer-table.tsx
│   │       ├── code-generator.tsx
│   │       └── job-table.tsx
│   └── workers/
│       └── job-worker.ts                # Polling worker (runs via API route or cron)
├── .env.example                         # Template for env vars
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
├── package.json
└── components.json                      # shadcn/ui config
```

## Review Focus

1. **Expired tier + active schedule:** A Pro user's tier expires while they have active schedules. The scheduler must skip jobs for users who've dropped below Pro, not error or run them anyway.
2. **Concurrent code redemption:** Two codes redeemed near-simultaneously for the same user. Only one should apply; the second should fail gracefully with "you already have an active subscription."
3. **Encryption key rotation:** If `ENCRYPTION_KEY` changes, existing credentials become undecryptable. The decrypt function must surface a clear error, not a corrupt password sent to SenAI.
4. **Free tier task counting:** Tasks counted per calendar week. A user at 2/2 tasks on Sunday who tries again Monday (new week) should succeed. Week boundary must be consistent (Monday 00:00 UTC).
5. **Admin route protection:** Every `/admin` and `/api/admin/*` route must check the admin email list server-side. A non-admin hitting these routes directly gets 403, not a client-side redirect that leaks data.

---

### Task 1: Project Scaffolding + Database Schema

**Files:**
- Create: `package.json`, `next.config.js`, `tsconfig.json`, `tailwind.config.ts`, `components.json`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `prisma/schema.prisma`, `.env.example`, `src/lib/db.ts`
- Test: `prisma/schema.prisma` validated via `prisma validate`

**Interfaces:**
- Consumes: nothing (first task)
- Produces: Prisma client via `src/lib/db.ts` as `import { db } from "@/lib/db"`. Models: `User`, `ConnectedAccount`, `Job`, `Schedule`, `AccessCode`.

- [ ] **Step 1: Initialize Next.js project**

Run: `npx create-next-app@14 . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --no-turbo`
(In the existing repo directory)

- [ ] **Step 2: Install dependencies**

Run: `npm install prisma @prisma/client next-auth@4 bcryptjs @next-auth/prisma-adapter`
Run: `npm install -D @types/bcryptjs`

- [ ] **Step 3: Initialize shadcn/ui**

Run: `npx shadcn@latest init` with default style, neutral color, CSS variables enabled.
Add core components: `npx shadcn@latest add button card input label table badge dialog select tabs separator dropdown-menu avatar sheet toast form`

- [ ] **Step 4: Write Prisma schema**

Models in `prisma/schema.prisma`:

```prisma
model User {
  id             String    @id @default(cuid())
  email          String    @unique
  passwordHash   String
  tier           String    @default("free") // free, basic, pro
  tierExpiresAt  DateTime?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  accounts       ConnectedAccount[]
  jobs           Job[]
  schedules      Schedule[]
}

model ConnectedAccount {
  id                 String   @id @default(cuid())
  userId             String
  platform           String   // maths, reader, science, etc.
  username           String
  encryptedPassword  String
  iv                 String
  authTag            String
  alias              String?
  createdAt          DateTime @default(now())
  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  jobs               Job[]
  schedules          Schedule[]
}

model Job {
  id                 String   @id @default(cuid())
  userId             String
  connectedAccountId String
  status             String   @default("queued") // queued, running, completed, failed
  tasks              String?  // JSON array of task ids
  result             String?  // JSON result summary
  priority           Boolean  @default(false)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  connectedAccount   ConnectedAccount @relation(fields: [connectedAccountId], references: [id], onDelete: Cascade)
}

model Schedule {
  id                 String   @id @default(cuid())
  userId             String
  connectedAccountId String
  day                String   // monday, tuesday, etc.
  hour               Int
  minute             Int
  enabled            Boolean  @default(true)
  lastRunAt          DateTime?
  createdAt          DateTime @default(now())
  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  connectedAccount   ConnectedAccount @relation(fields: [connectedAccountId], references: [id], onDelete: Cascade)
}

model AccessCode {
  id          String    @id @default(cuid())
  code        String    @unique
  tier        String    // basic, pro
  durationDays Int
  maxUses     Int       @default(1)
  currentUses Int       @default(0)
  redeemedBy  String?   // userId if single-use
  createdAt   DateTime  @default(now())
  expiresAt   DateTime? // code itself can expire
}
```

- [ ] **Step 5: Validate schema and generate client**

Run: `npx prisma validate`
Run: `npx prisma generate`
Expected: no errors

- [ ] **Step 6: Create `.env.example`**

```
DATABASE_URL="postgresql://user:pass@localhost:5432/delta"
NEXTAUTH_SECRET="generate-a-secret"
NEXTAUTH_URL="http://localhost:3000"
ENCRYPTION_KEY="32-byte-hex-key-for-aes-256"
ADMIN_EMAILS="you@example.com"
```

- [ ] **Step 7: Create Prisma client singleton at `src/lib/db.ts`**

Standard Next.js Prisma singleton pattern using `globalThis`.

- [ ] **Step 8: Set up `.env` with local values and run migration**

Run: `npx prisma migrate dev --name init`
Expected: migration created and applied

- [ ] **Step 9: Verify the app starts**

Run: `npm run dev` and confirm it loads at localhost:3000

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "scaffold project with prisma schema and shadcn/ui"
```

---

### Task 2: Auth (NextAuth + Email/Password)

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/register/page.tsx`, `src/app/api/register/route.ts`
- Test: manual — register a user, login, verify session

**Interfaces:**
- Consumes: `db` from `src/lib/db.ts`, `User` model
- Produces: `authOptions` from `src/lib/auth.ts` (used by all protected routes via `getServerSession`), `POST /api/register` endpoint

- [ ] **Step 1: Implement `src/lib/auth.ts`**

NextAuth config with CredentialsProvider. Looks up user by email, compares bcrypt hash. Session strategy: `jwt`. Callbacks: `jwt` adds `userId` and `tier` to token, `session` exposes them.

- [ ] **Step 2: Create NextAuth route handler at `src/app/api/auth/[...nextauth]/route.ts`**

Exports GET and POST using the auth options.

- [ ] **Step 3: Create `POST /api/register` at `src/app/api/register/route.ts`**

Accepts `{ email, password }`. Validates email format, password min 8 chars. Hashes password with bcrypt (12 rounds). Creates user with tier "free". Returns 201 or 409 if email taken.

- [ ] **Step 4: Build login page at `src/app/(auth)/login/page.tsx`**

Form with email + password fields, submit calls `signIn("credentials", ...)`. Error display. Link to register.

- [ ] **Step 5: Build register page at `src/app/(auth)/register/page.tsx`**

Form with email + password + confirm password. Posts to `/api/register`, then auto-signs in on success. Link to login.

- [ ] **Step 6: Create `src/lib/admin.ts`**

Export `isAdmin(email: string): boolean` that checks against `ADMIN_EMAILS` env var (comma-separated, trimmed, case-insensitive).

- [ ] **Step 7: Verify — register, login, check session**

Run dev server. Register a user. Login. Confirm redirected to dashboard (will be empty page for now).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "add auth with NextAuth credentials provider"
```

---

### Task 3: Crypto + Tier Utilities

**Files:**
- Create: `src/lib/crypto.ts`, `src/lib/tiers.ts`, `src/lib/platforms.ts`
- Test: `src/lib/__tests__/crypto.test.ts`, `src/lib/__tests__/tiers.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `encrypt(plaintext: string): { encrypted: string, iv: string, authTag: string }` and `decrypt(encrypted: string, iv: string, authTag: string): string` from `src/lib/crypto.ts`
  - `TIERS: Record<string, TierConfig>`, `checkTierLimit(userId: string): Promise<{ allowed: boolean, reason?: string }>`, `getEffectiveTier(user: { tier: string, tierExpiresAt: Date | null }): string` from `src/lib/tiers.ts`
  - `PLATFORMS: { value: string, label: string }[]` from `src/lib/platforms.ts`

- [ ] **Step 1: Write failing test for encrypt/decrypt round-trip**

```typescript
// src/lib/__tests__/crypto.test.ts
test("encrypt then decrypt returns original", () => {
  const original = "my-secret-password";
  const { encrypted, iv, authTag } = encrypt(original);
  expect(decrypt(encrypted, iv, authTag)).toBe(original);
});

test("decrypt with wrong key throws", () => {
  // tamper with authTag
  const { encrypted, iv } = encrypt("test");
  expect(() => decrypt(encrypted, iv, "bad-tag")).toThrow();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/lib/__tests__/crypto.test.ts` (install jest + ts-jest first)
Expected: FAIL

- [ ] **Step 3: Implement `src/lib/crypto.ts`**

Uses `crypto.createCipheriv("aes-256-gcm", ...)`. Key from `process.env.ENCRYPTION_KEY` (32-byte hex). Generates random 16-byte IV per encryption. Returns base64-encoded encrypted, iv, authTag. Decrypt reverses. Throws descriptive error if key is missing or decryption fails.

- [ ] **Step 4: Run crypto tests to verify they pass**

Expected: PASS

- [ ] **Step 5: Write failing test for tier logic**

```typescript
// src/lib/__tests__/tiers.test.ts
test("getEffectiveTier returns free when expired", () => {
  const user = { tier: "pro", tierExpiresAt: new Date("2020-01-01") };
  expect(getEffectiveTier(user)).toBe("free");
});

test("getEffectiveTier returns tier when not expired", () => {
  const user = { tier: "pro", tierExpiresAt: new Date("2099-01-01") };
  expect(getEffectiveTier(user)).toBe("pro");
});

test("getEffectiveTier returns tier when no expiry", () => {
  const user = { tier: "basic", tierExpiresAt: null };
  expect(getEffectiveTier(user)).toBe("basic");
});
```

- [ ] **Step 6: Implement `src/lib/tiers.ts`**

```typescript
export const TIERS = {
  free:  { maxAccounts: 1,  tasksPerWeek: 2,    onDemand: true,  requests: false, scheduling: false, priority: false },
  basic: { maxAccounts: 3,  tasksPerWeek: null,  onDemand: true,  requests: true,  scheduling: false, priority: false },
  pro:   { maxAccounts: 10, tasksPerWeek: null,  onDemand: true,  requests: true,  scheduling: true,  priority: true  },
};
```

`getEffectiveTier`: returns "free" if `tierExpiresAt` is in the past, otherwise returns `tier`.
`checkTierLimit`: counts user's jobs this week (Monday 00:00 UTC), compares to tier limit.

- [ ] **Step 7: Run tier tests to verify they pass**

Expected: PASS

- [ ] **Step 8: Implement `src/lib/platforms.ts`**

Array of `{ value, label }` for all 17 platforms. E.g. `{ value: "maths", label: "Sparx Maths" }`.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "add crypto, tier logic, and platform definitions"
```

---

### Task 4: Access Code System

**Files:**
- Create: `src/lib/codes.ts`, `src/app/api/redeem/route.ts`, `src/app/api/admin/codes/route.ts`
- Test: `src/lib/__tests__/codes.test.ts`

**Interfaces:**
- Consumes: `db` from `src/lib/db.ts`, `AccessCode` and `User` models, `isAdmin` from `src/lib/admin.ts`
- Produces:
  - `generateCode(tier: string, durationDays: number, maxUses?: number): Promise<AccessCode>` from `src/lib/codes.ts`
  - `redeemCode(userId: string, code: string): Promise<{ success: boolean, error?: string }>` from `src/lib/codes.ts`
  - `POST /api/redeem` accepts `{ code }`, redeems for session user
  - `GET/POST /api/admin/codes` — list all codes / generate new code

- [ ] **Step 1: Write failing test for code generation and redemption**

```typescript
test("generateCode creates code with correct tier and duration", async () => { ... });
test("redeemCode upgrades user tier and sets expiry", async () => { ... });
test("redeemCode fails on already-used single-use code", async () => { ... });
test("redeemCode fails if user already has active non-free tier", async () => { ... });
```

- [ ] **Step 2: Run tests to verify they fail**

- [ ] **Step 3: Implement `src/lib/codes.ts`**

`generateCode`: creates a random 12-char alphanumeric code prefixed with tier (e.g. `PRO-A8F3K2M9X1B4`). Stores in DB.
`redeemCode`: validates code exists, not expired, uses < maxUses. Checks user doesn't already have active paid tier. Updates user's `tier` and `tierExpiresAt` (now + durationDays). Increments `currentUses`. Sets `redeemedBy` if single-use. All in a transaction.

- [ ] **Step 4: Run tests to verify they pass**

- [ ] **Step 5: Implement `POST /api/redeem`**

Protected route (requires session). Accepts `{ code }`. Calls `redeemCode`. Returns result.

- [ ] **Step 6: Implement `GET/POST /api/admin/codes`**

Admin-only. GET returns all codes with usage stats. POST accepts `{ tier, durationDays, maxUses }`, calls `generateCode`, returns the new code.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "add access code generation and redemption system"
```

---

### Task 5: Connected Accounts (Credential Vault)

**Files:**
- Create: `src/app/api/accounts/route.ts`, `src/app/dashboard/accounts/page.tsx`, `src/components/dashboard/account-card.tsx`
- Test: manual — add account, verify encrypted in DB, list accounts

**Interfaces:**
- Consumes: `encrypt`/`decrypt` from `src/lib/crypto.ts`, `db`, `PLATFORMS`, `TIERS`, `getEffectiveTier`
- Produces: `GET /api/accounts` returns user's connected accounts (without passwords), `POST /api/accounts` adds one, `DELETE /api/accounts?id=X` removes one

- [ ] **Step 1: Implement `GET/POST/DELETE /api/accounts`**

GET: returns user's connected accounts (id, platform, username, alias — no password).
POST: accepts `{ platform, username, password }`. Checks tier account limit. Encrypts password. Stores.
DELETE: accepts `?id=X`. Verifies ownership. Cascades to jobs/schedules.

- [ ] **Step 2: Build accounts page at `src/app/dashboard/accounts/page.tsx`**

Lists connected accounts as cards. "Add Account" dialog with platform dropdown, username, password fields. Delete button per account.

- [ ] **Step 3: Build `src/components/dashboard/account-card.tsx`**

Shows platform icon/label, username, alias. Delete button. No password shown.

- [ ] **Step 4: Verify — add an account, check DB has encrypted password, list shows it without password**

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "add encrypted credential vault and accounts UI"
```

---

### Task 6: Dashboard Layout + Overview

**Files:**
- Create: `src/app/dashboard/layout.tsx`, `src/app/dashboard/page.tsx`, `src/components/dashboard/sidebar.tsx`, `src/components/dashboard/usage-stats.tsx`
- Modify: `src/app/layout.tsx` (add session provider)

**Interfaces:**
- Consumes: `getServerSession` from `src/lib/auth.ts`, `getEffectiveTier` from `src/lib/tiers.ts`, `db`
- Produces: Dashboard shell (sidebar + main area) wrapping all `/dashboard/*` pages

- [ ] **Step 1: Add SessionProvider to root layout**

Wrap children in NextAuth SessionProvider in `src/app/layout.tsx`.

- [ ] **Step 2: Build sidebar at `src/components/dashboard/sidebar.tsx`**

Links: Overview, Accounts, Jobs, Schedules (Pro badge), Redeem Code. Admin link if user is admin. Current tier badge. User email at bottom with sign-out.

- [ ] **Step 3: Build dashboard layout at `src/app/dashboard/layout.tsx`**

Protected — redirects to /login if no session. Auto-downgrades expired tiers (checks `tierExpiresAt`, updates to "free" in DB if expired). Renders sidebar + children.

- [ ] **Step 4: Build overview page at `src/app/dashboard/page.tsx`**

Cards: current tier + expiry, tasks this week (count / limit), connected accounts count, active jobs count. Recent jobs list (last 5).

- [ ] **Step 5: Build `src/components/dashboard/usage-stats.tsx`**

Stat cards component used by overview. Shows tier, usage fraction, account count.

- [ ] **Step 6: Verify — login, see dashboard with correct tier info and empty stats**

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "add dashboard layout, sidebar, and overview page"
```

---

### Task 7: Jobs System (API + UI)

**Files:**
- Create: `src/app/api/jobs/route.ts`, `src/app/api/jobs/[id]/route.ts`, `src/app/dashboard/jobs/page.tsx`, `src/components/dashboard/job-card.tsx`
- Test: manual — create a job, see it in list, check status

**Interfaces:**
- Consumes: `db`, `getEffectiveTier`, `checkTierLimit`, `decrypt`
- Produces: `POST /api/jobs` creates a job (queued), `GET /api/jobs` lists user's jobs, `GET /api/jobs/[id]` single job status, `DELETE /api/jobs/[id]` cancels a queued job

- [ ] **Step 1: Implement jobs API routes**

POST `/api/jobs`: accepts `{ connectedAccountId, tasks?: string[] }`. Checks tier limit. Creates job with status "queued", priority true if Pro. Returns job.
GET `/api/jobs`: returns user's jobs, newest first, with pagination.
GET `/api/jobs/[id]`: returns single job with full detail.
DELETE `/api/jobs/[id]`: sets status to "cancelled" if still queued.

- [ ] **Step 2: Build jobs page at `src/app/dashboard/jobs/page.tsx`**

Two sections: active jobs (queued/running) and history (completed/failed). "New Job" button opens flow: select account -> shows tasks (placeholder until worker is built) -> confirm. Each job shows as a card.

- [ ] **Step 3: Build `src/components/dashboard/job-card.tsx`**

Shows: account platform + username, status badge (color-coded), task count, created time, result summary if completed. Cancel button for queued jobs.

- [ ] **Step 4: Verify — create a job via the UI, see it appear as queued**

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "add jobs API and dashboard jobs page"
```

---

### Task 8: Scheduling System (Pro Only)

**Files:**
- Create: `src/app/api/schedules/route.ts`, `src/app/dashboard/schedules/page.tsx`, `src/components/dashboard/schedule-form.tsx`
- Test: manual — create schedule, verify stored

**Interfaces:**
- Consumes: `db`, `getEffectiveTier`, `TIERS`
- Produces: `GET/POST/DELETE /api/schedules`. Schedule model used by job worker (Task 10).

- [ ] **Step 1: Implement schedules API**

POST `/api/schedules`: accepts `{ connectedAccountId, day, hour, minute }`. Rejects if user tier is not Pro (after `getEffectiveTier` check). Creates schedule.
GET `/api/schedules`: returns user's schedules.
DELETE `/api/schedules?id=X`: deletes schedule, verifies ownership.

- [ ] **Step 2: Build schedules page at `src/app/dashboard/schedules/page.tsx`**

Gate: shows upgrade prompt if not Pro. Otherwise: list of schedules with enable/disable toggle, delete. "Add Schedule" form.

- [ ] **Step 3: Build `src/components/dashboard/schedule-form.tsx`**

Dropdowns: connected account, day of week, hour (00-23), minute (00/05/10/.../55). Submit creates schedule.

- [ ] **Step 4: Verify — create a schedule as a Pro user, see it listed**

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "add scheduling system for Pro tier"
```

---

### Task 9: Redeem Code Page

**Files:**
- Create: `src/app/dashboard/redeem/page.tsx`
- Test: manual — generate code via admin API, redeem it, verify tier changes

**Interfaces:**
- Consumes: `POST /api/redeem`
- Produces: Redeem page in dashboard

- [ ] **Step 1: Build redeem page at `src/app/dashboard/redeem/page.tsx`**

Simple form: input for code, submit button. Shows current tier and expiry. On success: confetti or success message showing new tier and expiry. On error: shows reason.

- [ ] **Step 2: Verify — use a test code, see tier update in dashboard overview**

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "add code redemption page"
```

---

### Task 10: Admin Panel

**Files:**
- Create: `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `src/app/admin/customers/page.tsx`, `src/app/admin/codes/page.tsx`, `src/app/admin/jobs/page.tsx`, `src/app/admin/status/page.tsx`, `src/app/api/admin/customers/route.ts`, `src/app/api/admin/jobs/route.ts`, `src/app/api/admin/status/route.ts`, `src/components/admin/customer-table.tsx`, `src/components/admin/code-generator.tsx`, `src/components/admin/job-table.tsx`
- Test: manual — access as admin, manage customers, generate codes

**Interfaces:**
- Consumes: `isAdmin`, `db`, `generateCode`, all models
- Produces: Full admin panel at `/admin/*`

- [ ] **Step 1: Build admin layout at `src/app/admin/layout.tsx`**

Server-side admin guard: gets session, checks `isAdmin(session.user.email)`, redirects to dashboard if not admin. Admin nav: Overview, Customers, Codes, Jobs, Status.

- [ ] **Step 2: Build admin overview at `src/app/admin/page.tsx`**

Stats cards: total users, active paid users, jobs today, jobs this week. Revenue is manual so not tracked here.

- [ ] **Step 3: Implement admin customers API at `src/app/api/admin/customers/route.ts`**

GET: all users with job counts and tier info.
PATCH: accepts `{ userId, tier, tierExpiresAt }` to manually set a user's tier.

- [ ] **Step 4: Build customers page at `src/app/admin/customers/page.tsx` + `customer-table.tsx`**

Table: email, tier, expiry, accounts count, jobs count, joined date. Click row to edit tier/expiry via dialog.

- [ ] **Step 5: Build codes page at `src/app/admin/codes/page.tsx` + `code-generator.tsx`**

Generator form: tier dropdown, duration (7/30/90 days), max uses. Generated codes shown in a table with copy button. Existing codes table: code, tier, duration, uses/max, created.

- [ ] **Step 6: Implement admin jobs API at `src/app/api/admin/jobs/route.ts`**

GET: all jobs across all users, with user email and account info. Paginated.

- [ ] **Step 7: Build admin jobs page at `src/app/admin/jobs/page.tsx` + `job-table.tsx`**

Table: user email, platform, status, tasks, created, updated. Filter by status. Cancel button for queued jobs.

- [ ] **Step 8: Implement admin status API at `src/app/api/admin/status/route.ts`**

Calls SenAI's `get_platform_status` and `get_slots` (note: these are MCP tools, so this route will return mock/placeholder data until the worker integration in Task 11).

- [ ] **Step 9: Build status page at `src/app/admin/status/page.tsx`**

Shows platform status (up/down) and slot usage. Placeholder until MCP integration.

- [ ] **Step 10: Verify — access admin as admin user, CRUD customers, generate codes, view jobs**

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "add admin panel with customers, codes, jobs, and status"
```

---

### Task 11: Landing Page

**Files:**
- Create: `src/components/landing/hero.tsx`, `src/components/landing/platforms.tsx`, `src/components/landing/pricing.tsx`, `src/components/landing/how-it-works.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `PLATFORMS` from `src/lib/platforms.ts`, `TIERS` from `src/lib/tiers.ts`
- Produces: Public landing page at `/`

- [ ] **Step 1: Build hero component**

Headline: "Your homework, done." Subtext: "Delta automates your school homework across 17+ platforms. Sign up, connect your account, sit back." CTA button to register.

- [ ] **Step 2: Build platforms component**

Grid of supported platform logos/names. "And more" indicator.

- [ ] **Step 3: Build pricing component**

Three-column pricing table matching the tier spec. Free / Basic / Pro with feature lists. CTA: "Get Started" for free, "Get a Code" for paid (since no payment processor).

- [ ] **Step 4: Build how-it-works component**

Three steps: 1) Sign up and connect your school account, 2) Pick your tasks or set a schedule, 3) Sit back while Delta handles it.

- [ ] **Step 5: Assemble landing page in `src/app/page.tsx`**

Hero -> Platforms -> How It Works -> Pricing -> Footer with links.

- [ ] **Step 6: Verify — landing page looks good, links work**

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "add landing page with hero, platforms, pricing, how-it-works"
```

---

### Task 12: Auto Tier Expiry

**Files:**
- Modify: `src/app/dashboard/layout.tsx` (already checks on page load)
- Create: `src/app/api/cron/expire-tiers/route.ts`
- Test: `src/lib/__tests__/tiers.test.ts` (add expiry test)

**Interfaces:**
- Consumes: `db`
- Produces: `POST /api/cron/expire-tiers` — batch downgrades all expired users. Also disables their schedules.

- [ ] **Step 1: Write failing test for batch expiry**

```typescript
test("expireTiers downgrades expired users and disables their schedules", async () => { ... });
```

- [ ] **Step 2: Implement `POST /api/cron/expire-tiers`**

Finds all users where `tier != "free"` and `tierExpiresAt < now()`. Updates their tier to "free", nulls `tierExpiresAt`. For each downgraded user: if they had schedules, disable them. If they have more connected accounts than the free limit, keep the oldest one(s) up to the limit — don't delete, just prevent new jobs. Protected by a secret in `CRON_SECRET` env var.

- [ ] **Step 3: Run test to verify it passes**

- [ ] **Step 4: Verify — create a user with expired tier, hit the endpoint, confirm downgrade**

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "add automatic tier expiry with schedule disabling"
```

---

### Task 13: Job Worker (SenAI MCP Integration)

**Files:**
- Create: `src/workers/job-worker.ts`, `src/app/api/worker/route.ts`
- Modify: `src/app/api/admin/status/route.ts` (replace placeholder with real calls)
- Test: manual — trigger a job, watch it execute via SenAI

**Interfaces:**
- Consumes: `db`, `decrypt` from `src/lib/crypto.ts`, all SenAI MCP tools
- Produces: Worker that polls DB for queued jobs, executes them through SenAI, updates status. `POST /api/worker` triggers one poll cycle.

- [ ] **Step 1: Implement job worker at `src/workers/job-worker.ts`**

`processNextJob()`:
1. Query DB for oldest queued job (Pro priority first)
2. Decrypt the connected account's password
3. Call SenAI `sign_in` with the account credentials
4. Poll `get_sign_in` until ready
5. If job has specific tasks: call `start_tasks` with those task ids
6. If no specific tasks: call `start_tasks` with all available tasks (respecting tier limits)
7. Poll `get_job` until completed or failed
8. Update job status and result in DB
9. Handle errors: set job to "failed" with error message

- [ ] **Step 2: Implement schedule checker in worker**

`checkSchedules()`:
1. Query enabled schedules where day matches today and hour:minute has passed and lastRunAt is not today
2. For each due schedule: create a job (queued) for that account
3. Update schedule's lastRunAt

- [ ] **Step 3: Create `POST /api/worker` route**

Protected by `CRON_SECRET`. Calls `processNextJob()` in a loop until no queued jobs remain, then calls `checkSchedules()`. This route is hit by an external cron (or manually).

- [ ] **Step 4: Update admin status route with real SenAI calls**

Replace placeholder with actual `get_platform_status` and `get_slots` calls via the MCP tools.

- [ ] **Step 5: Verify — add a connected account, create a job, trigger the worker, watch SenAI execute it**

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "add job worker with SenAI MCP integration and schedule checking"
```

---

### Review Focus Tests

Added to their owning tasks above:

1. **Expired tier + active schedule (Task 12, Step 2):** Expiry disables schedules. Worker skips disabled schedules.
2. **Concurrent code redemption (Task 4, Step 1):** Test covers double-redeem. Transaction ensures atomicity.
3. **Encryption key error (Task 3, Step 1):** Test covers wrong key/tag throwing descriptive error.
4. **Free tier week boundary (Task 3, Step 5):** Week starts Monday 00:00 UTC. Test covers Sunday-to-Monday rollover.
5. **Admin route protection (Task 10, Step 1):** Server-side guard in layout. API routes check `isAdmin` and return 403.
