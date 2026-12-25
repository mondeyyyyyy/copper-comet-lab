# Delta — Design Spec v3 (Final)

## What It Is

A SaaS platform for UK students with four engines and two frontends:

**Engines:**
1. **Platform Engine** — Automates homework on 17 UK school platforms via SenAI MCP, with full feature parity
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
- Claude API (or similar) for AI generation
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
- **Activity log** — Detailed log of every action Delta took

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

Style profile per student:
- Vocabulary level and patterns
- Sentence length/complexity
- Formatting preferences (headings, bullet points, paragraph structure)
- Tone (formal/casual)
- Common phrases and transitions
- Subject-specific tendencies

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

### AI Solutions

- Every question answered with full worked solutions
- Mark scheme comparison — official mark scheme alongside AI solution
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

**No free tier.** Every new signup gets a 7-day Pro trial. After that, access is completely cut off — no dashboard, no papers, no features, nothing. Just an "expired" page with a prompt to enter an access code.

| | Basic (~£5/mo) | Pro (~£10/mo) |
|---|---|---|
| Platform accounts | 1 per platform (up to 8 platforms) | 1 per platform (all 17) |
| Platform tasks/week | Unlimited | Unlimited |
| Platform scheduling | No | 1 per platform |
| Rush mode | No | Yes |
| Classroom connection | 1 Google account | 1 Google account |
| Classroom drafts/week | 5 | Unlimited |
| Style learning | Pasted only | Pasted + past submissions |
| AI Solver | 25 questions/day | Unlimited |
| Past Paper Vault | Full solutions | Full + exam predictor |
| Revision guides | No | Yes |
| Settings customization | Per-platform | Full (per-account, per-schedule) |
| Priority processing | No | Yes (uptime SLA) |

### 7-Day Pro Trial

- Every new signup gets 7 days of full Pro access
- **Abuse prevention:** device fingerprint + email verification + IP tracking
- One trial per person ever — no second trials on new accounts
- Clear countdown in dashboard showing days remaining
- After expiry: **complete lockout** — redirected to expired page with access code entry

### Seasonal Passes

- "Exam season boost" — Fixed-price Pro access for exam period (e.g. 2 months)
- Available during GCSE/A-level exam windows

### Pay-Per-Use Credits

- Buy credits without a subscription
- Spend on: individual platform runs, Classroom drafts, AI solver questions
- Credits don't expire

---

## Payment & Referral System

### Payment Model

No payment processor (owner under 18). Tiers managed via:
- **Access codes** — Admin generates redeemable codes (tier + duration). Auto-activates tier on redemption. Auto-downgrades on expiry.
- **Manual activation** — Admin fallback to set tier directly
- **Pay-per-use credits** — Added via codes or admin

### Referral Credits

- Each user gets a unique referral code/link + QR code
- When a referred friend signs up and pays: referrer gets credit toward next month's payment
- Credit reduces cost, doesn't give free time
- **Bulk friend codes** — Buy multiple codes at a discount to give to friends

---

## Security

- All platform credentials encrypted AES-256-GCM, decrypted only at execution time
- Google OAuth tokens encrypted at rest
- **2FA** — Optional two-factor auth for Delta account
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
- **User counter** — "X students trust Delta"
- Testimonials section (can be populated later)
- FAQ
- CTA to sign up (free trial)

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
