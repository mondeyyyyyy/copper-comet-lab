export interface Flashcard {
  front: string;
  back: string;
  subject: string;
  topic: string;
  difficulty: "easy" | "medium" | "hard";
}

export function generateFlashcardPrompt(subject: string, topic: string, count: number, level: string): string {
  return `Generate ${count} revision flashcards for ${level} ${subject} on the topic "${topic}".

Each flashcard has a front (question) and back (answer). Keep answers concise — max 2 sentences.

Mix question types:
- Define key terms
- State key facts/dates/formulas
- Explain processes or concepts
- Apply knowledge to a scenario

Return as JSON array:
[{"front": "...", "back": "...", "difficulty": "easy|medium|hard"}]

Only return the JSON, no other text.`;
}

export function parseFlashcards(raw: string, subject: string, topic: string): Flashcard[] {
  try {
    const cleaned = raw.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleaned) as Array<{ front: string; back: string; difficulty?: string }>;
    return parsed.map((c) => ({
      front: c.front,
      back: c.back,
      subject,
      topic,
      difficulty: (c.difficulty as Flashcard["difficulty"]) ?? "medium",
    }));
  } catch {
    return [];
  }
}
