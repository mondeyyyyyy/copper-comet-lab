import { prisma } from "./db";

export async function searchByTopic(query: string, filters?: { level?: string; examBoard?: string; subject?: string }) {
  const where: Record<string, unknown> = {
    topicSlug: { contains: slugify(query), mode: "insensitive" },
  };

  if (filters?.level) where.paper = { ...((where.paper as Record<string, unknown>) ?? {}), level: filters.level };
  if (filters?.examBoard) where.paper = { ...((where.paper as Record<string, unknown>) ?? {}), examBoard: filters.examBoard };
  if (filters?.subject) where.paper = { ...((where.paper as Record<string, unknown>) ?? {}), subject: filters.subject };

  const questions = await prisma.pastPaperQuestion.findMany({
    where,
    include: { paper: true },
    orderBy: { paper: { year: "desc" } },
    take: 50,
  });

  return questions;
}

export async function getTopicFrequency(examBoard: string, subject: string, level: string) {
  const questions = await prisma.pastPaperQuestion.groupBy({
    by: ["topicSlug"],
    where: { paper: { examBoard, subject, level } },
    _count: { topicSlug: true },
    _max: { paperId: true },
    orderBy: { _count: { topicSlug: "desc" } },
  });

  return questions.map((q) => ({
    topic: q.topicSlug,
    count: q._count.topicSlug,
  }));
}

export async function getPredictions(examBoard: string, subject: string, level: string) {
  return prisma.topicPrediction.findMany({
    where: { examBoard, subject, level },
    orderBy: { likelihood: "desc" },
    take: 10,
  });
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
