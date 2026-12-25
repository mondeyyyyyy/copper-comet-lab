import { prisma } from "./db";
import { encrypt, decrypt } from "./crypto";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI ?? "";

export function getAuthUrl(state: string) {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: [
      "https://www.googleapis.com/auth/classroom.courses.readonly",
      "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
      "https://www.googleapis.com/auth/classroom.student-submissions.me.readonly",
      "https://www.googleapis.com/auth/drive.readonly",
    ].join(" "),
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

export async function fetchCoursework(accessToken: string, courseId: string) {
  const res = await fetch(
    `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork?orderBy=dueDate desc&pageSize=20`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return [];
  const data = await res.json();
  return data.courseWork ?? [];
}

export async function generateDraft(
  userId: string,
  assignment: {
    title: string;
    description?: string | null;
    rubric?: string | null;
    courseName: string;
    links?: { url: string; title?: string }[];
    attachments?: { type: string; url?: string; title?: string; mimeType?: string }[];
  },
  styleData?: Record<string, unknown>
): Promise<string> {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error("Claude API key not configured");

  let stylePrompt = "";
  if (styleData) {
    stylePrompt = `\n\nMatch this writing style:\n- Sentence length: ${styleData.avgSentenceLength ?? "varied"}\n- Vocabulary level: ${styleData.vocabularyLevel ?? "GCSE"}\n- Tone: ${styleData.tone ?? "academic"}\n- Common phrases: ${(styleData.commonPhrases as string[])?.join(", ") ?? "none noted"}\n- Formatting: ${styleData.formatting ?? "standard paragraphs"}`;
  }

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
      system: `You are completing a homework assignment for a GCSE student. Write a natural, student-level response. Do NOT make it sound like AI wrote it. Avoid overly formal language, perfect grammar, and sophisticated vocabulary. Include occasional minor imperfections natural for a GCSE student. The response should be appropriate for the subject "${assignment.courseName}".${stylePrompt}`,
      messages: [{
        role: "user",
        content: `Assignment: ${assignment.title}\n\n${assignment.description ?? "No additional instructions"}\n\n${assignment.rubric ? `Rubric/Mark scheme:\n${assignment.rubric}` : ""}${assignment.links?.length ? `\n\nLinked resources:\n${assignment.links.map((l) => `- ${l.title ?? l.url}: ${l.url}`).join("\n")}` : ""}${assignment.attachments?.length ? `\n\nAttachments:\n${assignment.attachments.map((a) => `- ${a.title ?? "Untitled"} (${a.type}${a.mimeType ? `, ${a.mimeType}` : ""})`).join("\n")}` : ""}`,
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

export async function analyzeStyle(text: string): Promise<Record<string, unknown>> {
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
  const text2 = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "{}";
  try {
    const match = text2.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : {};
  } catch {
    return {};
  }
}
