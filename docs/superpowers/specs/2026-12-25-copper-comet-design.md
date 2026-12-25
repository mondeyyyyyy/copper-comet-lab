# Copper Comet Lab — Design Spec

## What It Is

A SaaS platform that automates homework across 17+ UK school platforms, powered by SenAI via MCP. Customers sign up, connect their school accounts, and get their homework done — on-demand, by request, or on a weekly schedule.

## Target Audience

UK students who use school learning platforms (Sparx Maths/Reader/Science, Bedrock, MathsWatch, Tassomai, Century, Educake, Carousel, Languagenut, Dr Frost, Sentence Builders, ActiveHub, Kay Science, UpLearn, Smart Revise).

## Stack

- Next.js 14 (App Router)
- TypeScript
- PostgreSQL + Prisma ORM
- Tailwind CSS + shadcn/ui
- NextAuth (email/password)
- AES-256 encryption for credential vault

## Architecture

Monolith (Approach A). One Next.js app handles the frontend, API routes, auth, and job processing. The job engine is a database-backed queue — API routes enqueue jobs, a polling worker picks them up and executes via SenAI MCP. All in one deployable unit.

## Tiers

| | Free | Basic (~£5/mo) | Pro (~£10/mo) |
|---|---|---|---|
| Accounts | 1 | 3 | 10 |
| Tasks/week | 2 | Unlimited | Unlimited |
| On-demand | Yes | Yes | Yes |
| Request-based | No | Yes | Yes |
| Scheduling | No | No | Yes |
| Priority queue | No | No | Yes |

## Payment Model

No payment processor (owner is under 18). Instead:

- **Manual activation**: Admin panel lets owner set a customer's tier and expiry date after receiving payment outside the app (bank transfer, Revolut, crypto, etc.)
- **Access codes**: Admin generates redeemable codes (e.g. "BASIC-30D-xyz") that unlock a tier for a set duration. Customers redeem codes in their dashboard.
- **Tier expiry**: Each subscription has an expiry date. Expired users revert to Free tier. Admin can extend.

## Core Features

### Landing Page
- Hero section explaining the service
- Supported platforms list
- Pricing table (3 tiers)
- How-it-works steps
- CTA to sign up

### Auth
- Email + password registration/login via NextAuth
- Email verification (optional, can add later)

### Customer Dashboard
- Overview: current tier, expiry, usage stats
- Connected accounts: list, add, remove school platform accounts
- Jobs: active jobs with live status, past jobs with results
- On-demand: sign in to a connected account, see tasks, pick which to run
- Request-based (Basic+): submit a request ("do my Sparx homework"), owner handles it
- Scheduling (Pro): set weekly recurring jobs per account
- Redeem code: enter an access code to upgrade tier

### Credential Vault
- School platform credentials stored encrypted (AES-256-GCM)
- Encryption key from environment variable (ENCRYPTION_KEY)
- Decrypted only at job execution time, in memory, never logged
- Each credential: platform, username, encrypted password, associated customer

### Job Engine
- Database-backed queue (jobs table with status: queued/running/completed/failed)
- Polling worker picks up queued jobs, executes via SenAI MCP tools
- Flow: decrypt credentials -> sign_in -> get tasks -> start_tasks -> poll get_job -> update status
- Respects tier limits (tasks/week for free tier)
- Priority queue: Pro jobs run before Basic/Free

### Admin Panel
- Customer list: view all, set tiers, set expiry, view usage
- Code generator: create access codes (tier, duration, single-use or multi-use)
- Job monitor: all jobs across all customers, cancel/retry
- Platform status: live SenAI platform status
- Slot usage: current SenAI slot utilization

### Scheduling
- Pro users set weekly schedules per connected account
- Stored in database, cron-like (day, hour, minute)
- Worker checks for due schedules and enqueues jobs

## Non-Goals (v1)

- Mobile app
- Discord bot integration
- Real-time websockets (polling is fine for v1)
- Referral system
- Email notifications
- Two-factor auth

## Approaches Considered

**A. Full-stack Next.js monolith (chosen)** — Everything in one app. Simplest to build and deploy. Job processing shares the process with the web app, which is fine at early scale.

**B. Next.js + separate worker** — More robust under load but premature for a new service. Can split later.

**C. Next.js + Discord bot backend** — Over-engineered for v1. SenAI's Discord integration is a nice-to-have, not a foundation.
