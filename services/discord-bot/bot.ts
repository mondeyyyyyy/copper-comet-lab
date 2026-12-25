import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  type ChatInputCommandInteraction,
  type ButtonInteraction,
  type StringSelectMenuInteraction,
  SlashCommandBuilder,
  Collection,
} from "discord.js";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const BRAND = { color: 0x6366f1 as const, name: "Delta", icon: "https://getdelta.uk/icon.png" };

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

const ADMIN_IDS = (process.env.ADMIN_DISCORD_IDS ?? "").split(",").map((s) => s.trim());

// ── Helpers ──

async function getUserByDiscord(discordId: string) {
  return prisma.user.findFirst({ where: { discordId } });
}

function requireLinked(interaction: ChatInputCommandInteraction | ButtonInteraction | StringSelectMenuInteraction) {
  return getUserByDiscord(interaction.user.id);
}

function tierEmoji(tier: string) {
  return tier === "PRO" ? "👑" : tier === "BASIC" ? "⭐" : tier === "TRIAL" ? "🆓" : "❌";
}

function statusEmoji(status: string) {
  return status === "COMPLETED" ? "✅" : status === "RUNNING" ? "🔄" : status === "QUEUED" ? "⏳" : status === "FAILED" ? "❌" : status === "PAUSED" ? "⏸️" : "❓";
}

// ── Slash Commands ──

const commands = [
  new SlashCommandBuilder().setName("link").setDescription("Link your Discord to your Delta account").addStringOption((o) => o.setName("email").setDescription("Your Delta email").setRequired(true)).addStringOption((o) => o.setName("password").setDescription("Your Delta password").setRequired(true)),
  new SlashCommandBuilder().setName("dashboard").setDescription("View your Delta dashboard"),
  new SlashCommandBuilder().setName("accounts").setDescription("List your connected platform accounts"),
  new SlashCommandBuilder().setName("jobs").setDescription("View recent jobs"),
  new SlashCommandBuilder().setName("run").setDescription("Start a job on a platform").addStringOption((o) => o.setName("platform").setDescription("Platform key (e.g. maths)").setRequired(true)).addStringOption((o) => o.setName("task").setDescription("Task type").setRequired(false)),
  new SlashCommandBuilder().setName("runall").setDescription("Run all connected platforms"),
  new SlashCommandBuilder().setName("schedules").setDescription("View your schedules"),
  new SlashCommandBuilder().setName("calendar").setDescription("View upcoming homework deadlines"),
  new SlashCommandBuilder().setName("stats").setDescription("View your stats"),
  new SlashCommandBuilder().setName("settings").setDescription("View or toggle settings").addStringOption((o) => o.setName("toggle").setDescription("Toggle a setting (holiday, exam, classroom)").setRequired(false)),
  new SlashCommandBuilder().setName("redeem").setDescription("Redeem an access code").addStringOption((o) => o.setName("code").setDescription("Access code").setRequired(true)),
  new SlashCommandBuilder().setName("solver").setDescription("Ask the AI solver a question").addStringOption((o) => o.setName("question").setDescription("Your question").setRequired(true)).addAttachmentOption((o) => o.setName("photo").setDescription("Upload a photo of the question").setRequired(false)),
  new SlashCommandBuilder().setName("status").setDescription("View Delta platform status"),
  new SlashCommandBuilder().setName("referral").setDescription("Get your referral code"),
  new SlashCommandBuilder().setName("admin").setDescription("Admin commands (admin only)").addSubcommand((s) => s.setName("stats").setDescription("Platform stats")).addSubcommand((s) => s.setName("capacity").setDescription("SenAI capacity")).addSubcommand((s) => s.setName("codes").setDescription("Generate access codes").addStringOption((o) => o.setName("tier").setDescription("BASIC or PRO").setRequired(true)).addIntegerOption((o) => o.setName("days").setDescription("Duration in days").setRequired(true)).addIntegerOption((o) => o.setName("count").setDescription("Number of codes").setRequired(false))),
];

// ── Command Handlers ──

async function handleLink(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const email = i.options.getString("email", true);
  const password = i.options.getString("password", true);

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) return i.editReply("No Delta account found with that email.");

  const bcrypt = await import("bcryptjs");
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return i.editReply("Invalid password.");

  if (user.discordId && user.discordId !== i.user.id) return i.editReply("This account is already linked to another Discord user.");

  await prisma.user.update({ where: { id: user.id }, data: { discordId: i.user.id } });
  return i.editReply(`✅ Linked! Your account (${tierEmoji(user.tier)} ${user.tier}) is now connected.`);
}

