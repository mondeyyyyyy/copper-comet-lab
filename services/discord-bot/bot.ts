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

const BRAND = { color: 0x1a1a1a as const, name: "CONTRAIL", icon: "https://contrail.uk/icon.png" };
const PREFIX = process.env.BOT_PREFIX ?? "?";
const ADMIN_IDS = (process.env.ADMIN_DISCORD_IDS ?? "").split(",").map((s) => s.trim());
const BRIDGE_URL = process.env.SENAI_BRIDGE_URL ?? "http://localhost:3001";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers, GatewayIntentBits.DirectMessages, GatewayIntentBits.DirectMessageReactions],
  partials: [0, 1, 2],
});

// ── Platform definitions ──

interface PlatformDef {
  name: string;
  emoji: string;
  badge: string;
  tasks: { key: string; label: string; emoji: string; description: string; hasForm?: boolean }[];
  hasBookwork?: boolean;
  hasSchool?: boolean;
  loginTypes?: string[];
}

const PLATFORMS: Record<string, PlatformDef> = {
  maths: {
    name: "Sparx Maths", emoji: "🔢", badge: "M",
    hasBookwork: true, hasSchool: true,
    loginTypes: ["Normal", "Google", "Microsoft"],
    tasks: [
      { key: "homework", label: "Homework", emoji: "📁", description: "set by your teacher" },
      { key: "fixup", label: "Fix Up", emoji: "✏️", description: "marks you dropped in a paper" },
      { key: "revision", label: "Revision", emoji: "🕐", description: "topics in your next paper" },
      { key: "independent", label: "Independent Learning", emoji: "💡", description: "any topic and as many as you like", hasForm: true },
      { key: "practice", label: "Personal Practice", emoji: "🎯", description: "sessions of 10 questions for XP", hasForm: true },
    ],
  },
  science: {
    name: "Sparx Science", emoji: "🔬", badge: "S",
    hasBookwork: true, hasSchool: true,
    loginTypes: ["Normal", "Google", "Microsoft"],
    tasks: [
      { key: "homework", label: "Homework", emoji: "📁", description: "set by your teacher" },
      { key: "independent", label: "Independent Learning", emoji: "💡", description: "any topic", hasForm: true },
    ],
  },
  reader: {
    name: "Sparx Reader", emoji: "📖", badge: "R",
    hasSchool: true,
    loginTypes: ["Normal", "Google", "Microsoft"],
    tasks: [
      { key: "homework", label: "Homework", emoji: "📁", description: "set by your teacher" },
      { key: "stretch", label: "Stretch", emoji: "📈", description: "extra reading" },
    ],
  },
  learning: {
    name: "Sparx Learning", emoji: "📚", badge: "✳️",
    hasSchool: true,
    loginTypes: ["Normal", "Google", "Microsoft"],
    tasks: [
      { key: "all", label: "All Assignments", emoji: "📁", description: "everything assigned" },
      { key: "overdue", label: "Overdue Only", emoji: "⚠️", description: "past the due date" },
    ],
  },
  bedrock: {
    name: "Bedrock Learning", emoji: "🪨", badge: "B",
    loginTypes: ["Normal", "Google"],
    tasks: [
      { key: "all", label: "All", emoji: "📁", description: "all assignments" },
      { key: "overdue", label: "Overdue Only", emoji: "⚠️", description: "past due date" },
    ],
  },
  tassomai: {
    name: "Tassomai", emoji: "🧪", badge: "T",
    loginTypes: ["Normal"],
    tasks: [
      { key: "daily", label: "Daily Goal", emoji: "🎯", description: "complete today's goal" },
      { key: "full", label: "Full Session", emoji: "📁", description: "run a full session" },
    ],
  },
  languagenut: {
    name: "Languagenut", emoji: "🌍", badge: "L",
    loginTypes: ["Normal"],
    tasks: [
      { key: "all", label: "All Assignments", emoji: "📁", description: "everything assigned" },
    ],
  },
  educake: {
    name: "Educake", emoji: "🎂", badge: "E",
    loginTypes: ["Normal", "Google"],
    tasks: [
      { key: "all", label: "All Quizzes", emoji: "📁", description: "all assigned quizzes" },
      { key: "overdue", label: "Overdue", emoji: "⚠️", description: "past due date" },
    ],
  },
  mathswatch: {
    name: "MathsWatch", emoji: "📐", badge: "MW",
    loginTypes: ["Normal"],
    tasks: [
      { key: "all", label: "All", emoji: "📁", description: "all assignments" },
      { key: "overdue", label: "Overdue Only", emoji: "⚠️", description: "past due date" },
      { key: "thisweek", label: "This Week", emoji: "📅", description: "due this week" },
    ],
  },
  century: {
    name: "Century Tech", emoji: "💡", badge: "C",
    loginTypes: ["Normal", "Google", "Microsoft"],
    tasks: [
      { key: "assignments", label: "Assignments", emoji: "📁", description: "teacher-set work" },
      { key: "recommended", label: "Recommended", emoji: "⭐", description: "AI recommendations" },
    ],
  },
  carousel: {
    name: "Carousel Learning", emoji: "🎠", badge: "CL",
    loginTypes: ["Normal", "Google"],
    tasks: [
      { key: "all", label: "All", emoji: "📁", description: "all assignments" },
      { key: "priority", label: "Priority", emoji: "🔴", description: "highest priority first" },
    ],
  },
  drfrost: {
    name: "Dr Frost Maths", emoji: "❄️", badge: "DF",
    loginTypes: ["Normal", "Google"],
    tasks: [
      { key: "all", label: "All", emoji: "📁", description: "all assignments" },
      { key: "overdue", label: "Overdue", emoji: "⚠️", description: "past due date" },
    ],
  },
  sentencebuilders: {
    name: "Sentence Builders", emoji: "✍️", badge: "SB",
    loginTypes: ["Normal"],
    tasks: [
      { key: "all", label: "All Homework", emoji: "📁", description: "all assigned homework" },
    ],
  },
  activehub: {
    name: "ActiveHub", emoji: "🏃", badge: "AH",
    loginTypes: ["Normal", "Google"],
    tasks: [
      { key: "all", label: "All Activities", emoji: "📁", description: "all activities" },
    ],
  },
  kayscience: {
    name: "Kay Science", emoji: "⚗️", badge: "KS",
    loginTypes: ["Normal"],
    tasks: [
      { key: "all", label: "All Quizzes", emoji: "📁", description: "all quizzes" },
    ],
  },
  uplearn: {
    name: "Up Learn", emoji: "📈", badge: "UL",
    loginTypes: ["Normal"],
    tasks: [
      { key: "course", label: "Continue Course", emoji: "📁", description: "resume your course" },
    ],
  },
  smartrevise: {
    name: "Smart Revise", emoji: "🧠", badge: "SR",
    loginTypes: ["Normal"],
    tasks: [
      { key: "daily", label: "Daily Questions", emoji: "📅", description: "today's questions" },
      { key: "full", label: "Full Test", emoji: "📝", description: "complete test" },
    ],
  },
};

// ── Fun facts (shown during connection progress) ──

const FUN_FACTS = [
  "The average student spends 5 hours a week on homework.",
  "Sparx Maths was founded in 2011.",
  "The first computer bug was an actual moth.",
  "A group of flamingos is called a flamboyance.",
  "Honey never spoils. Archaeologists found 3000-year-old honey in Egyptian tombs.",
  "The shortest war in history lasted 38 minutes.",
  "Octopuses have three hearts.",
  "Bananas are berries, but strawberries aren't.",
  "A jiffy is an actual unit of time: 1/100th of a second.",
  "The Eiffel Tower can grow up to 6 inches in summer due to heat expansion.",
  "There are more possible chess games than atoms in the observable universe.",
  "Cleopatra lived closer to the Moon landing than to the building of the Great Pyramid.",
  "Water can boil and freeze at the same time.",
  "Scotland's national animal is the unicorn.",
  "A day on Venus is longer than a year on Venus.",
];

// ── In-memory stores ──

const afkUsers = new Map<string, { message: string; since: Date }>();
const reminders = new Map<string, NodeJS.Timeout>();
const activeSignIns = new Map<string, { userId: string; accountId: string; platform: string; step: string }>();
const pollVotes = new Map<string, Map<string, Set<string>>>();

// ── Role IDs (set via env or /setup) ──
const ROLES = {
  plus: process.env.ROLE_PLUS ?? "",
  starter: process.env.ROLE_STARTER ?? "",
  trial: process.env.ROLE_TRIAL ?? "",
  verified: process.env.ROLE_VERIFIED ?? "",
};

// ── Helpers ──

async function getUserByDiscord(discordId: string) {
  return prisma.user.findFirst({ where: { discordId } });
}

function tierEmoji(tier: string) {
  return tier === "PLUS" ? "👑" : tier === "STARTER" ? "⭐" : tier === "TRIAL" ? "🆓" : "❌";
}

function statusEmoji(status: string) {
  return status === "COMPLETED" ? "✅" : status === "RUNNING" ? "🔄" : status === "QUEUED" ? "⏳" : status === "FAILED" ? "❌" : status === "PAUSED" ? "⏸️" : "❓";
}

function progressBar(pct: number, len = 10) {
  const filled = Math.round((pct / 100) * len);
  return "█".repeat(filled) + "░".repeat(len - filled) + ` ${pct}%`;
}

function formatTaskSettings(settings: Record<string, unknown> | null, platform?: string): string {
  if (!settings) return "🕐 default\n📊 no mistakes";
  const ts = (settings as { taskSettings?: Record<string, unknown> }).taskSettings ?? settings;
  const lines: string[] = [];

  const time = (ts as Record<string, unknown>).time as string | undefined;
  const customTime = (ts as Record<string, unknown>).customTimeSeconds as number | undefined;
  if (time === "custom" && customTime) {
    const mins = Math.floor(customTime / 60);
    const secs = customTime % 60;
    lines.push(`🕐 ${mins > 0 ? `${mins}m` : ""}${secs > 0 ? `${secs}s` : ""} (custom)`);
  } else if (time) {
    const labels: Record<string, string> = {
      "22s-35s": "22s to 35s a question", instant: "Instant (0s)", quick: "Quick (10s-35s)",
      normal: "Normal (30s-1m40s)", slow: "Slow (1m-3m20s)",
      "10min": "about 10 minutes", "15min": "about 15 minutes", "20min": "about 20 minutes",
      "25min": "about 25 minutes", "30min": "about 30 minutes", "35min": "about 35 minutes",
      "40min": "about 40 minutes", "45min": "about 45 minutes", "50min": "about 50 minutes",
      "1h": "about 1 hour", "1h15": "about 1h 15m", "1h30": "about 1h 30m",
      "2h": "about 2 hours", "3h": "about 3 hours",
    };
    lines.push(`🕐 ${labels[time] ?? time}`);
  } else {
    lines.push("🕐 22s to 35s a question");
  }

  const mistakes = (ts as Record<string, unknown>).mistakes as number | undefined;
  const mistakesPercent = (ts as Record<string, unknown>).mistakesAsPercent as boolean | undefined;
  if (mistakes === undefined || mistakes === 0) {
    lines.push("📊 no mistakes");
  } else if (mistakesPercent) {
    lines.push(`📊 about ${mistakes}% wrong`);
  } else {
    lines.push(`📊 ${mistakes} question${mistakes !== 1 ? "s" : ""} wrong`);
  }

  const p = platform ? PLATFORMS[platform] : undefined;
  if (p?.hasBookwork) {
    const bw = (ts as Record<string, unknown>).bookwork as string | undefined;
    const bwLabels: Record<string, string> = { high: "every bookwork check right", medium: "about half right", low: "every bookwork check wrong" };
    lines.push(`📊 ${bwLabels[bw ?? "low"] ?? bw}`);
  }

  return lines.join("\n");
}

function randomFact(): string {
  return FUN_FACTS[Math.floor(Math.random() * FUN_FACTS.length)];
}

// ══════════════════════════════════════════════════════════
// SLASH COMMANDS
// ══════════════════════════════════════════════════════════

const commands = [
  new SlashCommandBuilder().setName("link").setDescription("Link your Discord to your Contrail account").addStringOption((o) => o.setName("email").setDescription("Your Contrail email").setRequired(true)).addStringOption((o) => o.setName("password").setDescription("Your Contrail password").setRequired(true)),
  new SlashCommandBuilder().setName("dashboard").setDescription("View your Contrail dashboard"),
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
  new SlashCommandBuilder().setName("status").setDescription("View Contrail platform status"),
  new SlashCommandBuilder().setName("referral").setDescription("Get your referral code"),
  new SlashCommandBuilder().setName("history").setDescription("View your job history").addIntegerOption((o) => o.setName("days").setDescription("How many days back (default 7)").setRequired(false)),
  new SlashCommandBuilder().setName("setup").setDescription("Set up the Contrail channels in this server (admin only)"),
  new SlashCommandBuilder().setName("admin").setDescription("Admin commands").addSubcommand((s) => s.setName("stats").setDescription("Platform stats")).addSubcommand((s) => s.setName("capacity").setDescription("Platform capacity")).addSubcommand((s) => s.setName("codes").setDescription("Generate access codes").addStringOption((o) => o.setName("tier").setDescription("BASIC or PRO").setRequired(true)).addIntegerOption((o) => o.setName("days").setDescription("Duration in days").setRequired(true)).addIntegerOption((o) => o.setName("count").setDescription("Number of codes").setRequired(false))),
  new SlashCommandBuilder().setName("mystats").setDescription("View your personal stats - jobs, hours saved, avg turnaround"),
  new SlashCommandBuilder().setName("classroom").setDescription("View and manage Classroom assignments"),
  new SlashCommandBuilder().setName("approve").setDescription("Approve a completed Classroom assignment").addStringOption((o) => o.setName("id").setDescription("Assignment ID").setRequired(true)),
  new SlashCommandBuilder().setName("approveall").setDescription("Approve all reviewed Classroom assignments"),
  new SlashCommandBuilder().setName("preview").setDescription("Preview a draft before approving").addStringOption((o) => o.setName("id").setDescription("Assignment ID (last 6 chars)").setRequired(true)),
  new SlashCommandBuilder().setName("theme").setDescription("Set your embed theme preference").addStringOption((o) => o.setName("mode").setDescription("LIGHT, DARK, or AUTO").setRequired(true)),
  new SlashCommandBuilder().setName("health").setDescription("View platform health dashboard"),
  new SlashCommandBuilder().setName("pay").setDescription("Get payment details to upgrade your tier").setDMPermission(true),
  new SlashCommandBuilder().setName("ticket").setDescription("Open a support ticket").addStringOption((o) => o.setName("topic").setDescription("What do you need help with?").setRequired(false)),
  new SlashCommandBuilder().setName("papers").setDescription("Search past papers").addStringOption((o) => o.setName("subject").setDescription("Subject (e.g. maths, biology)").setRequired(true)).addStringOption((o) => o.setName("topic").setDescription("Topic to search for").setRequired(false)),
  new SlashCommandBuilder().setName("poll").setDescription("Create a poll").addStringOption((o) => o.setName("question").setDescription("Poll question").setRequired(true)).addStringOption((o) => o.setName("options").setDescription("Options separated by | (e.g. yes | no | maybe)").setRequired(true)),
  new SlashCommandBuilder().setName("quickrun").setDescription("Quick-run a platform job").addStringOption((o) => o.setName("platform").setDescription("Platform key").setRequired(true)),
  new SlashCommandBuilder().setName("catchup").setDescription("Queue all overdue work"),
  new SlashCommandBuilder().setName("flashcards").setDescription("Generate revision flashcards").addStringOption((o) => o.setName("subject").setDescription("Subject").setRequired(true)).addStringOption((o) => o.setName("topic").setDescription("Topic").setRequired(true)),
  new SlashCommandBuilder().setName("emergency").setDescription("Cancel all running and queued jobs"),
  new SlashCommandBuilder().setName("settings").setDescription("View or update your Contrail settings")
    .addSubcommand((s) => s.setName("view").setDescription("View your current settings"))
    .addSubcommand((s) => s.setName("year").setDescription("Set your year group").addIntegerOption((o) => o.setName("group").setDescription("Year 7-13").setRequired(true).setMinValue(7).setMaxValue(13)))
    .addSubcommand((s) => s.setName("examboard").setDescription("Set your exam board").addStringOption((o) => o.setName("board").setDescription("AQA, Edexcel, OCR, WJEC, Eduqas, CCEA, SQA, CIE").setRequired(true).addChoices({ name: "AQA", value: "AQA" }, { name: "Edexcel", value: "Edexcel" }, { name: "OCR", value: "OCR" }, { name: "WJEC", value: "WJEC" }, { name: "Eduqas", value: "Eduqas" }, { name: "CCEA", value: "CCEA" }, { name: "SQA", value: "SQA" }, { name: "CIE", value: "CIE" })))
    .addSubcommand((s) => s.setName("spag").setDescription("Set your SPaG level (1=messy, 5=clean)").addIntegerOption((o) => o.setName("level").setDescription("1-5").setRequired(true).setMinValue(1).setMaxValue(5)))
    .addSubcommand((s) => s.setName("textbook").setDescription("Set a textbook for a subject").addStringOption((o) => o.setName("subject").setDescription("Subject name (e.g. English, Maths, Biology)").setRequired(true)).addStringOption((o) => o.setName("book").setDescription("Textbook name (e.g. CGP Biology, Hodder AQA Geography)").setRequired(true))),
  new SlashCommandBuilder().setName("style").setDescription("Upload a writing sample for style matching")
    .addStringOption((o) => o.setName("subject").setDescription("Subject this writing is from").setRequired(true))
    .addStringOption((o) => o.setName("text").setDescription("Paste your writing sample (min 100 chars)").setRequired(true)),
];

