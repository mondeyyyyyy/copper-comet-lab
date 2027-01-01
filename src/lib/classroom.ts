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
  1: "Include frequent spelling mistakes (teh, becuase, goverment, seperate), missing or wrong punctuation, run-on sentences, and grammatical errors like wrong tense or subject-verb disagreement. Keep the register appropriate for the task — this is still homework, not a text message. No slang, no chatspeak, no 'lol'. The student tries but struggles with written accuracy.",
  2: "Include some spelling errors (occured, definately, arguement), occasional missed punctuation, and a few awkward sentence structures. The register stays appropriate for the task. No chatspeak or slang. This student is below average at spelling and grammar but still writes like they are doing schoolwork.",
  3: "Write with mostly correct grammar but include a couple of minor mistakes — a wrong their/there, a missing comma, one slightly clunky sentence. Normal GCSE level. The tone matches the task type (formal for essays, practical for science write-ups).",
  4: "Write with good grammar and spelling. Only very minor slips — a missing apostrophe or slightly awkward phrasing in one place. This student is fairly careful and writes appropriately for the task.",
  5: "Write with near-perfect grammar, spelling and punctuation. Clear, well-structured sentences appropriate to the task type. This student is strong at written english.",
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
    select: { spagLevel: true, yearGroup: true, examBoard: true },
  });
  const spagPrompt = SPAG_PROMPTS[user?.spagLevel ?? 3] ?? SPAG_PROMPTS[3];

  let studentContext = "";
  if (user?.yearGroup) {
    const keyStage = user.yearGroup <= 9 ? "KS3" : user.yearGroup <= 11 ? "KS4 (GCSE)" : "KS5 (A-Level)";
    studentContext = `The student is in Year ${user.yearGroup} (${keyStage}).`;
    if (user.examBoard) studentContext += ` Their exam board is ${user.examBoard}.`;
    studentContext += ` Write at the level expected for this year group. A Year 7 answer should be simpler and shorter than a Year 11 answer. A Year 12/13 answer should be more analytical and use more sophisticated subject vocabulary than GCSE.`;
  }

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

  const allText = [assignment.title, assignment.description, assignment.rubric, assignment.attachmentContent].filter(Boolean).join(" ");
  const textbook = detectTextbook(allText);
  const userTextbook = await getUserTextbooks(userId, assignment.courseName);
  const referencePoints = extractTeacherReferencePoints(assignment.description, assignment.rubric);
  const previousWork = await fetchPreviousWork(userId, assignment.courseName);

  let textbookPrompt = "";
  const textbookName = textbook?.name ?? userTextbook;
  if (textbookName) {
    textbookPrompt = `The student uses the ${textbook?.name ?? userTextbook} textbook.`;
    if (textbook?.pages) textbookPrompt += ` Relevant pages: ${textbook.pages}.`;
    if (textbook?.chapter) textbookPrompt += ` Chapter/topic: ${textbook.chapter}.`;
    textbookPrompt += ` ONLY use knowledge, terminology, examples, and case studies that would appear in this textbook at this level. Do NOT include information the student would not have been taught from this textbook. Stay within the scope of what a student using this specific textbook would know.`;
  } else {
    textbookPrompt = `Only use knowledge appropriate for the student's level. Do not reference advanced concepts, studies, or examples they would not have been taught in class.`;
  }

  let previousWorkPrompt = "";
  if (previousWork.length > 0) {
    previousWorkPrompt = `Here is the student's previous completed work in this subject. Use it as reference for their writing style, level of detail, typical structure, and the kind of examples and terminology they use. Match their established patterns:\n\n${previousWork.join("\n\n")}`;
  }

  let refPointsPrompt = "";
  if (referencePoints.length > 0) {
    refPointsPrompt = `The teacher has given these specific reference points or requirements. You MUST address each one:\n${referencePoints.map((p, i) => `${i + 1}. ${p}`).join("\n")}\nDo not skip any of these points. Structure the answer to cover all of them.`;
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
      system: [
        `You are completing a homework assignment for a student. First, identify the task type from the assignment (essay, short answer, worksheet, fill-in, lab report, analysis, creative writing, exam question, etc). Then match your register and formality to that task type exactly.`,
        `For essays and formal writing: use proper academic register, structured paragraphs, topic sentences, and formal vocabulary appropriate to the subject. No casual phrasing. Write how the teacher expects an essay to read.`,
        `For short answers and worksheets: be concise and direct, answer only what is asked.`,
        `For templates and fill-in worksheets: if the attachment content contains a pre-made layout with blanks to fill in (underscores ___, blank lines, numbered gaps, empty boxes, [answer here] placeholders, or a clear Q&A structure), you MUST preserve the entire original layout exactly and ONLY fill in the blank parts. Return the complete document with blanks replaced by answers. Do NOT rewrite or restructure the template. Do NOT add extra content outside the gaps.`,
        `For creative writing: match the form (story, poem, script) with appropriate tone.`,
        `For science write-ups and lab reports: use third person, passive voice where expected, proper method/results/conclusion structure.`,
        `For exam-style questions and marked work: match your answer length, depth and structure to the mark allocation. Follow these rules strictly:`,
        `1-2 marks: State facts only. One or two short sentences. No explanation, no examples, no evaluation. Just the answer.`,
        `3-4 marks: State and explain. Give the point then a brief explanation or one example. Two to three sentences. No evaluation or comparison.`,
        `5-6 marks: Developed explanation. Multiple points each with explanation and a specific example or case study from class. Use paragraphs. Include subject terminology but no evaluation unless asked.`,
        `8-12 marks: Extended writing. Introduction, developed paragraphs with point-evidence-explanation, and a conclusion. Include specific examples, case studies, and key terminology. If the command word is "evaluate" or "to what extent", include arguments for AND against with a justified conclusion.`,
        `Match the command word exactly: "State" = bare facts only. "Describe" = say what it is/what happens. "Explain" = say WHY it happens with reasoning. "Compare" = similarities AND differences. "Evaluate"/"Assess"/"To what extent" = balanced argument with a judgement. "Suggest" = give a reasonable idea with brief justification. Do NOT evaluate when asked to describe. Do NOT just describe when asked to evaluate.`,
        `If no marks are given, infer from context: a single-line gap on a worksheet = short answer, a full page = extended writing.`,
        `CRITICAL — this must be completely indistinguishable from the student's own work. The teacher knows this student's writing. Follow these rules:`,
        `- NEVER use em dashes (—). Students do not type em dashes. Use commas, full stops, or rewrite the sentence instead.`,
        `- NEVER use overly balanced or diplomatic language. Real students have opinions and don't hedge everything.`,
        `- NEVER use vocabulary above the student's demonstrated level. If their previous work uses simple words, you use simple words.`,
        `- NEVER produce suspiciously perfect structure. Real student essays sometimes have uneven paragraph lengths, occasionally go slightly off-topic, or spend too long on one point.`,
        `- NEVER reference knowledge, case studies, statistics, or examples the student has not been exposed to in class or their textbook. If you are unsure whether they would know something, leave it out.`,
        `- DO match the student's typical answer length for this type of work. If they normally write 3 paragraphs, write 3 paragraphs. Don't suddenly produce 6.`,
        `- DO include the kind of minor imperfections real students make: slightly repetitive phrasing, an obvious point stated anyway, a conclusion that partly restates the intro.`,
        `- Avoid bullet points unless the assignment asks for them.`,
        `The subject is "${assignment.courseName}".`,
        studentContext,
        spagPrompt,
        variationPrompt,
        textbookPrompt,
        refPointsPrompt,
        previousWorkPrompt,
        stylePrompt,
      ].filter(Boolean).join(" "),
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

const UK_TEXTBOOKS: Record<string, { publisher: string; subject: string; levels: string[] }> = {
  "cgp": { publisher: "CGP", subject: "general", levels: ["gcse", "a-level", "ks3"] },
  "hodder": { publisher: "Hodder Education", subject: "general", levels: ["gcse", "a-level"] },
  "pearson": { publisher: "Pearson", subject: "general", levels: ["gcse", "a-level"] },
  "edexcel": { publisher: "Pearson Edexcel", subject: "general", levels: ["gcse", "a-level"] },
  "collins": { publisher: "Collins", subject: "general", levels: ["gcse", "a-level", "ks3"] },
  "oxford aqa": { publisher: "Oxford University Press (AQA)", subject: "general", levels: ["gcse", "a-level"] },
  "aqa": { publisher: "AQA approved", subject: "general", levels: ["gcse", "a-level"] },
  "ocr": { publisher: "OCR", subject: "general", levels: ["gcse", "a-level"] },
  "wjec": { publisher: "WJEC/Eduqas", subject: "general", levels: ["gcse"] },
  "cambridge igcse": { publisher: "Cambridge", subject: "general", levels: ["igcse"] },
  "seneca": { publisher: "Seneca Learning", subject: "general", levels: ["gcse", "a-level"] },
  "kerboodle": { publisher: "Oxford (Kerboodle)", subject: "general", levels: ["gcse", "a-level"] },
  "activelearn": { publisher: "Pearson ActiveLearn", subject: "general", levels: ["gcse", "a-level"] },
  "my revision notes": { publisher: "Hodder (My Revision Notes)", subject: "general", levels: ["gcse", "a-level"] },
  "revision guide": { publisher: "various", subject: "general", levels: ["gcse", "a-level"] },
};

export async function fetchPreviousWork(userId: string, courseName: string, limit = 3): Promise<string[]> {
  const subject = guessSubject(courseName);
  const pastDrafts = await prisma.classroomDraft.findMany({
    where: {
      assignment: {
        userId,
        courseName: { contains: subject === "general" ? courseName.split(" ")[0] : undefined },
        status: { in: ["APPROVED", "HANDED_OFF"] },
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { humanizedContent: true, content: true, assignment: { select: { title: true } } },
  });
  return pastDrafts.map((d) => {
    const text = d.humanizedContent ?? d.content;
    const truncated = text.length > 1500 ? text.slice(0, 1500) + "..." : text;
    return `[Previous work: ${d.assignment.title}]\n${truncated}`;
  });
}

export async function getUserTextbooks(userId: string, courseName: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { textbooks: true } });
  if (!user?.textbooks) return null;
  const books = user.textbooks as Record<string, string>;
  const subject = guessSubject(courseName);
  return books[subject] ?? books["general"] ?? null;
}

export function detectTextbook(text: string): { name: string; publisher: string; pages?: string; chapter?: string } | null {
  if (!text) return null;
  const lower = text.toLowerCase();

  for (const [key, info] of Object.entries(UK_TEXTBOOKS)) {
    if (lower.includes(key)) {
      const pageMatch = lower.match(/(?:page|pages|p\.?|pp\.?)\s*(\d+[\s\-–to]*\d*)/i);
      const chapterMatch = lower.match(/(?:chapter|ch\.?|unit|topic)\s*(\d+[\.\d]*[:\s]*[^\n,;]*)/i);
      return {
        name: `${info.publisher} textbook`,
        publisher: info.publisher,
        pages: pageMatch ? pageMatch[1].trim() : undefined,
        chapter: chapterMatch ? chapterMatch[1].trim() : undefined,
      };
    }
  }
  return null;
}

export function extractTeacherReferencePoints(description: string | null | undefined, rubric: string | null | undefined): string[] {
  const points: string[] = [];
  const combined = [description, rubric].filter(Boolean).join("\n");
  if (!combined) return points;

  const includeMatch = combined.match(/(?:include|mention|refer to|make sure you|must cover|should cover|don't forget|remember to|use|discuss|explain|analyse|analyze|evaluate|compare)[:\s]+([^\n]+)/gi);
  if (includeMatch) {
    for (const m of includeMatch) {
      points.push(m.trim());
    }
  }

  const bulletPoints = combined.match(/^[\s]*[-•*]\s+(.+)$/gm);
  if (bulletPoints) {
    for (const bp of bulletPoints) {
      points.push(bp.replace(/^[\s]*[-•*]\s+/, "").trim());
    }
  }

  const numberedPoints = combined.match(/^\s*\d+[.)]\s+(.+)$/gm);
  if (numberedPoints) {
    for (const np of numberedPoints) {
      points.push(np.replace(/^\s*\d+[.)]\s+/, "").trim());
    }
  }

  return Array.from(new Set(points));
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