async function handleDashboard(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const [jobCount, accountCount, scheduleCount] = await Promise.all([
    prisma.job.count({ where: { userId: user.id } }),
    prisma.connectedAccount.count({ where: { userId: user.id } }),
    prisma.schedule.count({ where: { userId: user.id } }),
  ]);

  const recentJobs = await prisma.job.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const hoursSaved = await prisma.job.aggregate({
    where: { userId: user.id, status: "COMPLETED" },
    _sum: { hoursSaved: true },
  });

  const embed = new EmbedBuilder()
    .setTitle("📊 Delta Dashboard")
    .setColor(BRAND.color)
    .addFields(
      { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
      { name: "Accounts", value: `${accountCount}`, inline: true },
      { name: "Schedules", value: `${scheduleCount}`, inline: true },
      { name: "Total Jobs", value: `${jobCount}`, inline: true },
      { name: "Hours Saved", value: `${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`, inline: true },
      { name: "Holiday Mode", value: user.holidayMode ? "🏖️ On" : "Off", inline: true },
      { name: "Exam Mode", value: user.examMode ? "📝 On" : "Off", inline: true },
    );

  if (recentJobs.length) {
    embed.addFields({
      name: "Recent Jobs",
      value: recentJobs.map((j) => `${statusEmoji(j.status)} **${j.platform}** — ${j.status}`).join("\n"),
    });
  }

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_runall").setLabel("Run All").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("btn_toggle_holiday").setLabel(user.holidayMode ? "Holiday Off" : "Holiday On").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("btn_toggle_exam").setLabel(user.examMode ? "Exam Off" : "Exam On").setStyle(ButtonStyle.Secondary),
  );

  return i.reply({ embeds: [embed], components: [row] });
}