// ── Slash Command Handlers ──

async function handleLink(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const email = i.options.getString("email", true);
  const password = i.options.getString("password", true);

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) return i.editReply("No Contrail account found with that email.");

  const bcrypt = await import("bcryptjs");
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return i.editReply("Invalid password.");

  if (user.discordId && user.discordId !== i.user.id) return i.editReply("This account is already linked to another Discord user.");

  await prisma.user.update({ where: { id: user.id }, data: { discordId: i.user.id } });

  await assignTierRole(i.user.id, user.tier, i.guild);

  return i.editReply(`✅ Linked! Your account (${tierEmoji(user.tier)} ${user.tier}) is now connected.`);
}

async function assignTierRole(discordId: string, tier: string, guild: import("discord.js").Guild | null) {
  if (!guild) return;
  try {
    const member = await guild.members.fetch(discordId);
    const rolesToRemove = [ROLES.plus, ROLES.starter, ROLES.trial, ROLES.verified].filter(Boolean);
    for (const r of rolesToRemove) {
      if (member.roles.cache.has(r)) await member.roles.remove(r).catch(() => {});
    }

    if (ROLES.verified) await member.roles.add(ROLES.verified).catch(() => {});

    const roleId = tier === "PLUS" || tier === "EXAM_PASS" ? ROLES.plus : tier === "STARTER" ? ROLES.starter : tier === "TRIAL" ? ROLES.trial : "";
    if (roleId) await member.roles.add(roleId).catch(() => {});
  } catch { /* member not in guild or missing perms */ }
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
    .setTitle("CONTRAIL DASHBOARD")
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
    embed.addFields({ name: "Recent Jobs", value: recentJobs.map((j) => `${statusEmoji(j.status)} **${j.platform}** - ${j.status}`).join("\n") });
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
    .setTitle("CONNECTED ACCOUNTS")
    .setColor(BRAND.color)
    .setDescription(accounts.map((a) => {
      const p = PLATFORMS[a.platform];
      return `${p?.emoji ?? "📦"} **${p?.name ?? a.platform}** - ${a.nickname ?? "unnamed"} ${a.favourite ? "⭐" : ""}`;
    }).join("\n"));

  return i.reply({ embeds: [embed] });
}

