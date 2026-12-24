/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";

async function submitReview(formData: FormData) {
  "use server";
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const deliverableId = String(formData.get("deliverable_id") || ""); const decision = String(formData.get("decision") || ""); const comments = String(formData.get("comments") || "").trim();
  if (!["approved", "revision_requested", "rejected"].includes(decision)) throw new Error("Invalid review decision.");
  if (!comments && decision !== "approved") throw new Error("Explain why this item needs revision or was rejected.");
  const { data: d, error: e } = await supabase.from("deliverables").select("id,current_version,status").eq("id", deliverableId).single();
  if (e || !d) throw new Error(e?.message || "Deliverable not found.");
  if (!["submitted", "in_review"].includes(d.status)) throw new Error("Only a submitted deliverable can enter Quality Review.");
  const { data: v, error: ve } = await supabase.from("deliverable_versions").select("id").eq("deliverable_id", d.id).eq("version_number", d.current_version).single();
  if (ve || !v) throw new Error("Current submitted version was not found.");
  const { error } = await supabase.from("quality_reviews").insert({ deliverable_id: d.id, version_id: v.id, reviewer_id: user.id, decision, comments, checklist: [] });
  if (error) throw new Error(error.message);
  revalidatePath("/reviews");
  revalidatePath("/");
  revalidatePath("/projects");
  revalidatePath("/publications");
  revalidatePath("/evaluations");
}

export default async function Reviews() {
  await requireWorkspaceSection("reviews");
  const { t } = await getServerLanguage();
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const { data: items, error } = await supabase.from("deliverables").select("id,title,description,status,current_version,due_at,owner:profiles!deliverables_owner_id_fkey(display_name),department:departments!deliverables_department_id_fkey(name)").in("status", ["submitted", "in_review"]).order("due_at");
  const deliverableIds = items?.map((item: any) => item.id) || [];
  const { data: versions } = deliverableIds.length
    ? await supabase.from("deliverable_versions").select("deliverable_id,version_number,external_url").in("deliverable_id", deliverableIds).order("version_number", { ascending: false })
    : { data: [] };
  const currentVersionUrls = new Map((versions || []).map((version: any) => [`${version.deliverable_id}:${version.version_number}`, version.external_url]));
  return <main className="max-w-6xl mx-auto p-4 sm:p-6 md:p-10"><Link href="/" className="muted text-sm">{t("← Workspace")}</Link><h1 className="text-2xl font-semibold mt-5">{t("Quality review")}</h1><p className="muted text-sm mt-2 mb-7">{t("Review submitted work independently. Your own submitted versions cannot be approved.")}</p>{error ? <p className="text-red-400">{error.message}</p> : items?.length ? <div className="grid lg:grid-cols-2 gap-4">{items.map((d: any) => <section id={`deliverable-${d.id}`} key={d.id} className="panel min-w-0 scroll-mt-6 p-4 sm:p-5"><div className="flex flex-wrap justify-between gap-2"><h2 className="min-w-0 flex-1 font-semibold">{d.title}</h2><span className="muted text-xs">{t(d.status)}</span></div><p className="muted text-xs mt-1">{d.department?.name || t("No department")} · {d.owner?.display_name || t("Unassigned")} · {t("Version")} {d.current_version}</p><p className="text-sm mt-4">{d.description || t("No description provided.")}</p>{currentVersionUrls.get(`${d.id}:${d.current_version}`) && <a className="accent mt-3 inline-block text-sm underline" href={currentVersionUrls.get(`${d.id}:${d.current_version}`)} target="_blank" rel="noreferrer">{t("Open submitted work ↗")}</a>}<p className="muted text-xs mt-3">{t("Due")} {d.due_at ? new Date(d.due_at).toLocaleDateString() : t("not set")}</p><form action={submitReview} className="mt-5 space-y-3"><input type="hidden" name="deliverable_id" value={d.id} /><textarea name="comments" rows={2} placeholder={t("Review feedback…")} className="w-full bg-transparent border rounded-lg p-3 text-sm" style={{ borderColor: "var(--border)" }} /><div className="flex flex-wrap gap-2"><button name="decision" value="approved" className="rounded-lg px-3 py-2 text-xs font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Approve")}</button><button name="decision" value="revision_requested" className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>{t("Request revision")}</button><button name="decision" value="rejected" className="border rounded-lg px-3 py-2 text-xs text-red-400" style={{ borderColor: "var(--border)" }}>{t("Reject")}</button></div></form></section>)}</div> : <div className="panel p-8 text-center sm:p-12"><h2 className="font-semibold">{t("Review queue is clear")}</h2><p className="muted text-sm mt-2">{t("No deliverables are currently awaiting review.")}</p></div>}</main>;
}
