"use client";

import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/lib/LanguageContext";

function decodeBase64Url(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(base64), (char) => char.charCodeAt(0));
}

export default function BrowserPushSettings({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const publicKey = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY;

  const enablePush = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setMessage(t("This browser does not support web push."));
        return;
      }
      if (!publicKey) {
        setMessage(t("Browser push needs server setup before it can be enabled."));
        return;
      }
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS && !isStandalone) {
        setMessage(t("On iPhone or iPad, add this website to your Home Screen and open it there to enable push notifications."));
        return;
      }
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage(t("Browser notification permission was not granted."));
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const ready = await navigator.serviceWorker.ready;
      const subscription = await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeBase64Url(publicKey) });
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error("Incomplete push subscription.");
      const supabase = createClient();
      const { error } = await supabase.from("push_subscriptions").upsert({
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        user_agent: navigator.userAgent,
        updated_at: new Date().toISOString(),
      }, { onConflict: "endpoint" });
      if (error) throw error;
      window.localStorage.setItem("ugte-browser-notifications-enabled", "yes");
      setMessage(t("Browser push notifications are enabled on this device."));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("Could not enable browser push notifications."));
    } finally {
      setBusy(false);
    }
  };

  return <section className="panel mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
    <div className="flex items-start gap-3">
      <BellRing size={18} className="mt-0.5 shrink-0 text-amber-400" />
      <div><h2 className="text-sm font-semibold">{t("Browser push notifications")}</h2><p className="muted mt-1 text-xs">{t("Receive workspace alerts from this browser, including when the site is in the background.")}</p>{message && <p role="status" className="mt-2 text-xs accent">{message}</p>}</div>
    </div>
    <button type="button" disabled={busy} onClick={enablePush} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs disabled:opacity-50" style={{ borderColor: "var(--border)" }}><Bell size={14}/>{busy ? t("Enabling…") : t("Enable browser alerts")}</button>
  </section>;
}