async function handleJobs(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const jobs = await prisma.job.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 10 });
  if (!jobs.length) return i.reply({ content: "No jobs yet.", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("RECENT JOBS")
    .setColor(BRAND.color)
    .setDescription(jobs.map((j) => {
      const p = PLATFORMS[j.platform];
      const pName = p?.name ?? j.platform;
      const time = `<t:${Math.floor(j.createdAt.getTime() / 1000)}:R>`;
      return `${statusEmoji(j.status)} **${pName}** (${j.task}) - ${j.status} ${time}${j.progress ? ` — ${progressBar(j.progress)}` : ""}`;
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
    .setTitle("JOB QUEUED")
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
    .setTitle("ALL JOBS QUEUED")
    .setColor(BRAND.color)
    .setDescription(jobs.map((j) => {
      const p = PLATFORMS[j.platform];
      return `⏳ ${p?.emoji ?? "📦"} **${p?.name ?? j.platform}**`;
    }).join("\n"))
    .setFooter({ text: `${jobs.length} JOBS QUEUED` });

  return i.reply({ embeds: [embed] });
}

async function handleSchedules(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const schedules = await prisma.schedule.findMany({ where: { userId: user.id } });
  if (!schedules.length) return i.reply({ content: "No schedules. Set them up on the web dashboard or use the queue channel.", ephemeral: true });

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const embed = new EmbedBuilder()
    .setTitle("SCHEDULES")
    .setColor(BRAND.color)
    .setDescription(schedules.map((s) => {
      const p = PLATFORMS[s.platform];
      return `${s.enabled ? "🟢" : "🔴"} ${p?.emoji ?? "📦"} **${p?.name ?? s.platform}** — ${days[s.dayOfWeek]} at ${s.timeOfDay}`;
    }).join("\n"))
    .setFooter({ text: `${schedules.length} SCHEDULE(S)` });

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
    .setTitle("UPCOMING DEADLINES")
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
    .setTitle("YOUR STATS")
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
    .setTitle("SETTINGS")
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

  const embed = new EmbedBuilder().setTitle("AI SOLVER").setColor(BRAND.color).setDescription(truncated).setFooter({ text: "POWERED BY CONTRAIL" });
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
    .setTitle("CONTRAIL STATUS")
    .setColor(BRAND.color)
    .setDescription(statuses.map((s) => `${s.status} ${s.emoji} **${s.name}** — ${(s.rate * 100).toFixed(0)}%`).join("\n"))
    .setTimestamp();
  return i.reply({ embeds: [embed] });
}

async function handleReferral(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle("YOUR REFERRAL CODE")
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
    .setTitle(`HISTORY — LAST ${days} DAYS`)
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
      .setTitle("ADMIN STATS")
      .setColor(0x8b0000)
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
      .setTitle("PLATFORM CAPACITY")
      .setColor(todayJobs >= 45 ? 0x8b0000 : todayJobs >= 35 ? 0x8b6914 : BRAND.color)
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

    if (tier !== "STARTER" && tier !== "PLUS") return i.reply({ content: "Tier must be BASIC or PRO", ephemeral: true });

    const codes: string[] = [];
    for (let n = 0; n < count; n++) {
      const code = `CTRL-${tier[0]}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      await prisma.accessCode.create({ data: { code, tier: tier as "STARTER" | "PLUS", durationDays: days, createdBy: "admin-discord" } });
      codes.push(code);
    }

    return i.reply({ content: `Generated ${count} code(s):\n${codes.map((c) => `\`${c}\``).join("\n")}`, ephemeral: true });
  }
}

// ══════════════════════════════════════════════════════════
// CHANNEL-BASED QUEUE SYSTEM
// ══════════════════════════════════════════════════════════

async function handleSetup(i: ChatInputCommandInteraction) {
  if (!ADMIN_IDS.includes(i.user.id)) return i.reply({ content: "Not authorized.", ephemeral: true });
  await i.deferReply({ ephemeral: true });

  const guild = i.guild;
  if (!guild) return i.editReply("Must be used in a server.");

  const category = await guild.channels.create({
    name: "Contrail",
    type: ChannelType.GuildCategory,
  });

  const queueChannel = await guild.channels.create({
    name: "🔄﹕contrail-queue",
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

  // Send the main panel embed
  const bannerUrl = process.env.BANNER_IMAGE_URL ?? "https://contrail.uk/banner.png";
  const queueEmbed = new EmbedBuilder()
    .setImage(bannerUrl)
    .setColor(BRAND.color);

  const infoEmbed = new EmbedBuilder()
    .setTitle("CONTRAIL")
    .setDescription(
      "**Join Queue** does your homework now\n" +
      "**My Hub** has your accounts and slots and runs your schedules\n" +
      "**Revise** has flashcards and past papers\n" +
      "\n─────────── ◉ ───────────"
    )
    .setColor(BRAND.color);

  const queueRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("panel_join_queue").setLabel("Join Queue").setStyle(ButtonStyle.Primary).setEmoji("→"),
    new ButtonBuilder().setCustomId("panel_my_hub").setLabel("My Hub").setStyle(ButtonStyle.Secondary).setEmoji("✏️"),
    new ButtonBuilder().setCustomId("panel_revise").setLabel("Revise").setStyle(ButtonStyle.Secondary).setEmoji("🎓"),
    new ButtonBuilder().setCustomId("panel_more").setLabel("···").setStyle(ButtonStyle.Secondary),
  );

  await queueChannel.send({ embeds: [queueEmbed, infoEmbed], components: [queueRow] });

  // Follow-up message
  const reviewChannel = guild.channels.cache.find((c) => "name" in c && (c as { name: string }).name.includes("reviews"));
  const followupEmbed = new EmbedBuilder()
    .setDescription(`Done reading? Check out ${reviewChannel ? `<#${reviewChannel.id}>` : "#⭐﹕reviews"}.`)
    .setColor(BRAND.color);
  const followupRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("panel_goto_reviews").setLabel("→").setStyle(ButtonStyle.Secondary),
  );
  await queueChannel.send({ embeds: [followupEmbed], components: [followupRow] });

  // Send status panel
  const statusEmbed = new EmbedBuilder()
    .setTitle("PLATFORM STATUS")
    .setDescription(Object.entries(PLATFORMS).map(([, p]) => `🟢 ${p.emoji} **${p.name}** — 100%`).join("\n"))
    .setColor(BRAND.color)
    .setTimestamp()
    .setFooter({ text: "AUTO-UPDATES EVERY 5 MINUTES" });

  await statusChannel.send({ embeds: [statusEmbed] });

  await i.editReply(`✅ Contrail channels created!\n- ${queueChannel}\n- ${statusChannel}\n- ${logsChannel}`);
}

// ── Queue button handlers ──

async function handleJoinQueue(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your Contrail account first with `/link`", ephemeral: true });
  if (user.tier === "EXPIRED") return i.reply({ content: "❌ Your subscription has expired. Redeem a code with `/redeem`", ephemeral: true });
  if (user.holidayMode) return i.reply({ content: "🏖️ Holiday mode is on. Turn it off in My Hub > Settings.", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({
    where: { userId: user.id },
    orderBy: { lastUsedAt: "desc" },
  });

  const embed = new EmbedBuilder()
    .setTitle("JOIN QUEUE")
    .setDescription("> Pick one account or more")
    .setColor(BRAND.color);

  const rows: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];

  // Row 1: New Login (primary blue) + Bookmarklet Login + ...
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("jq_new_login").setLabel("New Login").setStyle(ButtonStyle.Primary).setEmoji("⊕"),
    new ButtonBuilder().setCustomId("jq_bookmarklet").setLabel("Bookmarklet Login").setStyle(ButtonStyle.Secondary).setEmoji("📂"),
    new ButtonBuilder().setCustomId("jq_more").setLabel("···").setStyle(ButtonStyle.Secondary),
  ));

  if (accounts.length > 0) {
    // Row 2: Recent accounts dropdown (last 3 used)
    const recentAccounts = accounts.filter((a) => a.lastUsedAt).slice(0, 25);
    if (recentAccounts.length > 0) {
      const recentOptions = recentAccounts.map((a) => {
        const p = PLATFORMS[a.platform];
        return new StringSelectMenuOptionBuilder()
          .setLabel(`${a.nickname ?? p?.name ?? a.platform}`)
          .setValue(a.id)
          .setDescription(`${p?.name ?? a.platform}`)
          .setEmoji(p?.emoji ?? "📦");
      });

      rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("jq_recent")
          .setPlaceholder("🕐 Recent")
          .addOptions(recentOptions),
      ));
    }

    // Row 3: Full account selector (multi-select)
    const allOptions = accounts.slice(0, 25).map((a) => {
      const p = PLATFORMS[a.platform];
      return new StringSelectMenuOptionBuilder()
        .setLabel(`${a.nickname ?? p?.name ?? a.platform}`)
        .setValue(a.id)
        .setDescription(`${p?.name ?? a.platform}`)
        .setEmoji(p?.emoji ?? "📦");
    });

    rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("jq_select_account")
        .setPlaceholder("Select accounts")
        .setMinValues(1)
        .setMaxValues(Math.min(allOptions.length, 25))
        .addOptions(allOptions),
    ));
  }

  // Row 4: Page indicator
  const totalPages = Math.max(1, Math.ceil(accounts.length / 25));
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("jq_page_prev").setLabel("<").setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId("jq_search").setLabel(`🔍 1 of ${totalPages}`).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("jq_page_next").setLabel(">").setStyle(ButtonStyle.Secondary).setDisabled(accounts.length <= 25),
  ));

  await i.reply({ embeds: [embed], components: rows, ephemeral: true });
}

async function handleNewLogin(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your Contrail account first with `/link`", ephemeral: true });
  if (user.tier === "EXPIRED") return i.reply({ content: "❌ Your subscription has expired. Redeem a code with `/redeem`", ephemeral: true });

  const platformOptions = Object.entries(PLATFORMS).map(([key, p]) =>
    new StringSelectMenuOptionBuilder().setLabel(`${p.name}`).setValue(key).setDescription("🟢 Working").setEmoji(p.emoji),
  );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("jq_select_platform")
      .setPlaceholder("Select a platform...")
      .addOptions(platformOptions.slice(0, 25)),
  );

  await i.reply({ content: "**Select a platform:**", components: [row], ephemeral: true });
}

async function handleQueuePlatformSelect(i: StringSelectMenuInteraction) {
  const platform = i.values[0];
  const p = PLATFORMS[platform];
  if (!p) return i.reply({ content: "Invalid platform.", ephemeral: true });

  const modal = new ModalBuilder()
    .setCustomId(`login_modal_${platform}`)
    .setTitle(`SIGN IN — ${p.name.toUpperCase()}`);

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
    .setTitle("ACCOUNT CONNECTED")
    .setColor(BRAND.color)
    .addFields(
      { name: "Platform", value: p?.name ?? platform, inline: true },
      { name: "Username", value: username.slice(0, 3) + "******", inline: true },
      { name: "Nickname", value: nickname ?? "none", inline: true },
    )
    .setFooter({ text: "YOUR CREDENTIALS ARE ENCRYPTED. CONTRAIL NEVER STORES THEM IN PLAIN TEXT." });

  // Show task picker
  const tasks = p?.tasks ?? [{ key: "all", label: "All", emoji: "📁", description: "all tasks" }];
  const taskOptions = tasks.map((t) =>
    new StringSelectMenuOptionBuilder().setLabel(t.label).setValue(`${account.id}::${t.key}`).setDescription(t.description).setEmoji(t.emoji),
  );

  const taskRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("queue_pick_task")
      .setPlaceholder("Select a list")
      .addOptions(taskOptions),
  );

  const skipRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("queue_skip_task").setLabel("Skip — just save the account").setStyle(ButtonStyle.Secondary),
  );

  await i.editReply({ embeds: [embed], components: [taskRow, skipRow] });
}

// ── My Hub handler ──

async function handleMyHub(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your Contrail account first with `/link`", ephemeral: true });

  const [jobCount, accountCount, scheduleCount, hoursSaved] = await Promise.all([
    prisma.job.count({ where: { userId: user.id, status: "COMPLETED" } }),
    prisma.connectedAccount.count({ where: { userId: user.id } }),
    prisma.schedule.count({ where: { userId: user.id } }),
    prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } }),
  ]);
  const todaySlots = await prisma.job.count({ where: { userId: user.id, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } });

  const tierLabel = user.tier === "PLUS" ? "Contrail Pro" : user.tier === "STARTER" ? "Contrail Basic" : user.tier === "TRIAL" ? "Contrail Trial" : "Expired";

  // Profile banner embed
  const profileEmbed = new EmbedBuilder()
    .setAuthor({ name: i.user.username, iconURL: i.user.displayAvatarURL() })
    .setDescription(`**${tierLabel}**\n${jobCount} tasks done • ${Math.round(hoursSaved._sum.hoursSaved ?? 0)} hours saved`)
    .setColor(BRAND.color)
    .setThumbnail(i.user.displayAvatarURL({ size: 128 }));

  // Slots embed
  const slotsEmbed = new EmbedBuilder()
    .setDescription(`ℹ️ **Your Slots**\n${todaySlots > 0 ? `${todaySlots} used today` : "None used today"}`)
    .setColor(BRAND.color);

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("hub_view_slots").setLabel("View Slots").setStyle(ButtonStyle.Secondary).setEmoji("ℹ️"),
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("hub_accounts").setLabel(`Accounts (${accountCount})`).setStyle(ButtonStyle.Secondary).setEmoji("👤"),
    new ButtonBuilder().setCustomId("hub_schedules").setLabel(`Schedules (${scheduleCount} of 46)`).setStyle(ButtonStyle.Secondary).setEmoji("🕐"),
    new ButtonBuilder().setCustomId("hub_groups").setLabel("Groups").setStyle(ButtonStyle.Secondary).setEmoji("📁"),
  );

  const row3 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("hub_settings").setLabel("Settings").setStyle(ButtonStyle.Secondary).setEmoji("⚙️"),
    new ButtonBuilder().setCustomId("hub_history").setLabel("History").setStyle(ButtonStyle.Secondary).setEmoji("🕐"),
    new ButtonBuilder().setCustomId("hub_more").setLabel("...").setStyle(ButtonStyle.Secondary),
  );

  await i.reply({ embeds: [profileEmbed, slotsEmbed], components: [row1, row2, row3], ephemeral: true });
}

// ── Hub Accounts handler ──

async function handleHubAccounts(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id }, orderBy: { platform: "asc" } });

  if (!accounts.length) {
    return i.reply({ content: "No accounts. Use **Join Queue > New Login** to add one.", ephemeral: true });
  }

  // Group by platform
  const byPlatform = new Map<string, typeof accounts>();
  for (const a of accounts) {
    const list = byPlatform.get(a.platform) ?? [];
    list.push(a);
    byPlatform.set(a.platform, list);
  }

  const embed = new EmbedBuilder()
    .setTitle(`ACCOUNTS (${accounts.length})`)
    .setColor(BRAND.color);

  // Platform selector
  const platformOptions = [...byPlatform.entries()].map(([key, accs]) => {
    const p = PLATFORMS[key];
    return new StringSelectMenuOptionBuilder()
      .setLabel(`${p?.name ?? key} — ${accs.length} account${accs.length !== 1 ? "s" : ""}`)
      .setValue(key)
      .setEmoji(p?.emoji ?? "📦");
  });

  // Add "Add Account" option at the top
  platformOptions.unshift(
    new StringSelectMenuOptionBuilder().setLabel("Add Account").setValue("__add__").setEmoji("⊕").setDescription("Connect a new platform account"),
  );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("hub_select_platform")
      .setPlaceholder("Select a platform")
      .addOptions(platformOptions.slice(0, 25)),
  );

  await i.reply({ embeds: [embed], components: [row], ephemeral: true });
}

// ── Hub Account Detail (after selecting platform) ──

async function handleHubPlatformSelect(i: StringSelectMenuInteraction) {
  const platform = i.values[0];
  if (platform === "__add__") {
    return handleNewLogin(i as unknown as ButtonInteraction);
  }

  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id, platform } });
  const p = PLATFORMS[platform];

  if (!accounts.length) return i.update({ content: `No accounts for ${p?.name ?? platform}.`, embeds: [], components: [] });

  // Show the account with platform dropdown + account dropdown
  const account = accounts[0];
  await showAccountDetail(i, user, account, platform);
}

async function showAccountDetail(i: StringSelectMenuInteraction | ButtonInteraction, user: { id: string }, account: { id: string; platform: string; nickname: string | null; settingsOverrides: unknown }, platform: string) {
  const p = PLATFORMS[platform];
  const settings = account.settingsOverrides as Record<string, unknown> | null;
  const isCustom = settings && Object.keys(settings).length > 0;

  // Get all platforms the user has accounts on (for the platform dropdown)
  const allAccounts = await prisma.connectedAccount.findMany({ where: { userId: user.id }, orderBy: { platform: "asc" } });
  const platformsWithAccounts = [...new Set(allAccounts.map((a) => a.platform))];
  const accountsOnPlatform = allAccounts.filter((a) => a.platform === platform);

  const embed = new EmbedBuilder()
    .setTitle(`ACCOUNTS (${allAccounts.length})`)
    .setColor(BRAND.color);

  const rows: ActionRowBuilder<StringSelectMenuBuilder | ButtonBuilder>[] = [];

  // Row 1: Platform dropdown
  const platformOptions = platformsWithAccounts.map((key) => {
    const pd = PLATFORMS[key];
    const opt = new StringSelectMenuOptionBuilder()
      .setLabel(pd?.name ?? key)
      .setValue(key)
      .setEmoji(pd?.badge ? { name: pd.badge } : pd?.emoji ?? "📦");
    if (key === platform) opt.setDefault(true);
    return opt;
  });
  platformOptions.push(
    new StringSelectMenuOptionBuilder().setLabel("Add Account").setValue("__add__").setEmoji("⊕").setDescription("Connect a new platform account"),
  );

  rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("hub_select_platform")
      .setPlaceholder(`${p?.badge ?? p?.emoji} ${p?.name}`)
      .addOptions(platformOptions),
  ));

  // Row 2: Account dropdown (if multiple accounts on this platform)
  if (accountsOnPlatform.length > 0) {
    const accountOptions = accountsOnPlatform.map((a) => {
      const opt = new StringSelectMenuOptionBuilder()
        .setLabel(a.nickname ?? "Account")
        .setValue(`${platform}::${a.id}`)
        .setEmoji(p?.badge ? { name: p.badge } : p?.emoji ?? "📦");
      if (a.id === account.id) opt.setDefault(true);
      return opt;
    });

    rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("hub_select_account")
        .setPlaceholder(`${p?.badge ?? p?.emoji} ${account.nickname ?? "Account"}`)
        .addOptions(accountOptions),
    ));
  }

  // Settings display
  embed.setDescription(
    `**Settings${isCustom ? " (custom)" : ""}**\n` +
    formatTaskSettings(settings, platform)
  );

  // Row 3: Edit button for settings
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`acc_edit_settings_${account.id}`).setLabel("Edit").setStyle(ButtonStyle.Secondary).setEmoji("✏️"),
  ));

  // Row 4: Edit Nickname + Delete + ...
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`acc_edit_nickname_${account.id}`).setLabel("Edit Nickname").setStyle(ButtonStyle.Secondary).setEmoji("✏️"),
    new ButtonBuilder().setCustomId(`acc_delete_${account.id}`).setLabel("Delete").setStyle(ButtonStyle.Danger).setEmoji("🗑️"),
    new ButtonBuilder().setCustomId(`acc_more_${account.id}`).setLabel("···").setStyle(ButtonStyle.Secondary),
  ));

  if ("update" in i && typeof i.update === "function") {
    await i.update({ content: "", embeds: [embed], components: rows });
  } else {
    await i.reply({ embeds: [embed], components: rows, ephemeral: true });
  }
}

// ── Account Settings Modal ──

async function handleAccountSettingsEdit(i: ButtonInteraction, accountId: string) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const account = await prisma.connectedAccount.findFirst({ where: { id: accountId, userId: user.id } });
  if (!account) return i.reply({ content: "Account not found.", ephemeral: true });

  const p = PLATFORMS[account.platform];
  const settings = (account.settingsOverrides as Record<string, unknown>) ?? {};
  const ts = (settings.taskSettings as Record<string, unknown>) ?? {};
  const currentTime = (ts.time as string) ?? "22s-35s";
  const currentMistakes = (ts.mistakes as number) ?? 0;
  const currentBookwork = (ts.bookwork as string) ?? "low";

  const embed = new EmbedBuilder()
    .setTitle(`${(p?.name ?? account.platform).toUpperCase()} SETTINGS`)
    .setColor(BRAND.color)
    .setDescription(
      `**Current settings:**\n${formatTaskSettings(settings, account.platform)}\n\n` +
      "Use the dropdowns below to change settings."
    );

  const rows: ActionRowBuilder<StringSelectMenuBuilder | ButtonBuilder>[] = [];

  // Time per question dropdown
  const timeOptions = [
    { label: "22s to 35s (default)", value: "22s-35s", description: "Realistic time per question" },
    { label: "⚠ Instant (0s) — RISKY", value: "instant", description: "No wait — may trigger detection" },
    { label: "⚠ Quick (10s-35s) — RISKY", value: "quick", description: "Fast — may trigger detection" },
    { label: "Normal (30s-1m40s)", value: "normal", description: "Average student pace" },
    { label: "Slow (1m-3m20s)", value: "slow", description: "Taking your time" },
    { label: "10 minutes", value: "10min", description: "Total ~10 min" },
    { label: "15 minutes", value: "15min", description: "Total ~15 min" },
    { label: "20 minutes", value: "20min", description: "Total ~20 min" },
    { label: "30 minutes", value: "30min", description: "Total ~30 min" },
    { label: "45 minutes", value: "45min", description: "Total ~45 min" },
    { label: "1 hour", value: "1h", description: "Total ~1 hour" },
    { label: "Custom time...", value: "custom", description: "Enter your own time in seconds" },
  ].map((o) => {
    const opt = new StringSelectMenuOptionBuilder().setLabel(o.label).setValue(`${accountId}::time::${o.value}`).setDescription(o.description);
    if (o.value === currentTime) opt.setDefault(true);
    return opt;
  });

  rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("settings_dropdown")
      .setPlaceholder(`🕐 Time: ${currentTime}`)
      .addOptions(timeOptions),
  ));

  // Mistakes dropdown
  const mistakeOptions = [
    { label: "No mistakes", value: "0", description: "100% correct answers" },
    { label: "1 wrong", value: "1", description: "1 incorrect answer" },
    { label: "2 wrong", value: "2", description: "2 incorrect answers" },
    { label: "3 wrong", value: "3", description: "3 incorrect answers" },
    { label: "5 wrong", value: "5", description: "5 incorrect answers" },
    { label: "About 5%", value: "5%", description: "~5% of answers wrong" },
    { label: "About 10%", value: "10%", description: "~10% of answers wrong" },
    { label: "About 15%", value: "15%", description: "~15% of answers wrong" },
    { label: "About 20%", value: "20%", description: "~20% of answers wrong" },
    { label: "About 25%", value: "25%", description: "~25% of answers wrong" },
  ].map((o) => {
    const opt = new StringSelectMenuOptionBuilder().setLabel(o.label).setValue(`${accountId}::mistakes::${o.value}`).setDescription(o.description);
    if (o.value === String(currentMistakes)) opt.setDefault(true);
    return opt;
  });

  rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("settings_mistakes_dropdown")
      .setPlaceholder(`📊 Mistakes: ${currentMistakes === 0 ? "none" : currentMistakes}`)
      .addOptions(mistakeOptions),
  ));

  // Each mistake is dropdown
  const currentMistakeType = (ts.mistakeType as string) ?? "left_unanswered";
  const mistakeTypeOptions = [
    { label: "Left unanswered", value: "left_unanswered", description: "Question skipped entirely", emoji: "⊖" },
    { label: "Answered wrong", value: "answered_wrong", description: "Wrong answer submitted", emoji: "✕" },
    { label: "Wrong then correct", value: "wrong_then_correct", description: "Wrong first, then corrected", emoji: "↻" },
  ].map((o) => {
    const opt = new StringSelectMenuOptionBuilder().setLabel(o.label).setValue(`${accountId}::mistakeType::${o.value}`).setDescription(o.description).setEmoji(o.emoji);
    if (o.value === currentMistakeType) opt.setDefault(true);
    return opt;
  });

  rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("settings_mistake_type_dropdown")
      .setPlaceholder(`⊖ Each mistake is: ${currentMistakeType.replace(/_/g, " ")}`)
      .addOptions(mistakeTypeOptions),
  ));

  // Bookwork dropdown (only for platforms that have it)
  if (p?.hasBookwork) {
    const bookworkOptions = [
      { label: "Every check right", value: "high", description: "Always get bookwork checks correct" },
      { label: "About half right", value: "medium", description: "Get roughly half correct" },
      { label: "Every check wrong", value: "low", description: "Always get bookwork checks wrong" },
    ].map((o) => {
      const opt = new StringSelectMenuOptionBuilder().setLabel(o.label).setValue(`${accountId}::bookwork::${o.value}`).setDescription(o.description);
      if (o.value === currentBookwork) opt.setDefault(true);
      return opt;
    });

    rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("settings_bookwork_dropdown")
        .setPlaceholder(`📊 Bookwork: ${currentBookwork}`)
        .addOptions(bookworkOptions),
    ));
  }

  // Reset button
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`acc_reset_settings_${accountId}`).setLabel("Reset to defaults").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`acc_back_${accountId}`).setLabel("Back").setStyle(ButtonStyle.Secondary),
  ));

  await i.reply({ embeds: [embed], components: rows, ephemeral: true });
}

async function handleSettingsDropdown(i: StringSelectMenuInteraction) {
  const [accountId, settingType, value] = i.values[0].split("::");

  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const account = await prisma.connectedAccount.findFirst({ where: { id: accountId, userId: user.id } });
  if (!account) return i.reply({ content: "Account not found.", ephemeral: true });

  // Custom time — open a modal to enter seconds
  if (settingType === "time" && value === "custom") {
    const modal = new ModalBuilder()
      .setCustomId(`custom_time_modal_${accountId}`)
      .setTitle("CUSTOM TIME");

    const timeInput = new TextInputBuilder()
      .setCustomId("custom_seconds")
      .setLabel("Time in seconds (e.g. 120 for 2 minutes)")
      .setStyle(TextInputStyle.Short)
      .setPlaceholder("Enter seconds (0-10800)")
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(timeInput));
    return i.showModal(modal);
  }

  const existing = (account.settingsOverrides as Record<string, unknown>) ?? {};
  const taskSettings: Record<string, unknown> = { ...(existing.taskSettings as Record<string, unknown> ?? {}) };

  if (settingType === "time") {
    taskSettings.time = value;
    delete taskSettings.customTimeSeconds;
  } else if (settingType === "mistakes") {
    if (value.endsWith("%")) {
      taskSettings.mistakes = parseInt(value);
      taskSettings.mistakesAsPercent = true;
    } else {
      taskSettings.mistakes = parseInt(value);
      taskSettings.mistakesAsPercent = false;
    }
  } else if (settingType === "mistakeType") {
    taskSettings.mistakeType = value;
  } else if (settingType === "bookwork") {
    taskSettings.bookwork = value;
  }

  await prisma.connectedAccount.update({
    where: { id: accountId },
    data: { settingsOverrides: { ...existing, taskSettings } as Record<string, unknown> as never },
  });

  const p = PLATFORMS[account.platform];
  await i.reply({ content: `✅ **${p?.name}** ${settingType} updated to **${value}**`, ephemeral: true });
}

async function handleCustomTimeModal(i: ModalSubmitInteraction, accountId: string) {
  await i.deferReply({ ephemeral: true });

  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first.");

  const account = await prisma.connectedAccount.findFirst({ where: { id: accountId, userId: user.id } });
  if (!account) return i.editReply("Account not found.");

  const secondsStr = i.fields.getTextInputValue("custom_seconds").trim();
  const seconds = parseInt(secondsStr);
  if (isNaN(seconds) || seconds < 0 || seconds > 10800) return i.editReply("Invalid time. Enter 0-10800 seconds.");

  const existing = (account.settingsOverrides as Record<string, unknown>) ?? {};
  const taskSettings: Record<string, unknown> = { ...(existing.taskSettings as Record<string, unknown> ?? {}) };
  taskSettings.time = "custom";
  taskSettings.customTimeSeconds = seconds;

  await prisma.connectedAccount.update({
    where: { id: accountId },
    data: { settingsOverrides: { ...existing, taskSettings } as Record<string, unknown> as never },
  });

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const label = `${mins > 0 ? `${mins}m` : ""}${secs > 0 ? `${secs}s` : mins === 0 ? "0s" : ""}`;
  const p = PLATFORMS[account.platform];
  await i.editReply(`✅ **${p?.name}** time set to **${label}** (custom)`);
}

async function handleHubAccountSelect(i: StringSelectMenuInteraction) {
  const [platform, accountId] = i.values[0].split("::");

  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const account = await prisma.connectedAccount.findFirst({ where: { id: accountId, userId: user.id } });
  if (!account) return i.reply({ content: "Account not found.", ephemeral: true });

  await showAccountDetail(i, user, account, platform);
}

async function handleResetSettings(i: ButtonInteraction, accountId: string) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  await prisma.connectedAccount.update({ where: { id: accountId }, data: { settingsOverrides: null } });
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  const p = account ? PLATFORMS[account.platform] : null;
  await i.reply({ content: `✅ **${p?.name ?? "Account"}** settings reset to defaults.`, ephemeral: true });
}

// ── New slash command handlers ──

async function handleMyStats(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first with `/link`");

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const monthAgo = new Date(now.getTime() - 30 * 86400000);

  const [total, completed, thisWeek, thisMonth, hoursSaved, platforms] = await Promise.all([
    prisma.job.count({ where: { userId: user.id } }),
    prisma.job.count({ where: { userId: user.id, status: "COMPLETED" } }),
    prisma.job.count({ where: { userId: user.id, createdAt: { gte: weekAgo } } }),
    prisma.job.count({ where: { userId: user.id, createdAt: { gte: monthAgo } } }),
    prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } }),
    prisma.job.groupBy({ by: ["platform"], where: { userId: user.id, status: "COMPLETED" }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 3 }),
  ]);

  const hours = (hoursSaved._sum.hoursSaved ?? 0).toFixed(1);
  const avgHours = total > 0 ? ((hoursSaved._sum.hoursSaved ?? 0) / completed).toFixed(1) : "0";
  const avgLabel = `${avgHours}h per job`;
  const successRate = total > 0 ? ((completed / total) * 100).toFixed(0) : "0";
  const topPlatforms = platforms.map((p) => {
    const def = PLATFORMS[p.platform];
    return `${def?.emoji ?? "📦"} ${def?.name ?? p.platform} (${p._count.id})`;
  }).join("\n") || "None yet";

  const embed = new EmbedBuilder()
    .setTitle("YOUR STATS")
    .setColor(BRAND.color)
    .addFields(
      { name: "Total Jobs", value: `${total}`, inline: true },
      { name: "Completed", value: `${completed} (${successRate}%)`, inline: true },
      { name: "Hours Saved", value: `${hours}h`, inline: true },
      { name: "This Week", value: `${thisWeek}`, inline: true },
      { name: "This Month", value: `${thisMonth}`, inline: true },
      { name: "Avg Turnaround", value: avgLabel, inline: true },
      { name: "Top Platforms", value: topPlatforms },
      { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
      { name: "Credits", value: `${user.credits}`, inline: true },
    );

  await i.editReply({ embeds: [embed] });
}

async function handleClassroom(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first with `/link`");

  if (!user.classroomEnabled) return i.editReply("Classroom is disabled. Turn it on with `/settings toggle:classroom`");

  const assignments = await prisma.classroomAssignment.findMany({
    where: { userId: user.id },
    orderBy: { dueDate: "asc" },
    take: 15,
  });

  if (!assignments.length) return i.editReply("No Classroom assignments found. Connect Google Classroom from the web dashboard.");

  const now = new Date();
  const urgencyLabel = (due: Date | null) => {
    if (!due) return "📅 No due date";
    const diff = due.getTime() - now.getTime();
    if (diff < 0) return "🔴 OVERDUE";
    if (diff < 86400000) return "🟠 TODAY";
    if (diff < 172800000) return "🟡 TOMORROW";
    if (diff < 604800000) return "🔵 THIS WEEK";
    return "⚪ LATER";
  };

  const statusLabel = (s: string) => {
    if (s === "APPROVED") return "✅";
    if (s === "DRAFTED") return "👁️";
    if (s === "HANDED_OFF") return "🔄";
    if (s === "DISMISSED") return "🚫";
    return "⏳";
  };

  const desc = assignments.map((a) => {
    const urg = urgencyLabel(a.dueDate);
    const st = statusLabel(a.status);
    const due = a.dueDate ? `<t:${Math.floor(a.dueDate.getTime() / 1000)}:R>` : "no date";
    const sub = a.detectedSubject ? `[${a.detectedSubject}] ` : "";
    return `${st} ${urg} ${sub}**${a.title}**\n   Due ${due} — \`${a.id.slice(-6)}\``;
  }).join("\n\n");

  const drafted = assignments.filter((a) => a.status === "DRAFTED").length;

  const embed = new EmbedBuilder()
    .setTitle(`CLASSROOM (${assignments.length} assignments)`)
    .setColor(BRAND.color)
    .setDescription(desc);

  if (drafted > 0) {
    embed.setFooter({ text: `${drafted} ready to submit — /approve <id> or /approveall` });
  }

  await i.editReply({ embeds: [embed] });
}

async function handleApprove(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first with `/link`");

  const idFragment = i.options.getString("id", true).trim();

  const assignment = await prisma.classroomAssignment.findFirst({
    where: {
      userId: user.id,
      id: { endsWith: idFragment },
      status: "DRAFTED",
    },
  });

  if (!assignment) return i.editReply(`No drafted assignment found ending in \`${idFragment}\`. Use \`/classroom\` to see IDs.`);

  await prisma.classroomAssignment.update({
    where: { id: assignment.id },
    data: { status: "APPROVED" },
  });

  await prisma.activityLog.create({
    data: { userId: user.id, action: "CLASSROOM_APPROVED", details: { assignmentId: assignment.id, title: assignment.title, source: "discord" } },
  });

  await i.editReply(`✅ **${assignment.title}** approved and queued for submission.`);
}

async function handleApproveAll(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first with `/link`");

  const reviewed = await prisma.classroomAssignment.findMany({
    where: { userId: user.id, status: "DRAFTED" },
  });

  if (!reviewed.length) return i.editReply("No drafted assignments to approve.");

  await prisma.classroomAssignment.updateMany({
    where: { userId: user.id, status: "DRAFTED" },
    data: { status: "APPROVED" },
  });

  for (const a of reviewed) {
    await prisma.activityLog.create({
      data: { userId: user.id, action: "CLASSROOM_APPROVED", details: { assignmentId: a.id, title: a.title, source: "discord-bulk" } },
    });
  }

  const titles = reviewed.slice(0, 5).map((a) => `• ${a.title}`).join("\n");
  const extra = reviewed.length > 5 ? `\n...and ${reviewed.length - 5} more` : "";

  await i.editReply(`✅ **${reviewed.length}** assignments approved:\n${titles}${extra}`);
}

async function handlePreview(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.editReply("Link your account first with `/link`");

  const idFragment = i.options.getString("id", true).trim();

  const assignment = await prisma.classroomAssignment.findFirst({
    where: { userId: user.id, id: { endsWith: idFragment }, status: "DRAFTED" },
    include: { drafts: { orderBy: { version: "desc" }, take: 1 } },
  });

  if (!assignment) return i.editReply(`No drafted assignment ending in \`${idFragment}\`. Use \`/classroom\` to see IDs.`);

  const draft = assignment.drafts[0];
  if (!draft) return i.editReply("No draft found for this assignment.");

  const content = draft.humanizedContent ?? draft.content;
  const truncated = content.length > 3800 ? content.slice(0, 3800) + "\n\n... (truncated)" : content;

  const embed = new EmbedBuilder()
    .setTitle(`PREVIEW: ${assignment.title}`)
    .setColor(BRAND.color)
    .setDescription(truncated)
    .setFooter({ text: `v${draft.version} — ${assignment.courseName} — \`${assignment.id.slice(-6)}\`` });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`approve_draft_${assignment.id}`).setLabel("APPROVE").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`dismiss_draft_${assignment.id}`).setLabel("DISMISS").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`regen_draft_${assignment.id}`).setLabel("REGENERATE").setStyle(ButtonStyle.Secondary),
  );

  await i.editReply({ embeds: [embed], components: [row] });
}

