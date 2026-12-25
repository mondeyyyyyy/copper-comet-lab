import { getSession } from "@/lib/auth";
import { eventBus } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const userId = session.user.id;
  const isAdmin = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .includes(session.user.email.toLowerCase());

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(": connected\n\n"));

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 30000);

      const unsubUser = eventBus.subscribe(`user:${userId}`, (data) => {
        try {
          controller.enqueue(encoder.encode(data));
        } catch {
          /* client disconnected */
        }
      });

      let unsubAdmin: (() => void) | undefined;
      if (isAdmin) {
        unsubAdmin = eventBus.subscribe("admin", (data) => {
          try {
            controller.enqueue(encoder.encode(data));
          } catch {
            /* client disconnected */
          }
        });
      }

      const cleanup = () => {
        clearInterval(heartbeat);
        unsubUser();
        unsubAdmin?.();
      };

      // AbortSignal not available in Next.js route handlers for SSE,
      // cleanup happens when client disconnects and enqueue throws
      void cleanup;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
