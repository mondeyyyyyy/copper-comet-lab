# Contrail Business Plan

**Last updated:** 1 January 2027
**Status:** Pre-launch

---

## 1. Executive Summary

Contrail is a homework automation platform for UK secondary school students (years 7-13). It automates homework completion across 17+ school platforms, integrates with Google Classroom, provides an AI solver for photo-based questions, and offers a vault of past exam papers with marking schemes.

**Target market:** UK students aged 11-18 who want homework done automatically.
**Revenue model:** Monthly subscriptions (£5-£10/month) + one-off exam passes + pay-per-use jobs.
**Differentiator:** Fully automated, undetectable, runs overnight. "Done before you wake up."

---

## 2. Product Overview

### Four Engines

| Engine | What it does | Tier |
|--------|-------------|------|
| **Platform Engine** | Automates homework on 17 school platforms via SenAI API | Plus only |
| **Classroom Engine** | Google Classroom agent: auto-types essays, fills worksheets, matches writing style | Starter+ |
| **AI Solver** | Photo input, Claude vision, worked solutions | Starter (10/day), Plus (unlimited) |
| **Past Paper Vault** | All UK exam boards, GCSE + A-Level + KS3, papers + mark schemes + AI solutions | Starter+ |

### Two Frontends

1. **Website** (contrail.uk) - Next.js dashboard, payment, settings, classroom, papers
2. **Discord** - Main Contrail bot (interactive menus, job management, due dates) + Rio (Haiku-powered support bot)

### Key Features

- Encrypted credential vault (AES-256-GCM)
- Smart submission timing (16:00-21:00, jittered, before deadline)
- Style matching per subject (writing samples auto-categorised)
- Template/worksheet detection and fill-in
- Mark allocation awareness (2-mark brief, 12-mark full evaluation)
- Anti-detection: score history matching, proxy rotation, school hours awareness
- DetectorProof humanizer integration
- Discord role auto-sync on payment
- Admin payment verification via Discord (one-tap confirm)
- Light + dark mode everywhere

---

## 3. Pricing and Revenue

### Tiers

| Tier | Price | What's included | SenAI cost to us |
|------|-------|----------------|-----------------|
| **Starter** | £5/month | Classroom engine, AI Solver (10/day), Past Paper Vault, revision tools | £0 (no platform jobs) |
| **Plus** | £10/month | Everything in Starter + platform automation (3 jobs/day), unlimited solver, custom themes | Uses SenAI API slots |
| **Exam Pass** | £15 one-off | Plus features for 2 months (April-June only) | Uses SenAI API slots |
| **Pay-per-use** | £1/job | Single platform automation job, any tier | Uses SenAI API slots |

### Referrals

- Referrer gets £2 off next month (max £5 off)
- Referred person gets £1 off first month
- Only activates when referred person pays and uses code

### Why This Works

- **Starter is pure profit.** Zero SenAI cost, unlimited customers. Classroom + Solver + Papers is genuinely useful on its own.
- **Plus is margin-positive.** £10/month per user, 3 jobs/day cap means ~90 jobs/month per Plus user. At 50 API jobs/day total, that's ~16 Plus users at full usage.
- **Exam Pass is a cash injection.** £15 one-off during peak demand, 2-month window. Students who wouldn't commit monthly will pay this.

---

## 4. Costs and Infrastructure

### Monthly Fixed Costs

| Item | Cost | Notes |
|------|------|-------|
| Hetzner CX22 | ~£4/month | 2 vCPU, 4GB RAM, 40GB SSD |
| Domain (contrail.uk) | ~£8/year (~£0.67/month) | .uk domain |
| Claude API (Rio) | ~£5-15/month | Haiku for support bot, ~100 convos/day max |
| Claude API (Classroom + Solver) | ~£20-50/month | Sonnet for generation, scales with users |
| DetectorProof API | ~£10-30/month | Depends on volume |
| SenAI account slots | One-time purchase | Currently: 23 account slots, 46 schedule slots |
| **Total fixed** | **~£40-100/month** | |

### SenAI Costs (One-Time)

- 23 account slots: already purchased
- 46 schedule slots: already purchased
- 73 total job slots, but API hard-capped at 50/day
- No ongoing monthly cost for SenAI

### Variable Costs (Per User)

| Tier | Claude API per user/month | Other | Total marginal cost |
|------|--------------------------|-------|-------------------|
| Starter | ~£1-3 (solver + classroom) | £0 | ~£1-3 |
| Plus | ~£2-5 (solver + classroom + more generation) | £0 (SenAI already paid) | ~£2-5 |

---

## 5. Financial Projections

