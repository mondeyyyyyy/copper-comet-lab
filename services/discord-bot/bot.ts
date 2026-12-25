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
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ChatInputCommandInteraction,
  type ButtonInteraction,
  type StringSelectMenuInteraction,
  type ModalSubmitInteraction,
  type Message,
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
} from "discord.js";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const BRAND = { color: 0x6366f1 as const, name: "Delta", icon: "https://getdelta.uk/icon.png" };
const PREFIX = process.env.BOT_PREFIX ?? "?";
const ADMIN_IDS = (process.env.ADMIN_DISCORD_IDS ?? "").split(",").map((s) => s.trim());
const BRIDGE_URL = process.env.SENAI_BRIDGE_URL ?? "http://localhost:3001";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers],
});

// ── Platform definitions ──

const PLATFORMS: Record<string, { name: string; emoji: string; tasks: string[] }> = {
  maths: { name: "Sparx Maths", emoji: "🔢", tasks: ["Compulsory", "XP Boost", "Target", "Independent Learning"] },
  reader: { name: "Sparx Reader", emoji: "📖", tasks: ["Compulsory", "Stretch"] },
  science: { name: "Sparx Science", emoji: "🔬", tasks: ["Compulsory", "Independent Learning"] },
  learning: { name: "Sparx Learning", emoji: "📚", tasks: ["All Assignments", "Overdue Only"] },
  bedrock: { name: "Bedrock Learning", emoji: "🪨", tasks: ["All", "Overdue Only"] },
  mathswatch: { name: "MathsWatch", emoji: "📐", tasks: ["All", "Overdue Only", "This Week"] },
  tassomai: { name: "Tassomai", emoji: "🧪", tasks: ["Daily Goal", "Full Session"] },
  century: { name: "Century Tech", emoji: "💡", tasks: ["Assignments", "Recommended"] },
  educake: { name: "Educake", emoji: "🎂", tasks: ["All Quizzes", "Overdue"] },
  carousel: { name: "Carousel Learning", emoji: "🎠", tasks: ["All", "Priority"] },
  languagenut: { name: "Languagenut", emoji: "🌍", tasks: ["All Assignments"] },
  drfrost: { name: "Dr Frost Maths", emoji: "❄️", tasks: ["All", "Overdue"] },
  sentencebuilders: { name: "Sentence Builders", emoji: "✍️", tasks: ["All Homework"] },
  activehub: { name: "ActiveHub", emoji: "🏃", tasks: ["All Activities"] },
  kayscience: { name: "Kay Science", emoji: "⚗️", tasks: ["All Quizzes"] },
  uplearn: { name: "Up Learn", emoji: "📈", tasks: ["Continue Course"] },
  smartrevise: { name: "Smart Revise", emoji: "🧠", tasks: ["Daily Questions", "Full Test"] },
};

// ── In-memory stores ──

const afkUsers = new Map<string, { message: string; since: Date }>();
const reminders = new Map<string, NodeJS.Timeout>();
const activeSignIns = new Map<string, { userId: string; accountId: string; platform: string; step: string }>();

// ── Helpers ──

async function getUserByDiscord(discordId: string) {
  return prisma.user.findFirst({ where: { discordId } });
}

function tierEmoji(tier: string) {
  return tier === "PRO" ? "👑" : tier === "BASIC" ? "⭐" : tier === "TRIAL" ? "🆓" : "❌";
}

function statusEmoji(status: string) {
  return status === "COMPLETED" ? "✅" : status === "RUNNING" ? "🔄" : status === "QUEUED" ? "⏳" : status === "FAILED" ? "❌" : status === "PAUSED" ? "⏸️" : "❓";
}

function progressBar(pct: number, len = 10) {
  const filled = Math.round((pct / 100) * len);
  return "█".repeat(filled) + "░".repeat(len - filled) + ` ${pct}%`;
}

// ══════════════════════════════════════════════════════════
// SLASH COMMANDS
// ══════════════════════════════════════════════════════════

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
  new SlashCommandBuilder().setName("history").setDescription("View your job history").addIntegerOption((o) => o.setName("days").setDescription("How many days back (default 7)").setRequired(false)),
  new SlashCommandBuilder().setName("setup").setDescription("Set up the Delta channels in this server (admin only)"),
  new SlashCommandBuilder().setName("admin").setDescription("Admin commands").addSubcommand((s) => s.setName("stats").setDescription("Platform stats")).addSubcommand((s) => s.setName("capacity").setDescription("SenAI capacity")).addSubcommand((s) => s.setName("codes").setDescription("Generate access codes").addStringOption((o) => o.setName("tier").setDescription("BASIC or PRO").setRequired(true)).addIntegerOption((o) => o.setName("days").setDescription("Duration in days").setRequired(true)).addIntegerOption((o) => o.setName("count").setDescription("Number of codes").setRequired(false))),
];

// ── Slash Command Handlers ──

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
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const [jobCount, accountCount, scheduleCount] = await Promise.all([
    prisma.job.count({ where: { userId: user.id } }),
    prisma.connectedAccount.count({ where: { userId: user.id } }),
    prisma.schedule.count({ where: { userId: user.id } }),
  ]);

  const recentJobs = await prisma.job.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5 });
  const hoursSaved = await prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } });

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
    embed.addFields({ name: "Recent Jobs", value: recentJobs.map((j) => `${statusEmoji(j.status)} **${j.platform}** — ${j.status}`).join("\n") });
  }

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_runall").setLabel("Run All").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("btn_toggle_holiday").setLabel(user.holidayMode ? "Holiday Off" : "Holiday On").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("btn_toggle_exam").setLabel(user.examMode ? "Exam Off" : "Exam On").setStyle(ButtonStyle.Secondary),
  );

  return i.reply({ embeds: [embed], components: [row] });
}