async function handleTheme(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first with `/link`", ephemeral: true });

  const mode = i.options.getString("mode", true).toUpperCase().trim();
  if (!["LIGHT", "DARK", "AUTO"].includes(mode)) return i.reply({ content: "Pick LIGHT, DARK, or AUTO.", ephemeral: true });

  await prisma.user.update({ where: { id: user.id }, data: { theme: { mode } } });
  const labels: Record<string, string> = { LIGHT: "☀️ Light", DARK: "🌙 Dark", AUTO: "🔄 Auto (follows system)" };
  await i.reply({ content: `Theme set to **${labels[mode]}**`, ephemeral: true });
}

async function handleHealth(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });

  const since = new Date(Date.now() - 86400000);
  const platforms = Object.entries(PLATFORMS);

  const statuses = await Promise.all(
    platforms.map(async ([key, p]) => {
      const jobs = await prisma.job.findMany({
        where: { platform: key, createdAt: { gte: since } },
        select: { status: true },
      });
      const total = jobs.length;
      const completed = jobs.filter((j) => j.status === "COMPLETED").length;
      const failed = jobs.filter((j) => j.status === "FAILED").length;
      const rate = total > 0 ? completed / total : 1;
      const indicator = total === 0 ? "⚪" : rate >= 0.9 ? "🟢" : rate >= 0.5 ? "🟡" : "🔴";
      return { emoji: p.emoji, name: p.name, indicator, rate, total, completed, failed };
    }),
  );

  const active = statuses.filter((s) => s.total > 0);
  const inactive = statuses.filter((s) => s.total === 0);

  let desc = "";
  if (active.length) {
    desc += active
      .sort((a, b) => a.rate - b.rate)
      .map((s) => `${s.indicator} ${s.emoji} **${s.name}** — ${(s.rate * 100).toFixed(0)}% (${s.completed}/${s.total})${s.failed ? ` ❌${s.failed}` : ""}`)
      .join("\n");
  }
  if (inactive.length) {
    desc += `\n\n⚪ **No activity (24h):** ${inactive.map((s) => `${s.emoji} ${s.name}`).join(", ")}`;
  }

  const todayJobs = await prisma.job.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } });
  const dailyLimit = 50;

  const embed = new EmbedBuilder()
    .setTitle("PLATFORM HEALTH")
    .setColor(BRAND.color)
    .setDescription(desc)
    .addFields(
      { name: "Daily Usage", value: `${progressBar(Math.min(100, Math.round((todayJobs / dailyLimit) * 100)))} (${todayJobs}/${dailyLimit})` },
    )
    .setTimestamp();

  await i.editReply({ embeds: [embed] });
}

async function handlePay(i: ChatInputCommandInteraction) {
  await i.deferReply({ ephemeral: true });
  const user = await getUserByDiscord(i.user.id);
  const username = user ? (user.name ?? user.email.split("@")[0]) : i.user.username;
  const ref = `CTRL-${username.toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const tierEmbed = new EmbedBuilder()
    .setTitle("PAYMENT")
    .setColor(BRAND.color)
    .setDescription("pick a tier and send a bank transfer.")
    .addFields(
      { name: "STARTER — £5/month", value: "classroom engine, solver (10/day), past paper vault." },
      { name: "PLUS — £10/month", value: "everything in starter + platform automation (3/day), unlimited solver." },
      { name: "EXAM PASS — £15 one-off", value: "plus features for 2 months during exam season." },
    );

  const detailsEmbed = new EmbedBuilder()
    .setTitle("BANK DETAILS")
    .setColor(BRAND.color)
    .addFields(
      { name: "Sort Code", value: `\`${SORT_CODE}\``, inline: true },
      { name: "Account No.", value: `\`${ACCOUNT_NO}\``, inline: true },
      { name: "Name", value: `\`${ACCOUNT_HOLDER}\``, inline: true },
      { name: "Your Reference", value: `\`${ref}\``, inline: false },
    )
    .setFooter({ text: "use the EXACT reference or we cant match your payment." });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`dm_pay_copy_${ref}`).setLabel("COPY ALL DETAILS").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("dm_pay_sent").setLabel("IVE SENT IT").setStyle(ButtonStyle.Success),
  );

  await i.editReply({ embeds: [tierEmbed, detailsEmbed], components: [row] });
}

// ── Hub Schedules handler ──

async function handleSlashTicket(i: ChatInputCommandInteraction) {
  if (!i.guild) return i.reply({ content: "Use this in a server.", ephemeral: true });
  const topic = i.options.getString("topic") ?? "No topic";
  const user = await getUserByDiscord(i.user.id);

  const existingChannel = i.guild.channels.cache.find(
    (c) => "name" in c && (c as { name: string }).name === `ticket-${i.user.username.toLowerCase()}`
  );
  if (existingChannel) return i.reply({ content: `you already have one open: <#${existingChannel.id}>`, ephemeral: true });

  const supportCategory = i.guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && "name" in c && (c as { name: string }).name.toLowerCase().includes("support")
  );

  const ticketChannel = await i.guild.channels.create({
    name: `ticket-${i.user.username.toLowerCase()}`,
    type: ChannelType.GuildText,
    parent: supportCategory?.id,
    permissionOverwrites: [
      { id: i.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
    ],
  });

  const embed = new EmbedBuilder()
    .setTitle("SUPPORT TICKET")
    .setColor(BRAND.color)
    .setDescription(`opened by <@${i.user.id}>${user ? `\n${tierEmoji(user.tier)} **${user.tier}**` : ""}`)
    .addFields({ name: "Topic", value: topic })
    .setFooter({ text: "an admin will be with you shortly. use ?close to close." });
  await ticketChannel.send({ embeds: [embed] });
  await i.reply({ content: `ticket opened: <#${ticketChannel.id}>`, ephemeral: true });
}

async function handleSlashPapers(i: ChatInputCommandInteraction) {
  await i.deferReply();
  const subject = i.options.getString("subject", true);
  const topic = i.options.getString("topic") ?? "";

  const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/papers/search?subject=${encodeURIComponent(subject)}&q=${encodeURIComponent(topic)}&limit=5`);
  const data = await res.json();
  const papers = data.papers ?? [];

  if (papers.length === 0) return i.editReply(`no papers found for **${subject}**${topic ? ` on "${topic}"` : ""}`);

  const embed = new EmbedBuilder()
    .setTitle(`PAPERS — ${subject.toUpperCase()}${topic ? ` — ${topic}` : ""}`)
    .setColor(BRAND.color)
    .setDescription(papers.map((p: { title: string; board: string; year: number; url?: string }, idx: number) =>
      `**${idx + 1}.** ${p.title} (${p.board}, ${p.year})${p.url ? ` [link](${p.url})` : ""}`
    ).join("\n"))
    .setFooter({ text: `${papers.length} results` });
  return i.editReply({ embeds: [embed] });
}

async function handleSlashPoll(i: ChatInputCommandInteraction) {
  const question = i.options.getString("question", true);
  const optionsRaw = i.options.getString("options", true);
  const options = optionsRaw.split("|").map((s: string) => s.trim()).filter(Boolean).slice(0, 5);
  if (options.length < 2) return i.reply({ content: "need at least 2 options", ephemeral: true });

  const emojis = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];
  const embed = new EmbedBuilder()
    .setTitle("POLL")
    .setColor(BRAND.color)
    .setDescription(`**${question}**\n\n${options.map((o: string, idx: number) => `${emojis[idx]} ${o}`).join("\n")}`)
    .setFooter({ text: `by ${i.user.username}` });

  const msg = await i.reply({ embeds: [embed], fetchReply: true });
  for (let idx = 0; idx < options.length; idx++) {
    await msg.react(emojis[idx]);
  }
}

async function handleSlashQuickRun(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "link your account first", ephemeral: true });
  if (user.holidayMode) return i.reply({ content: "holiday mode is on", ephemeral: true });

  const platform = i.options.getString("platform", true).toLowerCase();
  const account = await prisma.connectedAccount.findFirst({ where: { userId: user.id, platform } });
  if (!account) return i.reply({ content: `no account for **${PLATFORMS[platform]?.name ?? platform}**`, ephemeral: true });

  const job = await prisma.job.create({
    data: { userId: user.id, accountId: account.id, platform, task: "all", status: "QUEUED", priority: 0, rush: false },
  });
  await prisma.activityLog.create({
    data: { userId: user.id, action: "JOB_CREATED", details: { jobId: job.id, platform, task: "all", source: "discord-quickrun" } },
  });

  const p = PLATFORMS[platform];
  await i.reply(`⏳ queued ${p?.emoji ?? "📦"} **${p?.name ?? platform}** — job \`${job.id.slice(-8)}\``);
}

async function handleSlashCatchUp(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "link your account first", ephemeral: true });

  await i.deferReply();
  const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/catchup`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": user.id },
  });
  const data = await res.json();
  if (data.queued > 0) {
    await i.editReply(`queued **${data.queued}** overdue assignments — they'll go out at realistic times`);
  } else {
    await i.editReply("nothing overdue right now");
  }
}

async function handleSlashFlashcards(i: ChatInputCommandInteraction) {
  const subject = i.options.getString("subject", true);
  const topic = i.options.getString("topic", true);

  await i.deferReply();
  const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/flashcards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subject, topic, count: 5, level: "GCSE" }),
  });
  const data = await res.json();
  const cards = data.cards ?? [];
  if (cards.length === 0) return i.editReply("couldn't generate any, try again");

  const embed = new EmbedBuilder()
    .setColor(BRAND.color)
    .setTitle(`${subject.toUpperCase()} — ${topic}`)
    .setDescription(cards.map((c: { front: string; back: string }, idx: number) =>
      `**${idx + 1}. ${c.front}**\n${c.back}`
    ).join("\n\n"))
    .setFooter({ text: `${cards.length} cards` });
  await i.editReply({ embeds: [embed] });
}

async function handleSlashEmergency(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "link your account first", ephemeral: true });

  const { count } = await prisma.job.updateMany({
    where: { userId: user.id, status: { in: ["QUEUED", "RUNNING"] } },
    data: { status: "CANCELLED" },
  });

  if (count === 0) return i.reply({ content: "no active jobs to stop", ephemeral: true });
  await i.reply(`🛑 stopped **${count}** job${count !== 1 ? "s" : ""}`);
}

