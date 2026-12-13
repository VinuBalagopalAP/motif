"use client";

import { useEffect } from "react";

// Only active in development. Forwards tagged console logs (those starting with
// "[") to the Next.js dev server terminal so you can watch them alongside HTTP logs.
// Skips HMR/Fast Refresh (already in terminal) and Grammarly/telemetry noise.

const SKIP_PREFIXES = [
  "[HMR]",
  "[Fast Refresh]",
  "[Telemetry",
  "[DevLogForwarder]",
  // Add any other noisy tags here
];

export function DevLogForwarder() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const send = (level: string, args: any[]) => {
      const first = args[0];
      if (typeof first !== "string" || !first.startsWith("[")) return;

      // Skip noisy messages that are already visible or irrelevant
      if (SKIP_PREFIXES.some((p) => first.startsWith(p))) return;

      const tagMatch = first.match(/^\[([^\]]+)\]/);
      const tag = tagMatch ? tagMatch[1] : undefined;

      fetch("/api/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level,
          tag,
          args: args.map((a) =>
            typeof a === "object"
              ? (() => { try { return JSON.parse(JSON.stringify(a)); } catch { return String(a); } })()
              : a
          ),
        }),
        keepalive: true,
      }).catch(() => {});
    };

    const originalLog   = console.log.bind(console);
    const originalWarn  = console.warn.bind(console);
    const originalError = console.error.bind(console);

    console.log   = (...args) => { originalLog(...args);   send("log",   args); };
    console.warn  = (...args) => { originalWarn(...args);  send("warn",  args); };
    console.error = (...args) => { originalError(...args); send("error", args); };

    return () => {
      console.log   = originalLog;
      console.warn  = originalWarn;
      console.error = originalError;
    };
  }, []);

  return null;
}
