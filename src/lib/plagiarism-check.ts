export async function checkSimilarity(text: string, otherTexts: string[]): Promise<number> {
  if (!text || otherTexts.length === 0) return 0;

  const getWords = (t: string) => new Set(t.toLowerCase().split(/\s+/).filter(w => w.length > 3));
  const textWords = getWords(text);
  const textArr = Array.from(textWords);

  let maxSim = 0;
  for (const other of otherTexts) {
    const otherWords = getWords(other);
    const intersection = textArr.filter(w => otherWords.has(w));
    const unionSize = new Set(textArr.concat(Array.from(otherWords))).size;
    const sim = unionSize > 0 ? intersection.length / unionSize : 0;
    if (sim > maxSim) maxSim = sim;
  }

  return Math.round(maxSim * 100);
}

export function isTooSimilar(score: number, threshold = 70): boolean {
  return score >= threshold;
}