async function handleSlashSettings(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "link your account first", ephemeral: true });

  const sub = i.options.getSubcommand();

  if (sub === "view") {
    const textbooks = (user.textbooks as Record<string, string>) ?? {};
    const tbLines = Object.entries(textbooks).map(([subj, book]) => `${subj}: ${book}`).join("\n") || "none set";
    const embed = new EmbedBuilder()
      .setTitle("YOUR SETTINGS")
      .setColor(BRAND.color)
      .addFields(
        { name: "YEAR GROUP", value: user.yearGroup ? `Year ${user.yearGroup}` : "not set", inline: true },
        { name: "EXAM BOARD", value: user.examBoard ?? "not set", inline: true },
        { name: "SPAG LEVEL", value: `${user.spagLevel ?? 3}/5`, inline: true },
        { name: "TEXTBOOKS", value: tbLines },
      );
    return i.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === "year") {
    const yg = i.options.getInteger("group", true);
    await prisma.user.update({ where: { id: user.id }, data: { yearGroup: yg } });
    return i.reply({ content: `set to year ${yg}`, ephemeral: true });
  }

  if (sub === "examboard") {
    const board = i.options.getString("board", true);
    await prisma.user.update({ where: { id: user.id }, data: { examBoard: board } });
    return i.reply({ content: `exam board set to ${board}`, ephemeral: true });
  }

  if (sub === "spag") {
    const level = i.options.getInteger("level", true);
    await prisma.user.update({ where: { id: user.id }, data: { spagLevel: level } });
    const labels = ["", "messy", "below avg", "normal", "tidy", "near perfect"];
    return i.reply({ content: `spag set to ${level} (${labels[level]})`, ephemeral: true });
  }

  if (sub === "textbook") {
    const subject = i.options.getString("subject", true);
    const book = i.options.getString("book", true);
    const existing = (user.textbooks as Record<string, string>) ?? {};
    existing[subject.toLowerCase()] = book;
    await prisma.user.update({ where: { id: user.id }, data: { textbooks: existing } });
    return i.reply({ content: `${subject} textbook set to "${book}"`, ephemeral: true });
  }
}

async function handleSlashStyle(i: ChatInputCommandInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "link your account first", ephemeral: true });

  const subject = i.options.getString("subject", true);
  const text = i.options.getString("text", true);

  if (text.length < 100) return i.reply({ content: "need at least 100 characters to analyse your style", ephemeral: true });

  await i.deferReply({ ephemeral: true });

  try {
    const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/classroom/style`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, subject, source: "pasted" }),
    });

    if (!res.ok) {
      return i.editReply("something went wrong saving that, try again");
    }

    await i.editReply(`saved your ${subject} writing style. the classroom engine will match it from now on`);
  } catch {
    await i.editReply("couldnt reach the server rn, try again in a bit");
  }
}

async function handleHubSchedules(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const schedules = await prisma.schedule.findMany({
    where: { userId: user.id },
    include: { account: true },
  });

  if (!schedules.length) return i.reply({ content: "No schedules. Connect an account and set one up from the task detail view.", ephemeral: true });

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const totalSlots = 46;

  const embed = new EmbedBuilder()
    .setTitle(`SCHEDULES (${schedules.length} OF ${totalSlots})`)
    .setColor(BRAND.color);

  // Show each schedule as a card-like block
  const desc = schedules.map((s) => {
    const p = PLATFORMS[s.platform];
    const acc = s.account;
    const statusLabel = s.enabled ? "" : " (paused)";
    const settings = s.settingsOverrides as Record<string, unknown> | null;
    const isCustom = settings && Object.keys(settings).length > 0;

    return (
      `**${p?.badge ?? p?.emoji} ${acc?.nickname ?? "Account"}**\n` +
      `**Schedule${statusLabel}**\n` +
      `${s.task ?? "Homework due"}\n` +
      `every ${days[s.dayOfWeek]} at ${s.timeOfDay}\n` +
      `**Settings${isCustom ? " (custom)" : ""}**\n` +
      formatTaskSettings(settings, s.platform)
    );
  }).join("\n\n─────────\n\n");

  embed.setDescription(desc);

  // Show controls for first schedule
  const first = schedules[0];
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`sched_toggle_${first.id}`).setLabel(first.enabled ? "⏸️ Pause" : "▶️ Unpause").setStyle(first.enabled ? ButtonStyle.Secondary : ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`sched_edit_${first.id}`).setLabel("Edit").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`sched_delete_${first.id}`).setLabel("Delete").setStyle(ButtonStyle.Danger).setEmoji("🗑️"),
    new ButtonBuilder().setCustomId(`sched_more_${first.id}`).setLabel("...").setStyle(ButtonStyle.Secondary),
  );

  await i.reply({ embeds: [embed], components: [row], ephemeral: true });
}

async function handleQueueAccountSelect(i: StringSelectMenuInteraction) {
  const accountId = i.values[0];
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) return i.reply({ content: "Account not found.", ephemeral: true });

  const p = PLATFORMS[account.platform];
  const tasks = p?.tasks ?? [{ key: "all", label: "All", emoji: "📁", description: "all tasks" }];
  const taskOptions = tasks.map((t) =>
    new StringSelectMenuOptionBuilder().setLabel(t.label).setValue(`${accountId}::${t.key}`).setDescription(t.description).setEmoji(t.emoji),
  );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("queue_pick_task")
      .setPlaceholder("Select a list")
      .addOptions(taskOptions),
  );

  await i.update({ content: `**${p?.badge ?? p?.emoji} ${p?.name}** — Select a list:`, components: [row] });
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
    .setTitle("JOB QUEUED")
    .setColor(BRAND.color)
    .addFields(
      { name: "Platform", value: p?.name ?? account.platform, inline: true },
      { name: "Task", value: task, inline: true },
      { name: "Position", value: "Processing...", inline: true },
    )
    .setFooter({ text: `JOB ID: ${job.id.slice(-8)} / PROGRESS UPDATES IN YOUR DMS` });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`job_cancel_${job.id}`).setLabel("Cancel").setStyle(ButtonStyle.Danger),
  );

  await i.update({ content: "", embeds: [embed], components: [row] });

  // DM the user
  try {
    await i.user.send({ embeds: [new EmbedBuilder().setTitle("JOB STARTED").setColor(BRAND.color).setDescription(`**${p?.name}** — ${task}\nYou'll get progress updates here.`)] });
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

  const embed = new EmbedBuilder().setTitle("YOUR JOBS").setColor(BRAND.color).setDescription(desc);
  await i.reply({ embeds: [embed], ephemeral: true });
}

async function handleQueueHistory(i: ButtonInteraction) {
  const user = await getUserByDiscord(i.user.id);
  if (!user) return i.reply({ content: "Link your account first.", ephemeral: true });

  const since = new Date(Date.now() - 7 * 86400000);
  const jobs = await prisma.job.findMany({ where: { userId: user.id, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 15 });
  const hoursSaved = await prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED", createdAt: { gte: since } }, _sum: { hoursSaved: true } });

  const embed = new EmbedBuilder()
    .setTitle("HISTORY — LAST 7 DAYS")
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
    .setTitle("QUICK SETTINGS")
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
        const embed = new EmbedBuilder().setTitle("MEMBER COUNT").setColor(BRAND.color).setDescription(`**${message.guild.memberCount}** members`);
        await message.reply({ embeds: [embed] });
        break;
      }

      case "userinfo": {
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : message.author);
        if (!target) return message.reply("User not found.");
        const member = message.guild?.members.cache.get(target.id);
        const cUser = await getUserByDiscord(target.id);

        const embed = new EmbedBuilder()
          .setTitle(`${target.username.toUpperCase()}`)
          .setColor(BRAND.color)
          .setThumbnail(target.displayAvatarURL())
          .addFields(
            { name: "ID", value: target.id, inline: true },
            { name: "Created", value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`, inline: true },
          );

        if (member?.joinedAt) embed.addFields({ name: "Joined", value: `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:R>`, inline: true });
        if (member) embed.addFields({ name: "Roles", value: member.roles.cache.filter((r) => r.id !== message.guild!.id).map((r) => `${r}`).join(", ") || "None" });
        if (cUser) {
          embed.addFields(
            { name: "Tier", value: `${tierEmoji(cUser.tier)} ${cUser.tier}`, inline: true },
            { name: "Credits", value: `${cUser.credits}`, inline: true },
          );
        } else {
          embed.addFields({ name: "Contrail", value: "Not linked", inline: true });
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
          .setTitle("YOUR USAGE")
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

        const embed = new EmbedBuilder().setTitle("USAGE LEADERBOARD").setColor(BRAND.color).setDescription(lines.join("\n") || "No data yet.");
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
          await message.author.send(`⏰ Reminder: **${reminderMsg}**`).catch(() => { if ("send" in message.channel) (message.channel as { send: (c: string) => Promise<unknown> }).send(`<@${message.author.id}> ⏰ Reminder: **${reminderMsg}**`); });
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

        const embed = new EmbedBuilder().setTitle("PLATFORM STATUS").setColor(BRAND.color)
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
          .setTitle("SLOT STATUS")
          .setColor(remaining <= 5 ? 0x8b0000 : remaining <= 15 ? 0x8b6914 : BRAND.color)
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
        const cUser = await getUserByDiscord(target.id);
        if (!cUser) return message.reply(`**${target.username}** is not linked to Contrail.`);

        const isActive = cUser.tier !== "EXPIRED" && (!cUser.tierExpiresAt || cUser.tierExpiresAt > new Date());
        const embed = new EmbedBuilder()
          .setTitle(`${target.username.toUpperCase()}`)
          .setColor(isActive ? BRAND.color : 0x8b0000)
          .addFields(
            { name: "Tier", value: `${tierEmoji(cUser.tier)} ${cUser.tier}`, inline: true },
            { name: "Active", value: isActive ? "✅ Yes" : "❌ No", inline: true },
            { name: "Expires", value: cUser.tierExpiresAt ? `<t:${Math.floor(cUser.tierExpiresAt.getTime() / 1000)}:R>` : "Never", inline: true },
          );
        await message.reply({ embeds: [embed] });
        break;
      }

      case "trial": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : null);
        if (!target) return message.reply("Mention a user or provide their ID.");
        const cUser = await getUserByDiscord(target.id);
        if (!cUser) return message.reply(`**${target.username}** is not linked.`);
        if (cUser.tier === "PLUS" || cUser.tier === "STARTER") return message.reply(`**${target.username}** already has an active tier.`);

        const trialExpiry = new Date();
        trialExpiry.setDate(trialExpiry.getDate() + 7);
        await prisma.user.update({ where: { id: cUser.id }, data: { tier: "TRIAL", tierExpiresAt: trialExpiry } });
        await message.reply(`✅ **${target.username}** given a 7-day trial (expires <t:${Math.floor(trialExpiry.getTime() / 1000)}:R>)`);
        break;
      }

      case "lookup": {
        if (!ADMIN_IDS.includes(message.author.id)) return message.reply("Not authorized.");
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : null);
        if (!target) return message.reply("Mention a user or provide their ID.");
        const cUser = await getUserByDiscord(target.id);
        if (!cUser) return message.reply(`**${target.username}** is not linked.`);

        const accounts = await prisma.connectedAccount.findMany({ where: { userId: cUser.id }, select: { platform: true } });
        const jobCount = await prisma.job.count({ where: { userId: cUser.id } });
        const lastJob = await prisma.job.findFirst({ where: { userId: cUser.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true, platform: true, status: true } });

        const embed = new EmbedBuilder()
          .setTitle(`@${target.username.toUpperCase()}`)
          .setColor(BRAND.color)
          .addFields(
            { name: "Tier", value: `${tierEmoji(cUser.tier)} ${cUser.tier}`, inline: true },
            { name: "Registered", value: `<t:${Math.floor(cUser.createdAt.getTime() / 1000)}:R>`, inline: true },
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
          const cUser = await getUserByDiscord(target.id);
          if (!cUser) return message.reply(`**${target.username}** is not linked.`);

          const jobs = await prisma.job.findMany({ where: { userId: cUser.id, status: { in: ["QUEUED", "RUNNING"] } }, orderBy: { createdAt: "asc" } });
          const embed = new EmbedBuilder().setTitle(`${target.username.toUpperCase()}'S QUEUE`).setColor(BRAND.color)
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

          const embed = new EmbedBuilder().setTitle("GLOBAL QUEUE").setColor(BRAND.color)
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

      case "help": {
        const userCmds = [
          "`?ping` — check bot latency",
          "`?membercount` — server member count",
          "`?userinfo [@user]` — user info",
          "`?afk [message]` — set afk status",
          "`?afk reset` — clear afk",
          "`?uses` — your usage stats",
          "`?leaderboard` — top users",
          "`?remind 30m text` — set a reminder",
          "`?remind clear` — cancel reminder",
          "`?kill @user` — for a laugh",
          "`?coinflip` — flip a coin",
          "`?8ball question` — ask the magic 8ball",
          "`?poll question | option1 | option2` — create a poll",
          "`?avatar [@user]` — get someones pfp",
          "`?serverinfo` — server info",
          "`?catchup` — queue overdue work",
          "`?flashcards subject topic` — generate flashcards",
          "`?grades` — predicted grades",
          "`?papers subject topic` — find past papers",
          "`?quickrun platform` — quick-run a platform job",
        ];

        const embed = new EmbedBuilder()
          .setTitle("COMMANDS")
          .setColor(BRAND.color)
          .setDescription(userCmds.join("\n"))
          .setFooter({ text: "also try /slash commands" });
        await message.reply({ embeds: [embed] });
        break;
      }

      case "coinflip":
      case "flip": {
        const result = Math.random() < 0.5 ? "heads" : "tails";
        await message.reply(`🪙 **${result}**`);
        break;
      }

      case "8ball": {
        if (!args) return message.reply("ask a question lol");
        const responses = [
          "yeah definitely", "nah", "probably not", "100%", "ask again later",
          "im not sure tbh", "obviously", "no chance", "maybe idk",
          "yeah i think so", "absolutely not", "signs point to yes",
          "dont count on it", "yep", "better not tell you now",
        ];
        const pick = responses[Math.floor(Math.random() * responses.length)];
        await message.reply(`🎱 ${pick}`);
        break;
      }

      case "poll": {
        const parts = args.split("|").map((s: string) => s.trim()).filter(Boolean);
        if (parts.length < 3) return message.reply("usage: `?poll question | option 1 | option 2` (up to 5 options)");

        const question = parts[0];
        const options = parts.slice(1, 6);
        const emojis = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];

        const embed = new EmbedBuilder()
          .setTitle("POLL")
          .setColor(BRAND.color)
          .setDescription(`**${question}**\n\n${options.map((o: string, i: number) => `${emojis[i]} ${o}`).join("\n")}`)
          .setFooter({ text: `by ${message.author.username}` });

        const sent = await message.reply({ embeds: [embed] });
        for (let i = 0; i < options.length; i++) {
          await sent.react(emojis[i]);
        }
        break;
      }

      case "avatar":
      case "pfp": {
        const target = message.mentions.users.first() ?? (args ? await client.users.fetch(args).catch(() => null) : message.author);
        if (!target) return message.reply("user not found");
        const embed = new EmbedBuilder()
          .setTitle(`${target.username.toUpperCase()}`)
          .setColor(BRAND.color)
          .setImage(target.displayAvatarURL({ size: 512 }));
        await message.reply({ embeds: [embed] });
        break;
      }

      case "serverinfo": {
        if (!message.guild) return;
        const g = message.guild;
        const embed = new EmbedBuilder()
          .setTitle(g.name.toUpperCase())
          .setColor(BRAND.color)
          .setThumbnail(g.iconURL())
          .addFields(
            { name: "Members", value: `${g.memberCount}`, inline: true },
            { name: "Created", value: `<t:${Math.floor(g.createdTimestamp / 1000)}:R>`, inline: true },
            { name: "Channels", value: `${g.channels.cache.size}`, inline: true },
            { name: "Roles", value: `${g.roles.cache.size}`, inline: true },
            { name: "Boosts", value: `${g.premiumSubscriptionCount ?? 0}`, inline: true },
            { name: "Owner", value: `<@${g.ownerId}>`, inline: true },
          );
        await message.reply({ embeds: [embed] });
        break;
      }

      case "quickrun": {
        if (!args) return message.reply("usage: `?quickrun maths` or `?quickrun educake`");
        const cUser = await getUserByDiscord(message.author.id);
        if (!cUser) return message.reply("link your account first");
        if (cUser.holidayMode) return message.reply("holiday mode is on");

        const platform = args.toLowerCase();
        const account = await prisma.connectedAccount.findFirst({ where: { userId: cUser.id, platform } });
        if (!account) return message.reply(`no account for **${PLATFORMS[platform]?.name ?? platform}**. add one first.`);

        const job = await prisma.job.create({
          data: { userId: cUser.id, accountId: account.id, platform, task: "all", status: "QUEUED", priority: 0, rush: false },
        });
        await prisma.activityLog.create({
          data: { userId: cUser.id, action: "JOB_CREATED", details: { jobId: job.id, platform, task: "all", source: "discord-quickrun" } },
        });

        const p = PLATFORMS[platform];
        await message.reply(`⏳ queued ${p?.emoji ?? "📦"} **${p?.name ?? platform}** — job \`${job.id.slice(-8)}\``);
        break;
      }

      case "ticket": {
        if (!message.guild) return;
        const cUser = await getUserByDiscord(message.author.id);
        const existingChannel = message.guild.channels.cache.find(
          (c) => "name" in c && (c as { name: string }).name === `ticket-${message.author.username.toLowerCase()}`
        );
        if (existingChannel) return message.reply(`you already have an open ticket: <#${existingChannel.id}>`);

        const supportCategory = message.guild.channels.cache.find(
          (c) => c.type === ChannelType.GuildCategory && "name" in c && (c as { name: string }).name.toLowerCase().includes("support")
        );

        const ticketChannel = await message.guild.channels.create({
          name: `ticket-${message.author.username.toLowerCase()}`,
          type: ChannelType.GuildText,
          parent: supportCategory?.id,
          permissionOverwrites: [
            { id: message.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
            { id: message.author.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
          ],
        });

        const embed = new EmbedBuilder()
          .setTitle("SUPPORT TICKET")
          .setColor(BRAND.color)
          .setDescription(`ticket opened by <@${message.author.id}>${cUser ? `\n${tierEmoji(cUser.tier)} **${cUser.tier}**` : ""}`)
          .addFields({ name: "Topic", value: args || "No topic given" })
          .setFooter({ text: "an admin will be with you shortly. use ?close to close the ticket." });

        await ticketChannel.send({ embeds: [embed] });
        await message.reply(`ticket opened: <#${ticketChannel.id}>`);
        break;
      }

      case "papers": {
        if (!args) return message.reply("usage: `?papers maths quadratics` or `?papers biology cells`");
        const parts = args.split(/\s+/);
        const subject = parts[0];
        const topic = parts.slice(1).join(" ") || "";

        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/papers/search?subject=${encodeURIComponent(subject)}&q=${encodeURIComponent(topic)}&limit=5`);
        const data = await res.json();
        const papers = data.papers ?? [];

        if (papers.length === 0) return message.reply(`no papers found for **${subject}** ${topic ? `on "${topic}"` : ""}`);

        const embed = new EmbedBuilder()
          .setTitle(`PAPERS — ${subject.toUpperCase()}${topic ? ` — ${topic}` : ""}`)
          .setColor(BRAND.color)
          .setDescription(papers.map((p: { title: string; board: string; year: number; url?: string }, i: number) =>
            `**${i + 1}.** ${p.title} (${p.board}, ${p.year})${p.url ? ` [link](${p.url})` : ""}`
          ).join("\n"))
          .setFooter({ text: `${papers.length} results — use the website for full search` });
        await message.reply({ embeds: [embed] });
        break;
      }

      case "catchup": {
        const cUser = await getUserByDiscord(message.author.id);
        if (!cUser) return message.reply("link your account first");
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/catchup`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user-id": cUser.id },
        });
        const data = await res.json();
        if (data.queued > 0) {
          await message.reply(`queued **${data.queued}** overdue assignments — they'll go out at realistic times`);
        } else {
          await message.reply("nothing overdue right now");
        }
        break;
      }

      case "flashcards": {
        if (!args) return message.reply("usage: `?flashcards maths quadratics` or `?flashcards biology photosynthesis`");
        const parts = args.split(/\s+/);
        const subject = parts[0];
        const topic = parts.slice(1).join(" ") || subject;
        await message.reply(`generating ${subject} flashcards on "${topic}"... give me a sec`);

        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/flashcards`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, topic, count: 5, level: "GCSE" }),
        });
        const data = await res.json();
        const cards = data.cards ?? [];
        if (cards.length === 0) return message.reply("couldn't generate any, try again");

        const embed = new EmbedBuilder()
          .setColor(BRAND.color)
          .setTitle(`${subject.toUpperCase()} — ${topic}`)
          .setDescription(cards.map((c: { front: string; back: string }, i: number) =>
            `**${i + 1}. ${c.front}**\n${c.back}`
          ).join("\n\n"))
          .setFooter({ text: `${cards.length} cards` });
        await message.reply({ embeds: [embed] });
        break;
      }

      case "grades": {
        const cUser = await getUserByDiscord(message.author.id);
        if (!cUser) return message.reply("link your account first");
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/grades/predict`, {
          headers: { "x-user-id": cUser.id },
        });
        const data = await res.json();
        const preds = data.predictions ?? [];
        if (preds.length === 0) return message.reply("no data yet — do some past papers in revision mode first");

        const embed = new EmbedBuilder()
          .setColor(BRAND.color)
          .setTitle("PREDICTED GRADES")
          .setDescription(preds.map((p: { subject: string; predictedGrade: string; averagePercent: number; trend: string }) =>
            `**${p.subject}** — ${p.predictedGrade} (${p.averagePercent}%, ${p.trend})`
          ).join("\n"));
        await message.reply({ embeds: [embed] });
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
    .setTitle("CAPACITY ALERT")
    .setColor(0x8b0000)
    .setDescription(`Daily jobs: **${usage.jobs}/${usage.limit}** (${progressBar(Math.round((usage.jobs / usage.limit) * 100))})\nConsider buying more capacity.`)
    .setTimestamp();

  if ("send" in channel) await (channel as unknown as { send: (opts: unknown) => Promise<unknown> }).send({ embeds: [embed] });
}

// ══════════════════════════════════════════════════════════
// DM PAYMENT + SUPPORT FLOW
// ══════════════════════════════════════════════════════════

const SORT_CODE = "40-47-XX";
const ACCOUNT_NO = "1234XXXX";
const ACCOUNT_HOLDER = "Contrail";

const DM_COMMANDS: Record<string, string> = {
  help: "what you can do in DMs",
  pay: "get payment details for a tier",
  status: "check your account status",
  link: "link your discord to contrail",
  support: "open a support thread",
};

async function sendDMMainMenu(target: Message | { reply: (opts: unknown) => Promise<unknown> }, user: { tier: string; credits: number; holidayMode: boolean } | null) {
  const embed = new EmbedBuilder()
    .setTitle("CONTRAIL")
    .setColor(BRAND.color)
    .setDescription(
      user
        ? `${tierEmoji(user.tier)} **${user.tier}**${user.holidayMode ? " · holiday mode on" : ""}\n\ntap a button below`
        : "link your account to get started"
    );

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("dm_menu_status").setLabel("My Status").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("dm_menu_jobs").setLabel("Jobs").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("dm_menu_run").setLabel("Quick Run").setStyle(ButtonStyle.Success),
  );
  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("dm_menu_pay").setLabel("Pay / Upgrade").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("dm_menu_settings").setLabel("Settings").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("dm_menu_support").setLabel("Support").setStyle(ButtonStyle.Secondary),
  );

  const components: ActionRowBuilder<ButtonBuilder>[] = [row1, row2];
  if (!user) {
    const linkRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("dm_menu_link").setLabel("Link Account").setStyle(ButtonStyle.Primary),
    );
    components.unshift(linkRow);
  }

  await target.reply({ embeds: [embed], components });
}

