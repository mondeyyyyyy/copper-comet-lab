# Contrail — Product Roadmap

## Phase 1: Core Platform (Weeks 1-4)
*Ship a working product that does the core job: automate homework on school platforms.*

### Milestone 1.1: Foundation (Week 1)
- Project scaffold (Next.js 14, Prisma, Postgres, Tailwind, shadcn/ui)
- Database schema (users, accounts, jobs, codes, settings)
- Auth (NextAuth: email/password registration + login)
- Credential encryption (AES-256-GCM vault)
- Basic dashboard layout (sidebar, overview page)

### Milestone 1.2: Platform Engine MVP (Week 2)
- Connect account flow (enter platform credentials, stored encrypted)
- 1 account per platform limit enforced
- Start tasks via SenAI MCP (sign_in → start_tasks → get_job)
- Job queue (database-backed, priority ordering)
- Job status page (pending, running, completed, failed)
- Job controls: cancel, retry
- Run All button

### Milestone 1.3: Tiers & Access (Week 3)
- Tier system (Basic/Pro with limits enforced server-side, no free tier)
- Access code generation (admin)
- Code redemption (auto-activates tier + duration)
- Auto-expiry (background check, downgrades to Free)
- 7-day Pro trial (with abuse prevention: fingerprint, email verify, IP). After expiry: complete lockout — no dashboard, no features, nothing
- Admin panel MVP (users, codes, jobs overview)

### Milestone 1.4: Polish & Launch (Week 4)
- Landing page (hero, features, pricing, FAQ, user counter)
- Settings page (per-platform settings, cascading overrides)
- Activity log
- Dark/light mode
- Public status page (live SenAI platform status)
- Deploy to Hetzner

**Phase 1 delivers:** A working product. Users can sign up, connect school accounts, run homework tasks, and pay via access codes. Admin can manage everything.

---

## Phase 2: Scheduling & Live Updates (Weeks 5-6)
*Make it set-and-forget for paying users.*

### Milestone 2.1: Scheduling (Week 5)
- Schedule creation (1 per platform per customer, Pro only)
- Weekly recurring with day/time selection
- Task filter and independent learning options
- Per-schedule setting overrides
- Schedule enable/disable
- Holiday mode toggle (pause all schedules)
- Rush mode (priority queue jump, Pro only)

### Milestone 2.2: Live & Tracking (Week 6)
- SSE live job progress (real-time to dashboard)
- Animated progress bars
- Hours saved counter
- Weekly auto-generated report
- Completion heatmap
- Score history matching (analyze + constrain accuracy)
- Admin capacity alerts (Discord webhook + dashboard gauge)

**Phase 2 delivers:** Pro users can set schedules and forget. Everyone gets live progress and usage tracking. Admin gets capacity warnings.

---

## Phase 3: Anti-Detection & Security (Week 7)
*Make it safe to use without getting caught.*

