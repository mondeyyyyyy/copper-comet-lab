const store = new Map<string, { count: number; resetAt: number }>();

setInterval(() => {
  const now = Date.now();
  const keysToDelete: string[] = [];
  store.forEach((val, key) => {
    if (val.resetAt <= now) keysToDelete.push(key);
  });
  keysToDelete.forEach((k) => store.delete(k));
}, 60000);

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; remaining: number } {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }

  if (entry.count >= limit) {
    return { ok: false, remaining: 0 };
  }

  entry.count++;
  return { ok: true, remaining: limit - entry.count };
}

export function rateLimitByIp(ip: string, limit = 60, windowMs = 60000) {
  return rateLimit(`ip:${ip}`, limit, windowMs);
}

export function rateLimitByUser(userId: string, action: string, limit: number, windowMs = 60000) {
  return rateLimit(`user:${userId}:${action}`, limit, windowMs);
}