async function handleAccounts(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
  if (!accounts.length) return i.reply({ content: "No connected accounts. Use the queue channel or web dashboard to add one.", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("🔗 Connected Accounts")
    .setColor(BRAND.color)
    .setDescription(accounts.map((a) => {
      const p = PLATFORMS[a.platform];
      return `${p?.emoji ?? "📦"} **${p?.name ?? a.platform}** — ${a.nickname ?? "unnamed"} ${a.favourite ? "⭐" : ""}`;
    }).join("\n"));

  return i.reply({ embeds: [embed] });
}

async function handleJobs(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const jobs = await prisma.job.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 10 });
  if (!jobs.length) return i.reply({ content: "No jobs yet.", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("📋 Recent Jobs")
    .setColor(BRAND.color)
    .setDescription(jobs.map((j) => {
      const p = PLATFORMS[j.platform];
      const pName = p?.name ?? j.platform;
      const time = `<t:${Math.floor(j.createdAt.getTime() / 1000)}:R>`;
      return `${statusEmoji(j.status)} **${pName}** (${j.task}) — ${j.status} ${time}${j.progress ? ` — ${progressBar(j.progress)}` : ""}`;
    }).join("\n"));

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_runall").setLabel("Run All").setStyle(ButtonStyle.Primary),
  );

  return i.reply({ embeds: [embed], components: [row] });
}

async function handleRun(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });
  if (user.holidayMode) return i.reply({ content: "🏖️ Holiday mode is on. Turn it off first.", ephemeral: true });
  if (user.examMode) return i.reply({ content: "📝 Exam mode is on. Turn it off first.", ephemeral: true });

  const platform = i.options.getString("platform", true);
  const task = i.options.getString("task") ?? "all";

  const account = await prisma.connectedAccount.findFirst({ where: { userId: user.id, platform } });
  if (!account) return i.reply({ content: `No connected account for **${PLATFORMS[platform]?.name ?? platform}**`, ephemeral: true });

  const job = await prisma.job.create({
    data: { userId: user.id, accountId: account.id, platform, task, status: "QUEUED", priority: 0, rush: false },
  });

  await prisma.activityLog.create({
    data: { userId: user.id, action: "JOB_CREATED", details: { jobId: job.id, platform, task, source: "discord" } },
  });

  const p = PLATFORMS[platform];
  const embed = new EmbedBuilder()
    .setTitle(`${p?.emoji ?? "📦"} Job Queued`)
    .setColor(BRAND.color)
    .addFields(
      { name: "Platform", value: p?.name ?? platform, inline: true },
      { name: "Task", value: task, inline: true },
      { name: "ID", value: `\`${job.id.slice(-8)}\``, inline: true },
    );

  return i.reply({ embeds: [embed] });
}

async function handleRunAll(i: ChatInputCommandInteraction | ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });
  if (user.holidayMode) return i.reply({ content: "🏖️ Holiday mode is on.", ephemeral: true });
  if (user.examMode) return i.reply({ content: "📝 Exam mode is on.", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
  if (!accounts.length) return i.reply({ content: "No connected accounts.", ephemeral: true });

  const jobs = await Promise.all(
    accounts.map((acc) => prisma.job.create({
      data: { userId: user.id, accountId: acc.id, platform: acc.platform, task: "all", status: "QUEUED", priority: 0, rush: false },
    })),
  );

  await prisma.activityLog.create({
    data: { userId: user.id, action: "RUN_ALL", details: { jobCount: jobs.length, source: "discord" } },
  });

  const embed = new EmbedBuilder()
    .setTitle("🚀 All Jobs Queued")
    .setColor(BRAND.color)
    .setDescription(jobs.map((j) => {
      const p = PLATFORMS[j.platform];
      return `⏳ ${p?.emoji ?? "📦"} **${p?.name ?? j.platform}**`;
    }).join("\n"))
    .setFooter({ text: `${jobs.length} jobs queued` });

  return i.reply({ embeds: [embed] });
}

async function handleSchedules(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const schedules = await prisma.schedule.findMany({ where: { userId: user.id } });
  if (!schedules.length) return i.reply({ content: "No schedules. Set them up on the web dashboard or use the queue channel.", ephemeral: true });

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const embed = new EmbedBuilder()
    .setTitle("📅 Schedules")
    .setColor(BRAND.color)
    .setDescription(schedules.map((s) => {
      const p = PLATFORMS[s.platform];
      return `${s.enabled ? "🟢" : "🔴"} ${p?.emoji ?? "📦"} **${p?.name ?? s.platform}** — ${days[s.dayOfWeek]} at ${s.timeOfDay}`;
    }).join("\n"))
    .setFooter({ text: `${schedules.length} schedule(s)` });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_toggle_all_schedules").setLabel("Toggle All").setStyle(ButtonStyle.Secondary),
  );

  return i.reply({ embeds: [embed], components: [row] });
}

async function handleCalendar(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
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
    .setDescription(events.map((e) => {
      const due = e.dueDate!;
      const diff = Math.ceil((due.getTime() - Date.now()) / 86400000);
      const urgency = diff <= 1 ? "🔴" : diff <= 3 ? "🟡" : "🟢";
      return `${urgency} **${e.title}** — <t:${Math.floor(due.getTime() / 1000)}:D> (<t:${Math.floor(due.getTime() / 1000)}:R>)`;
    }).join("\n"));

  return i.reply({ embeds: [embed] });
}

async function handleStats(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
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
  const user = await getUserByDiscord(i.user.id);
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

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_toggle_holiday").setLabel(user.holidayMode ? "Holiday Off" : "Holiday On").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("btn_toggle_exam").setLabel(user.examMode ? "Exam Off" : "Exam On").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("btn_toggle_classroom").setLabel(user.classroomEnabled ? "Classroom Off" : "Classroom On").setStyle(ButtonStyle.Secondary),
  );

  return i.reply({ embeds: [embed], components: [row] });
}

async function handleRedeem(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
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
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first with `/link`");

  const question = i.options.getString("question", true);
  const photo = i.options.getAttachment("photo");
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) return i.editReply("AI solver not configured.");

  const content: Array<{ type: string; [key: string]: unknown }> = [{ type: "text", text: question }];
  if (photo) content.unshift({ type: "image", source: { type: "url", url: photo.url } });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2048,
      system: "You are helping a GCSE student with homework. Give clear, step-by-step answers at a GCSE level. If shown a photo of a question, solve it completely.",
      messages: [{ role: "user", content }],
    }),
  });

  if (!res.ok) return i.editReply("Solver failed. Try again later.");
  const data = await res.json();
  const answer = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "No answer generated.";
  const truncated = answer.length > 4000 ? answer.slice(0, 4000) + "..." : answer;

  const embed = new EmbedBuilder().setTitle("🧠 AI Solver").setColor(BRAND.color).setDescription(truncated).setFooter({ text: "Powered by Delta" });
  return i.editReply({ embeds: [embed] });
}

