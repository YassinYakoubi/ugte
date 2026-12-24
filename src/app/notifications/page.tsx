/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getServerLanguage } from "@/lib/serverLanguage";
import { markAllNotificationsRead } from "@/app/notifications/actions";
export default async function Notifications() {
  const { t } = await getServerLanguage();
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const { data, error } = await supabase.from("notifications").select("id,title,body,event_type,resource_type,resource_id,created_at,read_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  const unreadCount = data?.filter((n: any) => !n.read_at).length || 0;
  return <main className="max-w-4xl mx-auto p-6 md:p-10"><Link href="/" className="muted text-sm">{t("← Workspace")}</Link><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold">{t("Notifications")}</h1>{unreadCount > 0 && <form action={markAllNotificationsRead}><button className="rounded-lg border px-3 py-2 text-xs" style={{borderColor:"var(--border)"}}>{t("Mark all as read")}</button></form>}</div><p className="muted text-sm mt-2 mb-7">{t("Updates relevant to your work.")}</p>{error ? <p className="text-red-400">{error.message}</p> : data?.length ? <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>{data.map((n: any) => { const href = n.resource_type === "idea" && n.resource_id ? "/ideas/" + n.resource_id : n.resource_type === "deliverable" && n.resource_id ? (n.event_type === "deliverable_submitted" ? `/reviews#deliverable-${n.resource_id}` : `/projects#deliverable-${n.resource_id}`) : "#"; return <article id={`notification-${n.id}`} key={n.id} className={`scroll-mt-6 p-4 ${n.read_at ? "" : "bg-amber-400/[.04]"}`}><div className="flex justify-between gap-3"><p className="font-medium text-sm">{t(n.title)}</p><span className="muted shrink-0 text-xs">{new Date(n.created_at).toLocaleString()}</span></div>{n.body && <p className="muted text-sm mt-2">{t(n.body)}</p>}{n.resource_type && n.resource_id && <Link className="accent text-xs inline-block mt-2" href={href}>{t("Open related work →")}</Link>}</article>; })}</div> : <div className="panel p-10 text-center muted text-sm">{t("You're all caught up.")}</div>}</main>;
}
