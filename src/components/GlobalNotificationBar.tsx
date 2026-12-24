"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, Check, ChevronUp, X } from "lucide-react";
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
  const [items, setItems] = useState(initialNotifications);
  const [unread, setUnread] = useState(initialUnreadCount);
  const [expanded, setExpanded] = useState(false);
  const [closed, setClosed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [browserEnabled, setBrowserEnabled] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);

  useEffect(() => {
    if (!("Notification" in window)) { setPermission("unsupported"); return clearTimer; }
    setPermission(window.Notification.permission);
    setBrowserEnabled(window.localStorage.getItem("ugte-browser-notifications-enabled") === "yes" && window.Notification.permission === "granted");
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return clearTimer;
  }, [clearTimer]);

  const showSystemAlert = useCallback(async (item: NotificationSummary) => {
    if (!browserEnabled || permission !== "granted") return;
    const url = hrefFor(item);
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.ready;
        if (registration.showNotification) {
          await registration.showNotification(item.title, { body: item.body || t("You have a new workspace update."), icon: "/logo.webp", badge: "/logo.webp", tag: `ugte-${item.id}`, data: { url } });
          return;
        }
      }
      const notice = new window.Notification(item.title, { body: item.body || t("You have a new workspace update."), icon: "/logo.webp", tag: `ugte-${item.id}` });
      notice.onclick = () => { window.focus(); router.push(url); notice.close(); };
    } catch { /* The persistent in-app feed is the fallback. */ }
  }, [browserEnabled, permission, router, t]);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const channel = supabase.channel(`user-notifications-${userId}`).on("postgres_changes", {
      event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}`,
    }, (payload) => {
      const item = payload.new as NotificationSummary;
      setItems((current) => [item, ...current.filter((n) => n.id !== item.id)].slice(0, 8));
      setUnread((count) => count + 1);
      setClosed(false);
      setExpanded(true);
      void showSystemAlert(item);
    }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [showSystemAlert, userId]);

  useEffect(() => {
    clearTimer();
    if (expanded && !hovered) timer.current = setTimeout(() => setExpanded(false), 5000);
    return clearTimer;
  }, [clearTimer, expanded, hovered]);

  const enableBrowserAlerts = async () => {
    if (!("Notification" in window)) { setPermission("unsupported"); return; }
    const result = window.Notification.permission === "granted" ? "granted" : await window.Notification.requestPermission();
    setPermission(result);
    const enabled = result === "granted";
    setBrowserEnabled(enabled);
    window.localStorage.setItem("ugte-browser-notifications-enabled", enabled ? "yes" : "no");
  };

  const openItem = (item: NotificationSummary) => {
    clearTimer();
    setItems((current) => current.filter((n) => n.id !== item.id));
    setUnread((count) => Math.max(0, count - 1));
    void markNotificationRead(item.id);
    router.push(hrefFor(item));
  };

  if (!userId) return null;
  return <section aria-label={t("Notifications")} className="fixed bottom-3 right-3 z-50 w-[min(300px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border shadow-2xl" style={{ borderColor: "var(--border)", background: "var(--surface,#141721)", boxShadow: "0 16px 50px rgba(0,0,0,.35)" }} onMouseEnter={() => { setHovered(true); clearTimer(); if (!closed) setExpanded(true); }} onMouseLeave={() => setHovered(false)} onFocusCapture={() => { setHovered(true); clearTimer(); if (!closed) setExpanded(true); }} onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovered(false); }}>
    <div aria-live="polite" aria-atomic="true" className="sr-only">{unread > 0 ? `${unread} ${t("unread notifications")}` : t("You're all caught up.")}</div>
    <div className="flex min-h-12 items-center gap-2 px-3">
      <button type="button" onClick={() => { setClosed(false); setExpanded((v) => !v); }} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm">
        {unread ? <BellRing size={17} className="shrink-0 text-amber-400" /> : <Bell size={17} className="shrink-0 muted" />}
        <span className="font-medium">{t("Notifications")}</span><span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${unread ? "bg-amber-400 text-black" : "muted bg-white/5"}`}>{unread}</span><ChevronUp size={16} className={`muted transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {expanded && <button type="button" aria-label={t("Close notifications")} title={t("Close")} onClick={() => { clearTimer(); setClosed(true); setExpanded(false); }} className="rounded-lg p-1.5 muted hover:bg-white/10"><X size={16}/></button>}
    </div>
    {expanded && !closed && <div className="border-t px-3 pb-3 pt-2" style={{ borderColor: "var(--border)" }}>
      <div className="mb-2 flex items-center justify-between gap-2"><p className="muted text-[11px]">{t("Recent notifications")}</p>
        {permission === "granted" && browserEnabled ? <span className="flex items-center gap-1 text-[10px] text-emerald-400"><Check size={12}/>{t("Browser alerts on")}</span> : permission === "denied" ? <span className="muted text-[10px]">{t("Browser alerts blocked in settings")}</span> : permission === "unsupported" ? <span className="muted text-[10px]">{t("In-app alerts active")}</span> : <button type="button" onClick={enableBrowserAlerts} className="text-[10px] text-amber-400 underline underline-offset-2">{t("Enable browser alerts")}</button>}
      </div>
      {items.length ? <div className="max-h-64 space-y-1 overflow-y-auto">{items.slice(0, 5).map((n) => <button key={n.id} type="button" onClick={() => openItem(n)} className="block w-full rounded-xl p-2 text-left hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"><span className="block truncate text-xs font-semibold">{n.title}</span>{n.body && <span className="mt-1 line-clamp-2 block text-[11px] leading-4 muted">{n.body}</span>}</button>)}</div> : <p className="py-3 text-center text-xs muted">{t("You're all caught up.")}</p>}
      <button type="button" onClick={() => { setExpanded(false); router.push("/notifications"); }} className="mt-2 w-full rounded-lg border px-2 py-2 text-xs accent hover:bg-white/5" style={{ borderColor: "var(--border)" }}>{t("View all notifications")}</button>
    </div>}
  </section>;
}