async function handleAccounts(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
  if (!accounts.length) return i.reply({ content: "No connected accounts. Add them on the web dashboard.", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("🔗 Connected Accounts")
    .setColor(BRAND.color)
    .setDescription(accounts.map((a) => `**${a.platform}** — ${a.nickname ?? "unnamed"} ${a.favourite ? "⭐" : ""}`).join("\n"));

  return i.reply({ embeds: [embed] });
}

async function handleJobs(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const jobs = await prisma.job.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  if (!jobs.length) return i.reply({ content: "No jobs yet.", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("📋 Recent Jobs")
    .setColor(BRAND.color)
    .setDescription(
      jobs.map((j) => `${statusEmoji(j.status)} **${j.platform}** (${j.task}) — ${j.status}${j.hoursSaved ? ` — ${j.hoursSaved.toFixed(1)}h saved` : ""}`).join("\n"),
    );

  return i.reply({ embeds: [embed] });
}

async function handleRun(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  if (user.holidayMode) return i.reply({ content: "🏖️ Holiday mode is on. Turn it off first.", ephemeral: true });
  if (user.examMode) return i.reply({ content: "📝 Exam mode is on. Turn it off first.", ephemeral: true });

  const platform = i.options.getString("platform", true);
  const task = i.options.getString("task") ?? "all";

  const account = await prisma.connectedAccount.findFirst({
    where: { userId: user.id, platform },
  });
  if (!account) return i.reply({ content: `No connected account for **${platform}**`, ephemeral: true });

  const job = await prisma.job.create({
    data: { userId: user.id, accountId: account.id, platform, task, status: "QUEUED", priority: 0, rush: false },
  });

  await prisma.activityLog.create({
    data: { userId: user.id, action: "JOB_CREATED", details: { jobId: job.id, platform, task, source: "discord" } },
  });

  return i.reply({ content: `✅ Job queued for **${platform}** (${task}) — ID: \`${job.id.slice(-8)}\`` });
}

async function handleRunAll(i: ChatInputCommandInteraction | ButtonInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  if (user.holidayMode) return i.reply({ content: "🏖️ Holiday mode is on.", ephemeral: true });
  if (user.examMode) return i.reply({ content: "📝 Exam mode is on.", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
  if (!accounts.length) return i.reply({ content: "No connected accounts.", ephemeral: true });

  const jobs = await Promise.all(
    accounts.map((acc) =>
      prisma.job.create({
        data: { userId: user.id, accountId: acc.id, platform: acc.platform, task: "all", status: "QUEUED", priority: 0, rush: false },
      }),
    ),
  );

  await prisma.activityLog.create({
    data: { userId: user.id, action: "RUN_ALL", details: { jobCount: jobs.length, source: "discord" } },
  });

  return i.reply({ content: `✅ Queued **${jobs.length}** jobs across all platforms` });
}

async function handleSchedules(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const schedules = await prisma.schedule.findMany({ where: { userId: user.id } });
  if (!schedules.length) return i.reply({ content: "No schedules. Set them up on the web dashboard.", ephemeral: true });

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const embed = new EmbedBuilder()
    .setTitle("📅 Schedules")
    .setColor(BRAND.color)
    .setDescription(
      schedules.map((s) => `${s.enabled ? "🟢" : "🔴"} **${s.platform}** — ${days[s.dayOfWeek]} at ${s.timeOfDay}`).join("\n"),
    );

  return i.reply({ embeds: [embed] });
}

async function handleCalendar(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const events = await prisma.calendarEvent.findMany({
    where: { userId: user.id, dueDate: { gte: new Date() } },
    orderBy: { dueDate: "asc" },
    take: 10,
  });

  if (!events.length) return i.reply({ content: "No upcoming deadlines 🎉", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("📆 Upcoming Deadlines")
    .setColor(BRAND.color)
    .setDescription(
      events.map((e) => {
        const due = e.dueDate!;
        const diff = Math.ceil((due.getTime() - Date.now()) / 86400000);
        const urgency = diff <= 1 ? "🔴" : diff <= 3 ? "🟡" : "🟢";
        return `${urgency} **${e.title}** — ${due.toLocaleDateString("en-GB")} (${diff}d)`;
      }).join("\n"),
    );

  return i.reply({ embeds: [embed] });
}

async function handleStats(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const [total, completed, failed, hoursSaved] = await Promise.all([
    prisma.job.count({ where: { userId: user.id } }),
    prisma.job.count({ where: { userId: user.id, status: "COMPLETED" } }),
    prisma.job.count({ where: { userId: user.id, status: "FAILED" } }),
    prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } }),
  ]);

  const rate = total > 0 ? ((completed / total) * 100).toFixed(0) : "0";

  const embed = new EmbedBuilder()
    .setTitle("📈 Your Stats")
    .setColor(BRAND.color)
    .addFields(
      { name: "Total Jobs", value: `${total}`, inline: true },
      { name: "Completed", value: `${completed}`, inline: true },
      { name: "Failed", value: `${failed}`, inline: true },
      { name: "Success Rate", value: `${rate}%`, inline: true },
      { name: "Hours Saved", value: `${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`, inline: true },
      { name: "Credits", value: `${user.credits}`, inline: true },
    );

  return i.reply({ embeds: [embed] });
}

async function handleSettings(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const toggle = i.options.getString("toggle");

  if (toggle) {
    const field = toggle === "holiday" ? "holidayMode" : toggle === "exam" ? "examMode" : toggle === "classroom" ? "classroomEnabled" : null;
    if (!field) return i.reply({ content: "Invalid toggle. Use: holiday, exam, classroom", ephemeral: true });

    const current = user[field as keyof typeof user] as boolean;
    await prisma.user.update({ where: { id: user.id }, data: { [field]: !current } });
    return i.reply({ content: `${field === "holidayMode" ? "🏖️" : field === "examMode" ? "📝" : "📚"} **${toggle}** is now **${!current ? "on" : "off"}**` });
  }

  const embed = new EmbedBuilder()
    .setTitle("⚙️ Settings")
    .setColor(BRAND.color)
    .addFields(
      { name: "Holiday Mode", value: user.holidayMode ? "🏖️ On" : "Off", inline: true },
      { name: "Exam Mode", value: user.examMode ? "📝 On" : "Off", inline: true },
      { name: "Classroom", value: user.classroomEnabled ? "📚 On" : "Off", inline: true },
      { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
      { name: "Credits", value: `${user.credits}`, inline: true },
    );

  return i.reply({ embeds: [embed] });
}

async function handleRedeem(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await requireLinked(i);
  if (!user) return i.editReply("Link your account first with `/link`");

  const codeStr = i.options.getString("code", true).toUpperCase();
  const code = await prisma.accessCode.findUnique({ where: { code: codeStr } });

  if (!code) return i.editReply("Invalid code.");
  if (code.uses >= code.maxUses) return i.editReply("Code fully redeemed.");
  if (code.expiresAt && code.expiresAt < new Date()) return i.editReply("Code expired.");

  const newExpiry = new Date();
  newExpiry.setDate(newExpiry.getDate() + code.durationDays);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        tier: code.tier,
        tierExpiresAt: newExpiry,
        ...(code.type === "CREDIT" && code.creditAmount ? { credits: { increment: code.creditAmount } } : {}),
      },
    }),
    prisma.accessCode.update({
      where: { id: code.id },
      data: { uses: { increment: 1 }, redeemedAt: new Date(), redeemedById: user.id },
    }),
  ]);

  return i.editReply(`🎉 Code redeemed! You now have **${code.tier}** for ${code.durationDays} days.`);
}

async function handleSolver(i: ChatInputCommandInteraction) {
  await i.deferReply();
  const user = await requireLinked(i);
  if (!user) return i.editReply("Link your account first with `/link`");

  const question = i.options.getString("question", true);
  const photo = i.options.getAttachment("photo");

  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) return i.editReply("AI solver not configured.");

  const messages: Array<{ role: string; content: unknown }> = [];
  const content: Array<{ type: string; [key: string]: unknown }> = [{ type: "text", text: question }];

  if (photo) {
    content.unshift({
      type: "image",
      source: { type: "url", url: photo.url },
    });
  }

  messages.push({ role: "user", content });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2048,
      system: "You are helping a GCSE student with homework. Give clear, step-by-step answers at a GCSE level. If shown a photo of a question, solve it completely.",
      messages,
    }),
  });

  if (!res.ok) return i.editReply("Solver failed. Try again later.");
  const data = await res.json();
  const answer = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "No answer generated.";

  const truncated = answer.length > 4000 ? answer.slice(0, 4000) + "..." : answer;

  const embed = new EmbedBuilder()
    .setTitle("🧠 AI Solver")
    .setColor(BRAND.color)
    .setDescription(truncated)
    .setFooter({ text: "Powered by Delta" });

  return i.editReply({ embeds: [embed] });
}