async function handleDMMessage(message: Message) {
  const content = message.content.toLowerCase().trim();
  const user = await getUserByDiscord(message.author.id);

  if (content === "hi" || content === "hey" || content === "hello" || content === "menu" || content === `${PREFIX}help` || content === "help") {
    await sendDMMainMenu(message, user);
    return;
  }

  if (content === `${PREFIX}pay` || content === "pay" || content.startsWith(`${PREFIX}pay`)) {
    const ref = user
      ? `CTRL-${(user.name ?? user.email.split("@")[0]).toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
      : `CTRL-${message.author.username.toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const tierEmbed = new EmbedBuilder()
      .setTitle("PAYMENT")
      .setColor(BRAND.color)
      .setDescription("pick a tier and send a bank transfer. tap the buttons below to copy each field.");

    const tiers = [
      { name: "STARTER — £5/month", value: "classroom engine, solver (10/day), past paper vault. no platform automation." },
      { name: "PLUS — £10/month", value: "everything in starter + platform automation (3/day), unlimited solver, revision tools." },
      { name: "EXAM PASS — £15 one-off", value: "plus features for 2 months during exam season (apr-jun)." },
    ];
    tiers.forEach((t) => tierEmbed.addFields(t));

    const detailsEmbed = new EmbedBuilder()
      .setTitle("BANK DETAILS")
      .setColor(BRAND.color)
      .addFields(
        { name: "Sort Code", value: `\`${SORT_CODE}\``, inline: true },
        { name: "Account No.", value: `\`${ACCOUNT_NO}\``, inline: true },
        { name: "Name", value: `\`${ACCOUNT_HOLDER}\``, inline: true },
        { name: "Your Reference", value: `\`${ref}\``, inline: false },
      )
      .setFooter({ text: "use the EXACT reference or we cant match your payment. tap the code blocks to copy." });

    const cashEmbed = new EmbedBuilder()
      .setTitle("PAY CASH")
      .setColor(BRAND.color)
      .setDescription("no bank account? pay in person at school instead.")
      .addFields(
        { name: "Your Reference", value: `\`${ref}\``, inline: false },
        { name: "How", value: "1. remember your ref code\n2. find me at school with the cash\n3. tell me the ref\n4. account goes live straight away", inline: false },
      )
      .setFooter({ text: "dm me on discord if you cant find me and well sort a time." });

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`dm_pay_copy_${ref}`).setLabel("COPY ALL DETAILS").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("dm_pay_sent").setLabel("IVE SENT IT").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`dm_pay_cash_${ref}`).setLabel("ILL PAY CASH").setStyle(ButtonStyle.Secondary),
    );

    await message.reply({ embeds: [tierEmbed, detailsEmbed, cashEmbed], components: [row] });
    return;
  }

  if (content === `${PREFIX}status` || content === "status") {
    if (!user) {
      await message.reply("you havent linked your account yet. use `?link` or `/link` to connect.");
      return;
    }
    const jobCount = await prisma.job.count({ where: { userId: user.id } });
    const completed = await prisma.job.count({ where: { userId: user.id, status: "COMPLETED" } });
    const hoursSaved = await prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } });
    const schedCount = await prisma.schedule.count({ where: { userId: user.id } });

    const embed = new EmbedBuilder()
      .setTitle("YOUR ACCOUNT")
      .setColor(BRAND.color)
      .addFields(
        { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
        { name: "Credits", value: `${user.credits}`, inline: true },
        { name: "Jobs", value: `${completed}/${jobCount}`, inline: true },
        { name: "Schedules", value: `${schedCount}`, inline: true },
        { name: "Hours Saved", value: `${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`, inline: true },
        { name: "Holiday Mode", value: user.holidayMode ? "on" : "off", inline: true },
      );

    if (user.tierExpiresAt) {
      embed.addFields({ name: "Expires", value: `<t:${Math.floor(user.tierExpiresAt.getTime() / 1000)}:R>`, inline: true });
    }

    await message.reply({ embeds: [embed] });
    return;
  }

  if (content.startsWith(`${PREFIX}link `) || content.startsWith("link ")) {
    const parts = content.replace(PREFIX, "").replace(/^link\s+/, "").split(/\s+/);
    if (parts.length < 2) {
      await message.reply("usage: `?link your@email.com yourpassword`");
      return;
    }
    const [email, password] = parts;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      await message.reply("no account found with that email. sign up on the website first.");
      return;
    }
    const bcrypt = require("bcryptjs");
    const valid = await bcrypt.compare(password, existing.passwordHash);
    if (!valid) {
      await message.reply("wrong password. try again.");
      return;
    }
    await prisma.user.update({ where: { id: existing.id }, data: { discordId: message.author.id } });
    const embed = new EmbedBuilder()
      .setTitle("LINKED")
      .setColor(BRAND.color)
      .setDescription(`your discord is now linked to **${email}**. you can use all commands now.`)
      .setFooter({ text: "tip: delete the message with your password" });
    await message.reply({ embeds: [embed] });
    return;
  }

  if (content === `${PREFIX}support` || content === "support") {
    const embed = new EmbedBuilder()
      .setTitle("SUPPORT")
      .setColor(BRAND.color)
      .setDescription("you can ask questions here in DMs and rio will get back to you. for urgent stuff, open a ticket in the discord server.");
    await message.reply({ embeds: [embed] });
    return;
  }

  if (content.startsWith(PREFIX)) {
    await handlePrefixCommand(message);
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(BRAND.color)
    .setDescription(`not sure what you mean. type \`${PREFIX}help\` to see what you can do here.`);
  await message.reply({ embeds: [embed] });
}

// ══════════════════════════════════════════════════════════
// EVENT ROUTING
// ══════════════════════════════════════════════════════════

// ── Welcome message for new members ──

client.on("guildMemberAdd", async (member) => {
  // Channel welcome
  const welcomeChannel = member.guild.channels.cache.find(
    (c) => "name" in c && ((c as { name: string }).name === "general" || (c as { name: string }).name === "welcome")
  );
  if (welcomeChannel && welcomeChannel.isTextBased()) {
    const embed = new EmbedBuilder()
      .setTitle("WELCOME")
      .setColor(BRAND.color)
      .setDescription(`**${member.user.username}** just joined. member #${member.guild.memberCount}`)
      .setThumbnail(member.user.displayAvatarURL())
      .setFooter({ text: "done before you wake up." });
    if ("send" in welcomeChannel) await (welcomeChannel as unknown as { send: (opts: unknown) => Promise<unknown> }).send({ embeds: [embed] });
  }

  // DM onboarding
  try {
    const embed = new EmbedBuilder()
      .setTitle("CONTRAIL")
      .setColor(BRAND.color)
      .setDescription("welcome in. tap below to get set up — takes about 30 seconds.")
      .addFields(
        { name: "what is this", value: "contrail does your homework. platform automation, ai solver, past papers, the lot." },
        { name: "how to start", value: "link your account below and you can run everything from here or the website" },
      );
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("dm_menu_link").setLabel("Link Account").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setURL(process.env.NEXT_PUBLIC_APP_URL ?? "https://contrail.uk/register").setLabel("Sign Up").setStyle(ButtonStyle.Link),
    );
    await member.send({ embeds: [embed], components: [row] });
  } catch { /* DMs off */ }
});

// ══════════════════════════════════════════════════════════
// AUTOMATED NOTIFICATIONS (called from cron/API)
// ══════════════════════════════════════════════════════════

export async function sendMorningReport(discordId: string, report: {
  dueToday: { platform: string; task: string; dueAt: string }[];
  scheduledJobs: number;
  completedYesterday: number;
  holidayMode: boolean;
}) {
  try {
    const user = await client.users.fetch(discordId);
    const embed = new EmbedBuilder()
      .setTitle("MORNING")
      .setColor(BRAND.color)
      .setDescription(
        (report.holidayMode ? "**holiday mode is on** — nothing will run today\n\n" : "") +
        (report.dueToday.length > 0
          ? "**due today:**\n" + report.dueToday.map((d) => {
              const p = PLATFORMS[d.platform];
              return `${p?.emoji ?? "📦"} ${p?.name ?? d.platform} — ${d.task} · due ${d.dueAt}`;
            }).join("\n")
          : "nothing due today") +
        "\n\n" +
        `${report.scheduledJobs} scheduled job${report.scheduledJobs !== 1 ? "s" : ""} today · ${report.completedYesterday} done yesterday`
      )
      .setFooter({ text: "done before you wake up." });

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("dm_menu_jobs").setLabel("View Jobs").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("dm_menu_run").setLabel("Quick Run").setStyle(ButtonStyle.Success),
    );
    await user.send({ embeds: [embed], components: [row] });
  } catch { /* DMs off */ }
}

export async function sendJobNotification(discordId: string, job: {
  platform: string;
  task: string;
  status: "COMPLETED" | "FAILED";
  error?: string;
}) {
  try {
    const user = await client.users.fetch(discordId);
    const p = PLATFORMS[job.platform];
    const embed = new EmbedBuilder()
      .setColor(job.status === "COMPLETED" ? 0x22c55e : 0xef4444)
      .setDescription(
        `${job.status === "COMPLETED" ? "✅" : "❌"} ${p?.emoji ?? "📦"} **${p?.name ?? job.platform}** — ${job.task}\n` +
        (job.status === "COMPLETED" ? "done" : `failed${job.error ? `: ${job.error}` : ""}`)
      );

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("dm_menu_jobs").setLabel("View Jobs").setStyle(ButtonStyle.Secondary),
    );
    await user.send({ embeds: [embed], components: [row] });
  } catch { /* DMs off */ }
}

export async function sendDueDateWarning(discordId: string, warning: {
  platform: string;
  task: string;
  dueIn: string;
}) {
  try {
    const user = await client.users.fetch(discordId);
    const p = PLATFORMS[warning.platform];
    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle("DUE SOON")
      .setDescription(`${p?.emoji ?? "📦"} **${p?.name ?? warning.platform}** — ${warning.task}\ndue in **${warning.dueIn}**`);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("dm_menu_run").setLabel("Run Now").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId("dm_menu_jobs").setLabel("View Jobs").setStyle(ButtonStyle.Secondary),
    );
    await user.send({ embeds: [embed], components: [row] });
  } catch { /* DMs off */ }
}