### Assumptions
- Launch: February 2027
- Growth: word of mouth in school, Discord server
- Starter:Plus ratio: 3:1 (most students want the cheaper option)
- Churn: ~15%/month (students are fickle)
- Plus cap: ~16 users at full 3 jobs/day (50 API limit / 3)

### Month-by-Month (Year 1)

| Month | Starter | Plus | Exam | Revenue | Costs | Profit |
|-------|---------|------|------|---------|-------|--------|
| Feb (launch) | 5 | 2 | - | £45 | £50 | -£5 |
| Mar | 12 | 4 | - | £100 | £60 | £40 |
| Apr | 20 | 6 | 10 | £310 | £75 | £235 |
| May | 25 | 8 | 15 | £430 | £85 | £345 |
| Jun | 30 | 10 | 20 | £550 | £95 | £455 |
| Jul (summer) | 15 | 4 | - | £115 | £55 | £60 |
| Aug | 10 | 3 | - | £80 | £50 | £30 |
| Sep (new year) | 25 | 8 | - | £205 | £75 | £130 |
| Oct | 35 | 10 | - | £275 | £85 | £190 |
| Nov | 45 | 12 | - | £345 | £95 | £250 |
| Dec | 40 | 12 | - | £320 | £95 | £225 |
| Jan 28 | 50 | 14 | - | £390 | £100 | £290 |
| **Year 1 Total** | | | | **~£3,165** | **~£920** | **~£2,245** |

### Break-Even

- Fixed costs: ~£50/month minimum
- Break-even at: 10 Starter users OR 5 Plus users OR any mix totalling £50 revenue
- Expected break-even: **Month 2 (March)**

---

## 6. Hardware and Server Setup

### Production Server: Hetzner CX22

| Spec | Value |
|------|-------|
| CPU | 2 vCPU (Intel) |
| RAM | 4 GB |
| Storage | 40 GB SSD |
| Bandwidth | 20 TB/month |
| Location | Falkenstein, DE (or Nuremberg) |
| Cost | ~€4.35/month |
| OS | Ubuntu 22.04 LTS |

### What Runs On It

| Service | Port | RAM est. |
|---------|------|----------|
| Next.js app (website) | 3000 | ~300MB |
| PostgreSQL 16 | 5432 | ~500MB |
| Discord bot (Contrail) | 3002 (internal API) | ~150MB |
| Discord bot (Rio) | - | ~100MB |
| Nginx (reverse proxy + SSL) | 80/443 | ~50MB |
| Cron jobs (node) | - | ~50MB |
| **Total** | | **~1.2GB** |

Leaves ~2.8GB headroom for spikes, OS, and the paper scrapers.

### Local (Your PC) - Nothing Required

Everything runs on the Hetzner box. Your PC is only needed for:
- Initial setup (SSH into server)
- Emergency admin access
- Testing before deployment

### DNS Setup

```
contrail.uk → A record → [Hetzner IP]
www.contrail.uk → CNAME → contrail.uk
```

### SSL

Let's Encrypt via Certbot, auto-renewing. Already in the deploy script.

### Deployment

```bash
ssh root@[IP]
git clone [repo]
cd copper-comet-lab
cp .env.example .env  # fill in real values
./deploy/setup.sh     # installs everything, runs migrations, starts services
```

The `deploy/setup.sh` script handles: Node 20, PostgreSQL 16, Nginx config, SSL certs, systemd services for both bots, PM2 for the Next.js app, Prisma migrations, and the cron schedule.

---

## 7. Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Next.js API routes, Server Actions |
| Database | PostgreSQL 16, Prisma 7 ORM |
| Auth | NextAuth v4 (credentials + Discord OAuth) |
| Encryption | AES-256-GCM, HKDF-SHA256 per-user keys |
| AI | Claude API (Sonnet for generation, Haiku for Rio) |
| Humanizer | DetectorProof API |
| Platform automation | SenAI API (5 keys, round-robin) |
| Classroom | Google Classroom API + Drive API (OAuth2) |
| Discord | Discord.js v14 |
| Payments | Bank transfer (HSBC) with manual admin confirmation |
| Hosting | Hetzner CX22, Nginx, Let's Encrypt |
| Process manager | PM2 (website), systemd (bots) |

---

## 8. Launch Roadmap

### Phase 1: Pre-Launch (Now - Jan 2027) ✅ DONE
- [x] Full website with dashboard, auth, payments
- [x] All 4 engines built
- [x] Both Discord bots
- [x] Past paper scrapers (all UK boards)
- [x] Admin panel
- [x] Payment flow with admin Discord notifications
- [x] Discord role auto-sync
- [x] Privacy policy, terms, legal pages