async function handleStatus(i: ChatInputCommandInteraction) {
  const platforms = [
    "maths", "reader", "science", "learning", "bedrock", "mathswatch",
    "tassomai", "century", "educake", "carousel", "languagenut", "drfrost",
    "sentencebuilders", "activehub", "kayscience", "uplearn", "smartrevise",
  ];

  const statuses = await Promise.all(
    platforms.map(async (p) => {
      const recent = await prisma.job.findMany({
        where: { platform: p, createdAt: { gte: new Date(Date.now() - 86400000) } },
        select: { status: true },
      });
      const completed = recent.filter((j) => j.status === "COMPLETED").length;
      const rate = recent.length ? completed / recent.length : 1;
      return { platform: p, status: rate >= 0.9 ? "🟢" : rate >= 0.5 ? "🟡" : "🔴", rate };
    }),
  );

  const embed = new EmbedBuilder()
    .setTitle("🌐 Delta Status")
    .setColor(BRAND.color)
    .setDescription(statuses.map((s) => `${s.status} **${s.platform}** — ${(s.rate * 100).toFixed(0)}%`).join("\n"));

  return i.reply({ embeds: [embed] });
}

async function handleReferral(i: ChatInputCommandInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("🎁 Your Referral Code")
    .setColor(BRAND.color)
    .setDescription(`Share this code with friends:\n\n\`${user.referralCode}\`\n\nThey get a discount, you get credits off your next month!`);

  return i.reply({ embeds: [embed] });
}

