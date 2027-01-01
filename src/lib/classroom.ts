import { prisma } from "./db";
import { encrypt, decrypt } from "./crypto";
import { generateVariationSeed, buildVariationPrompt } from "./peer-variation";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI ?? "";

const SCOPES = [
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
  "https://www.googleapis.com/auth/classroom.student-submissions.me.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.students",
  "https://www.googleapis.com/auth/drive.readonly",
];

export function getAuthUrl(state: string) {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function exchangeCode(code: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error("Token exchange failed");
  return res.json();
}

export async function refreshAccessToken(userId: string): Promise<string> {
  const conn = await prisma.classroomConnection.findUnique({ where: { userId } });
  if (!conn) throw new Error("No classroom connection");

  const refreshToken = decrypt(conn.encryptedRefreshToken, userId);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) throw new Error("Token refresh failed");
  const data = await res.json();
  return data.access_token;
}

export async function saveConnection(userId: string, refreshToken: string) {
  const encrypted = encrypt(refreshToken, userId);
  await prisma.classroomConnection.upsert({
    where: { userId },
    create: { userId, encryptedRefreshToken: encrypted },
    update: { encryptedRefreshToken: encrypted },
  });
}

export async function fetchCourses(accessToken: string) {
  const res = await fetch("https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&studentId=me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("Failed to fetch courses");
  const data = await res.json();
  return data.courses ?? [];
}

export async function fetchCoursework(
  accessToken: string,
  courseId: string,
  pageToken?: string
): Promise<{ items: Record<string, unknown>[]; nextPageToken?: string }> {
  const url = new URL(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWork`);
  url.searchParams.set("orderBy", "dueDate desc");
  url.searchParams.set("pageSize", "50");
  if (pageToken) url.searchParams.set("pageToken", pageToken);

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return { items: [] };
  const data = await res.json();
  return { items: data.courseWork ?? [], nextPageToken: data.nextPageToken };
}

export async function fetchAllCoursework(accessToken: string, courseId: string) {
  const all: Record<string, unknown>[] = [];
  let token: string | undefined;
  do {
    const page = await fetchCoursework(accessToken, courseId, token);
    all.push(...page.items);
    token = page.nextPageToken;
  } while (token);
  return all;
}

export async function readDriveFile(
  accessToken: string,
  fileId: string,
  mimeType?: string
): Promise<string> {
  const isGoogleDoc = mimeType?.includes("google-apps.document") ||
    mimeType?.includes("google-apps.spreadsheet") ||
    mimeType?.includes("google-apps.presentation");

  const url = isGoogleDoc || mimeType?.includes("pdf")
    ? `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return "[could not read file]";
  const text = await res.text();
  return text.slice(0, 8000);
}

export async function readAttachmentContents(
  accessToken: string,
  attachments: { type: string; driveFileId?: string; mimeType?: string; title?: string }[]
): Promise<string> {
  const parts: string[] = [];
  for (const att of attachments) {
    if (att.type !== "driveFile" || !att.driveFileId) continue;
    const content = await readDriveFile(accessToken, att.driveFileId, att.mimeType);
    if (content && content !== "[could not read file]") {
      parts.push(`--- ${att.title ?? "Attachment"} ---\n${content}`);
    }
  }
  return parts.join("\n\n");
}

const SPAG_PROMPTS: Record<number, string> = {
  1: "Write with frequent spelling mistakes, grammatical errors, missing punctuation, and run-on sentences. This student struggles with written english.",
  2: "Include some spelling errors, occasional wrong punctuation, and a few awkward sentence structures. This student is below average at writing.",
  3: "Write with mostly correct grammar but include a couple of minor mistakes — a wrong their/there, a missing comma, maybe one run-on. Normal GCSE level.",
  4: "Write with good grammar and spelling. Only very minor slips — a missing apostrophe or slightly awkward phrasing. This student is fairly careful.",
  5: "Write with near-perfect grammar, spelling and punctuation. Clear, well-structured sentences. This student is strong at written english.",
};

export async function generateDraft(
  userId: string,
  assignment: {
    id: string;
    title: string;
    description?: string | null;
    rubric?: string | null;
    courseName: string;
    links?: { url: string; title?: string }[];
    attachments?: { type: string; url?: string; title?: string; mimeType?: string; driveFileId?: string }[];
    attachmentContent?: string;
  },
  styleData?: Record<string, unknown>
): Promise<string> {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error("Claude API key not configured");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { spagLevel: true },
  });
  const spagPrompt = SPAG_PROMPTS[user?.spagLevel ?? 3] ?? SPAG_PROMPTS[3];

  const seed = generateVariationSeed(userId, assignment.id);
  const variationPrompt = buildVariationPrompt(seed, assignment.courseName);

  let stylePrompt = "";
  if (styleData) {
    stylePrompt = `\n\nMatch this writing style:\n- Sentence length: ${styleData.avgSentenceLength ?? "varied"}\n- Vocabulary level: ${styleData.vocabularyLevel ?? "GCSE"}\n- Tone: ${styleData.tone ?? "academic"}\n- Common phrases: ${(styleData.commonPhrases as string[])?.join(", ") ?? "none noted"}\n- Formatting: ${styleData.formatting ?? "standard paragraphs"}`;
    if (styleData.contractions) stylePrompt += "\n- Uses contractions (don't, can't, etc)";
    if (styleData.firstPerson) stylePrompt += "\n- Writes in first person";
  }

  const attachmentText = assignment.attachmentContent
    ? `\n\nAttachment contents:\n${assignment.attachmentContent}`
    : "";

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: [
        `You are completing a homework assignment for a student. Write a natural, student-level response.`,
        `Do NOT make it sound like AI wrote it. Avoid bullet points unless the assignment asks for them.`,
        `The subject is "${assignment.courseName}".`,
        spagPrompt,
        variationPrompt,
        stylePrompt,
      ].join(" "),
      messages: [{
        role: "user",
        content: [
          `Assignment: ${assignment.title}`,
          assignment.description ?? "No additional instructions",
          assignment.rubric ? `Rubric/Mark scheme:\n${assignment.rubric}` : "",
          assignment.links?.length ? `Linked resources:\n${assignment.links.map((l) => `- ${l.title ?? l.url}: ${l.url}`).join("\n")}` : "",
          assignment.attachments?.length ? `Attachments:\n${assignment.attachments.map((a) => `- ${a.title ?? "Untitled"} (${a.type}${a.mimeType ? `, ${a.mimeType}` : ""})`).join("\n")}` : "",
          attachmentText,
        ].filter(Boolean).join("\n\n"),
      }],
    }),
  });

  if (!response.ok) throw new Error("Draft generation failed");
  const data = await response.json();
  return data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "";
}