export async function sendPaymentConfirmed(discordId: string, tier: string) {
  try {
    const user = await client.users.fetch(discordId);
    const embed = new EmbedBuilder()
      .setTitle("PAYMENT CONFIRMED")
      .setColor(0x22c55e)
      .setDescription(`you're now on **${tier}**. everything is unlocked.`);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("dm_menu_status").setLabel("View Status").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("dm_menu_run").setLabel("Quick Run").setStyle(ButtonStyle.Success),
    );
    await user.send({ embeds: [embed], components: [row] });

    for (const guild of client.guilds.cache.values()) {
      await assignTierRole(discordId, tier, guild);
    }
  } catch { /* DMs off */ }
}

// ── Auto-role update when tier changes (called from API webhook) ──

export async function syncUserRole(discordId: string, tier: string) {
  for (const guild of client.guilds.cache.values()) {
    await assignTierRole(discordId, tier, guild);
  }
}

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  if (!message.guild) {
    await handleDMMessage(message);
    return;
  }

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
        admin: handleAdmin, mystats: handleMyStats, classroom: handleClassroom, approve: handleApprove,
        approveall: handleApproveAll, preview: handlePreview, theme: handleTheme, health: handleHealth, pay: handlePay,
        ticket: handleSlashTicket, papers: handleSlashPapers, poll: handleSlashPoll,
        quickrun: handleSlashQuickRun, catchup: handleSlashCatchUp, flashcards: handleSlashFlashcards,
        emergency: handleSlashEmergency, settings: handleSlashSettings, style: handleSlashStyle,
      };
      const handler = handlers[interaction.commandName];
      if (handler) await handler(interaction);
    }

    // Buttons
    else if (interaction.isButton()) {
      const id = interaction.customId;
      const user = await getUserByDiscord(interaction.user.id);

      if (id.startsWith("dm_pay_copy_")) {
        const ref = id.replace("dm_pay_copy_", "");
        const block = `Sort code: ${SORT_CODE}\nAccount: ${ACCOUNT_NO}\nName: ${ACCOUNT_HOLDER}\nReference: ${ref}`;
        await interaction.reply({ content: `\`\`\`\n${block}\n\`\`\`\ncopy that and paste it into your banking app.`, ephemeral: true });
      }
      else if (id === "dm_pay_sent") {
        const dmUser = await getUserByDiscord(interaction.user.id);
        if (!dmUser) {
          await interaction.reply({ content: "link your account first with `/link` so we can match your payment.", ephemeral: true });
        } else {
          await interaction.reply({ content: "nice one. payments are checked manually so give it up to 24 hours. youll get a dm when its confirmed.", ephemeral: true });
          for (const adminId of ADMIN_IDS) {
            if (!adminId) continue;
            try {
              const admin = await client.users.fetch(adminId);
              await admin.send(`💰 **Payment notification**: <@${interaction.user.id}> (${dmUser.email}) says they've sent a payment. Check the bank.`);
            } catch { /* admin DMs off */ }
          }
        }
      }
      // DM interactive menu buttons
      else if (id === "dm_menu_status") {
        if (!user) return interaction.reply({ content: "link your account first — tap Link Account", ephemeral: true });
        const jobCount = await prisma.job.count({ where: { userId: user.id } });
        const completed = await prisma.job.count({ where: { userId: user.id, status: "COMPLETED" } });
        const hoursSaved = await prisma.job.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { hoursSaved: true } });
        const schedCount = await prisma.schedule.count({ where: { userId: user.id } });
        const embed = new EmbedBuilder()
          .setTitle("YOUR STATUS")
          .setColor(BRAND.color)
          .addFields(
            { name: "Tier", value: `${tierEmoji(user.tier)} ${user.tier}`, inline: true },
            { name: "Credits", value: `${user.credits}`, inline: true },
            { name: "Jobs", value: `${completed}/${jobCount}`, inline: true },
            { name: "Schedules", value: `${schedCount}`, inline: true },
            { name: "Hours Saved", value: `${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`, inline: true },
            { name: "Holiday", value: user.holidayMode ? "on" : "off", inline: true },
          );
        if (user.tierExpiresAt) embed.addFields({ name: "Expires", value: `<t:${Math.floor(user.tierExpiresAt.getTime() / 1000)}:R>`, inline: true });

        const backRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("dm_menu_back").setLabel("← Back").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("btn_toggle_holiday").setLabel(`Holiday ${user.holidayMode ? "Off" : "On"}`).setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("btn_toggle_exam").setLabel(`Exam Mode ${user.examMode ? "Off" : "On"}`).setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ embeds: [embed], components: [backRow] });
      }
      else if (id === "dm_menu_jobs") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const recent = await prisma.job.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5 });
        const embed = new EmbedBuilder()
          .setTitle("RECENT JOBS")
          .setColor(BRAND.color)
          .setDescription(recent.length ? recent.map((j) => {
            const p = PLATFORMS[j.platform];
            const status = j.status === "COMPLETED" ? "✅" : j.status === "RUNNING" ? "⏳" : j.status === "FAILED" ? "❌" : j.status === "QUEUED" ? "🔄" : "⏸";
            return `${status} ${p?.emoji ?? "📦"} **${p?.name ?? j.platform}** — ${j.task} · <t:${Math.floor(j.createdAt.getTime() / 1000)}:R>`;
          }).join("\n") : "no jobs yet");

        const jobRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("dm_menu_back").setLabel("← Back").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("dm_menu_run").setLabel("Quick Run").setStyle(ButtonStyle.Success),
        );
        await interaction.reply({ embeds: [embed], components: [jobRow] });
      }
      else if (id === "dm_menu_run") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
        if (accounts.length === 0) return interaction.reply({ content: "no accounts linked. add one on the website or use `/link` first.", ephemeral: true });

        const options = accounts.slice(0, 25).map((a) => {
          const p = PLATFORMS[a.platform];
          return new StringSelectMenuOptionBuilder()
            .setLabel(a.nickname ?? p?.name ?? a.platform)
            .setValue(a.id)
            .setDescription(p?.name ?? a.platform)
            .setEmoji(p?.emoji ?? "📦");
        });
        const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder().setCustomId("dm_quickrun_select").setPlaceholder("pick an account to run").addOptions(options),
        );
        const backRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("dm_menu_back").setLabel("← Back").setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ content: "pick which account to run:", components: [selectRow, backRow] });
      }
      else if (id === "dm_menu_settings") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const embed = new EmbedBuilder()
          .setTitle("SETTINGS")
          .setColor(BRAND.color)
          .setDescription("tap to toggle");
        const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("btn_toggle_holiday").setLabel(`Holiday ${user.holidayMode ? "Off" : "On"}`).setStyle(user.holidayMode ? ButtonStyle.Success : ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("btn_toggle_exam").setLabel(`Exam ${user.examMode ? "Off" : "On"}`).setStyle(user.examMode ? ButtonStyle.Success : ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("btn_toggle_classroom").setLabel(`Classroom ${user.classroomEnabled ? "Off" : "On"}`).setStyle(user.classroomEnabled ? ButtonStyle.Success : ButtonStyle.Secondary),
        );
        const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("btn_toggle_all_schedules").setLabel("Toggle All Schedules").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("dm_menu_back").setLabel("← Back").setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ embeds: [embed], components: [row1, row2] });
      }
      else if (id === "dm_menu_support") {
        const embed = new EmbedBuilder()
          .setTitle("SUPPORT")
          .setColor(BRAND.color)
          .setDescription("open a ticket in the server or ask rio in the main chat. for account issues type your question here and an admin will see it.");
        const backRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("dm_menu_back").setLabel("← Back").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setURL(process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "https://discord.gg/contrail").setLabel("Go to Server").setStyle(ButtonStyle.Link),
        );
        await interaction.reply({ embeds: [embed], components: [backRow] });
      }
      else if (id === "dm_menu_link") {
        await interaction.reply({ content: "type `?link your@email.com yourpassword` to connect your account\n(delete the message after so your password isnt sitting there)" });
      }
      else if (id === "dm_menu_back") {
        await sendDMMainMenu(interaction, user);
      }
      else if (id === "dm_menu_pay") {
        const ref = user
          ? `CTRL-${(user.name ?? user.email.split("@")[0]).toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
          : `CTRL-${interaction.user.username.toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        const embed = new EmbedBuilder()
          .setTitle("PAYMENT")
          .setColor(BRAND.color)
          .addFields(
            { name: "STARTER — £5/month", value: "classroom engine, solver (10/day), past papers" },
            { name: "PLUS — £10/month", value: "everything + platform automation (3/day), unlimited solver" },
            { name: "EXAM PASS — £15 one-off", value: "plus features for 2 months (apr-jun)" },
          );
        const detailsEmbed = new EmbedBuilder()
          .setTitle("BANK DETAILS")
          .setColor(BRAND.color)
          .addFields(
            { name: "Sort Code", value: `\`${SORT_CODE}\``, inline: true },
            { name: "Account No.", value: `\`${ACCOUNT_NO}\``, inline: true },
            { name: "Name", value: `\`${ACCOUNT_HOLDER}\``, inline: true },
            { name: "Reference", value: `\`${ref}\``, inline: false },
          )
          .setFooter({ text: "use the EXACT reference" });
        const payRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`dm_pay_copy_${ref}`).setLabel("Copy Details").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("dm_pay_sent").setLabel("I've Sent It").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("dm_menu_back").setLabel("← Back").setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ embeds: [embed, detailsEmbed], components: [payRow] });
      }
      else if (id.startsWith("approve_draft_")) {
        const assignmentId = id.replace("approve_draft_", "");
        if (!user) { await interaction.reply({ content: "link your account first", ephemeral: true }); return; }
        await prisma.classroomAssignment.update({ where: { id: assignmentId }, data: { status: "APPROVED" } });
        await prisma.classroomDraft.updateMany({ where: { assignmentId }, data: { approved: true } });
        await prisma.activityLog.create({ data: { userId: user.id, action: "CLASSROOM_APPROVED", details: { assignmentId, source: "discord-button" } } });
        await interaction.update({ content: "✅ approved and queued for submission.", embeds: [], components: [] });
      }
      else if (id.startsWith("dismiss_draft_")) {
        const assignmentId = id.replace("dismiss_draft_", "");
        if (!user) { await interaction.reply({ content: "link your account first", ephemeral: true }); return; }
        await prisma.classroomAssignment.update({ where: { id: assignmentId }, data: { status: "DISMISSED" } });
        await interaction.update({ content: "dismissed. it wont be submitted.", embeds: [], components: [] });
      }
      else if (id.startsWith("regen_draft_")) {
        const assignmentId = id.replace("regen_draft_", "");
        if (!user) { await interaction.reply({ content: "link your account first", ephemeral: true }); return; }
        await interaction.update({ content: "regenerating... this takes a sec.", embeds: [], components: [] });
        try {
          const apiUrl = process.env.CONTRAIL_API_URL ?? "http://localhost:3000";
          await fetch(`${apiUrl}/api/classroom/assignments/${assignmentId}/draft`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-internal-key": process.env.INTERNAL_API_KEY ?? "" },
          });
          await interaction.editReply("new draft ready. use `/preview ${assignmentId.slice(-6)}` to see it.");
        } catch {
          await interaction.editReply("something went wrong generating a new draft. try again later.");
        }
      }
      else if (id === "btn_runall" || id === "queue_run_all") await handleRunAll(interaction);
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
      else if (id === "queue_new_login") await handleNewLogin(interaction as unknown as ButtonInteraction);
      else if (id === "queue_join") await handleQueueMyJobs(interaction as unknown as ButtonInteraction);
      else if (id === "queue_my_jobs") await handleQueueMyJobs(interaction);
      else if (id === "queue_my_schedules") {
        if (!user) return interaction.reply({ content: "Link your account first.", ephemeral: true });
        const schedules = await prisma.schedule.findMany({ where: { userId: user.id } });
        const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const embed = new EmbedBuilder().setTitle("YOUR SCHEDULES").setColor(BRAND.color)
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
      // Main panel buttons
      else if (id === "panel_join_queue") await handleJoinQueue(interaction);
      else if (id === "panel_my_hub") await handleMyHub(interaction);
      else if (id === "panel_revise") {
        const embed = new EmbedBuilder()
          .setTitle("REVISE")
          .setColor(BRAND.color)
          .setDescription("pick what you want to do");
        const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("revise_flashcards").setLabel("Flashcards").setStyle(ButtonStyle.Primary).setEmoji("🃏"),
          new ButtonBuilder().setCustomId("revise_papers").setLabel("Past Papers").setStyle(ButtonStyle.Secondary).setEmoji("📄"),
          new ButtonBuilder().setCustomId("revise_solver").setLabel("Solver").setStyle(ButtonStyle.Secondary).setEmoji("🧠"),
        );
        const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("revise_grades").setLabel("My Grades").setStyle(ButtonStyle.Secondary).setEmoji("📊"),
          new ButtonBuilder().setCustomId("revise_suggest").setLabel("Suggest Topic").setStyle(ButtonStyle.Secondary).setEmoji("🎲"),
          new ButtonBuilder().setCustomId("revise_countdown").setLabel("Exam Countdown").setStyle(ButtonStyle.Secondary).setEmoji("⏰"),
        );
        await interaction.reply({ embeds: [embed], components: [row1, row2], ephemeral: true });
      }
      else if (id === "panel_more") {
        const embed = new EmbedBuilder()
          .setTitle("MORE")
          .setColor(BRAND.color)
          .setDescription("extra tools");
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("more_ticket").setLabel("Open Ticket").setStyle(ButtonStyle.Secondary).setEmoji("🎫"),
          new ButtonBuilder().setCustomId("more_poll").setLabel("Create Poll").setStyle(ButtonStyle.Secondary).setEmoji("📊"),
          new ButtonBuilder().setCustomId("more_catchup").setLabel("Catch Up").setStyle(ButtonStyle.Success).setEmoji("🔥"),
          new ButtonBuilder().setCustomId("more_emergency").setLabel("Emergency Stop").setStyle(ButtonStyle.Danger).setEmoji("🛑"),
        );
        await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
      }
      else if (id === "revise_flashcards") {
        const modal = new ModalBuilder().setCustomId("flashcard_modal").setTitle("Generate Flashcards");
        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("fc_subject").setLabel("Subject").setStyle(TextInputStyle.Short).setPlaceholder("maths").setRequired(true),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("fc_topic").setLabel("Topic").setStyle(TextInputStyle.Short).setPlaceholder("quadratics").setRequired(true),
          ),
        );
        await interaction.showModal(modal);
      }
      else if (id === "revise_papers") {
        const modal = new ModalBuilder().setCustomId("papers_modal").setTitle("Search Past Papers");
        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("pp_subject").setLabel("Subject").setStyle(TextInputStyle.Short).setPlaceholder("biology").setRequired(true),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("pp_topic").setLabel("Topic (optional)").setStyle(TextInputStyle.Short).setRequired(false),
          ),
        );
        await interaction.showModal(modal);
      }
      else if (id === "revise_solver") {
        await interaction.reply({ content: "use `/solver` and attach a photo of the question. or upload one here and ill solve it.", ephemeral: true });
      }
      else if (id === "revise_grades") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/grades/predict`, { headers: { "x-user-id": user.id } });
        const data = await res.json();
        const preds = data.predictions ?? [];
        if (preds.length === 0) return interaction.reply({ content: "no data yet — do some past papers first", ephemeral: true });
        const embed = new EmbedBuilder()
          .setTitle("PREDICTED GRADES")
          .setColor(BRAND.color)
          .setDescription(preds.map((p: { subject: string; predictedGrade: string; averagePercent: number; trend: string }) =>
            `**${p.subject}** — ${p.predictedGrade} (${p.averagePercent}%, ${p.trend})`
          ).join("\n"));
        await interaction.reply({ embeds: [embed], ephemeral: true });
      }
      else if (id === "revise_suggest") {
        const subjects = ["maths", "english", "biology", "chemistry", "physics", "history", "geography", "computer science", "french", "spanish"];
        const topics: Record<string, string[]> = {
          maths: ["quadratics", "trigonometry", "probability", "vectors", "surds", "simultaneous equations", "circle theorems"],
          english: ["an inspector calls", "macbeth", "romeo and juliet", "power and conflict poetry", "language paper 1"],
          biology: ["cells", "photosynthesis", "respiration", "inheritance", "ecosystems", "nervous system"],
          chemistry: ["atomic structure", "bonding", "rates of reaction", "electrolysis", "organic chemistry"],
          physics: ["forces", "electricity", "waves", "energy", "radioactivity", "magnetism"],
          history: ["weimar germany", "cold war", "norman england", "elizabethan england"],
          geography: ["tectonic hazards", "weather hazards", "ecosystems", "urban issues", "resource management"],
          "computer science": ["binary", "algorithms", "networks", "databases", "programming concepts"],
          french: ["family", "school", "holidays", "environment", "future plans"],
          spanish: ["family", "school", "holidays", "environment", "future plans"],
        };
        const subj = subjects[Math.floor(Math.random() * subjects.length)];
        const topicList = topics[subj] ?? ["general"];
        const topic = topicList[Math.floor(Math.random() * topicList.length)];
        await interaction.reply({ content: `try revising **${subj}** — **${topic}**`, ephemeral: true });
      }
      else if (id === "revise_countdown") {
        const now = new Date();
        const examStart = new Date(now.getFullYear(), 4, 12);
        if (now > examStart) examStart.setFullYear(examStart.getFullYear() + 1);
        const days = Math.ceil((examStart.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        const embed = new EmbedBuilder()
          .setTitle("EXAM COUNTDOWN")
          .setColor(BRAND.color)
          .setDescription(`**${days} days** until GCSE exams start\n<t:${Math.floor(examStart.getTime() / 1000)}:D>`);
        await interaction.reply({ embeds: [embed], ephemeral: true });
      }
      else if (id === "more_ticket") {
        if (!interaction.guild) return interaction.reply({ content: "use this in a server", ephemeral: true });
        const existing = interaction.guild.channels.cache.find(
          (c) => "name" in c && (c as { name: string }).name === `ticket-${interaction.user.username.toLowerCase()}`
        );
        if (existing) return interaction.reply({ content: `you already have one: <#${existing.id}>`, ephemeral: true });
        const supportCat = interaction.guild.channels.cache.find(
          (c) => c.type === ChannelType.GuildCategory && "name" in c && (c as { name: string }).name.toLowerCase().includes("support")
        );
        const ch = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.username.toLowerCase()}`,
          type: ChannelType.GuildText,
          parent: supportCat?.id,
          permissionOverwrites: [
            { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
            { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
          ],
        });
        const embed = new EmbedBuilder().setTitle("SUPPORT TICKET").setColor(BRAND.color)
          .setDescription(`opened by <@${interaction.user.id}>${user ? `\n${tierEmoji(user.tier)} **${user.tier}**` : ""}`)
          .setFooter({ text: "use ?close to close" });
        await ch.send({ embeds: [embed] });
        await interaction.reply({ content: `ticket opened: <#${ch.id}>`, ephemeral: true });
      }
      else if (id === "more_catchup") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/catchup`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-user-id": user.id },
        });
        const data = await res.json();
        await interaction.reply({ content: data.queued > 0 ? `queued **${data.queued}** overdue assignments` : "nothing overdue", ephemeral: true });
      }
      else if (id === "more_emergency") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const { count } = await prisma.job.updateMany({
          where: { userId: user.id, status: { in: ["QUEUED", "RUNNING"] } },
          data: { status: "CANCELLED" },
        });
        await interaction.reply({ content: count > 0 ? `🛑 stopped **${count}** job${count !== 1 ? "s" : ""}` : "no active jobs", ephemeral: true });
      }
      // Join Queue buttons
      else if (id === "jq_new_login") await handleNewLogin(interaction);
      else if (id === "jq_bookmarklet") await interaction.reply({ content: "📂 Bookmarklet login — paste your session cookie from the browser extension.", ephemeral: true });
      else if (id === "jq_more") {
        const embed = new EmbedBuilder().setTitle("QUEUE OPTIONS").setColor(BRAND.color)
          .setDescription("extra queue tools");
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("jq_bulk_run").setLabel("BULK RUN ALL").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("jq_clear_queue").setLabel("CLEAR QUEUE").setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId("jq_priority").setLabel("PRIORITY ORDER").setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
      }
      else if (id === "jq_bulk_run") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id } });
        if (accounts.length === 0) return interaction.reply({ content: "no accounts connected", ephemeral: true });
        let queued = 0;
        for (const acc of accounts) {
          await prisma.job.create({ data: { userId: user.id, accountId: acc.id, platform: acc.platform, status: "QUEUED" } });
          queued++;
        }
        await interaction.reply({ content: `queued **${queued}** jobs across all accounts`, ephemeral: true });
      }
      else if (id === "jq_clear_queue") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const { count } = await prisma.job.deleteMany({ where: { userId: user.id, status: "QUEUED" } });
        await interaction.reply({ content: count > 0 ? `cleared **${count}** queued jobs` : "nothing in queue", ephemeral: true });
      }
      else if (id === "jq_priority") {
        await interaction.reply({ content: "jobs run in the order you queue them. drag to reorder on the website.", ephemeral: true });
      }
      // Hub buttons
      else if (id === "hub_view_slots") {
        await interaction.reply({ content: "check your slot usage on the website dashboard", ephemeral: true });
      }
      else if (id === "hub_accounts") await handleHubAccounts(interaction);
      else if (id === "hub_schedules") await handleHubSchedules(interaction);
      else if (id === "hub_groups") {
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const accounts = await prisma.connectedAccount.findMany({ where: { userId: user.id }, select: { id: true, platform: true, nickname: true } });
        const byPlatform = new Map<string, typeof accounts>();
        for (const a of accounts) {
          const list = byPlatform.get(a.platform) ?? [];
          list.push(a);
          byPlatform.set(a.platform, list);
        }
        const fields = Array.from(byPlatform.entries()).map(([platform, accs]) => {
          const p = PLATFORMS[platform];
          return `${p?.emoji ?? "📦"} **${p?.name ?? platform}** — ${accs.map(a => a.nickname ?? a.id.slice(0, 6)).join(", ")}`;
        });
        const embed = new EmbedBuilder().setTitle("ACCOUNTS BY PLATFORM").setColor(BRAND.color)
          .setDescription(fields.length > 0 ? fields.join("\n") : "no accounts yet");
        await interaction.reply({ embeds: [embed], ephemeral: true });
      }
      else if (id === "hub_settings") await handleQueueSettings(interaction);
      else if (id === "hub_history") await handleQueueHistory(interaction);
      else if (id === "hub_more") {
        const embed = new EmbedBuilder().setTitle("MORE").setColor(BRAND.color).setDescription("extra tools");
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("more_ticket").setLabel("OPEN TICKET").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("revise_countdown").setLabel("EXAM COUNTDOWN").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("dm_menu_status").setLabel("MY STATUS").setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
      }
      // Account action buttons
      else if (id.startsWith("acc_edit_settings_")) await handleAccountSettingsEdit(interaction, id.replace("acc_edit_settings_", ""));
      else if (id.startsWith("acc_edit_nickname_")) {
        const accId = id.replace("acc_edit_nickname_", "");
        const modal = new ModalBuilder().setCustomId(`nickname_modal_${accId}`).setTitle("Edit Nickname");
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder().setCustomId("nickname").setLabel("New nickname").setStyle(TextInputStyle.Short).setRequired(true),
        ));
        await interaction.showModal(modal);
      }
      else if (id.startsWith("acc_delete_")) {
        const accId = id.replace("acc_delete_", "");
        if (!user) return interaction.reply({ content: "Link your account first.", ephemeral: true });
        await prisma.connectedAccount.delete({ where: { id: accId } });
        await interaction.reply({ content: "🗑️ Account deleted.", ephemeral: true });
      }
      else if (id.startsWith("acc_reset_settings_")) await handleResetSettings(interaction, id.replace("acc_reset_settings_", ""));
      else if (id.startsWith("acc_back_")) await handleHubAccounts(interaction);
      else if (id.startsWith("acc_more_")) {
        const accId = id.replace("acc_more_", "");
        const embed = new EmbedBuilder().setTitle("ACCOUNT OPTIONS").setColor(BRAND.color).setDescription("extra account tools");
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`acc_health_${accId}`).setLabel("HEALTH CHECK").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`acc_run_${accId}`).setLabel("RUN NOW").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`acc_back_${accId}`).setLabel("← BACK").setStyle(ButtonStyle.Secondary),
        );
        await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
      }
      else if (id.startsWith("acc_health_")) {
        const accId = id.replace("acc_health_", "");
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/accounts/${accId}/health`, { headers: { "x-user-id": user.id } });
        const data = await res.json();
        await interaction.reply({ content: data.healthy ? "✅ account is healthy" : `❌ issue: ${data.error ?? "unknown"}`, ephemeral: true });
      }
      else if (id.startsWith("acc_run_")) {
        const accId = id.replace("acc_run_", "");
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const acc = await prisma.connectedAccount.findFirst({ where: { id: accId, userId: user.id } });
        if (!acc) return interaction.reply({ content: "account not found", ephemeral: true });
        await prisma.job.create({ data: { userId: user.id, accountId: acc.id, platform: acc.platform, status: "QUEUED" } });
        const p = PLATFORMS[acc.platform];
        await interaction.reply({ content: `queued ${p?.emoji ?? "📦"} **${p?.name ?? acc.platform}**`, ephemeral: true });
      }
      // Schedule action buttons
      else if (id.startsWith("sched_toggle_")) {
        const schedId = id.replace("sched_toggle_", "");
        if (!user) return interaction.reply({ content: "Link your account first.", ephemeral: true });
        const sched = await prisma.schedule.findFirst({ where: { id: schedId, userId: user.id } });
        if (sched) {
          await prisma.schedule.update({ where: { id: schedId }, data: { enabled: !sched.enabled } });
          await interaction.reply({ content: `📅 Schedule **${sched.enabled ? "paused" : "resumed"}**`, ephemeral: true });
        }
      }
      else if (id.startsWith("sched_delete_")) {
        const schedId = id.replace("sched_delete_", "");
        if (!user) return interaction.reply({ content: "Link your account first.", ephemeral: true });
        await prisma.schedule.delete({ where: { id: schedId } });
        await interaction.reply({ content: "🗑️ Schedule deleted.", ephemeral: true });
      }
      else if (!user) await interaction.reply({ content: "Link your account first with `/link`", ephemeral: true });
    }

    // Select menus
    else if (interaction.isStringSelectMenu()) {
      const id = interaction.customId;
      if (id === "queue_select_platform") await handleQueuePlatformSelect(interaction);
      else if (id === "queue_select_account") await handleQueueAccountSelect(interaction);
      else if (id === "queue_pick_task") await handleQueuePickTask(interaction);
      // Hub platform/account selectors
      else if (id === "hub_select_platform") await handleHubPlatformSelect(interaction);
      else if (id === "hub_select_account") await handleHubAccountSelect(interaction);
      // Join Queue account selectors
      else if (id === "jq_recent" || id === "jq_select_account") await handleQueueAccountSelect(interaction);
      else if (id === "dm_quickrun_select") {
        const accId = interaction.values[0];
        const user = await getUserByDiscord(interaction.user.id);
        if (!user) return interaction.reply({ content: "link your account first", ephemeral: true });
        const account = await prisma.connectedAccount.findFirst({ where: { id: accId, userId: user.id } });
        if (!account) return interaction.reply({ content: "account not found", ephemeral: true });

        const job = await prisma.job.create({
          data: { userId: user.id, accountId: account.id, platform: account.platform, task: "all", status: "QUEUED", priority: 0, rush: false },
        });
        await prisma.activityLog.create({
          data: { userId: user.id, action: "JOB_CREATED", details: { jobId: job.id, platform: account.platform, source: "dm-quickrun" } },
        });

        const p = PLATFORMS[account.platform];
        await interaction.reply(`⏳ queued ${p?.emoji ?? "📦"} **${p?.name ?? account.platform}** — job \`${job.id.slice(-8)}\``);
      }
      // Settings dropdowns
      else if (id === "settings_dropdown" || id === "settings_mistakes_dropdown" || id === "settings_mistake_type_dropdown" || id === "settings_bookwork_dropdown") await handleSettingsDropdown(interaction);
    }

    // Modals
    else if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith("login_modal_")) await handleLoginModal(interaction);
      else if (interaction.customId.startsWith("custom_time_modal_")) await handleCustomTimeModal(interaction, interaction.customId.replace("custom_time_modal_", ""));
      else if (interaction.customId === "flashcard_modal") {
        await interaction.deferReply({ ephemeral: true });
        const subject = interaction.fields.getTextInputValue("fc_subject");
        const topic = interaction.fields.getTextInputValue("fc_topic");
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/flashcards`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, topic, count: 5, level: "GCSE" }),
        });
        const data = await res.json();
        const cards = data.cards ?? [];
        if (cards.length === 0) return interaction.editReply("couldn't generate any, try again");
        const embed = new EmbedBuilder().setColor(BRAND.color)
          .setTitle(`${subject.toUpperCase()} — ${topic}`)
          .setDescription(cards.map((c: { front: string; back: string }, idx: number) => `**${idx + 1}. ${c.front}**\n${c.back}`).join("\n\n"))
          .setFooter({ text: `${cards.length} cards` });
        await interaction.editReply({ embeds: [embed] });
      }
      else if (interaction.customId === "papers_modal") {
        await interaction.deferReply({ ephemeral: true });
        const subject = interaction.fields.getTextInputValue("pp_subject");
        const topic = interaction.fields.getTextInputValue("pp_topic") ?? "";
        const res = await fetch(`${process.env.API_URL ?? "http://localhost:3000"}/api/papers/search?subject=${encodeURIComponent(subject)}&q=${encodeURIComponent(topic)}&limit=5`);
        const data = await res.json();
        const papers = data.papers ?? [];
        if (papers.length === 0) return interaction.editReply(`no papers found for **${subject}**`);
        const embed = new EmbedBuilder().setColor(BRAND.color)
          .setTitle(`PAPERS — ${subject.toUpperCase()}`)
          .setDescription(papers.map((p: { title: string; board: string; year: number; url?: string }, idx: number) =>
            `**${idx + 1}.** ${p.title} (${p.board}, ${p.year})${p.url ? ` [link](${p.url})` : ""}`
          ).join("\n"))
          .setFooter({ text: `${papers.length} results` });
        await interaction.editReply({ embeds: [embed] });
      }
      else if (interaction.customId.startsWith("nickname_modal_")) {
        const accId = interaction.customId.replace("nickname_modal_", "");
        const nickname = interaction.fields.getTextInputValue("nickname");
        await prisma.connectedAccount.update({ where: { id: accId }, data: { nickname } });
        await interaction.reply({ content: `✅ Nickname updated to **${nickname}**`, ephemeral: true });
      }
    }

  } catch (err) {
    console.error("Interaction error:", err);
    const reply = { content: "Something went wrong. Try again.", ephemeral: true };
    if (interaction.isRepliable()) {
      if ("deferred" in interaction && (interaction.deferred || interaction.replied)) {
        await (interaction as unknown as { editReply: (c: string) => Promise<unknown> }).editReply(reply.content).catch(() => {});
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
  console.log(`Contrail bot online as ${client.user?.tag}`);
});

// ── Internal HTTP API (role sync, payment notifications) ──

import { createServer, type IncomingMessage, type ServerResponse } from "http";

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (c: Buffer) => (body += c.toString()));
    req.on("end", () => resolve(body));
  });
}

const internalServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const auth = req.headers.authorization;
  if (auth !== `Bearer ${process.env.INTERNAL_SECRET}`) {
    res.writeHead(401);
    res.end("Unauthorized");
    return;
  }

  if (req.method === "POST" && req.url === "/sync-role") {
    const { discordId, tier } = JSON.parse(await readBody(req));
    for (const guild of client.guilds.cache.values()) {
      await assignTierRole(discordId, tier, guild);
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method === "POST" && req.url === "/notify-payment") {
    const { userId, reference, tier, amount, action } = JSON.parse(await readBody(req));
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { discordId: true, name: true } });
    if (user?.discordId) {
      try {
        const discordUser = await client.users.fetch(user.discordId);
        const color = action === "confirmed" ? 0x22c55e : action === "rejected" ? 0xef4444 : 0xf59e0b;
        const title = action === "confirmed" ? "PAYMENT CONFIRMED" : action === "rejected" ? "PAYMENT REJECTED" : "PAYMENT RECEIVED";
        const desc = action === "confirmed"
          ? `you're in. ${tier} is active now.`
          : action === "rejected"
          ? "your payment couldn't be verified. check the details and try again, or message support."
          : `we've got your payment of £${amount} (ref: ${reference}). hang tight while we confirm it.`;

        await discordUser.send({
          embeds: [new EmbedBuilder().setTitle(title).setDescription(desc).setColor(color).setFooter({ text: BRAND.name })],
        });
      } catch {}
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method === "POST" && req.url === "/remove-role") {
    const { discordId } = JSON.parse(await readBody(req));
    for (const guild of client.guilds.cache.values()) {
      await assignTierRole(discordId, "EXPIRED", guild);
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

async function start() {
  await registerCommands();
  await client.login(process.env.DISCORD_TOKEN!);
  const port = parseInt(process.env.BOT_API_PORT ?? "3002", 10);
  internalServer.listen(port, () => console.log(`Bot internal API on :${port}`));
}

start().catch(console.error);

export { client, prisma };
