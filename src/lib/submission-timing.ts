export function getRealisticSubmitTime(dueDate: Date): Date {
  const now = new Date();
  const due = new Date(dueDate);

  // submit 1-3 hours before deadline, during evening hours (16:00-21:00)
  const hoursBeforeDue = 1 + Math.random() * 2;
  const idealTime = new Date(due.getTime() - hoursBeforeDue * 60 * 60 * 1000);

  const hour = idealTime.getHours();

  // if that lands outside 16:00-21:00, push it to previous evening
  if (hour < 16 || hour > 21) {
    idealTime.setHours(16 + Math.floor(Math.random() * 5));
    idealTime.setMinutes(Math.floor(Math.random() * 60));
    if (idealTime < now) {
      idealTime.setDate(idealTime.getDate() + 1);
    }
  }

  // never submit in the past
  if (idealTime < now) {
    const minDelay = 10 * 60 * 1000; // 10 minutes minimum
    return new Date(now.getTime() + minDelay + Math.random() * 20 * 60 * 1000);
  }

  // add jitter: +/- 15 minutes
  idealTime.setMinutes(idealTime.getMinutes() + Math.floor(Math.random() * 30) - 15);

  return idealTime;
}

export function isRealisticHour(date: Date = new Date()): boolean {
  const h = date.getHours();
  return h >= 7 && h <= 22;
}
