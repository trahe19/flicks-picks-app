"use client";

import { useEffect, useState, useTransition } from "react";
import { BellRing, Share, PlusSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pushPrefsAction, setPushPrefsAction, subscribePushAction, unsubscribePushAction } from "@/app/actions/push";
import { PUSH_CATEGORIES, type PushPrefs } from "@/utils/push";

/** VAPID public key (base64url) → bytes for pushManager.subscribe. */
function keyBytes(b64: string): Uint8Array {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type Support = "loading" | "ok" | "ios-install" | "unsupported" | "not-configured";

/**
 * Phone notifications: turn them on for this device (lock screen and Home Screen badge), and pick
 * which kinds you get. iPhones need FlicksPicks added to the Home Screen first, so they get the steps.
 */
export function PushSettings() {
  const [support, setSupport] = useState<Support>("loading");
  const [on, setOn] = useState(false);
  const [denied, setDenied] = useState(false);
  const [prefs, setPrefs] = useState<PushPrefs>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const has = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    /* eslint-disable react-hooks/set-state-in-effect -- reading what this device supports, once */
    if (!key) setSupport("not-configured");
    else if (ios && !standalone) setSupport("ios-install");
    else if (!has) setSupport("unsupported");
    else {
      setSupport("ok");
      setDenied(Notification.permission === "denied");
      navigator.serviceWorker.register("/sw.js").then(async (reg) => setOn(!!(await reg.pushManager.getSubscription())));
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    pushPrefsAction().then(setPrefs);
  }, []);

  const turnOn = () =>
    start(async () => {
      setMsg(null);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setDenied(perm === "denied");
          return setMsg(perm === "denied" ? "Notifications are blocked for FlicksPicks. Allow them in your phone or browser settings, then try again." : "No problem. Turn them on any time.");
        }
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) as BufferSource });
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        const r = await subscribePushAction({ endpoint: json.endpoint, keys: json.keys });
        if (r.error) {
          await sub.unsubscribe().catch(() => {});
          return setMsg(r.error);
        }
        setOn(true);
        setMsg("You're set. A test notification is on its way.");
      } catch {
        setMsg("This device couldn't turn on notifications.");
      }
    });

  const turnOff = () =>
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await unsubscribePushAction(sub.endpoint);
        await sub.unsubscribe().catch(() => {});
      }
      setOn(false);
      setMsg("Notifications are off on this device.");
    });

  const toggle = (k: keyof PushPrefs) =>
    start(async () => {
      const next = { ...prefs, [k]: prefs[k] === false };
      setPrefs(next);
      const r = await setPushPrefsAction(next);
      if (r.error) setMsg(r.error);
    });

  return (
    <div id="notifications" className="space-y-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium"><BellRing className="size-4 text-primary" /> Phone notifications</p>
          <p className="text-xs text-muted-foreground">Likes, comments, follows, live Arcade challenges and guild news on your lock screen, even when FlicksPicks is closed.</p>
        </div>
        {support === "ok" &&
          (on ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={turnOff}>Turn off</Button>
          ) : (
            <Button size="sm" disabled={pending || denied} onClick={turnOn}>Turn on</Button>
          ))}
      </div>

      {support === "ios-install" && (
        <ol className="space-y-1.5 rounded-lg bg-muted/30 p-3 text-xs">
          <li className="font-medium">On iPhone, add FlicksPicks to your Home Screen first:</li>
          <li className="flex items-center gap-1.5">1. Tap <Share className="inline size-3.5" /> Share at the bottom of Safari</li>
          <li className="flex items-center gap-1.5">2. Choose <PlusSquare className="inline size-3.5" /> Add to Home Screen, then Add</li>
          <li>3. Open FlicksPicks from your Home Screen, come back here, and tap Turn on</li>
        </ol>
      )}
      {support === "unsupported" && <p className="text-xs text-muted-foreground">This browser can&apos;t do notifications. Try Chrome, Edge or Safari (iPhone: from the Home Screen icon).</p>}
      {support === "not-configured" && <p className="text-xs text-muted-foreground">Phone notifications are almost ready.</p>}
      {denied && support === "ok" && !on && <p className="text-xs text-muted-foreground">Notifications are blocked for FlicksPicks on this device. Allow them in your settings, then come back.</p>}

      {on && (
        <div className="space-y-1.5 border-t pt-3">
          {PUSH_CATEGORIES.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center justify-between gap-3 text-sm">
              <span>
                <span className="block">{c.label}</span>
                <span className="block text-[11px] text-muted-foreground">{c.hint}</span>
              </span>
              <input type="checkbox" checked={prefs[c.key] !== false} onChange={() => toggle(c.key)} className="size-4 accent-[var(--primary)]" />
            </label>
          ))}
        </div>
      )}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
