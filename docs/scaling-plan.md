# Contrail — Scaling Plan

## Current Infrastructure

| Resource | What | Limit |
|----------|------|-------|
| Server | Hetzner VPS, Nuremberg | Shared CPU, need to reclaim access |
| SenAI | Premium+ with bypass, 1 account | 50 jobs/day, 60 req/min, 46 schedules |
| Proxies | Residential proxy pool | Existing, shared across jobs |
| Domain | contrail.uk | Owned |

---

## Stage 1: Launch (0-50 paying users)

**Where things run:**
- Hetzner VPS: Next.js app + Postgres + Discord bot (all one box)
- Single SenAI account
- Residential proxies shared across all jobs

**Capacity math:**
- 50 users × ~3 jobs/week each = ~21 jobs/day average
- Peak days might hit 30-35, well within 50 limit
- Schedule slots: 50 Pro users × avg 3 schedules = ~15 slots used (of 46)

**What to watch:**
- CPU/RAM on the Hetzner box — Next.js + Postgres + Discord bot + job workers all sharing
- Job queue depth — if jobs are waiting more than 5 minutes, something's wrong

**Cost:** ~£10-15/mo (existing infrastructure)

**Actions needed:**
- Reclaim Hetzner box (reset, fresh OS install)
- Point contrail.uk DNS to Hetzner IP
- Set up SSL (Let's Encrypt)
- Deploy everything

---

## Stage 2: Growing (50-150 paying users)

**What changes:**
- Job staggering kicks in — queue becomes priority-based (Pro first, Basic fills gaps)
- Daily jobs approaching 40-50 on peak days
- Schedule slots filling up (maybe 30-40 of 46 used)

**Scaling actions:**
- **Upgrade Hetzner** — Move to a dedicated CPU VPS (CX31 or CX41, ~£15-25/mo). Postgres and the app need more headroom
- **Database tuning** — Add indexes for job queries, schedule lookups, user searches
- **Job worker separation** — Run job workers as a separate process from the web server so they don't compete for CPU
- **Redis** — Add Redis for SSE pub/sub and job queue (faster than polling Postgres). Cheap, runs on same box

**What to watch:**
- Daily job count in admin panel (capacity alerts trigger at 40 and 48)
- Schedule slots approaching 46
- Response times on the dashboard (if Postgres queries slow down, index or upgrade)
- Discord bot latency (if it lags, it needs its own process)

**Cost:** ~£25-35/mo

---

## Stage 3: Hitting SenAI Limits (150-300 paying users)

**The bottleneck:** 50 jobs/day is not enough. This is the first real scaling wall.

**Scaling actions:**
- **Talk to SenAI** — Ask about higher limits, reseller access, or enterprise pricing. You're a paying customer sending them consistent revenue — most services will work with you
- **If they offer higher limits:** upgrade and keep going
- **If they offer API/reseller access:** even better, integrate directly
- **If neither:** pure staggering + user cap until something changes
- **Smarter staggering** — Spread schedules across the week more aggressively. Admin dashboard shows daily load distribution. Pro users always go first, Basic fills gaps

**What to watch:**
- Daily job count vs 50 limit
- Whether staggering is causing noticeable delays for Basic users
- SenAI's response when you reach out about capacity

**Cost:** ~£40-60/mo (second SenAI sub + better Hetzner)

---

## Stage 4: Scaling the Platform (300-1000 paying users)

**What changes:**
- 3-5 SenAI accounts needed
- Database is handling real load (thousands of jobs/week, hundreds of concurrent users)
- Discord bot handling hundreds of DMs
- Claude API costs become noticeable (Classroom drafts, Solver queries)

**Scaling actions:**
- **Third+ SenAI accounts** as needed (~1 per 150 active users)
- **Hetzner dedicated server** — Move from VPS to dedicated hardware (EX44 or similar, ~£40-50/mo). Much more CPU, RAM, and disk
- **Postgres optimization** — Connection pooling (PgBouncer), read replicas if needed, proper backups
- **CDN** — Cloudflare free tier in front of the app. Caches static assets, reduces server load, adds DDoS protection
- **Background job queue** — Move from database polling to BullMQ (Redis-backed). More reliable under load
- **Claude API budget** — Track per-user API costs. Consider caching common Solver answers
- **Past paper solutions** — Pre-generate and cache all solutions. No per-request API cost for repeat queries

**What to watch:**
- Server CPU during peak hours (after school, 3-6pm weekdays)
- Postgres connection count
- Claude API spend per month
- SenAI account balance (are you spreading jobs evenly?)

**Cost:** ~£100-200/mo

---

## Stage 5: Serious Business (1000+ paying users)

**What changes:**
- 7+ SenAI accounts
- Real revenue (£5,000-10,000+/mo)
- Operational complexity: managing many SenAI accounts, support load, billing
- May need a payment processor (turn 18 or get a parent involved)

**Scaling actions:**
- **Multiple Hetzner servers** — Separate boxes for: web app, database, job workers, Discord bot
- **Load balancer** — Hetzner Load Balancer (~£5/mo) across web app instances
- **Proper monitoring** — Uptime monitoring (Uptime Kuma self-hosted), error tracking (Sentry free tier), log aggregation
- **SenAI account pool** — Automated provisioning and rotation. Admin panel shows pool health
- **Stripe** — At this revenue, worth getting a parent to set up a Stripe account, or you're 18 by now
- **Support system** — Discord-based support initially. Ticket system later if needed
- **Automated backups** — Postgres WAL archiving, daily snapshots to Hetzner object storage

**What to watch:**
- Everything from before, plus:
- Churn rate (are people leaving? why?)
- Support volume (can you handle it alone?)
- SenAI terms of service (running 7+ accounts might draw attention)

**Cost:** ~£300-500/mo

---

## SenAI Capacity Scaling

Single account: 50 jobs/day, 46 schedules. This is the main bottleneck.

| Paying users | Daily jobs needed | Strategy |
|-------------|------------------|----------|
| 0-80 | 15-35 | Comfortable on 1 account |
| 80-150 | 35-50 | Staggering kicks in, Pro priority, Basic flexes to quieter days |
| 150+ | 50+ | **Talk to SenAI** — ask for higher limits or reseller/API access |
| If SenAI says no | 50 hard cap | Cap users at ~150, waitlist the rest |

Don't assume multi-accounting is allowed — check TOS first. Cross this bridge when capacity alerts say it's coming.

---

## Hetzner Scaling Path

| Stage | Box | Specs | Cost/mo | Handles |
|-------|-----|-------|---------|---------|
| Launch | Shared VPS (CX22) | 2 vCPU, 4GB RAM, 40GB | ~£4 | 0-50 users |
| Growing | Dedicated VPS (CX31) | 4 vCPU, 8GB RAM, 80GB | ~£15 | 50-200 users |
| Scaling | Dedicated VPS (CX41) | 8 vCPU, 16GB RAM, 160GB | ~£25 | 200-500 users |
| Serious | Dedicated server (EX44) | 8 core, 64GB RAM, 1TB | ~£45 | 500-2000 users |
| Multi-box | 2-3 dedicated servers | Separate web/DB/workers | ~£100-150 | 2000+ users |

---

## Database Scaling Path

| Users | Action |
|-------|--------|
| 0-200 | Postgres on same box, basic indexes |
| 200-500 | Add PgBouncer for connection pooling |
| 500-1000 | Move Postgres to its own VPS, add read replica for dashboard queries |
| 1000+ | Dedicated database server, WAL archiving, automated backups |

---

## Risk Mitigation

### SenAI Risk
- **SenAI changes pricing/limits** — Monitor announcements. Keep enough margin to absorb a price increase
- **50 jobs/day becomes a hard ceiling** — Talk to SenAI when you're approaching it. They may offer higher limits, API access, or reseller pricing. If not, cap users and waitlist
- **SenAI goes down** — Nothing you can do except show status page. Don't promise what you can't control
- **SenAI discontinues a platform** — Remove it from Contrail, notify affected users. Can't fix this

### Infrastructure Risk
- **Hetzner outage** — Rare but possible. Consider a hot standby on a second provider for critical mass
- **Data loss** — Automated backups from day 1. Daily Postgres dumps to Hetzner object storage (£0.01/GB/mo)
- **DDoS** — Cloudflare free tier absorbs most attacks

### Business Risk
- **Low conversion from trial** — Extend trial to 14 days, or offer a cheaper £3/mo starter tier
- **Churn** — Weekly reports and hours-saved counter remind users of value
- **Competition** — Someone else builds the same thing. Move fast, build community, be the name people know
- **Legal** — Schools discovering and blocking. No personal liability if terms of service are clear

---

## Key Metrics to Track

| Metric | Why | Alert threshold |
|--------|-----|-----------------|
| Daily SenAI jobs used | Capacity planning | >40 per account |
| Schedule slots used | Capacity planning | >38 per account |
| Trial → paid conversion | Revenue health | <30% |
| Monthly churn | Retention | >15% |
| Avg jobs per user/week | Engagement | <1 (users not using it) |
| Dashboard response time | UX quality | >2 seconds |
| Job queue wait time | Service quality | >5 minutes |
| Claude API spend | Cost control | >£50/mo before 200 users |
