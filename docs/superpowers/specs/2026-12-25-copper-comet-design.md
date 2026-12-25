# Delta — Design Spec v2

## What It Is

A SaaS platform with two engines:

1. **Platform Engine** — Automates homework on 17 UK school platforms via SenAI MCP, with full feature parity (all settings, groups, schedules, independent learning, job controls).
2. **Classroom Engine** — Connects to Google Classroom, scans assignments, learns the student's writing style from past submissions and pasted examples, generates AI-completed drafts, and notifies them to review and submit.

Together they cover everything a student gets assigned: automated platform tasks (Sparx, MathsWatch, etc.) and written homework (essays, worksheets, documents).

## Target Audience

UK students using school learning platforms and Google Classroom.

## Stack

- Next.js 14 (App Router), TypeScript
- PostgreSQL + Prisma ORM
- Tailwind CSS + shadcn/ui
- NextAuth (email/password + Google OAuth)
- AES-256-GCM encryption for credential vault
- Claude API (or similar) for Classroom Engine text generation
- Google Classroom API + Google Drive API (OAuth2)
- Residential proxies (available if needed for scraping/API)

## Architecture

Monolith. One Next.js app handles frontend, API routes, auth, and both engines. Job processing is database-backed queue with polling workers — one for SenAI platform jobs, one for Classroom agent jobs.

---

## Engine 1: Platform Engine (SenAI)

Full feature parity with SenAI's MCP interface.

### Supported Platforms (17)

| Key | Display Name |
|-----|-------------|
| maths | Sparx Maths |
| reader | Sparx Reader |
| science | Sparx Science |
| learning | Sparx Learning |
| bedrock | Bedrock |
| mathswatch | MathsWatch |
| tassomai | Tassomai |
| century | Century |
| educake | Educake |
| carousel | Carousel |
| languagenut | LanguageNut |
| drfrost | Dr Frost |
| sentencebuilders | SentenceBuilders |
| activehub | ActiveHub |
| kayscience | Kay Science |
| uplearn | UpLearn |
| smartrevise | SmartRevise |

### Per-Platform Settings

Each platform has tunables that customers can configure. Settings cascade: global defaults → platform defaults → per-account overrides → per-schedule overrides.

**Common settings (most platforms):**
- `min` / `max` — seconds per question (range)
- `time_mode` — "fixed" or "smart"
- `total_time` / `total_time_max` — total time cap in seconds
- `percentage` / `percentage_max` or `accuracy` / `accuracy_max` — target score

**Maths-specific:**
- `bookwork_accuracy` — "low", "medium", "high"
- `working_out` — boolean
- `flashcard_min` / `flashcard_max` — flashcard timing

**Reader-specific:**
- `wpm_enabled` — boolean
- `wpm` — words per minute
- `question_min` / `question_max` — question timing
- `srp_target` — SRP target score

### General Settings

- `username_on_embed` — show username on embed
- `task_start` — "review" or other modes
- `theme` — UI theme preference
- `sort` — account sort order ("most_used", etc.)
- `creator_mode` — boolean
- `completion_ping` — notify on completion

### Connected Accounts

- **One account per platform per customer** — prevents reselling
- Store platform credentials (encrypted AES-256-GCM)
- Alias and favourite support
- Bookmarklet sign-in option (no stored credentials)
- Per-account setting overrides

### Groups

- No customer-facing groups — not needed with one account per platform
- Groups are admin-only (for batch operations across multiple customers)

### Schedules

- **One schedule per platform per customer** — prevents reselling
- Weekly recurring, tied to that platform's connected account
- Day of week + hour + minute (or random time)
- Optional task filter (match by name)
- Optional independent learning instead of tasks
- Runs limit (N weeks, or indefinite)
- Per-schedule setting overrides
- Enable/disable individual or all schedules

### Independent Learning

- Sparx Maths and Science only
- Custom question sets: curriculum name, level (1-5), amount
- Can be used in schedules or on-demand

### Job Controls

- Start tasks (up to 5 at a time per sign-in)
- Pause (up to 10 minutes)
- Resume
- Cancel
- Retry (within 24 hours)
- Live progress tracking
- Discord DM notifications (optional per job)

### Slots & Capacity

- 23 slots per platform, 73 total
- Dashboard shows current slot usage and when slots free up

### History

- Past jobs with results
- Hours saved tracking (weekly)

---

## Engine 2: Classroom Engine (Google Classroom Agent)