async function handleAdmin(i: ChatInputCommandInteraction) {
  if (!ADMIN_IDS.includes(i.user.id)) return i.reply({ content: "Not authorized.", ephemeral: true });

  const sub = i.options.getSubcommand();

  if (sub === "stats") {
    const [users, jobs, activeJobs] = await Promise.all([
      prisma.user.count(),
      prisma.job.count(),
      prisma.job.count({ where: { status: { in: ["QUEUED", "RUNNING"] } } }),
    ]);

    const embed = new EmbedBuilder()
      .setTitle("🛡️ Admin Stats")
      .setColor(0xff6b6b)
      .addFields(
        { name: "Total Users", value: `${users}`, inline: true },
        { name: "Total Jobs", value: `${jobs}`, inline: true },
        { name: "Active Jobs", value: `${activeJobs}`, inline: true },
      );

    return i.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === "capacity") {
    const todayJobs = await prisma.job.count({
      where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    });
    const dailyLimit = 50;
    const pct = ((todayJobs / dailyLimit) * 100).toFixed(0);

    const embed = new EmbedBuilder()
      .setTitle("📊 SenAI Capacity")
      .setColor(todayJobs >= 45 ? 0xff0000 : todayJobs >= 35 ? 0xffaa00 : 0x00ff00)
      .addFields(
        { name: "Today's Jobs", value: `${todayJobs} / ${dailyLimit}`, inline: true },
        { name: "Usage", value: `${pct}%`, inline: true },
      );

    return i.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === "codes") {
    const tier = i.options.getString("tier", true).toUpperCase();
    const days = i.options.getInteger("days", true);
    const count = i.options.getInteger("count") ?? 1;

    if (tier !== "BASIC" && tier !== "PRO") return i.reply({ content: "Tier must be BASIC or PRO", ephemeral: true });

    const codes: string[] = [];
    for (let n = 0; n < count; n++) {
      const code = `DELTA-${tier[0]}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      await prisma.accessCode.create({
        data: { code, tier: tier as "BASIC" | "PRO", durationDays: days, createdBy: "admin-discord" },
      });
      codes.push(code);
    }

    return i.reply({ content: `Generated ${count} code(s):\n${codes.map((c) => `\`${c}\``).join("\n")}`, ephemeral: true });
  }
}

// ── Button Handlers ──

async function handleButton(i: ButtonInteraction) {
  const user = await requireLinked(i);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  if (i.customId === "btn_runall") {
    await handleRunAll(i);
  } else if (i.customId === "btn_toggle_holiday") {
    await prisma.user.update({ where: { id: user.id }, data: { holidayMode: !user.holidayMode } });
    await i.reply({ content: `🏖️ Holiday mode is now **${!user.holidayMode ? "on" : "off"}**`, ephemeral: true });
  } else if (i.customId === "btn_toggle_exam") {
    await prisma.user.update({ where: { id: user.id }, data: { examMode: !user.examMode } });
    await i.reply({ content: `📝 Exam mode is now **${!user.examMode ? "on" : "off"}**`, ephemeral: true });
  }
}

// ── Admin capacity alert (called from cron) ──

export async function sendCapacityAlert(channelId: string, usage: { jobs: number; limit: number }) {
  const channel = await client.channels.fetch(channelId);
  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setTitle("⚠️ Capacity Alert")
    .setColor(0xff0000)
    .setDescription(`SenAI daily jobs: **${usage.jobs}/${usage.limit}**\nConsider buying more capacity.`)
    .setTimestamp();

  await (channel as { send: (opts: unknown) => Promise<void> }).send({ embeds: [embed] });
}

// ── Event Routing ──

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const handlers: Record<string, (i: ChatInputCommandInteraction) => Promise<unknown>> = {
        link: handleLink,
        dashboard: handleDashboard,
        accounts: handleAccounts,
        jobs: handleJobs,
        run: handleRun,
        runall: handleRunAll,
        schedules: handleSchedules,
        calendar: handleCalendar,
        stats: handleStats,
        settings: handleSettings,
        redeem: handleRedeem,
        solver: handleSolver,
        status: handleStatus,
        referral: handleReferral,
        admin: handleAdmin,
      };
      const handler = handlers[interaction.commandName];
      if (handler) await handler(interaction);
    } else if (interaction.isButton()) {
      await handleButton(interaction);
    }
  } catch (err) {
    console.error("Interaction error:", err);
    const reply = { content: "Something went wrong. Try again.", ephemeral: true };
    if (interaction.isRepliable()) {
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply(reply.content).catch(() => {});
      } else {
        await interaction.reply(reply).catch(() => {});
      }
    }
  }
});

// ── Boot ──

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN!);
  await rest.put(Routes.applicationCommands(process.env.DISCORD_CLIENT_ID!), {
    body: commands.map((c) => c.toJSON()),
  });
  console.log("Slash commands registered");
}

client.once("ready", () => {
  console.log(`Delta bot online as ${client.user?.tag}`);
});

async function start() {
  await registerCommands();
  await client.login(process.env.DISCORD_TOKEN!);
}

start().catch(console.error);

export { client, prisma };
