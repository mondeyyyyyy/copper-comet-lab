import { db } from "./db";

interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

async function sendEmail(payload: EmailPayload): Promise<boolean> {
  const apiKey = process.env.EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM ?? "contrail <noreply@contrail.uk>";

  if (!apiKey) {
    console.log("[email] no EMAIL_API_KEY set, logging instead:", payload.subject, "→", payload.to);
    return false;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [payload.to], subject: payload.subject, text: payload.text, html: payload.html }),
  });

  if (!res.ok) {
    console.error("[email] send failed:", res.status, await res.text());
    return false;
  }
  return true;
}

export async function notifyJobComplete(userId: string, platform: string, status: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
  if (!user) return;

  const name = user.name ?? "there";
  const emoji = status === "COMPLETED" ? "done" : "failed";

  await sendEmail({
    to: user.email,
    subject: `${platform} job ${emoji}`,
    text: `hey ${name}, your ${platform} job just ${emoji}. check your dashboard for details.`,
    html: `<div style="font-family:monospace;padding:20px"><p>hey ${name},</p><p>your <b>${platform}</b> job just <b>${emoji}</b>.</p><p><a href="${process.env.NEXTAUTH_URL}/dashboard/jobs">check dashboard</a></p><p>— contrail</p></div>`,
  });
}

export async function notifyPaymentConfirmed(userId: string, tier: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
  if (!user) return;

  const name = user.name ?? "there";

  await sendEmail({
    to: user.email,
    subject: `you're on ${tier}`,
    text: `hey ${name}, payment confirmed — you're now on ${tier}. everything's unlocked.`,
    html: `<div style="font-family:monospace;padding:20px"><p>hey ${name},</p><p>payment confirmed — you're now on <b>${tier}</b>.</p><p>everything's unlocked.</p><p><a href="${process.env.NEXTAUTH_URL}/dashboard">go to dashboard</a></p><p>— contrail</p></div>`,
  });
}

export async function notifyDueDateWarning(userId: string, platform: string, dueDate: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
  if (!user) return;

  const name = user.name ?? "there";

  await sendEmail({
    to: user.email,
    subject: `${platform} homework due soon`,
    text: `hey ${name}, you've got ${platform} homework due ${dueDate}. might want to run a job if you haven't already.`,
    html: `<div style="font-family:monospace;padding:20px"><p>hey ${name},</p><p>you've got <b>${platform}</b> homework due <b>${dueDate}</b>.</p><p>might want to run a job if you haven't already.</p><p><a href="${process.env.NEXTAUTH_URL}/dashboard/jobs">run a job</a></p><p>— contrail</p></div>`,
  });
}

export async function notifyAccountHealthIssue(userId: string, platform: string, issue: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
  if (!user) return;

  await sendEmail({
    to: user.email,
    subject: `${platform} account issue`,
    text: `hey ${user.name ?? "there"}, your ${platform} account has an issue: ${issue}. might need to re-link it.`,
    html: `<div style="font-family:monospace;padding:20px"><p>hey ${user.name ?? "there"},</p><p>your <b>${platform}</b> account has an issue: ${issue}</p><p>might need to re-link it.</p><p><a href="${process.env.NEXTAUTH_URL}/dashboard/accounts">check accounts</a></p><p>— contrail</p></div>`,
  });
}
