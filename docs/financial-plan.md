# Delta — Financial Plan

## Monthly Costs

### Fixed Costs

| Item | Cost | Notes |
|------|------|-------|
| Hetzner VPS | ~£5-10/mo | Already owned, Nuremberg. Hosts web app, DB, Discord bot |
| Domain (getdelta.uk) | £0.42/mo | £5/year on Porkbun |
| SenAI Premium+ | Existing | Already subscribed, premium with plus + bypass |
| Residential proxies | Existing | Already owned |
| **Fixed total** | **~£6-11/mo** | |

### Variable Costs (scale with users)

| Item | Cost | Notes |
|------|------|-------|
| Claude API (Classroom drafts) | ~£0.01-0.05/draft | Opus for quality, Haiku for simple tasks |
| Claude API (AI Solver) | ~£0.005-0.02/question | Vision + text, mostly short responses |
| Claude API (Past paper solutions) | One-time batch | Generate solutions upfront, cache forever |
| Claude API (Revision guides) | One-time batch | Generate per subject, update yearly |
| Claude API (Exam predictor) | Minimal | Runs analysis on cached data |
| Detector Proof API | Per-draft | Check their pricing per request |
| Google Cloud (Classroom API) | Free | Free tier covers classroom reads |
| **Variable total** | **~£0.05-0.10 per active user/mo** | At low scale |

### Cost Projections by Scale

| Users | Paid users (est. 30%) | Fixed | Variable | Total/mo | Per-user cost |
|-------|----------------------|-------|----------|----------|---------------|
| 10 | 3 | £10 | £1 | £11 | £1.10 |
| 50 | 15 | £10 | £5 | £15 | £0.30 |
| 100 | 30 | £10 | £10 | £20 | £0.20 |
| 500 | 150 | £15* | £50 | £65 | £0.13 |
| 1000 | 300 | £25* | £100 | £125 | £0.13 |

*Hetzner upgrade needed at ~500+ users for more CPU/RAM

---

## Revenue Model

### Subscription Tiers

| Tier | Price | Target conversion |
|------|-------|-------------------|
| Free | £0 | 100% of signups start here |
| Basic | £5/mo | 20% of active users |
| Pro | £10/mo | 10% of active users |
| Free trial (7 days Pro) | £0 | Converts ~15-25% to paid |

### Additional Revenue

| Source | Price | Notes |
|--------|-------|-------|
| Seasonal pass | £15-20 one-time | 2 months Pro during exam season (May-June) |
| Pay-per-use credits | £1 = 10 credits | 1 credit = 1 platform run or 1 Classroom draft |
| Bulk friend codes (5-pack) | £20 (save £5) | Buyer gets discount for buying in bulk |
| Referral credits | -£1 off next month per referral | Cost of acquisition, not revenue |

### Revenue Projections

**Conservative (Year 1):**

| Month | Total users | Paid | Revenue | Costs | Profit |
|-------|-------------|------|---------|-------|--------|
| 1-3 | 20 | 4 | £30/mo | £12 | £18 |
| 4-6 | 60 | 15 | £95/mo | £16 | £79 |
| 7-9 | 150 | 40 | £250/mo | £25 | £225 |
| 10-12 | 300 | 80 | £500/mo | £40 | £460 |
| **Year 1 total** | | | **~£2,600** | **~£280** | **~£2,320** |

**Optimistic (Year 1):**

| Month | Total users | Paid | Revenue | Costs | Profit |
|-------|-------------|------|---------|-------|--------|
| 1-3 | 50 | 12 | £80/mo | £13 | £67 |
| 4-6 | 200 | 50 | £320/mo | £20 | £300 |
| 7-9 | 500 | 130 | £850/mo | £45 | £805 |
| 10-12 | 1000 | 260 | £1,700/mo | £100 | £1,600 |
| **Year 1 total** | | | **~£8,850** | **~£535** | **~£8,315** |

