export function isExamSeason(now = new Date()): boolean {
  const month = now.getMonth(); // 0-indexed: 3=April, 4=May, 5=June
  return month >= 3 && month <= 5;
}