- Submission timing (toggleable: realistic hours only)
- IP rotation (residential proxy per job)
- Conflict detection (don't run if student is logged in)
- Answer memory (consistency on repeated questions)
- Bookwork check lookup (searchable answer log)
- 2FA (optional for Contrail account)
- Activity wipe (one-click delete all data)

**Phase 3 delivers:** Students can use Contrail without raising teacher suspicion.

---

## Phase 4: Discord Bot (Weeks 8-9)
*Full second frontend, everything the website does.*

### Milestone 4.1: Bot Core (Week 8)
- Discord.js bot setup
- Auth linking (connect Discord account to Contrail account)
- Commands: manage accounts, start tasks, check status, view settings
- Job notifications (DM: started, progress, completed)
- Deadline reminders
- Admin alerts channel (capacity, errors)

### Milestone 4.2: Bot Features (Week 9)
- Full settings management via commands
- Schedule management via commands
- Quick actions (slash commands for common tasks)
- Run All command
- Activity log view
- Weekly report delivery (DM)
- Holiday mode toggle
- Sync confirmation (all changes reflect on website instantly)

**Phase 4 delivers:** A complete Discord bot. Students who live on Discord never need to open the website.

---

## Phase 5: Classroom Engine (Weeks 10-12)
*The second engine: written homework, not just platform tasks.*

### Milestone 5.1: Google Integration (Week 10)
- Google OAuth2 flow (Classroom + Drive scopes)
- Course + assignment scanning
- Due date extraction → homework calendar
- Assignment list in dashboard (with toggle controls)
- Global Classroom toggle

### Milestone 5.2: Style & Generation (Week 11)
- Style learning from past submissions (Google Docs analysis)
- Style learning from pasted examples
- Style profile storage (vocabulary, structure, tone)
- AI draft generation (Claude API + assignment context + style)
- Detector Proof API integration (humanize drafts)
- Auto typer (mimic typing patterns)

### Milestone 5.3: Review Workflow (Week 12)
- Notification on new draft (dashboard + Discord)
- Review UI: approve, edit, regenerate, dismiss
- Per-assignment automation toggle
- Classroom features in Discord bot
- Due date auto-detection across all platforms → unified calendar

**Phase 5 delivers:** Google Classroom homework handled. Written assignments get AI drafts in the student's style, run through detection bypass.

---

## Phase 6: Homework Calendar (Week 13)
*One place for every deadline.*

- Unified calendar view (all platforms + Classroom)
- Color-coded by source
- Google Calendar sync (push events)
- iCal feed (universal URL)
- Deadline reminders (dashboard + Discord)
- Quick-run from calendar (click a deadline → run the job)

**Phase 6 delivers:** Students never miss a deadline. All homework in one view.

---

## Phase 7: AI Solver (Weeks 14-15)
*Photo → answer, for everything that's not a platform or Classroom.*

### Milestone 7.1: Solver Core (Week 14)
- Photo upload (web + Discord)
- OCR/vision extraction (Claude vision API)
- Chat interface for answers + follow-ups
- Step-by-step working
- Multi-subject support

### Milestone 7.2: Integration (Week 15)
- Answers feed into bookwork check lookup
- Solver history (past questions + answers)
- Solver in Discord (upload image, get answer)

**Phase 7 delivers:** Any homework question, from any source, answered with a photo.

---

## Phase 8: Past Paper Vault (Weeks 16-18)
*Revision engine for GCSE students.*

### Milestone 8.1: Paper Library (Week 16)
- Paper database schema (exam board, subject, year, paper)
- Paper ingestion pipeline (batch process papers)
- Browse by exam board → subject → year → paper
- Topic tagging

### Milestone 8.2: AI Solutions (Week 17)
- Batch-generate AI solutions for every question
- Mark scheme comparison view
- Topic search across all papers and years
- Link solver to past paper questions

### Milestone 8.3: Exam Predictor + Revision (Week 18)
- Topic frequency analysis engine
- Prediction model (which topics likely to appear next)
- AI revision guides per subject
- Revision guide integration with past paper data

**Phase 8 delivers:** Complete GCSE revision tool. Past papers, AI solutions, predictions, and guides.

---

## Phase 9: Business Features (Weeks 19-20)
*Growth, monetization, and polish.*

### Milestone 9.1: Referrals & Credits (Week 19)
- Referral code system (unique per user)
- QR code generation for referral links
- Credit tracking (discount off next month)
- Bulk friend codes (buy 5 at discount)
- Pay-per-use credit system
- Seasonal passes
- Waitlist system (when capacity full)

### Milestone 9.2: Onboarding & Polish (Week 20)
- Onboarding wizard (step-by-step first setup)
- Custom themes (accent colors, presets)
- Changelog feed (in-dashboard "What's New")
- PWA manifest + service worker
- QR code login
- Analytics dashboard (admin: usage, churn, peak hours)

**Phase 9 delivers:** Business is running. Referrals drive growth, credits monetize casual users, onboarding reduces drop-off.

---

## Timeline Summary

| Phase | What | Weeks | Cumulative |
|-------|------|-------|------------|
| 1 | Core Platform | 1-4 | 4 weeks |
| 2 | Scheduling + Live | 5-6 | 6 weeks |
| 3 | Anti-Detection | 7 | 7 weeks |
| 4 | Discord Bot | 8-9 | 9 weeks |
| 5 | Classroom Engine | 10-12 | 12 weeks |
| 6 | Homework Calendar | 13 | 13 weeks |
| 7 | AI Solver | 14-15 | 15 weeks |
| 8 | Past Paper Vault | 16-18 | 18 weeks |
| 9 | Business Features | 19-20 | 20 weeks |

**Total: ~20 weeks (5 months) to full product.**

You can launch and start taking users after Phase 1 (Week 4). Each phase after that adds a new selling point. By Phase 4 (Week 9), you have both frontends and all anti-detection features — that's a solid v1.

---

## Post-Launch Backlog

Things to add when time/demand allows:
- Email notifications (when email service details recovered)
- Telegram bot
- Browser extension ("Do this for me" button)
- A-level past papers (expand beyond GCSE)
- API for third-party integrations
- Stripe/payment processor (when 18+)
