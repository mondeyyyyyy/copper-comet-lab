import crypto from "crypto";

export function generateVariationSeed(userId: string, assignmentId: string): string {
  return crypto.createHash("sha256").update(`${userId}:${assignmentId}`).digest("hex").slice(0, 16);
}

export function buildVariationPrompt(seed: string, subject: string): string {
  const seedNum = parseInt(seed.slice(0, 8), 16);
  const toneIdx = seedNum % TONES.length;
  const structIdx = (seedNum >> 4) % STRUCTURES.length;
  const vocabIdx = (seedNum >> 8) % VOCAB_LEVELS.length;

  return [
    `Use a ${TONES[toneIdx]} tone.`,
    `Structure your answer ${STRUCTURES[structIdx]}.`,
    `Use ${VOCAB_LEVELS[vocabIdx]} vocabulary.`,
    `Choose different examples and evidence than other students would pick.`,
    `For ${subject}: vary your opening sentence, paragraph transitions, and concluding style.`,
  ].join(" ");
}

const TONES = [
  "slightly formal", "conversational but clear", "straightforward and direct",
  "analytical", "cautiously exploratory", "matter-of-fact",
];

const STRUCTURES = [
  "with short punchy paragraphs", "with detailed flowing paragraphs",
  "using topic sentences then evidence", "building from specific to general",
  "alternating between analysis and evidence", "point-by-point",
];

const VOCAB_LEVELS = [
  "age-appropriate everyday", "slightly advanced but natural",
  "simple and clear", "mixed with occasional subject-specific terms",
];
