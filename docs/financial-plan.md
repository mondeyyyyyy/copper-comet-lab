# Contrail — Financial Plan (Revised)

## Monthly Costs

### Fixed Costs

| Item | Cost | Notes |
|------|------|-------|
| Hetzner CX22 VPS | ~£7/mo | Already owned (Nuremberg). Hosts web app, DB, Discord bots |
| Domain (getdelta.uk) | £0.42/mo | ~£5/year on Porkbun |
| SenAI account slots | One-time | Already purchased: 23 account slots, 46 schedule slots |
| Residential proxies | Existing | Already owned |
| **Fixed total** | **~£7.50/mo** | |

### Variable Costs (per active user)

| Item | Cost per use | Monthly per user (est.) | Notes |
|------|-------------|------------------------|-------|
| Claude Haiku (Rio bot) | £0.0003/msg | ~£0.03 | ~100 messages/user/mo |
| Claude Sonnet (Classroom drafts) | £0.01-0.03/draft | ~£0.10 | ~5 drafts/mo for Plus users |
| Claude Sonnet (AI Solver) | £0.005-0.01/question | ~£0.05 | Starter: 10/day cap. Plus: unlimited |
| Detector Proof API | ~£0.01/humanisation | ~£0.05 | Only on Classroom drafts |
| Past paper solutions | One-time batch | £0 ongoing | Generate once, cache forever |
| Google Classroom API | Free | £0 | Google's free tier |
| **Variable total** | | **~£0.05-0.25/user/mo** | Starter users cost less (no Classroom) |

### Real Cost Per Tier

| Tier | Your cost per user/mo | Revenue | Margin |
|------|----------------------|---------|--------|
| **Starter (£5/mo)** | ~£0.05 | £5.00 | **£4.95 (99%)** |
| **Plus (£10/mo)** | ~£0.25 | £10.00 | **£9.75 (97.5%)** |
| **Exam Pass (£15 one-off, 2mo)** | ~£0.50 total | £15.00 | **£14.50 (96.7%)** |
| **Pay-per-use (£1/job)** | ~£0.02 | £1.00 | **£0.98 (98%)** |

**Key insight:** SenAI slots are ONE-TIME purchases, not recurring. Your biggest ongoing costs are Claude API calls, and those are pennies per user.

---

## Revenue Model

### Subscription Tiers

No free tier. 7-day trial (Starter features only), then lockout.

| Tier | Price | What they get |
|------|-------|--------------|
| Trial | £0 (7 days) | Classroom engine, Solver (5/day), past papers browse only |
| Starter | £5/mo | Classroom engine, Solver (10/day), full past paper vault |
| Plus | £10/mo | Everything + platform automation (3/day), revision tools, custom themes |
| Exam Pass | £15 one-off | Plus features for 2 months (Apr-Jun) |
| Pay-per-use | £1/job | Platform automation job, available to any tier |

### Additional Revenue

| Source | Price | Notes |
|--------|-------|-------|
| Duo codes | £8/person (2-pack) | Two friends get Plus at £8 each instead of £10 |
| Referral credit | £2 off referrer, £1 off referee | Only when referee pays. Max £5 off/month |

---

## Revenue Projections (Realistic)

### Assumptions
- Trial→paid conversion: 40% (no free fallback forces decision)
- Tier split of paying users: 60% Starter, 35% Plus, 5% Exam Pass
- Average revenue per paying user: £6.75/mo (weighted)
- Churn: 15%/month (students drop off after exams, come back in September)

### Conservative (Year 1)

| Quarter | Total signups | Paying | Avg revenue/mo | Costs/mo | Profit/mo |
|---------|--------------|--------|----------------|----------|-----------|
| Q1 (launch) | 25 | 10 | £67 | £8 | **£59** |
| Q2 | 70 | 28 | £189 | £10 | **£179** |
| Q3 (exam season) | 150 | 60 | £405 | £15 | **£390** |
| Q4 (Sep return) | 250 | 100 | £675 | £20 | **£655** |

**Year 1 conservative total: ~£3,850 profit**

### Optimistic (Year 1)