async function handleStatus(i: ChatInputCommandInteraction) {
  const statuses = await Promise.all(
    Object.entries(PLATFORMS).map(async ([key, p]) => {
      const recent = await prisma.job.findMany({ where: { platform: key, createdAt: { gte: new Date(Date.now() - 86400000) } }, select: { status: true } });
      const completed = recent.filter((j) => j.status === "COMPLETED").length;
      const rate = recent.length ? completed / recent.length : 1;
      return { key, name: p.name, emoji: p.emoji, status: rate >= 0.9 ? "🟢" : rate >= 0.5 ? "🟡" : "🔴", rate };
    }),
  );

  const embed = new EmbedBuilder()
    .setTitle("🌐 Delta Status")
    .setColor(BRAND.color)
    .setDescription(statuses.map((s) => `${s.status} ${s.emoji} **${s.name}** — ${(s.rate * 100).toFixed(0)}%`).join("\n"))
    .setTimestamp();
  return i.reply({ embeds: [embed] });
}

async function handleReferral(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("🎁 Your Referral Code")
    .setColor(BRAND.color)
    .setDescription(`Share this code with friends:\n\n\`${user.referralCode}\`\n\nThey get a discount, you get credits off your next month!`);
  return i.reply({ embeds: [embed] });
}

async function handleHistory(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const days = i.options.getInteger("days") ?? 7;
  const since = new Date(Date.now() - days * 86400000);

  const jobs = await prisma.job.findMany({
    where: { userId: user.id, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const hoursSaved = await prisma.job.aggregate({
    where: { userId: user.id, status: "COMPLETED", createdAt: { gte: since } },
    _sum: { hoursSaved: true },
  });

  const embed = new EmbedBuilder()
    .setTitle(`📜 History — Last ${days} Days`)
    .setColor(BRAND.color)
    .setDescription(
      `**Hours saved this week:** ${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h\n\n` +
      (jobs.length ? jobs.map((j) => {
        const p = PLATFORMS[j.platform];
        return `${statusEmoji(j.status)} ${p?.emoji ?? "📦"} **${p?.name ?? j.platform}** (${j.task}) — <t:${Math.floor(j.createdAt.getTime() / 1000)}:R>`;
      }).join("\n") : "No jobs in this period."),
    );
  return i.reply({ embeds: [embed] });
}

async function handleAdmin(i: ChatInputCommandInteraction) {
  if (!ADMIN_IDS.includes(i.user.id)) return i.reply({ content: "Not authorized.", ephemeral: true });

  const sub = i.options.getSubcommand();

  if (sub === "stats") {
    const [users, jobs, activeJobs, todayJobs] = await Promise.all([
      prisma.user.count(),
      prisma.job.count(),
      prisma.job.count({ where: { status: { in: ["QUEUED", "RUNNING"] } } }),
      prisma.job.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    ]);

    const embed = new EmbedBuilder()
      .setTitle("🛡️ Admin Stats")
      .setColor(0xff6b6b)
      .addFields(
        { name: "Total Users", value: `${users}`, inline: true },
        { name: "Total Jobs", value: `${jobs}`, inline: true },
        { name: "Active Jobs", value: `${activeJobs}`, inline: true },
        { name: "Today's Jobs", value: `${todayJobs}`, inline: true },
      );
    return i.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === "capacity") {
    const todayJobs = await prisma.job.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } });
    const dailyLimit = 50;
    const pct = ((todayJobs / dailyLimit) * 100).toFixed(0);

    const embed = new EmbedBuilder()
      .setTitle("📊 SenAI Capacity")
      .setColor(todayJobs >= 45 ? 0xff0000 : todayJobs >= 35 ? 0xffaa00 : 0x00ff00)
      .addFields(
        { name: "Today's Jobs", value: `${todayJobs} / ${dailyLimit}`, inline: true },
        { name: "Usage", value: `${progressBar(parseInt(pct))}`, inline: true },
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
      await prisma.accessCode.create({ data: { code, tier: tier as "BASIC" | "PRO", durationDays: days, createdBy: "admin-discord" } });
      codes.push(code);
    }

    return i.reply({ content: `Generated ${count} code(s):\n${codes.map((c) => `\`${c}\``).join("\n")}`, ephemeral: true });
  }
}

// ══════════════════════════════════════════════════════════
// CHANNEL-BASED QUEUE SYSTEM (SenAI-style)
// ══════════════════════════════════════════════════════════

async function handleSetup(i: ChatInputCommandInteraction) {
  if (!ADMIN_IDS.includes(i.user.id)) return i.reply({ content: "Not authorized.", ephemeral: true });
  await i.deferReply({ ephemeral: true });

  const guild = i.guild;
  if (!guild) return i.editReply("Must be used in a server.");

  const category = await guild.channels.create({
    name: "Delta",
    type: ChannelType.GuildCategory,
  });

  const queueChannel = await guild.channels.create({
    name: "🔄﹕delta-queue",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  const statusChannel = await guild.channels.create({
    name: "📊﹕platform-status",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  const logsChannel = await guild.channels.create({
    name: "📋﹕job-logs",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  await guild.channels.create({
    name: "💬﹕general",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  await guild.channels.create({
    name: "📘﹕support-ticket",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  await guild.channels.create({
    name: "⭐﹕reviews",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  await guild.channels.create({
    name: "📢﹕announcements",
    type: ChannelType.GuildText,
    parent: category.id,
  });

  // Send the queue panel embed
  const queueEmbed = new EmbedBuilder()
    .setTitle("🔄 Delta Learning Platform")
    .setDescription("**Done before you wake up.**\n\nConnect your learning platform account and let Delta handle the rest.\n\n> Press **New Login** to add a platform account\n> Press **Join Queue** to start tasks on a saved account\n> Press **My Jobs** to see your active & recent jobs")
    .setColor(BRAND.color)
    .setFooter({ text: "Delta • Your homework, handled." });

  const queueRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("queue_new_login").setLabel("New Login").setStyle(ButtonStyle.Primary).setEmoji("🔑"),
    new ButtonBuilder().setCustomId("queue_join").setLabel("Join Queue").setStyle(ButtonStyle.Success).setEmoji("▶️"),
    new ButtonBuilder().setCustomId("queue_my_jobs").setLabel("My Jobs").setStyle(ButtonStyle.Secondary).setEmoji("📋"),
    new ButtonBuilder().setCustomId("queue_my_schedules").setLabel("Schedules").setStyle(ButtonStyle.Secondary).setEmoji("📅"),
  );

  const queueRow2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("queue_run_all").setLabel("Run All").setStyle(ButtonStyle.Danger).setEmoji("🚀"),
    new ButtonBuilder().setCustomId("queue_settings").setLabel("Settings").setStyle(ButtonStyle.Secondary).setEmoji("⚙️"),
    new ButtonBuilder().setCustomId("queue_history").setLabel("History").setStyle(ButtonStyle.Secondary).setEmoji("📜"),
  );

  await queueChannel.send({ embeds: [queueEmbed], components: [queueRow, queueRow2] });

  // Send status panel
  const statusEmbed = new EmbedBuilder()
    .setTitle("🌐 Platform Status")
    .setDescription(Object.entries(PLATFORMS).map(([, p]) => `🟢 ${p.emoji} **${p.name}** — 100%`).join("\n"))
    .setColor(BRAND.color)
    .setTimestamp()
    .setFooter({ text: "Auto-updates every 5 minutes" });

  await statusChannel.send({ embeds: [statusEmbed] });

  await i.editReply(`✅ Delta channels created!\n- ${queueChannel}\n- ${statusChannel}\n- ${logsChannel}`);
}

// ── Queue button handlers ──

async function handleQueueNewLogin(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your Delta account first with `/link`", ephemeral: true });
  if (user.tier === "EXPIRED") return i.reply({ content: "❌ Your subscription has expired. Redeem a code with `/redeem`", ephemeral: true });

  const platformOptions = Object.entries(PLATFORMS).map(([key, p]) =>
    new StringSelectMenuOptionBuilder().setLabel(p.name).setValue(key).setEmoji(p.emoji),
  );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("queue_select_platform")
      .setPlaceholder("Select a platform...")
      .addOptions(platformOptions.slice(0, 25)),
  );

  await i.reply({ content: "**Select a platform to sign in to:**", components: [row], ephemeral: true });
}

async function handleQueuePlatformSelect(i: StringSelectMenuInteraction) {
  const platform = i.values[0];
  const p = PLATFORMS[platform];
  if (!p) return i.reply({ content: "Invalid platform.", ephemeral: true });

  const modal = new ModalBuilder()
    .setCustomId(`login_modal_${platform}`)
    .setTitle(`Sign in to ${p.name}`);

  const usernameInput = new TextInputBuilder()
    .setCustomId("login_username")
    .setLabel("Username / Email")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Enter your platform username")
    .setRequired(true);

  const passwordInput = new TextInputBuilder()
    .setCustomId("login_password")
    .setLabel("Password")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Enter your platform password")
    .setRequired(true);

  const nicknameInput = new TextInputBuilder()
    .setCustomId("login_nickname")
    .setLabel("Nickname (optional)")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("A name to remember this account by")
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(usernameInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(passwordInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(nicknameInput),
  );

  await i.showModal(modal);
}

async function handleLoginModal(i: ModalSubmitInteraction) {
  const platform = i.customId.replace("login_modal_", "");
  const username = i.fields.getTextInputValue("login_username");
  const password = i.fields.getTextInputValue("login_password");
  const nickname = i.fields.getTextInputValue("login_nickname") || null;

  await i.deferReply({ ephemeral: true });

  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first.");

  const existing = await prisma.connectedAccount.findFirst({ where: { userId: user.id, platform } });
  if (existing) return i.editReply(`You already have a **${PLATFORMS[platform]?.name}** account connected. Remove it first on the dashboard.`);

  const { encrypt } = await import("../../src/lib/crypto.js");
  const encUsername = encrypt(username, user.id);
  const encPassword = encrypt(password, user.id);

  const account = await prisma.connectedAccount.create({
    data: { userId: user.id, platform, encryptedUsername: encUsername, encryptedPassword: encPassword, nickname },
  });

  const p = PLATFORMS[platform];

  const embed = new EmbedBuilder()
    .setTitle(`${p?.emoji} Account Connected`)
    .setColor(0x00ff00)
    .addFields(
      { name: "Platform", value: p?.name ?? platform, inline: true },
      { name: "Username", value: username.slice(0, 3) + "******", inline: true },
      { name: "Nickname", value: nickname ?? "none", inline: true },
    )
    .setFooter({ text: "Your credentials are encrypted. Delta never stores them in plain text." });

  // Show task picker
  const taskOptions = (p?.tasks ?? ["All"]).map((t) =>
    new StringSelectMenuOptionBuilder().setLabel(t).setValue(`${account.id}::${t}`),
  );

  const taskRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("queue_pick_task")
      .setPlaceholder("Pick a task to run now (optional)")
      .addOptions(taskOptions),
  );

  const skipRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("queue_skip_task").setLabel("Skip — just save the account").setStyle(ButtonStyle.Secondary),
  );

  await i.editReply({ embeds: [embed], components: [taskRow, skipRow] });
}

async function handleQueueJoin(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });
  if (user.tier === "EXPIRED") return i.reply({ content: "❌ Subscription expired.", ephemeral: true });
  if (user.holidayMode) return i.reply({ content: "🏖️ Holiday mode is on. Turn it off in settings.", ephemeral: true });
  if (user.examMode) return i.reply({ content: "📝 Exam mode is on.", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
  if (!accounts.length) return i.reply({ content: "No connected accounts. Press **New Login** first.", ephemeral: true });

  const options = accounts.map((a) => {
    const p = PLATFORMS[a.platform];
    return new StringSelectMenuOptionBuilder()
      .setLabel(`${p?.name ?? a.platform}${a.nickname ? ` (${a.nickname})` : ""}`)
      .setValue(a.id)
      .setEmoji(p?.emoji ?? "📦");
  });

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("queue_select_account")
      .setPlaceholder("Select an account to run...")
      .addOptions(options.slice(0, 25)),
  );

  await i.reply({ content: "**Select an account to start tasks on:**", components: [row], ephemeral: true });
}

async function handleQueueAccountSelect(i: StringSelectMenuInteraction) {
  const accountId = i.values[0];
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) return i.reply({ content: "Account not found.", ephemeral: true });

  const p = PLATFORMS[account.platform];
  const taskOptions = (p?.tasks ?? ["All"]).map((t) =>
    new StringSelectMenuOptionBuilder().setLabel(t).setValue(`${accountId}::${t}`),
  );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("queue_pick_task")
      .setPlaceholder("Pick a task...")
      .addOptions(taskOptions),
  );

  await i.update({ content: `**${p?.emoji} ${p?.name}** — Pick a task:`, components: [row] });
}

async function handleQueuePickTask(i: StringSelectMenuInteraction) {
  const [accountId, task] = i.values[0].split("::");
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) return i.reply({ content: "Account not found.", ephemeral: true });

  const job = await prisma.job.create({
    data: { userId: user.id, accountId: account.id, platform: account.platform, task, status: "QUEUED", priority: 0, rush: false },
  });

  await prisma.activityLog.create({
    data: { userId: user.id, action: "JOB_CREATED", details: { jobId: job.id, platform: account.platform, task, source: "discord-queue" } },
  });

  const p = PLATFORMS[account.platform];

  const embed = new EmbedBuilder()
    .setTitle(`${p?.emoji} Job Queued`)
    .setColor(BRAND.color)
    .addFields(
      { name: "Platform", value: p?.name ?? account.platform, inline: true },
      { name: "Task", value: task, inline: true },
      { name: "Position", value: "Processing...", inline: true },
    )
    .setFooter({ text: `Job ID: ${job.id.slice(-8)} • Progress updates in your DMs` });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`job_cancel_${job.id}`).setLabel("Cancel").setStyle(ButtonStyle.Danger),
  );

  await i.update({ content: "", embeds: [embed], components: [row] });

  // DM the user
  try {
    await i.user.send({ embeds: [new EmbedBuilder().setTitle(`${p?.emoji} Job Started`).setColor(BRAND.color).setDescription(`**${p?.name}** — ${task}\nYou'll get progress updates here.`)] });
  } catch { /* DMs disabled */ }
}

