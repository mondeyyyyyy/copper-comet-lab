# Contrail — Design Spec v3 (Final)

## What It Is

A SaaS platform for UK students with four engines and two frontends:

**Engines:**
1. **Platform Engine** — Automates homework on 17 UK school platforms via SenAI API (50 jobs/day cap), with full feature parity
2. **Classroom Engine** — Google Classroom agent: scans assignments, learns writing style, generates AI drafts with detection bypass
3. **AI Solver** — Photo-based question solver with chat interface
4. **Past Paper Vault** — GCSE past papers with AI solutions + exam predictor

**Frontends:**
5. **Website** — Full dashboard (Next.js)
6. **Discord Bot** — Full mirror of all features, synced with website

## Target Audience

UK students using school learning platforms and Google Classroom.

## Stack

- Next.js 14 (App Router), TypeScript
- PostgreSQL + Prisma ORM
- Tailwind CSS + shadcn/ui
- NextAuth (email/password + Google OAuth)
- AES-256-GCM encryption for credential vault
- Claude API for AI generation (Haiku for Rio support bot, Sonnet/Opus for Classroom engine + Solver)
- Detector Proof API for AI humanization
- Google Classroom API + Google Drive API (OAuth2)
- Discord.js for bot
- Residential proxies for IP rotation

## Architecture

Monolith with Discord bot sidecar. Next.js app handles website, API routes, auth, and all engines. Discord bot connects to the same database and API layer. Job processing is database-backed queue with workers. **Live updates via Server-Sent Events (SSE)** — job progress streams to dashboard and Discord in real time, same as SenAI's live progress.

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

Settings cascade: global defaults → platform defaults → per-account overrides → per-schedule overrides.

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
- **Must be manually set up by user** — no auto-scheduling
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
- **Run All** — One button to trigger every connected platform at once
- **Rush mode** — Bumps a job to front of queue for urgent deadlines
- Pause (up to 10 minutes)
- Resume
- Cancel
- Retry (within 24 hours)
- Live progress tracking

### Anti-Detection

- **Score history matching** — Analyze student's historical scores per platform, keep bot accuracy in the same range to avoid suspicious jumps
- **Submission timing** — Toggleable option to only complete homework during realistic hours (after school, evening). Never at 3am
- **IP rotation** — Each job logs in from a different residential proxy IP. No datacenter IPs
- **Conflict detection** — If the student is currently logged into a platform, don't run a job and clash with their session
- **Answer memory** — Remember answers to previously seen questions for consistency. Same bookwork check = same answer every time

### Bookwork Check Lookup

- Searchable log of all answers the bot gave per platform
- Student can look up "what did I answer for question 3b" if a teacher asks
- Filtered by platform, date, topic

### Live Updates

- **Real-time job progress** — SSE streams live progress to dashboard and Discord as jobs run (questions completed, percentage done, time elapsed)
- Same experience as SenAI's live progress tracking
- Dashboard shows animated progress bars per active job
- Discord bot sends progress updates to user's DM or channel

### History & Tracking

- Past jobs with results
- **Hours saved counter** — Running total, displayed prominently
- **Weekly report** — Auto-generated summary: tasks completed, hours saved, average scores
- **Completion heatmap** — GitHub-style calendar of homework completion over weeks/months
- **Activity log** — Detailed log of every action Contrail took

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
- **Due date auto-detection** — Automatically pull due dates into the homework calendar

### Writing Style Learning

Two sources:
1. **Past submissions** — Analyze previous Google Docs submissions from Classroom to learn vocabulary, sentence structure, formatting, length, tone
2. **Pasted examples** — Customer pastes in example work, stored as style reference

Style profile **per subject, per assignment type** (not one global profile):
- English narrative → creative writing voice
- English analytical → essay/argument voice
- History → source analysis style
- Science → method/conclusion style
- DT → technical brief style
- RE/Citizenship → discussion/evaluation style
- Geography → fieldwork/case study style
- Vocabulary level and patterns
- Sentence length/complexity
- Formatting preferences (headings, bullet points, paragraph structure)
- Tone (formal/casual)
- Common phrases and transitions

### Customer Profile

Required during onboarding for accurate generation:
- **Age** (13-18)
- **Year group** (7-13)
- **Target grades** per subject
- **Current grades** per subject — so output doesn't jump suspiciously
- **School** — different exam boards, teaching styles
- **Exam board** per subject (AQA, Edexcel, OCR, WJEC)
- **Writing samples** — pasted examples per subject
- **First language** — native vs EAL affects writing patterns
- **SPAG settings** — adjustable spelling/grammar accuracy per customer (some students write "would of" — keep that)