### Google OAuth Connection

- Customer connects their Google account via OAuth2
- Scopes: Google Classroom (read courses, assignments, submissions), Google Drive (read past docs), Google Docs (create/edit documents)
- Tokens stored encrypted in DB

### Assignment Scanning

- List all courses the student is enrolled in
- Scan for upcoming/overdue assignments
- Extract: title, instructions, due date, rubric (if any), attached resources
- Show assignments in dashboard sorted by due date

### Writing Style Learning

Two sources:
1. **Past submissions** — Analyze previous Google Docs submissions from Classroom to learn vocabulary, sentence structure, formatting, length, tone
2. **Pasted examples** — Customer pastes in example work, stored as style reference

Style profile per student:
- Vocabulary level and patterns
- Sentence length/complexity
- Formatting preferences (headings, bullet points, paragraph structure)
- Tone (formal/casual)
- Common phrases and transitions
- Subject-specific tendencies

### AI Draft Generation

- Takes assignment instructions + rubric + style profile
- Generates a completed draft matching the student's style
- Outputs as a Google Doc (or plain text in dashboard)
- Supports regeneration with adjustments

### Review Workflow

1. Agent scans Classroom → finds new assignment
2. Generates draft → saves to dashboard
3. Notifies customer (dashboard notification, email if configured later)
4. Customer reviews: approve, edit, regenerate, or dismiss
5. Approved draft → customer submits manually (or auto-submit if enabled later)

---

## Tiers

**Anti-reselling rule:** Every customer gets at most 1 account per platform and 1 schedule per platform. No exceptions across any tier.

| | Free | Basic (~£5/mo) | Pro (~£10/mo) |
|---|---|---|---|
| Platform accounts | 1 per platform (up to 3 platforms) | 1 per platform (up to 8 platforms) | 1 per platform (all 17) |
| Platform tasks/week | 2 total | Unlimited | Unlimited |
| Platform scheduling | No | No | 1 per platform |
| Platform priority queue | No | No | Yes |
| Classroom connection | No | 1 Google account | 1 Google account |
| Classroom drafts/week | 0 | 5 | Unlimited |
| Style learning | No | Pasted only | Pasted + past submissions |
| Settings customization | Defaults only | Per-platform | Full (per-account, per-schedule) |

## Payment Model

No payment processor. Tiers managed via:
- **Manual activation**: Admin sets customer tier + expiry after receiving payment outside the app
- **Access codes**: Admin generates redeemable codes (tier + duration). Customers redeem in dashboard.
- **Auto-expiry**: Expired tiers automatically downgrade to Free. Schedules disabled. Groups preserved but non-functional.

## Auth

- Email/password registration + login (NextAuth)
- Google OAuth (required for Classroom Engine — connects Google account for Classroom API access)
- Both can coexist: sign up with email, link Google account later

## Dashboard Features

### Customer Dashboard
- **Overview**: tier, expiry, usage stats, recent activity
- **Platform Accounts**: add/remove (1 per platform), alias, favourite, per-account settings
- **Jobs**: active jobs with live status, history with results, hours saved
- **On-Demand**: sign in → see tasks → pick and run
- **Schedules**: create/manage weekly schedules (Pro), per-schedule settings
- **Independent Learning**: configure and run (Sparx Maths/Science)
- **Settings**: general settings, per-platform defaults
- **Classroom**: connected Google accounts, assignments, drafts, style profile
- **Redeem Code**: enter access code to upgrade tier

### Admin Panel
- **Overview**: total users, active paid users, jobs today/week, revenue tracking
- **Customers**: list all, set tiers, set expiry, view usage, impersonate
- **Codes**: generate access codes, view usage stats
- **Jobs**: all jobs across customers, cancel/retry
- **Platform Status**: live SenAI platform status (working/unstable/down)
- **Slots**: current SenAI slot utilization per platform
- **Classroom**: overview of Classroom engine usage

## Security

- All platform credentials encrypted AES-256-GCM, decrypted only at execution time
- Google OAuth tokens encrypted at rest
- Admin access via ADMIN_EMAILS env var
- All admin routes protected server-side (403, not redirect)
- Tier limits enforced server-side

## Non-Goals (v1)

- Mobile app
- Discord bot (SenAI handles its own Discord DMs)
- Real-time websockets (polling for v1)
- Referral system
- Auto-submit to Google Classroom (manual for v1)
- Email notifications (can add when email service details found)
