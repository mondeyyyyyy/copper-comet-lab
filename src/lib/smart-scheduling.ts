const OFF_PEAK_HOURS = [1, 2, 3, 4, 5, 6, 22, 23];
const PEAK_HOURS = [8, 9, 15, 16, 17];

export function getOptimalTimeSlot(preferredHour: number, existingJobs: number): string {
  if (existingJobs < 5) {
    return formatTime(preferredHour, randomMinute());
  }

  const shifted = OFF_PEAK_HOURS.reduce((best, h) => {
    const diff = Math.abs(h - preferredHour);
    const bestDiff = Math.abs(best - preferredHour);
    return diff < bestDiff ? h : best;
  }, OFF_PEAK_HOURS[0]);

  return formatTime(shifted, randomMinute());
}

export function spreadJobsAcrossDay(jobCount: number): string[] {
  const slots: string[] = [];
  const startHour = 6;
  const endHour = 22;
  const span = endHour - startHour;
  const gap = span / jobCount;

  for (let i = 0; i < jobCount; i++) {
    const hour = Math.floor(startHour + gap * i + Math.random() * (gap * 0.5));
    const clamped = Math.min(Math.max(hour, startHour), endHour - 1);
    slots.push(formatTime(clamped, randomMinute()));
  }

  return slots;
}

export function isPeakHour(hour: number): boolean {
  return PEAK_HOURS.includes(hour);
}

function randomMinute(): number {
  return Math.floor(Math.random() * 60);
}

function formatTime(hour: number, minute: number): string {
  return `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
}