export async function humanizeDraft(content: string): Promise<string> {
  const apiKey = process.env.DETECTOR_PROOF_API_KEY;
  if (!apiKey) return content;

  const apiUrl = process.env.DETECTOR_PROOF_API_URL ?? "https://api.detectorproof.com/v1/humanize";

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ text: content }),
  });

  if (!response.ok) return content;
  const data = await response.json();
  return data.humanized ?? data.text ?? content;
}

export async function submitToClassroom(
  accessToken: string,
  courseId: string,
  courseworkId: string,
  content: string
): Promise<boolean> {
  const subRes = await fetch(
    `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork/${courseworkId}/studentSubmissions?userId=me`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!subRes.ok) return false;
  const subData = await subRes.json();
  const submission = subData.studentSubmissions?.[0];
  if (!submission) return false;

  const attachRes = await fetch(
    `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork/${courseworkId}/studentSubmissions/${submission.id}:modifyAttachments`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        addAttachments: [{
          link: {
            url: `data:text/plain;base64,${Buffer.from(content).toString("base64")}`,
            title: "Homework Response",
          },
        }],
      }),
    }
  );
  if (!attachRes.ok) return false;

  const turnInRes = await fetch(
    `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork/${courseworkId}/studentSubmissions/${submission.id}:turnIn`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    }
  );
  return turnInRes.ok;
}

function guessSubject(courseName: string): string {
  const name = courseName.toLowerCase();
  if (/english|literature|lang/.test(name)) return "english";
  if (/math|algebra|geometry|calculus/.test(name)) return "maths";
  if (/science|physics|chemistry|biology/.test(name)) return "science";
  if (/history/.test(name)) return "history";
  if (/geograph/.test(name)) return "geography";
  if (/art|design|textiles|graphics/.test(name)) return "art-design";
  if (/comput|ict|digital/.test(name)) return "computing";
  if (/french|spanish|german|language/.test(name)) return "languages";
  if (/relig|ethics|phil/.test(name)) return "re";
  if (/music|drama|media/.test(name)) return "performing-arts";
  if (/business|econom/.test(name)) return "business";
  if (/pe|sport|physical/.test(name)) return "pe";
  return "general";
}