| Quarter | Total signups | Paying | Avg revenue/mo | Costs/mo | Profit/mo |
|---------|--------------|--------|----------------|----------|-----------|
| Q1 | 60 | 24 | £162 | £9 | **£153** |
| Q2 | 200 | 80 | £540 | £15 | **£525** |
| Q3 (exam season) | 500 | 200 | £1,350 | £35 | **£1,315** |
| Q4 (Sep return) | 800 | 320 | £2,160 | £55 | **£2,105** |

**Year 1 optimistic total: ~£12,300 profit**

---

## Break-Even Analysis

| Metric | Value |
|--------|-------|
| Fixed costs | £7.50/mo |
| Break-even | **2 Starter users** (£10 revenue vs £7.50 costs) |
| Profitable from | **Day 1** if you get 2 paying customers |

Your margins are extreme (~97%) because:
1. SenAI slots are one-time, not recurring
2. Claude API costs are fractions of a penny per call
3. Hosting is a fixed £7/mo regardless of user count
4. No payment processor fees (bank transfer is free)

---

## SenAI Capacity (The Real Constraint)

### Current Capacity

| Resource | Have | Daily budget |
|----------|------|-------------|
| API jobs/day | 50 | Hard cap, cannot be purchased higher via API |
| Account slots | 23 | Per platform, one-time purchase |
| Schedule slots | 46 | One-time purchase |

### Plus Users vs Daily Cap

Each Plus user gets 3 platform jobs/day. The constraint isn't cost — it's the 50 job/day API cap.

| Plus users | Max daily jobs needed | Within 50? | Action |
|-----------|----------------------|-----------|--------|
| 5 | 15 | Yes | Fine |
| 10 | 30 | Yes | Comfortable |
| 15 | 45 | Tight | Smart staggering, priority queue |
| 17+ | 50+ | No | Need to ask SenAI about limits, or stagger across days |

**This means Plus is naturally capped at ~15-17 concurrent users** unless you can get a higher API limit. This is fine for Year 1.

### Mitigation
- Not every Plus user runs 3 jobs every day — realistic daily usage is ~1.5 jobs/user
- At 1.5 jobs/user: 33 Plus users fit within the 50/day cap
- Staggering spreads demand across the week
- Starter users cost you ZERO SenAI capacity (no platform automation)

### Revenue at Capacity

If you max out at 33 Plus users + unlimited Starter users:

| Segment | Users | Revenue/mo |
|---------|-------|-----------|
| 33 Plus users (capacity-capped) | 33 | £330/mo |
| 100 Starter users (unlimited) | 100 | £500/mo |
| Pay-per-use overflow | ~20 jobs/mo | £20/mo |
| **Total at soft cap** | **133** | **£850/mo** |

That's £850/mo with ~£25 in costs = **£825/mo profit** at capacity.

---

## SenAI Cost Breakdown

| Item | Cost | Type | When |
|------|------|------|------|
| Account slots (23) | Already bought | One-time | Done |
| Schedule slots (46) | Already bought | One-time | Done |
| Additional account slots | ~£7 per batch | One-time | When you need more |
| Additional schedule slots | ~£7 per batch | One-time | When you need more |
| Premium subscription | Existing | Already paid | Current |

**Your only recurring SenAI cost is whatever you already pay for Premium.** Slots are sunk costs.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| SenAI bans your account | Total platform automation loss | Starter tier works without SenAI. Keep communications professional |
| SenAI changes API rules | May lose API access | Starter tier is SenAI-independent. Classroom + Solver + Vault still work |
| Low conversion rate (20%) | Half expected revenue | Still profitable at 2 users. Adjust pricing down |
| Kids don't pay on time | Cash flow gaps | 48hr auto-expire, reminders, easy re-subscribe |
| SenAI raises slot prices | Higher one-time costs | Already bought. Future purchases budgeted from revenue |
| Claude API price changes | Variable costs increase | Switch to Haiku where possible. Current costs are <£1/user/mo |

---

## Cash Flow Summary

- **Upfront investment: £0** — Everything already owned/purchased
- **Monthly overhead: £7.50** — Hosting + domain
- **Break-even: 2 paying users**
- **Year 1 conservative profit: ~£3,850**
- **Year 1 optimistic profit: ~£12,300**
- **At capacity (50 API jobs/day): ~£825/mo profit**
- **Unlimited Starter users possible** — only Plus is capacity-constrained

The business is viable from day 1 because your costs are almost entirely sunk (SenAI slots, proxies, hosting) and your per-user variable costs are pennies.
