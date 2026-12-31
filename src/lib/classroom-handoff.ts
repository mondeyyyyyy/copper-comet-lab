import { prisma } from "./db";
import { PLATFORMS, type PlatformKey } from "./platforms";
import { getResolvedSettings } from "./settings";
import { eventBus } from "./events";

interface ClassroomLink {
  url: string;
  title?: string;
}

interface ClassroomAttachment {
  type: "link" | "driveFile" | "youtubeVideo" | "form";
  url?: string;
  title?: string;
  driveFileId?: string;
  mimeType?: string;
}

interface ClassroomAssignment {
  id: string;
  title: string;
  description?: string | null;
  courseName: string;
  links?: ClassroomLink[];
  attachments?: ClassroomAttachment[];
}

interface HandoffResult {
  matched: boolean;
  platform?: PlatformKey;
  jobId?: string;
  reason?: string;
}

const PLATFORM_KEYWORDS: Record<string, string[]> = {};
for (const p of PLATFORMS) {
  const words = [p.label.toLowerCase()];
  if (p.key === "maths") words.push("sparx maths", "sparxmaths");
  if (p.key === "reader") words.push("sparx reader", "sparxreader");
  if (p.key === "science") words.push("sparx science", "sparxscience");
  if (p.key === "learning") words.push("sparx learning");
  if (p.key === "drfrost") words.push("dr frost", "drfrostmaths", "dr frost maths");
  if (p.key === "mathswatch") words.push("maths watch", "mathswatch");
  if (p.key === "smartrevise") words.push("smart revise");
  if (p.key === "kayscience") words.push("kay science");
  if (p.key === "sentencebuilders") words.push("sentence builders");
  if (p.key === "activehub") words.push("active hub");
  PLATFORM_KEYWORDS[p.key] = words;
}

const PLATFORM_URLS: Record<string, string[]> = {
  maths: ["sparxmaths.uk", "sparxmaths.com", "app.sparxmaths"],
  reader: ["sparxreader.com", "app.sparxreader"],
  science: ["sparxscience.com", "app.sparxscience"],
  learning: ["sparxlearning.com"],
  bedrock: ["bedrocklearning.org", "app.bedrocklearning"],
  mathswatch: ["mathswatch.co.uk", "vle.mathswatch"],
  tassomai: ["tassomai.com", "app.tassomai"],
  century: ["century.tech", "app.century.tech"],
  educake: ["educake.co.uk", "app.educake"],
  carousel: ["carousellearning.com"],
  languagenut: ["languagenut.com"],
  drfrost: ["drfrostmaths.com"],
  sentencebuilders: ["sentencebuilders.com"],
  activehub: ["activehub.com"],
  kayscience: ["kayscience.co.uk"],
  uplearn: ["uplearn.co.uk"],
  smartrevise: ["smartrevise.online"],
};

export function detectPlatform(assignment: ClassroomAssignment): PlatformKey | null {
  const searchText = `${assignment.title} ${assignment.description ?? ""} ${assignment.courseName}`.toLowerCase();

  for (const [key, keywords] of Object.entries(PLATFORM_KEYWORDS)) {
    for (const kw of keywords) {
      if (searchText.includes(kw)) {
        return key as PlatformKey;
      }
    }
  }

  const allUrls: string[] = [];
  if (assignment.links) {
    for (const link of assignment.links) {
      allUrls.push(link.url.toLowerCase());
    }
  }
  if (assignment.attachments) {
    for (const att of assignment.attachments) {
      if (att.url) allUrls.push(att.url.toLowerCase());
    }
  }

  for (const url of allUrls) {
    for (const [key, domains] of Object.entries(PLATFORM_URLS)) {
      for (const domain of domains) {
        if (url.includes(domain)) {
          return key as PlatformKey;
        }
      }
    }
  }

  return null;
}

export function extractLinksAndAttachments(materials: unknown[]): {
  links: ClassroomLink[];
  attachments: ClassroomAttachment[];
} {
  const links: ClassroomLink[] = [];
  const attachments: ClassroomAttachment[] = [];

  for (const m of materials) {
    const mat = m as Record<string, unknown>;
    if (mat.link) {
      const link = mat.link as Record<string, string>;
      links.push({ url: link.url, title: link.title });
    }
    if (mat.driveFile) {
      const df = mat.driveFile as Record<string, unknown>;
      const file = df.driveFile as Record<string, string> | undefined;
      attachments.push({
        type: "driveFile",
        url: file?.alternateLink,
        title: file?.title,
        driveFileId: file?.id,
        mimeType: file?.mimeType,
      });
    }
    if (mat.youtubeVideo) {
      const yt = mat.youtubeVideo as Record<string, string>;
      attachments.push({
        type: "youtubeVideo",
        url: yt.alternateLink,
        title: yt.title,
      });
    }
    if (mat.form) {
      const form = mat.form as Record<string, string>;
      attachments.push({
        type: "form",
        url: form.formUrl,
        title: form.title,
      });
    }
  }

  return { links, attachments };
}

export async function handoffToplatformEngine(
  userId: string,
  assignment: ClassroomAssignment,
  platform: PlatformKey
): Promise<HandoffResult> {
  const account = await prisma.connectedAccount.findFirst({
    where: { userId, platform },
  });

  if (!account) {
    return {
      matched: true,
      platform,
      reason: `Detected ${platform} assignment but no connected account for this platform`,
    };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user?.holidayMode || user?.examMode) {
    return {
      matched: true,
      platform,
      reason: user.holidayMode ? "Holiday mode is on" : "Exam mode is on",
    };
  }

  const settings = await getResolvedSettings(userId, platform, account.id);

  const job = await prisma.job.create({
    data: {
      userId,
      accountId: account.id,
      platform,
      task: "all",
      status: "QUEUED",
      priority: 0,
      rush: false,
      progress: 0,
      result: {
        source: "classroom",
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        settings: {
          accuracy: settings.accuracy,
          timing: settings.timing,
          antiDetection: settings.antiDetection,
        },
      },
    },
  });

  await prisma.activityLog.create({
    data: {
      userId,
      action: "CLASSROOM_HANDOFF",
      details: {
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        platform,
        jobId: job.id,
      },
    },
  });

  eventBus.publish(`user:${userId}`, {
    type: "classroom:handoff",
    data: {
      assignmentId: assignment.id,
      assignmentTitle: assignment.title,
      platform,
      jobId: job.id,
    },
  });

  return {
    matched: true,
    platform,
    jobId: job.id,
  };
}

export async function tryHandoff(
  userId: string,
  assignment: ClassroomAssignment
): Promise<HandoffResult> {
  const platform = detectPlatform(assignment);
  if (!platform) {
    return { matched: false };
  }
  return handoffToplatformEngine(userId, assignment, platform);
}