### Seasonal Revenue Spikes

- **September** — Back to school, new signups surge
- **January** — Mock exam season, demand for past papers + automation
- **May-June** — GCSE/A-level season, peak demand. Seasonal passes sell here
- **July-August** — Dead period, minimal activity

---

## Pricing Validation

### Why £5/£10 works:

- **Pocket money range** — UK students typically get £5-15/week. £5/mo is one week's pocket money
- **Value comparison** — Private tutor costs £25-40/hour. Delta saves 4+ hours/week of homework
- **Competitor pricing** — SenAI itself charges for premium. Delta bundles more for similar prices
- **No payment friction** — Manual payment means flexible: bank transfer, Revolut, crypto, cash in person at school

### Break-even Analysis

- Fixed costs: ~£10/mo
- Break-even: 2 Basic users or 1 Pro user covers fixed costs
- Every user after that is ~95%+ margin

### Pricing Risks

- **Too cheap** — Could raise to £7/£14 if demand proves strong. Easy to raise with access codes
- **Too expensive** — Free tier + 7-day trial mitigates. Can create limited promo codes
- **Competition** — SenAI is the main competitor. Delta's edge: Classroom engine, AI solver, past papers, one dashboard for everything

---

## SenAI Capacity Planning

### Current Account Limits

| Limit | Value | Notes |
|-------|-------|-------|
| Jobs per day | 50 | Main constraint |
| Requests per minute | 60 | Burst limit |
| Schedule slots | 46 | 2 used currently |
| Slot bypass | Yes | No per-platform limits |

### When to Upgrade

| Users | Est. daily jobs | Action needed |
|-------|----------------|---------------|
| 1-30 | 5-15 | Current plan is fine |
| 30-80 | 15-40 | Monitor closely, consider upgrade |
| 80+ | 40-50+ | Need higher job/day limit |

Capacity alerts in admin panel will notify before hitting limits.

---

## Job Staggering Strategy

The 50 jobs/day limit is the primary constraint. Smart staggering keeps service running smoothly as users grow.

### How It Works

1. **Schedules spread across the week** — Each user's schedule runs on their chosen day/time. With 7 days and varied times, jobs naturally distribute
2. **On-demand queue with daily budget** — The system tracks jobs used today. At 40/50, non-Pro users are queued for tomorrow. At 48/50, only Rush mode jobs go through
3. **Pro users always go first** — They pay more, they get priority in the queue
4. **Free users are flexible** — Their jobs can be held until a quieter day without breaking SLA (they have no SLA)

### Math at Scale

| Total users | Active daily | Est. daily jobs | Within 50 limit? |
|-------------|-------------|-----------------|-------------------|
| 50 | ~15 | 8-12 | Yes, easily |
| 100 | ~30 | 15-25 | Yes |
| 200 | ~60 | 30-45 | Tight, staggering kicks in |
| 300 | ~90 | 45-65 | Need SenAI upgrade or second account |

### When Jobs Exceed 50/Day

Options in order of preference:
1. **Upgrade SenAI plan** — Ask for higher daily limit (revenue should cover it by this point)
2. **Second SenAI account** — Load-balance across two accounts. Backend rotates between them
3. **Schedule optimization** — Encourage users to pick off-peak days. Show "busy" indicators on popular timeslots
4. **Waitlist overflow** — When capacity is genuinely full, new signups go on waitlist

---

## Cash Flow Notes

- **No upfront investment needed** — Hosting and SenAI already paid for
- **Positive from day 1** — Even 2 paying users covers costs
- **Manual payments mean manual tracking** — Keep a spreadsheet of who paid what and when
- **Reinvestment priorities:**
  1. SenAI plan upgrade (when capacity needs it)
  2. Hetzner upgrade (when traffic needs it)  
  3. Claude API budget increase
  4. Marketing (Discord server promotion, word of mouth)
  5. Second domain / branding if needed
