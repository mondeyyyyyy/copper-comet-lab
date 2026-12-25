type Listener = (data: string) => void;

class EventBus {
  private listeners = new Map<string, Set<Listener>>();

  subscribe(channel: string, listener: Listener): () => void {
    if (!this.listeners.has(channel)) {
      this.listeners.set(channel, new Set());
    }
    this.listeners.get(channel)!.add(listener);
    return () => {
      this.listeners.get(channel)?.delete(listener);
      if (this.listeners.get(channel)?.size === 0) {
        this.listeners.delete(channel);
      }
    };
  }

  publish(channel: string, event: { type: string; data: unknown }) {
    const encoded = `data: ${JSON.stringify(event)}\n\n`;
    this.listeners.get(channel)?.forEach((listener) => listener(encoded));
  }
}

const globalForEvents = globalThis as unknown as { eventBus?: EventBus };
export const eventBus = globalForEvents.eventBus ?? (globalForEvents.eventBus = new EventBus());

export function publishJobUpdate(userId: string, jobId: string, update: Record<string, unknown>) {
  eventBus.publish(`user:${userId}`, {
    type: "job:update",
    data: { jobId, ...update },
  });
}

export function publishAdminAlert(alert: { type: string; message: string; severity: "warn" | "critical"; data?: unknown }) {
  eventBus.publish("admin", {
    type: "admin:alert",
    data: alert,
  });
}