async function handleQueueMyJobs(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const activeJobs = await prisma.job.findMany({
    where: { userId: user.id, status: { in: ["QUEUED", "RUNNING"] } },
    orderBy: { createdAt: "asc" },
  });

  const recentJobs = await prisma.job.findMany({
    where: { userId: user.id, status: { in: ["COMPLETED", "FAILED"] } },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  let desc = "";

  if (activeJobs.length) {
    desc += "**Active:**\n" + activeJobs.map((j) => {
      const p = PLATFORMS[j.platform];
      return `${statusEmoji(j.status)} ${p?.emoji} **${p?.name}** (${j.task})${j.progress ? ` — ${progressBar(j.progress)}` : ""}`;
    }).join("\n") + "\n\n";
  }

  if (recentJobs.length) {
    desc += "**Recent:**\n" + recentJobs.map((j) => {
      const p = PLATFORMS[j.platform];
      return `${statusEmoji(j.status)} ${p?.emoji} **${p?.name}** (${j.task}) — <t:${Math.floor(j.createdAt.getTime() / 1000)}:R>`;
    }).join("\n");
  }

  if (!desc) desc = "No jobs yet. Press **Join Queue** to start!";

  const embed = new EmbedBuilder().setTitle("📋 Your Jobs").setColor(BRAND.color).setDescription(desc);
  await i.reply({ embeds: [embed], ephemeral: true });
}

async function handleQueueHistory(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const since = new Date(Date.now() - 7 * 86400000);
  const jobs = await prisma.job.findMany({ where: { userId: user.id, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 15 });
  const hoursSaved = await prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED", createdAt: { gte: since } }, _sum: { hoursSaved: true } });

  const embed = new EmbedBuilder()
    .setTitle("📜 History — Last 7 Days")
    .setColor(BRAND.color)
    .setDescription(
      `**Hours saved:** ${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h\n\n` +
      (jobs.length ? jobs.map((j) => {
        const p = PLATFORMS[j.platform];
        return `${statusEmoji(j.status)} ${p?.emoji} **${p?.name}** (${j.task}) — <t:${Math.floor(j.createdAt.getTime() / 1000)}:R>`;
      }).join("\n") : "No jobs this week."),
    );
  await i.reply({ embeds: [embed], ephemeral: true });
}

async function handleQueueSettings(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("⚙️ Quick Settings")
    .setColor(BRAND.color)
    .addFields(
      { name: "Holiday Mode", value: user.holidayMode ? "🏖️ On" : "Off", inline: true },
      { name: "Exam Mode", value: user.examMode ? "📝 On" : "Off", inline: true },
      { name: "Classroom", value: user.classroomEnabled ? "📚 On" : "Off", inline: true },
      { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
    );

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_toggle_holiday").setLabel(user.holidayMode ? "Holiday Off" : "Holiday On").setStyle(user.holidayMode ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder().setCustomId("btn_toggle_exam").setLabel(user.examMode ? "Exam Off" : "Exam On").setStyle(user.examMode ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder().setCustomId("btn_toggle_classroom").setLabel(user.classroomEnabled ? "Classroom Off" : "Classroom On").setStyle(user.classroomEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
  );

  await i.reply({ embeds: [embed], components: [row], ephemeral: true });
}

async function handleJobCancel(i: ButtonInteraction, jobId: string) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const job = await prisma.job.findFirst({ where: { id: jobId, userId: user.id } });
  if (!job) return i.reply({ content: "Job not found.", ephemeral: true });
  if (job.status === "COMPLETED" || job.status === "FAILED") return i.reply({ content: "Job already finished.", ephemeral: true });

  await prisma.job.update({ where: { id: jobId }, data: { status: "CANCELLED" } });
  await i.update({ content: "❌ Job cancelled.", embeds: [], components: [] });
}

// ══════════════════════════════════════════════════════════
// PREFIX COMMANDS (?command)
// ══════════════════════════════════════════════════════════

async function handlePrefixCommand(message: Message) {
  const content = message.content.slice(PREFIX.length).trim();
  const spaceIdx = content.indexOf(" ");
  const cmd = (spaceIdx === -1 ? content : content.slice(0, spaceIdx)).toLowerCase();
  const args = spaceIdx === -1 ? "" : content.slice(spaceIdx + 1).trim();

  try {
    switch (cmd) {
      case "ping": {
        const sent = await message.reply("Pinging...");
        const latency = sent.createdTimestamp - message.createdTimestamp;
        await sent.edit(`🏓 Pong! **${latency}ms** (API: ${client.ws.ping}ms)`);
        break;
      }

      case "membercount": {
        if (!message.guild) return;
        const embed = new EmbedBuilder().setTitle("👥 Member Count").setColor(BRAND.color).setDescription(`**${message.guild.memberCount}** members`);
        await message.reply({ embeds: [embed] });
        break;
      }

      case "userinfo": {
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : message.author);
        if (!target) return message.reply("User not found.");
        const member = message.guild?.members.cache.get(target.id);
        const deltaUser = await getUserByDiscord(target.id);

        const embed = new EmbedBuilder()
          .setTitle(`👤 ${target.username}`)
          .setColor(BRAND.color)
          .setThumbnail(target.displayAvatarURL())
          .addFields(
            { name: "ID", value: target.id, inline: true },
            { name: "Created", value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`, inline: true },
          );

        if (member?.joinedAt) embed.addFields({ name: "Joined", value: `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:R>`, inline: true });
        if (member) embed.addFields({ name: "Roles", value: member.roles.cache.filter((r) => r.id !== message.guild!.id).map((r) => `${r}`).join(", ") || "None" });
        if (deltaUser) {
          embed.addFields(
            { name: "Tier", value: `${tierEmoji(deltaUser.tier)} ${deltaUser.tier}`, inline: true },
            { name: "Credits", value: `${deltaUser.credits}`, inline: true },
          );
        } else {
          embed.addFields({ name: "Delta", value: "Not linked", inline: true });
        }

        await message.reply({ embeds: [embed] });
        break;
      }

      case "afk": {
        if (args.toLowerCase() === "reset") {
          afkUsers.delete(message.author.id);
          await message.reply("Welcome back, AFK status removed.");
        } else {
          afkUsers.set(message.author.id, { message: args || "AFK", since: new Date() });
          await message.reply(`✅ AFK set: **${args || "AFK"}**`);
        }
        break;
      }

      case "uses": {
        const user = await getUserByDiscord(message.author.id);
        if (!user) return message.reply("Link your account first with `/link`");

        const [total, completed, todayJobs] = await Promise.all([
          prisma.job.count({ where: { userId: user.id } }),
          prisma.job.count({ where: { userId: user.id, status: "COMPLETED" } }),
          prisma.job.count({ where: { userId: user.id, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
        ]);
        const hoursSaved = await prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } });

        const embed = new EmbedBuilder()
          .setTitle("📊 Your Usage")
          .setColor(BRAND.color)
          .addFields(
            { name: "Total Jobs", value: `${total}`, inline: true },
            { name: "Completed", value: `${completed}`, inline: true },
            { name: "Today", value: `${todayJobs}`, inline: true },
            { name: "Hours Saved", value: `${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`, inline: true },
            { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
          );
        await message.reply({ embeds: [embed] });
        break;
      }

      case "leaderboard": {
        const topUsers = await prisma.job.groupBy({
          by: ["userId"],
          where: { status: "COMPLETED" },
          _count: { id: true },
          _sum: { hoursSaved: true },
          orderBy: { _count: { id: "desc" } },
          take: 10,
        });

        const userIds = topUsers.map((u) => u.userId);
        const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, discordId: true } });
        const userMap = new Map(users.map((u) => [u.id, u.discordId]));

        const lines = topUsers.map((u, idx) => {
          const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}.`;
          const discordId = userMap.get(u.userId);
          const name = discordId ? `<@${discordId}>` : "Unknown";
          return `${medal} ${name} — **${u._count.id}** jobs, **${(u._sum.hoursSaved ?? 0).toFixed(1)}h** saved`;
        });

        const embed = new EmbedBuilder().setTitle("🏆 Usage Leaderboard").setColor(BRAND.color).setDescription(lines.join("\n") || "No data yet.");
        await message.reply({ embeds: [embed] });
        break;
      }

      case "remind": {
        if (args.toLowerCase() === "clear") {
          const existing = reminders.get(message.author.id);
          if (existing) { clearTimeout(existing); reminders.delete(message.author.id); await message.reply("⏰ Reminder cancelled."); }
          else await message.reply("No active reminder.");
          break;
        }

        const timeMatch = args.match(/^(\d+)\s*(m|min|h|hr|s|sec)\s+(.+)/i);
        if (!timeMatch) return message.reply("Usage: `?remind 30m do homework` or `?remind clear`");

        const amount = parseInt(timeMatch[1]);
        const unit = timeMatch[2].toLowerCase();
        const reminderMsg = timeMatch[3];
        const ms = unit.startsWith("h") ? amount * 3600000 : unit.startsWith("m") ? amount * 60000 : amount * 1000;

        if (ms > 86400000) return message.reply("Max reminder time is 24 hours.");

        const existing = reminders.get(message.author.id);
        if (existing) clearTimeout(existing);

        const timeout = setTimeout(async () => {
          reminders.delete(message.author.id);
          await message.author.send(`⏰ Reminder: **${reminderMsg}**`).catch(() => { message.channel.send(`<@${message.author.id}> ⏰ Reminder: **${reminderMsg}**`); });
        }, ms);

        reminders.set(message.author.id, timeout);
        const readableTime = unit.startsWith("h") ? `${amount}h` : unit.startsWith("m") ? `${amount}m` : `${amount}s`;
        await message.reply(`⏰ Reminder set for **${readableTime}**: ${reminderMsg}`);
        break;
      }

      case "kill": {
        const target = message.mentions.users.first();
        if (!target) return message.reply("Mention someone.");
        const responses = ["💀 **%s** has been eliminated.", "⚡ **%s** didn't stand a chance.", "🔪 **%s** has been taken out.", "💥 **%s** was obliterated.", "☠️ **%s** is no more.", "🎯 **%s** got sniped."];
        await message.reply(responses[Math.floor(Math.random() * responses.length)].replace("%s", target.username));
        break;
      }

      // ── Admin prefix commands ──

      case "status": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const statuses = await Promise.all(
          Object.entries(PLATFORMS).map(async ([key, p]) => {
            const recent = await prisma.job.findMany({ where: { platform: key, createdAt: { gte: new Date(Date.now() - 86400000) } }, select: { status: true } });
            const completed = recent.filter((j) => j.status === "COMPLETED").length;
            const rate = recent.length ? completed / recent.length : 1;
            return { emoji: p.emoji, name: p.name, status: rate >= 0.9 ? "🟢" : rate >= 0.5 ? "🟡" : "🔴", rate };
          }),
        );

        const embed = new EmbedBuilder().setTitle("🌐 Platform Status").setColor(BRAND.color)
          .setDescription(statuses.map((s) => `${s.status} ${s.emoji} **${s.name}** — ${(s.rate * 100).toFixed(0)}%`).join("\n"));
        await message.reply({ embeds: [embed] });
        break;
      }

      case "slots":
      case "slots-help": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const todayJobs = await prisma.job.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } });
        const queued = await prisma.job.count({ where: { status: "QUEUED" } });
        const running = await prisma.job.count({ where: { status: "RUNNING" } });
        const dailyLimit = 50;
        const remaining = Math.max(0, dailyLimit - todayJobs);

        const embed = new EmbedBuilder()
          .setTitle("🎰 Slot Status")
          .setColor(remaining <= 5 ? 0xff0000 : remaining <= 15 ? 0xffaa00 : BRAND.color)
          .addFields(
            { name: "Used", value: `${todayJobs} / ${dailyLimit}`, inline: true },
            { name: "Remaining", value: `${remaining}`, inline: true },
            { name: "Queued", value: `${queued}`, inline: true },
            { name: "Running", value: `${running}`, inline: true },
            { name: "Progress", value: progressBar(Math.min(100, Math.round((todayJobs / dailyLimit) * 100))), inline: false },
          );
        await message.reply({ embeds: [embed] });
        break;
      }

      case "check": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : null);
        if (!target) return message.reply("Mention a user or provide their ID.");
        const deltaUser = await getUserByDiscord(target.id);
        if (!deltaUser) return message.reply(`**${target.username}** is not linked to Delta.`);

        const isActive = deltaUser.tier !== "EXPIRED" && (!deltaUser.tierExpiresAt || deltaUser.tierExpiresAt > new Date());
        const embed = new EmbedBuilder()
          .setTitle(`🔍 ${target.username}`)
          .setColor(isActive ? 0x00ff00 : 0xff0000)
          .addFields(
            { name: "Tier", value: `${tierEmoji(deltaUser.tier)} ${deltaUser.tier}`, inline: true },
            { name: "Active", value: isActive ? "✅ Yes" : "❌ No", inline: true },
            { name: "Expires", value: deltaUser.tierExpiresAt ? `<t:${Math.floor(deltaUser.tierExpiresAt.getTime() / 1000)}:R>` : "Never", inline: true },
          );
        await message.reply({ embeds: [embed] });
        break;
      }

      case "trial": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : null);
        if (!target) return message.reply("Mention a user or provide their ID.");
        const deltaUser = await getUserByDiscord(target.id);
        if (!deltaUser) return message.reply(`**${target.username}** is not linked.`);
        if (deltaUser.tier === "PRO" || deltaUser.tier === "BASIC") return message.reply(`**${target.username}** already has an active tier.`);

        const trialExpiry = new Date();
        trialExpiry.setDate(trialExpiry.getDate() + 7);
        await prisma.user.update({ where: { id: deltaUser.id }, data: { tier: "TRIAL", tierExpiresAt: trialExpiry } });
        await message.reply(`✅ **${target.username}** given a 7-day trial (expires <t:${Math.floor(trialExpiry.getTime() / 1000)}:R>)`);
        break;
      }

      case "lookup": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : null);
        if (!target) return message.reply("Mention a user or provide their ID.");
        const deltaUser = await getUserByDiscord(target.id);
        if (!deltaUser) return message.reply(`**${target.username}** is not linked.`);

        const accounts = await prisma.connectedAccount.findMany({ where: { userId: deltaUser.id }, select: { platform: true } });
        const jobCount = await prisma.job.count({ where: { userId: deltaUser.id } });
        const lastJob = await prisma.job.findFirst({ where: { userId: deltaUser.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true, platform: true, status: true } });

        const embed = new EmbedBuilder()
          .setTitle(`🔍 @${target.username}`)
          .setColor(BRAND.color)
          .addFields(
            { name: "Tier", value: `${tierEmoji(deltaUser.tier)} ${deltaUser.tier}`, inline: true },
            { name: "Registered", value: `<t:${Math.floor(deltaUser.createdAt.getTime() / 1000)}:R>`, inline: true },
            { name: "Total Jobs", value: `${jobCount}`, inline: true },
            { name: "Platforms", value: accounts.map((a) => { const p = PLATFORMS[a.platform]; return `${p?.emoji} ${p?.name ?? a.platform}`; }).join(", ") || "None" },
          );
        if (lastJob) {
          const p = PLATFORMS[lastJob.platform];
          embed.addFields({ name: "Last Job", value: `${statusEmoji(lastJob.status)} ${p?.emoji} **${p?.name}** — <t:${Math.floor(lastJob.createdAt.getTime() / 1000)}:R>` });
        }
        await message.reply({ embeds: [embed] });
        break;
      }

      case "queue": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        if (args) {
          const target = message.mentions.users.first() ?? await client.users.fetch(args).catch(() => null);
          if (!target) return message.reply("User not found.");
          const deltaUser = await getUserByDiscord(target.id);
          if (!deltaUser) return message.reply(`**${target.username}** is not linked.`);

          const jobs = await prisma.job.findMany({ where: { userId: deltaUser.id, status: { in: ["QUEUED", "RUNNING"] } }, orderBy: { createdAt: "asc" } });
          const embed = new EmbedBuilder().setTitle(`📋 ${target.username}'s Queue`).setColor(BRAND.color)
            .setDescription(jobs.length ? jobs.map((j) => { const p = PLATFORMS[j.platform]; return `${statusEmoji(j.status)} ${p?.emoji} **${p?.name}** (${j.task})`; }).join("\n") : "No active jobs.");
          await message.reply({ embeds: [embed] });
        } else {
          const jobs = await prisma.job.findMany({
            where: { status: { in: ["QUEUED", "RUNNING"] } },
            orderBy: { createdAt: "asc" },
            take: 20,
            include: { user: { select: { discordId: true } } },
          });
          const totalQueued = await prisma.job.count({ where: { status: "QUEUED" } });
          const totalRunning = await prisma.job.count({ where: { status: "RUNNING" } });

          const embed = new EmbedBuilder().setTitle("📋 Global Queue").setColor(BRAND.color)
            .setDescription(`**${totalQueued}** queued, **${totalRunning}** running\n\n` +
              (jobs.length ? jobs.map((j) => {
                const p = PLATFORMS[j.platform];
                const who = j.user?.discordId ? `<@${j.user.discordId}>` : "Unknown";
                return `${statusEmoji(j.status)} ${p?.emoji} **${p?.name}** (${j.task}) — ${who}`;
              }).join("\n") : "Queue empty."));
          await message.reply({ embeds: [embed] });
        }
        break;
      }

      case "close": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const channel = message.channel;
        if (!("name" in channel) || !(channel as { name: string }).name.startsWith("ticket-")) return message.reply("This isn't a ticket channel.");
        await message.reply(`🔒 Ticket closed: **${args || "No reason given"}**`);
        setTimeout(() => { (channel as unknown as { delete: () => Promise<void> }).delete().catch(() => {}); }, 5000);
        break;
      }

      case "rename": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        if (!args) return message.reply("Usage: `?rename new-name`");
        if ("setName" in message.channel) {
          await (message.channel as unknown as { setName: (n: string) => Promise<void> }).setName(args.toLowerCase().replace(/\s+/g, "-"));
          await message.reply(`✅ Channel renamed to **${args}**`);
        }
        break;
      }

      default:
        break;
    }
  } catch (err) {
    console.error("Prefix command error:", err);
    await message.reply("Something went wrong.").catch(() => {});
  }
}

