/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
export default async function Notifications() {
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const { data, error } = await supabase.from("notifications").select("id,title,body,event_type,resource_type,resource_id,created_at,read_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  return <main className="max-w-4xl mx-auto p-6 md:p-10"><Link href="/" className="muted text-sm">← Workspace</Link><h1 className="text-2xl font-semibold mt-5">Notifications</h1><p className="muted text-sm mt-2 mb-7">Updates relevant to your work.</p>{error ? <p className="text-red-400">{error.message}</p> : data?.length ? <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>{data.map((n: any) => <div key={n.id} className="p-4"><div className="flex justify-between gap-3"><p className="font-medium text-sm">{n.title}</p><span className="muted text-xs">{new Date(n.created_at).toLocaleString()}</span></div>{n.body && <p className="muted text-sm mt-2">{n.body}</p>}{n.resource_type === "idea" && n.resource_id && <Link className="accent text-xs inline-block mt-2" href={"/ideas/" + n.resource_id}>Open idea →</Link>}</div>)}</div> : <div className="panel p-10 text-center muted text-sm">You&apos;re all caught up.</div>}</main>;
}