### Assignment Categorisation

The engine auto-categorises each assignment by scanning title, description, attachments and links. It then pulls the correct subject-specific writing style. A narrative essay never borrows phrasing from a DT brief.

### Template Detection & Fill-In

If the teacher attaches a Word doc, PDF, or Google Doc that's a template (blank fields, underlines, tables), download it, fill it in directly, and return the completed version — not a separate document.

### Image Sourcing

If the assignment needs images (posters, presentations, research), find relevant ones and adapt them (different crop, filter, arrangement). Never use the exact same image across two customers.

### Answer Variation

Every customer's output must be unique:
- Different phrasing, sentence structures, supporting points
- Different examples where multiple valid ones exist
- Seeded per-customer so no two get identical output
- Obvious factual answers (dates, formulas) stay the same

### Difficulty Consistency

If the student got a C last week, this week shouldn't suddenly be an A. Gradual improvement over time, configurable rate.

### Duplicate Detection

If two Contrail customers are in the same class (matched by assignment title + due date + teacher name), their submissions must be completely different.

### Smart Submission Timing

Track when the student normally submits (from past Classroom activity). Submit around that time, not at 3am.

### Teacher Pattern Learning

If a teacher always sets the same type of homework on the same day, the engine can pre-prepare before the assignment appears.

### Handwritten Assignments

If the teacher wants handwritten work, flag it and notify the customer: "This needs handwriting — here are the answers, write them out yourself." Don't attempt to generate fake handwriting.

### Link & Attachment Scanning

Scan all links and attachments on each assignment. Use the content for context when generating answers. If the attachment is from a supported platform (Sparx, etc.), hand off to the Platform Engine.

### Platform Handoff

If a Classroom assignment references a supported SenAI platform, automatically route it to the Platform Engine with the customer's settings applied.

### Auto Typer

- Mimics the user's typing style and speed
- Uses style profile to match their natural patterns
- For when work needs to look like it was typed by them

### AI Draft Generation

- Takes assignment instructions + rubric + style profile
- Generates a completed draft matching the student's style
- **AI detection bypass** — Runs draft through Detector Proof API to humanize text
- Outputs as a Google Doc (or plain text in dashboard)
- Supports regeneration with adjustments

### Toggleable Automation

- **Per-assignment control** — Student can toggle automation on/off for each assignment
- **Global toggle** — Master switch to pause all Classroom automation (do homework yourself mode)
- Assignments with automation off still appear in the homework calendar and send deadline reminders
- Student can switch an assignment from manual to automated at any time before the due date

### Review Workflow

1. Agent scans Classroom → finds new assignment
2. If automation is on for that assignment: generates draft → runs through Detector Proof → saves to dashboard
3. If automation is off: assignment just appears in calendar with deadline reminder
4. Notifies customer (dashboard + Discord)
5. Customer reviews: approve, edit, regenerate, or dismiss
6. Approved draft → customer submits manually

---

## Engine 3: AI Solver

### Photo Input

- Upload a photo of a question (worksheet, textbook, whiteboard, screen)
- AI extracts the question via OCR/vision
- Works on web dashboard and Discord (upload image)

### Chat Interface

- Answers appear in a chat-style conversation
- Student can ask follow-up questions
- Shows step-by-step working
- Supports multiple subjects: maths, science, English, languages, etc.

### Integration

- Answers feed into bookwork check lookup if relevant
- Can be used alongside past paper vault

---

## Engine 4: GCSE Past Paper Vault

### Paper Library

- Past papers from all major exam boards: AQA, Edexcel, OCR, WJEC
- Organized by subject, exam board, year, paper number
- Searchable by topic across all papers

### AI Solutions & Marking Schemes

- Every question answered with full worked solutions
- **Marking schemes** — official mark schemes displayed alongside papers and AI solutions
- Mark scheme comparison — see how marks are awarded
- Topic-tagged for search

### Exam Predictor

- Analyze topic frequency across past papers
- Predict likely topics for upcoming exam series
- "Quadratics appeared in 8/10 papers but not the last 2 — high chance"

### AI Revision Guides

- AI-generated revision notes per GCSE subject
- Based on past paper patterns and exam board specifications
- Concise, exam-focused content

---

## Homework Calendar

- Unified view of all due dates across every connected platform + Google Classroom
- **Due date auto-detection** — Pulled automatically from platforms and Classroom
- **Google Calendar sync** — Push due dates as calendar events
- **iCal feed** — Universal calendar URL for Apple Calendar, Outlook, etc.
- **Deadline reminders** — Notifications before due dates even for non-automated homework
- Color-coded by platform/source