// ── AFK detection ──

async function handleAfkMentions(message: Message) {
  if (afkUsers.has(message.author.id)) {
    afkUsers.delete(message.author.id);
    await message.reply("Welcome back, AFK status removed.").catch(() => {});
  }

  for (const [userId, afk] of afkUsers) {
    if (message.mentions.users.has(userId)) {
      const ago = Math.floor((Date.now() - afk.since.getTime()) / 60000);
      await message.reply(`💤 <@${userId}> is AFK: **${afk.message}** (${ago}m ago)`).catch(() => {});
    }
  }
}

// ══════════════════════════════════════════════════════════
// CAPACITY ALERT (called from cron)
// ══════════════════════════════════════════════════════════

export async function sendCapacityAlert(channelId: string, usage: { jobs: number; limit: number }) {
  const channel = await client.channels.fetch(channelId);
  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setTitle("⚠️ Capacity Alert")
    .setColor(0xff0000)
    .setDescription(`SenAI daily jobs: **${usage.jobs}/${usage.limit}** (${progressBar(Math.round((usage.jobs / usage.limit) * 100))})\nConsider buying more capacity.`)
    .setTimestamp();

  await (channel as { send: (opts: unknown) => Promise<void> }).send({ embeds: [embed] });
}

// ══════════════════════════════════════════════════════════
// EVENT ROUTING
// ══════════════════════════════════════════════════════════

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  await handleAfkMentions(message);
  if (message.content.startsWith(PREFIX)) await handlePrefixCommand(message);
});

