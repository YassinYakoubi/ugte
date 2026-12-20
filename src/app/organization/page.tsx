/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
export default async function Organization() {
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const [deps, campuses, members] = await Promise.all([
    supabase.from("departments").select("id,name,description,is_active").order("name"),
    supabase.from("campuses").select("id,name,city,is_active,coordinator:profiles!campuses_coordinator_id_fkey(display_name)").order("name"),
    supabase.from("profiles").select("id,display_name,account_status,created_at").order("created_at", { ascending: false }).limit(100)
  ]);
  return <main className="max-w-6xl mx-auto p-6 md:p-10"><Link href="/" className="muted text-sm">← Workspace</Link><h1 className="text-2xl font-semibold mt-5">Organization</h1><p className="muted text-sm mt-2 mb-7">One central organization across departments and campuses.</p><section className="mb-8"><h2 className="font-semibold mb-3">Departments</h2><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{deps.data?.map((d: any) => <div className="panel p-4" key={d.id}><p className="font-medium text-sm">{d.name}</p><p className="muted text-xs mt-2">{d.description}</p></div>)}</div></section><section className="mb-8"><h2 className="font-semibold mb-3">Campuses</h2>{campuses.data?.length ? <div className="grid md:grid-cols-2 gap-3">{campuses.data.map((c: any) => <div className="panel p-4" key={c.id}><p className="font-medium text-sm">{c.name}</p><p className="muted text-xs mt-1">{c.city || "City not set"} · Coordinator: {c.coordinator?.display_name || "Not assigned"}</p></div>)}</div> : <div className="panel p-5 muted text-sm">No campuses configured yet. A Super Admin can add the participating campuses.</div>}</section><section><h2 className="font-semibold mb-3">Members</h2><div className="panel divide-y" style={{ borderColor: "var(--border)" }}>{members.data?.map((m: any) => <div key={m.id} className="p-4 flex justify-between gap-3"><div><p className="text-sm font-medium">{m.display_name || "Member"}</p><p className="muted text-xs mt-1">Joined {new Date(m.created_at).toLocaleDateString()}</p></div><span className="muted text-xs">{m.account_status}</span></div>)}</div></section></main>;
}
