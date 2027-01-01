interface RevisionScore {
  subject: string;
  board: string;
  level: string;
  score: number;
  maxScore: number;
  date: Date;
}

const GCSE_BOUNDARIES: Record<string, number[]> = {
  // grade 9,8,7,6,5,4,3,2,1 as % thresholds (approximate)
  default: [85, 75, 65, 55, 45, 35, 25, 15, 5],
};

const ALEVEL_BOUNDARIES: Record<string, number[]> = {
  // A*,A,B,C,D,E as % thresholds
  default: [80, 70, 60, 50, 40, 30],
};

export function predictGrade(scores: RevisionScore[]): {
  subject: string;
  level: string;
  predictedGrade: string;
  confidence: "low" | "medium" | "high";
  averagePercent: number;
  trend: "improving" | "stable" | "declining";
} | null {
  if (scores.length === 0) return null;

  const subject = scores[0].subject;
  const level = scores[0].level;

  const sorted = [...scores].sort((a, b) => a.date.getTime() - b.date.getTime());
  const percents = sorted.map((s) => (s.score / s.maxScore) * 100);
  const avg = percents.reduce((a, b) => a + b, 0) / percents.length;

  // trend from last 3 vs first 3
  const recentAvg = percents.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, percents.length);
  const earlyAvg = percents.slice(0, 3).reduce((a, b) => a + b, 0) / Math.min(3, percents.length);
  const trend = recentAvg - earlyAvg > 5 ? "improving" : recentAvg - earlyAvg < -5 ? "declining" : "stable";

  const boundaries = level === "ALEVEL" ? ALEVEL_BOUNDARIES.default : GCSE_BOUNDARIES.default;
  const grades = level === "ALEVEL" ? ["A*", "A", "B", "C", "D", "E", "U"] : ["9", "8", "7", "6", "5", "4", "3", "2", "1", "U"];

  let predictedGrade = grades[grades.length - 1];
  for (let i = 0; i < boundaries.length; i++) {
    if (avg >= boundaries[i]) {
      predictedGrade = grades[i];
      break;
    }
  }

  const confidence = scores.length >= 10 ? "high" : scores.length >= 5 ? "medium" : "low";

  return { subject, level, predictedGrade, confidence, averagePercent: Math.round(avg), trend };
}

export function predictAllGrades(scores: RevisionScore[]) {
  const bySubject = new Map<string, RevisionScore[]>();
  for (const s of scores) {
    const key = `${s.subject}|${s.level}`;
    if (!bySubject.has(key)) bySubject.set(key, []);
    bySubject.get(key)!.push(s);
  }

  return Array.from(bySubject.values()).map(predictGrade).filter(Boolean);
}