client.on("interactionCreate", async (interaction) => {
  try {
    // Slash commands
    if (interaction.isChatInputCommand()) {
      const handlers: Record<string, (i: ChatInputCommandInteraction) => Promise<unknown>> = {
        link: handleLink, dashboard: handleDashboard, accounts: handleAccounts, jobs: handleJobs,
        run: handleRun, runall: handleRunAll, schedules: handleSchedules, calendar: handleCalendar,
        stats: handleStats, settings: handleSettings, redeem: handleRedeem, solver: handleSolver,
        status: handleStatus, referral: handleReferral, history: handleHistory, setup: handleSetup,
        admin: handleAdmin,
      };
      const handler = handlers[interaction.commandName];
      if (handler) await handler(interaction);
    }

    // Buttons
    else if (interaction.isButton()) {
      const id = interaction.customId;
      const user = await getUserByDiscord(interaction.user.id);

      if (id === "btn_runall" || id === "queue_run_all") await handleRunAll(interaction);
      else if (id === "btn_toggle_holiday" && user) {
        await prisma.user.update({ where: { id: user.id }, data: { holidayMode: !user.holidayMode } });
        await interaction.reply({ content: `🏖️ Holiday mode **${!user.holidayMode ? "on" : "off"}**`, ephemeral: true });
      }
      else if (id === "btn_toggle_exam" && user) {
        await prisma.user.update({ where: { id: user.id }, data: { examMode: !user.examMode } });
        await interaction.reply({ content: `📝 Exam mode **${!user.examMode ? "on" : "off"}**`, ephemeral: true });
      }
      else if (id === "btn_toggle_classroom" && user) {
        await prisma.user.update({ where: { id: user.id }, data: { classroomEnabled: !user.classroomEnabled } });
        await interaction.reply({ content: `📚 Classroom **${!user.classroomEnabled ? "on" : "off"}**`, ephemeral: true });
      }
      else if (id === "btn_toggle_all_schedules" && user) {
        const schedules = await prisma.schedule.findMany({ where: { userId: user.id } });
        const allEnabled = schedules.every((s) => s.enabled);
        await prisma.schedule.updateMany({ where: { userId: user.id }, data: { enabled: !allEnabled } });
        await interaction.reply({ content: `📅 All schedules **${!allEnabled ? "enabled" : "disabled"}**`, ephemeral: true });
      }
      else if (id === "queue_new_login") await handleQueueNewLogin(interaction);
      else if (id === "queue_join") await handleQueueJoin(interaction);
      else if (id === "queue_my_jobs") await handleQueueMyJobs(interaction);
      else if (id === "queue_my_schedules") {
        if (!user) return interaction.reply({ content: "Link your account first.", ephemeral: true });
        const schedules = await prisma.schedule.findMany({ where: { userId: user.id } });
        const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const embed = new EmbedBuilder().setTitle("📅 Your Schedules").setColor(BRAND.color)
          .setDescription(schedules.length ? schedules.map((s) => {
            const p = PLATFORMS[s.platform];
            return `${s.enabled ? "🟢" : "🔴"} ${p?.emoji} **${p?.name}** — ${days[s.dayOfWeek]} at ${s.timeOfDay}`;
          }).join("\n") : "No schedules. Set them up on the web dashboard.");
        await interaction.reply({ embeds: [embed], ephemeral: true });
      }
      else if (id === "queue_settings") await handleQueueSettings(interaction);
      else if (id === "queue_history") await handleQueueHistory(interaction);
      else if (id === "queue_skip_task") await interaction.update({ content: "✅ Account saved!", embeds: [], components: [] });
      else if (id.startsWith("job_cancel_")) await handleJobCancel(interaction, id.replace("job_cancel_", ""));
      else if (!user) await interaction.reply({ content: "Link your account first with `/link`", ephemeral: true });
    }

    // Select menus
    else if (interaction.isStringSelectMenu()) {
      const id = interaction.customId;
      if (id === "queue_select_platform") await handleQueuePlatformSelect(interaction);
      else if (id === "queue_select_account") await handleQueueAccountSelect(interaction);
      else if (id === "queue_pick_task") await handleQueuePickTask(interaction);
    }

    // Modals
    else if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith("login_modal_")) await handleLoginModal(interaction);
    }

  } catch (err) {
    console.error("Interaction error:", err);
    const reply = { content: "Something went wrong. Try again.", ephemeral: true };
    if (interaction.isRepliable()) {
      if ("deferred" in interaction && (interaction.deferred || interaction.replied)) {
        await (interaction as { editReply: (c: string) => Promise<void> }).editReply(reply.content).catch(() => {});
      } else {
        await interaction.reply(reply).catch(() => {});
      }
    }
  }
});

// ══════════════════════════════════════════════════════════
// BOOT
// ══════════════════════════════════════════════════════════

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN!);
  await rest.put(Routes.applicationCommands(process.env.DISCORD_CLIENT_ID!), { body: commands.map((c) => c.toJSON()) });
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