export async function getStyleForSubject(
  userId: string,
  courseName: string
): Promise<Record<string, unknown> | null> {
  const subject = guessSubject(courseName);

  const profile = await prisma.styleProfile.findFirst({
    where: { userId, subject },
    orderBy: { createdAt: "desc" },
  });
  if (profile) return profile.data as Record<string, unknown>;

  const general = await prisma.styleProfile.findFirst({
    where: { userId, subject: null },
    orderBy: { createdAt: "desc" },
  });
  return general ? (general.data as Record<string, unknown>) : null;
}

export interface TypingProfile {
  avgWpm: number;
  burstWpm: number;
  pauseAfterPunctuation: number;
  pauseAfterParagraph: number;
  typoRate: number;
  correctionDelay: number;
  thinkingPauses: { afterWords: number; durationMs: number };
}

const DEFAULT_TYPING: TypingProfile = {
  avgWpm: 35,
  burstWpm: 55,
  pauseAfterPunctuation: 400,
  pauseAfterParagraph: 2500,
  typoRate: 0.02,
  correctionDelay: 800,
  thinkingPauses: { afterWords: 15, durationMs: 3000 },
};

export function buildTypingProfile(styleData?: Record<string, unknown>): TypingProfile {
  const profile = { ...DEFAULT_TYPING };
  if (!styleData) return profile;

  if (styleData.spellingErrors) {
    profile.typoRate = 0.04;
  }
  if (styleData.vocabularyLevel === "simple") {
    profile.avgWpm = 40;
    profile.thinkingPauses.durationMs = 1500;
  } else if (styleData.vocabularyLevel === "advanced") {
    profile.avgWpm = 28;
    profile.thinkingPauses.durationMs = 4500;
  }
  return profile;
}

export interface TypedChunk {
  text: string;
  delayBefore: number;
  isCorrection?: boolean;
}

export function generateTypingSequence(text: string, profile: TypingProfile): TypedChunk[] {
  const chunks: TypedChunk[] = [];
  const words = text.split(/(\s+)/);
  let wordCount = 0;
  const msPerChar = 60000 / (profile.avgWpm * 5);

  for (const word of words) {
    if (!word.trim()) {
      chunks.push({ text: word, delayBefore: 0 });
      continue;
    }

    wordCount++;
    let delay = msPerChar * word.length;
    delay *= 0.7 + Math.random() * 0.6;

    if (/[.!?]$/.test(word)) {
      delay += profile.pauseAfterPunctuation * (0.8 + Math.random() * 0.4);
    }
    if (/\n\n/.test(word) || wordCount === words.filter((w) => w.trim()).length) {
      delay += profile.pauseAfterParagraph * (0.6 + Math.random() * 0.8);
    }
    if (wordCount % profile.thinkingPauses.afterWords === 0) {
      delay += profile.thinkingPauses.durationMs * (0.5 + Math.random());
    }

    if (Math.random() < profile.typoRate && word.length > 3) {
      const typoPos = 1 + Math.floor(Math.random() * (word.length - 2));
      const typoChar = "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)];
      const typoWord = word.slice(0, typoPos) + typoChar + word.slice(typoPos);
      chunks.push({ text: typoWord, delayBefore: Math.round(delay) });
      chunks.push({
        text: word,
        delayBefore: Math.round(profile.correctionDelay * (0.5 + Math.random())),
        isCorrection: true,
      });
    } else {
      chunks.push({ text: word, delayBefore: Math.round(delay) });
    }
  }

  return chunks;
}

export function estimateTypingDuration(text: string, profile: TypingProfile): number {
  const sequence = generateTypingSequence(text, profile);
  return sequence.reduce((sum, chunk) => sum + chunk.delayBefore, 0);
}

export async function analyzeStyle(
  text: string,
  userId?: string,
  courseName?: string
): Promise<Record<string, unknown>> {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error("Claude API key not configured");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: "Analyze this student's writing style. Return JSON only with: avgSentenceLength (number), vocabularyLevel (simple/intermediate/advanced), tone (casual/academic/formal), commonPhrases (array of 5 most used phrases or patterns), formatting (how they structure paragraphs/lists/headings), spellingErrors (boolean, do they make spelling mistakes), contractions (boolean, do they use contractions), firstPerson (boolean, do they write in first person).",
      messages: [{ role: "user", content: text }],
    }),
  });

  if (!response.ok) throw new Error("Style analysis failed");
  const data = await response.json();
  const raw = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "{}";

  let parsed: Record<string, unknown> = {};
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    parsed = match ? JSON.parse(match[0]) : {};
  } catch {
    parsed = {};
  }

  if (userId) {
    const subject = courseName ? guessSubject(courseName) : null;
    await prisma.styleProfile.create({
      data: { userId, subject, source: "CLASSROOM", data: parsed as never },
    });
  }

  return parsed;
}