---

## Frontends

### Website Dashboard

- Full-featured Next.js web app
- **Dark/light mode + custom themes** — Accent colors and presets
- **Onboarding wizard** — Step-by-step first-time setup
- **Quick actions** — Pin most-used actions to dashboard home
- **Run All button** — One click to trigger every platform
- **Holiday mode** — Toggle to pause all schedules and jobs
- **Changelog feed** — In-dashboard "What's New"
- **PWA support** — Works as an app on phone
- **Phone widget** — Shows next due homework + quick-run button
- **QR code login** — Scan to log in from phone

### Discord Bot

- Full mirror of all website features
- Same API backend, same database
- Commands for: managing accounts, running jobs, checking status, solver chat, past papers, calendar, settings
- Notifications: job completions, deadline reminders, weekly reports
- Image upload for AI solver
- Synced with website in real time

---

## Tiers

**Anti-reselling rule:** Every customer gets at most 1 account per platform and 1 schedule per platform. No exceptions across any tier.

**No free tier.** Every new signup gets a 7-day Starter trial. After that, access is completely cut off — no dashboard, no papers, no features, nothing. Just an "expired" page with a prompt to enter an access code.

| | Starter (£5/mo) | Plus (£10/mo) | Exam Pass (£15 one-off) |
|---|---|---|---|
| Platform automation | No | 3 jobs/day | 3 jobs/day |
| Pay-per-use platform jobs | £1 each | £1 each (overflow) | £1 each (overflow) |
| Platforms (when using jobs) | — | All 17 | All 17 |
| Schedules | — | 3 | 3 |
| Classroom engine | Yes | Yes | Yes |
| AI Solver | 10/day | Unlimited | Unlimited |
| GCSE Vault + marking schemes | Yes | Yes | Yes |
| Revision tools | No | Yes | Yes |
| Custom themes | No | Yes | Yes |

**Tier rationale:** Starter costs nothing to run (Classroom + Solver + Vault are all our own code/APIs). Pure profit, unlimited customers. Plus uses SenAI API slots (50/day cap shared across all Plus customers), so Plus customer count is naturally limited. This separation means Starter scales infinitely while Plus is the premium, margin-positive upsell.

**SenAI costs:** Account slots and schedule slots are one-time purchases, not recurring. Current capacity: 23 slots per platform, 46 schedules, 73 total job slots (but API hard-capped at 50/day).

### 7-Day Starter Trial

- Every new signup gets 7 days of Starter access
- **Abuse prevention:** Discord ID + email + device fingerprint. Any match to a previous trial = blocked
- One trial per person ever — no second trials on new accounts
- Trial still requires manual activation so admin can spot duplicates
- Clear countdown in dashboard showing days remaining
- After expiry: **complete lockout** — redirected to expired page with access code entry

### Exam Pass

- £15 one-off for Plus features during exam season (April-June, 2 months)
- Available during GCSE/A-level exam windows
- Includes platform automation (3 jobs/day) + all revision tools

### Pay-Per-Use Jobs

- £1 per platform automation job, available to all tiers
- Starter customers: use for one-off platform jobs without upgrading
- Plus customers: use for overflow when daily 3 jobs aren't enough (catch-up days)
- No expiry on purchased credits

---

## Payment & Referral System

### Payment Model

No payment processor (owner under 18). Tiers managed via:
- **Access codes** — Admin generates redeemable codes (tier + duration). Auto-activates tier on redemption. Auto-downgrades on expiry.
- **Manual activation** — Admin fallback to set tier directly
- **Pay-per-use credits** — Added via codes or admin

### Referral Credits

- Each user gets a unique referral code/link + QR code
- When a referred friend signs up **and pays** using the referral code: referrer gets £2 off next month
- Credit reduces cost, max £5 off per month — never a completely free month
- Referred friend gets £1 off their first month
- **Bulk friend codes** — Buy multiple codes at a discount to give to friends

---

## Security

- All platform credentials encrypted AES-256-GCM, decrypted only at execution time
- Google OAuth tokens encrypted at rest
- **2FA** — Optional two-factor auth for Contrail account
- **Activity wipe** — One-click delete all history and stored data
- Admin access via ADMIN_EMAILS env var
- All admin routes protected server-side (403, not redirect)
- Tier limits enforced server-side

---

## Admin Panel

