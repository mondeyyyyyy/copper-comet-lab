const WEBHOOK_URL = process.env.DISCORD_ADMIN_WEBHOOK;

interface WebhookEmbed {
  title: string;
  description?: string;
  color: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
}

export async function sendAdminNotification(embed: WebhookEmbed, components?: unknown[]) {
  if (!WEBHOOK_URL) return;

  try {
    await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Contrail",
        embeds: [embed],
        ...(components ? { components } : {}),
      }),
    });
  } catch {}
}

export async function notifyNewPayment(user: { name: string | null; email: string; discordId?: string | null }, payment: { reference: string; tier: string; amount: number; id: string; method?: string }) {
  const isCash = payment.method === "CASH";
  await sendAdminNotification({
    title: isCash ? "CASH PAYMENT REQUESTED" : "NEW PAYMENT SUBMITTED",
    color: isCash ? 0x8b5cf6 : 0xf59e0b,
    fields: [
      { name: "User", value: user.name ?? user.email, inline: true },
      { name: "Tier", value: payment.tier, inline: true },
      { name: "Amount", value: `£${payment.amount}`, inline: true },
      { name: "Method", value: isCash ? "CASH (in person)" : "Bank transfer", inline: true },
      { name: "Reference", value: `\`${payment.reference}\``, inline: true },
      { name: "Discord", value: user.discordId ? `<@${user.discordId}>` : "not linked", inline: true },
      { name: "Confirm", value: `${process.env.NEXTAUTH_URL}/admin/payments?highlight=${payment.id}`, inline: false },
    ],
    footer: { text: isCash ? "confirm once you have the cash in hand" : "check your bank for the reference above" },
  });
}

export async function notifyPaymentAction(action: "confirmed" | "rejected", user: { name: string | null; email: string }, payment: { reference: string; tier: string; amount: number }) {
  const color = action === "confirmed" ? 0x22c55e : 0xef4444;
  await sendAdminNotification({
    title: `PAYMENT ${action.toUpperCase()}`,
    color,
    fields: [
      { name: "User", value: user.name ?? user.email, inline: true },
      { name: "Tier", value: payment.tier, inline: true },
      { name: "Amount", value: `£${payment.amount}`, inline: true },
      { name: "Reference", value: `\`${payment.reference}\``, inline: false },
    ],
  });
}

export async function notifyRoleSync(discordId: string, tier: string) {
  const BOT_API = process.env.DISCORD_BOT_API;
  if (!BOT_API) return;

  try {
    await fetch(`${BOT_API}/sync-role`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.INTERNAL_SECRET}` },
      body: JSON.stringify({ discordId, tier }),
    });
  } catch {}
}
