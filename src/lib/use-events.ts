"use client";

import { useEffect, useRef, useCallback } from "react";

type EventHandler = (data: unknown) => void;

export function useSSE(handlers: Record<string, EventHandler>) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const connect = useCallback(() => {
    const es = new EventSource("/api/events");

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        const handler = handlersRef.current[parsed.type];
        if (handler) handler(parsed.data);
      } catch {
        /* ignore malformed events */
      }
    };

    es.onerror = () => {
      es.close();
      setTimeout(connect, 3000);
    };

    return es;
  }, []);

  useEffect(() => {
    const es = connect();
    return () => es.close();
  }, [connect]);
}
