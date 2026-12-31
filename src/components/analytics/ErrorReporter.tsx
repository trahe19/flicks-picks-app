"use client";

import { useEffect } from "react";
import { trackAction } from "@/app/actions/events";

/** "iOS 17.4", "iOS 15.2", or the browser family, for grouping errors by device. */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const ios = ua.match(/OS (\d+)_(\d+)/);
  if (/iPhone|iPad|iPod/.test(ua) && ios) return `iOS ${ios[1]}.${ios[2]}${/CriOS/.test(ua) ? " Chrome" : /FxiOS/.test(ua) ? " Firefox" : /Instagram|FBAN|FBAV/.test(ua) ? " in-app" : ""}`;
  if (/Android/.test(ua)) return "Android";
  if (/Edg\//.test(ua)) return "Edge";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "Other";
}

/**
 * Sends crashes from people's browsers to the events table ("client_error"), so a bug on someone's
 * phone shows up for us without them describing it. Message, file and line only (no page content),
 * at most five per visit.
 */
export function ErrorReporter() {
  useEffect(() => {
    let sent = 0;
    const seen = new Set<string>();
    const report = (message: string, where: string) => {
      const key = `${message}@${where}`;
      if (sent >= 5 || seen.has(key) || !message) return;
      // Noise from extensions and cancelled media loads, not our bugs.
      if (/ResizeObserver loop|extension:\/\/|AbortError|The play\(\) request was interrupted/i.test(message)) return;
      seen.add(key);
      sent++;
      const standalone = (navigator as unknown as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
      void trackAction("client_error", {
        path: location.pathname.replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "/:id"),
        props: { message: message.slice(0, 80), where: where.slice(-80), device: deviceLabel(), app: standalone },
      }).catch(() => {});
    };
    const onError = (e: ErrorEvent) => report(e.message || String(e.error), `${(e.filename || "").split("/").pop()}:${e.lineno}:${e.colno}`);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { message?: string; stack?: string } | string | undefined;
      const message = typeof r === "string" ? r : r?.message ?? "Unhandled rejection";
      const where = typeof r === "object" && r?.stack ? (r.stack.split("\n").find((l) => l.includes("/_next/")) ?? "").trim().split("/").pop() ?? "" : "";
      // A new version went live while this page was open, so its buttons point at server code
      // that's gone. Reload once (not in a loop) so the next tap works.
      if (/server action .* was not found on the server|failed to find server action/i.test(message)) {
        try {
          if (!sessionStorage.getItem("fp-reloaded-for-update")) {
            sessionStorage.setItem("fp-reloaded-for-update", "1");
            location.reload();
            return;
          }
        } catch {}
      }
      report(message, where);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