### Phase 2: Infrastructure (Jan - Feb 2027)
- [ ] Buy contrail.uk domain
- [ ] Reset Hetzner CX22, run deploy script
- [ ] Configure .env with real credentials
- [ ] Run paper scrapers on server
- [ ] Set up Discord server (channels, roles, bot permissions)
- [ ] Upload Rio pfp
- [ ] Test full user journey end-to-end
- [ ] Fix any bugs found during testing

### Phase 3: Soft Launch (Feb 2027)
- [ ] Invite 5-10 beta testers from school
- [ ] Monitor for bugs and capacity issues
- [ ] Gather feedback on UI and features
- [ ] Fix critical issues
- [ ] Adjust pricing if needed

### Phase 4: Full Launch (Mar 2027)
- [ ] Open registration
- [ ] Start word-of-mouth marketing
- [ ] Discord server invite link on website
- [ ] Monitor SenAI API usage vs. 50/day cap

### Phase 5: Exam Season (Apr - Jun 2027)
- [ ] Enable Exam Pass tier
- [ ] Push past paper features
- [ ] Revision tool marketing
- [ ] Monitor increased load

---

## 9. Future Plans

### Short Term (3-6 months post-launch)

**More platforms**
- As SenAI adds platforms, we get them automatically
- Classroom engine can be extended to other LMS (Canvas, Teams Assignments)

**Better AI**
- Fine-tune writing style matching with more samples
- Subject-specific answer templates
- Handwriting font generation (when tech matures)

**Growth tools**
- Affiliate/referral dashboard for power users
- Student ambassador programme
- School-specific Discord channels

### Medium Term (6-12 months)

**Stripe integration**
- When you turn 18, add Stripe for card payments
- Apple Pay, Google Pay support
- Recurring subscriptions instead of manual bank transfers
- This alone will probably 3-5x conversion rate

**Mobile app**
- React Native wrapper around the website
- Push notifications for job completion
- Camera integration for solver

**More exam boards**
- International Baccalaureate (IB)
- Scottish Highers (expanded)
- Welsh Bacc
- BTEC/vocational qualifications

**Tutoring marketplace**
- Students help other students
- Contrail takes a cut
- Peer review of answers before submission

### Long Term (12-24 months)

**Scale beyond one school**
- Multiple Discord servers per school
- School-specific customisation
- Regional pricing

**Self-hosted platform engine**
- Build your own homework automation (remove SenAI dependency)
- Selenium/Playwright based
- Would remove the 50 jobs/day cap entirely
- Estimated cost: £20-40/month for a bigger server

**API for other developers**
- Let others build on the Classroom engine
- Past paper API
- Revenue share model

**International expansion**
- US (Google Classroom is massive there)
- Australia, Canada (similar school systems)
- Different exam boards, same core product

---

## 10. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| SenAI bans your account | Medium | Critical | Stay within rules, no alts, don't mention Contrail to them. Starter tier doesn't need SenAI at all. Long-term: build own platform engine. |
| SenAI changes API/rules | Medium | High | Starter tier is SenAI-independent. Classroom engine works without it. Build own engine as backup. |
| School detects automation | Low | Medium | Anti-detection built in: timing randomisation, score matching, proxy rotation, humanizer. Answers differ between users. |
| AI detection tools improve | Medium | Medium | DetectorProof humanizer handles this. Style matching + SPaG settings make output human-like. Can switch humanizer providers. |
| Low initial demand | Medium | Low | Break-even is only 10 users. Word of mouth in school is powerful. Starter at £5 is pocket money. |
| Server goes down | Low | High | PM2 auto-restarts, systemd watchdog on bots. Status page visible to users. Could add UptimeRobot monitoring (free). |
| 50 jobs/day cap hit | High (with growth) | High | Plus users capped at 3/day. Pay-per-use is overflow. Queue system prioritises scheduled jobs. Long-term: own platform engine. |
| Payment fraud | Low | Low | Unique references, admin manual verification, 48h expiry on pending payments. |
| Legal issues | Low | High | Terms clearly state "use at own risk", not liable for academic penalties. Privacy policy covers data handling. Under-18 operator limits what legal action is realistic. |
| Claude API costs spike | Low | Medium | Rate limiting per user. Haiku for Rio (cheapest). Can adjust solver daily limits. |

---

## Summary

Contrail is a lean operation: one cheap server, no employees, minimal fixed costs. The Starter tier at £5/month with zero SenAI dependency is the foundation, pure profit from day one after break-even. Plus at £10/month adds platform automation within the 50 jobs/day API cap. Exam Pass provides seasonal cash injection.

The biggest constraint is the SenAI 50 jobs/day cap for Plus users. The biggest opportunity is Stripe integration at 18, which will dramatically improve conversion. The long-term play is building your own platform engine to remove the SenAI dependency entirely.

**Year 1 projected profit: ~£2,245**
**Break-even: Month 2**
**Total startup cost: ~£50 (first month server + domain)**