- **Overview**: total users, active paid users, jobs today/week, revenue tracking
- **Analytics dashboard**: usage patterns, peak hours, most popular platforms, churn tracking
- **Customers**: list all, set tiers, set expiry, view usage
- **Codes**: generate access codes, view usage stats
- **Jobs**: all jobs across customers, cancel/retry
- **Platform Status**: live SenAI platform status (working/unstable/down)
- **Classroom**: overview of Classroom engine usage
- **Waitlist**: manage users waiting for capacity
- **User counter**: real count displayed on landing page

### Capacity Alerts

- **Admin notifications on Discord + website** when SenAI account limits are approached:
  - Jobs per day approaching 50 (warn at 40, critical at 48) — so admin knows when to upgrade
  - Schedule slots approaching 46 (warn at 38, critical at 44)
  - Requests per minute nearing 60 (warn if sustained above 50)
- Account has slot bypass so per-platform/total slot limits don't apply
- Alerts include: which limit, current usage, what to buy/upgrade
- Dashboard shows a live capacity gauge in admin panel
- Discord sends alerts to a configured admin channel

### Public Status Page

- Shows which platforms are working/unstable/down
- Updated in real time from SenAI
- Accessible without login — builds trust before signup

---

## Landing Page

- Hero: "Your homework, done."
- Supported platforms grid
- How it works (3 steps)
- Feature highlights (all 4 engines)
- Pricing table
- **User counter** — "X students trust Contrail"
- Testimonials section (can be populated later)
- FAQ
- CTA to sign up (free trial)

---

## Onboarding Wizard

Progressive profile building — don't overwhelm on signup.

**Step 1 (required, 30 seconds):**
- Year group
- Exam board
- Connect Discord

**Step 2 (prompted after first login):**
- Target grades per subject
- Current grades per subject
- First language

**Step 3 (prompted after connecting Classroom):**
- Auto-pull writing samples from past submissions
- "We found 12 past assignments — analysing your writing style"
- No manual pasting needed unless they don't connect Classroom

**Step 4 (prompted during first week):**
- SPAG settings ("How accurate is your spelling usually?")
- Subjects they care about most
- Preferred submission times

Progress bar: "Profile 40% complete — finish to unlock full style matching"

---

## Notifications

| Event | Discord DM | Dashboard | Admin Discord |
|---|---|---|---|
| Job complete | Yes | Yes | No |
| Job failed | Yes | Yes | Yes |
| Assignment detected | Yes | Yes | No |
| Draft ready for review | Yes | Yes | No |
| Due date in 24hrs | Yes | Yes | No |
| Due date in 2hrs | Yes | Yes | No |
| Trial expiring (3 days) | Yes | Yes | No |
| Trial expired | Yes | Yes | No |
| Capacity at 80% | No | No | Yes |
| Capacity critical | No | No | Yes |
| Platform down | No | Banner | Yes |
| Platform back up | No | Banner | Yes |

- Customers can toggle individual notification types on/off in settings

---

## Downtime Handling

### Mid-job failure (SenAI goes down):
1. Job marked as "interrupted" not "failed"
2. Customer notified: "Platform is having issues — your job will auto-retry when it's back"
3. Auto-retry every 15 minutes for 2 hours
4. After 2 hours: mark failed, refund the job slot, notify customer
5. Status page updates automatically from SenAI's platform status

### Pre-job (SenAI down before job starts):
1. Job stays queued
2. Customer sees "Waiting — platform currently down"
3. Runs automatically when it comes back
4. Scheduled jobs that miss their window get flagged: "Missed schedule — run now?"

---

## Data Export

- One button in settings: "Download my data"
- JSON or CSV, customer's choice
- Includes: job history, hours saved, scores, settings, connected platforms (names only, no credentials), Classroom drafts
- Generated async, download link sent to Discord DM when ready
- Available even after subscription expires (30-day window)

---

## Account Deletion

- "Delete my account" in settings
- Confirmation modal: type "DELETE" to confirm
- Immediately wipes: credentials, tokens, job history, drafts, style profiles, settings
- Keeps: anonymised usage stats for admin analytics (numbers only, no identifying info)
- Removes from all schedules and queues
- Discord bot stops responding to their commands
- 7-day grace period: soft delete, then hard delete. Can undo by contacting admin

---

## Non-Goals (v1)

- Mobile native app (PWA instead)
- Auto-submit to Google Classroom (manual for v1)
- Email notifications (can add when email service details found)
- Student ambassador program
- Fake activity mode
- XP/achievement/badge gamification
- AI content tools that look AI-generated (handwriting, diagrams, lab reports)
- Auto-scheduling (schedules must be manually set up)
- WebSockets (SSE covers live updates without the complexity)
