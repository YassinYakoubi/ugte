"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markNotificationRead } from "@/app/notifications/actions";
import { useTranslation } from "@/lib/LanguageContext";
import type { NotificationSummary } from "@/lib/workspaceAccess";

function hrefFor(n: NotificationSummary) {
  if (n.resource_type === "idea" && n.resource_id) return `/ideas/${n.resource_id}`;
  if (n.resource_type === "deliverable" && n.resource_id) {
    return n.event_type === "deliverable_submitted"
      ? `/reviews#deliverable-${n.resource_id}` : `/projects#deliverable-${n.resource_id}`;
  }
  return `/notifications#notification-${n.id}`;
}

export default function GlobalNotificationBar({ userId, initialNotifications, initialUnreadCount }: {
  userId: string | null; initialNotifications: NotificationSummary[]; initialUnreadCount: number;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [toast, setToast] = useState<NotificationSummary | null>(null);
  const [unread, setUnread] = useState(initialUnreadCount);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [browserEnabled, setBrowserEnabled] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenIds = useRef(new Set(initialNotifications.map((item) => item.id)));

  useEffect(() => {
    setUnread(initialUnreadCount);
    for (const item of initialNotifications) seenIds.current.add(item.id);
  }, [initialNotifications, initialUnreadCount]);

  useEffect(() => {
    if (!("Notification" in window)) { setPermission("unsupported"); return; }
    setPermission(window.Notification.permission);
    setBrowserEnabled(window.localStorage.getItem("ugte-browser-notifications-enabled") === "yes" && window.Notification.permission === "granted");
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  const showSystemAlert = useCallback(async (item: NotificationSummary) => {
    if (!browserEnabled || permission !== "granted") return;
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(item.title, {
        body: item.body || t("You have a new workspace update."), icon: "/logo.webp", badge: "/logo.webp",
        tag: `ugte-${item.id}`, data: { url: hrefFor(item) },
      });
    } catch { /* Browser notifications remain an optional enhancement to the in-app feed. */ }
  }, [browserEnabled, permission, t]);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const channel = supabase.channel(`user-notifications-${userId}`).on("postgres_changes", {
      event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}`,
    }, (payload) => {
      const item = payload.new as NotificationSummary;
      if (seenIds.current.has(item.id)) return;
      seenIds.current.add(item.id);
      setUnread((count) => count + (item.read_at ? 0 : 1));
      setToast(item);
      void showSystemAlert(item);
    }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [showSystemAlert, userId]);

  useEffect(() => {
    if (!toast) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 5000);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [toast]);

  const enableBrowserAlerts = async () => {
    if (!("Notification" in window)) { setPermission("unsupported"); return; }
    const result = window.Notification.permission === "granted" ? "granted" : await window.Notification.requestPermission();
    setPermission(result);
    const enabled = result === "granted";
    setBrowserEnabled(enabled);
    window.localStorage.setItem("ugte-browser-notifications-enabled", enabled ? "yes" : "no");
  };

  const openToast = () => {
    if (!toast) return;
    if (!toast.read_at) setUnread((count) => Math.max(0, count - 1));
    void markNotificationRead(toast.id);
    router.push(hrefFor(toast));
    setToast(null);
  };

  if (!userId) return null;
  return <>
    {toast && <section aria-label={t("New notification")} className="fixed left-1/2 top-3 z-[100] w-[min(420px,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-2xl border shadow-2xl" style={{ borderColor: "var(--border)", background: "var(--surface,#141721)", boxShadow: "0 16px 50px rgba(0,0,0,.35)" }}>
      <div aria-live="polite" aria-atomic="true" className="flex items-start gap-3 p-3">
        <BellRing size={18} className="mt-0.5 shrink-0 text-amber-400" />
        <button type="button" onClick={openToast} className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-2 text-xs font-semibold"><span className="truncate">{toast.title}</span>{unread > 0 && <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-black">{unread}</span>}</span>
          {toast.body && <span className="mt-1 line-clamp-2 block text-[11px] leading-4 muted">{toast.body}</span>}
        </button>
        <button type="button" aria-label={t("Close notification")} onClick={() => setToast(null)} className="rounded-lg p-1 muted hover:bg-white/10"><X size={15}/></button>
      </div>
    </section>}
    {permission === "default" && <button type="button" onClick={enableBrowserAlerts} aria-label={t("Enable browser alerts")} title={t("Enable browser alerts")} className="sr-only">{t("Enable browser alerts")}</button>}
  </>;
}
