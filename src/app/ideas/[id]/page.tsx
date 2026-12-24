/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";
const stages = ["submitted", "research_and_evaluation", "selection", "production", "quality_review", "publication", "evaluation", "completed"];
const nextStatuses: Record<string, string[]> = {
  submitted: ["research_and_evaluation", "on_hold", "rejected", "cancelled"],
  research_and_evaluation: ["on_hold", "cancelled"],
  selection: ["production", "on_hold", "rejected", "cancelled"],
  production: ["on_hold", "cancelled"],
  quality_review: ["on_hold", "cancelled"],
  publication: ["on_hold", "cancelled"],
  evaluation: ["on_hold", "cancelled"],
  on_hold: ["submitted", "research_and_evaluation", "production", "cancelled"],
};
const statusLabels: Record<string, string> = {
  research_and_evaluation: "Research and evaluation", selection: "Selection", production: "Production",
  quality_review: "Quality review", publication: "Publication", evaluation: "Evaluation", completed: "Completed",
  on_hold: "On hold", rejected: "Rejected", cancelled: "Canceled",
};
export default async function IdeaDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireWorkspaceSection("ideas");
  const { t } = await getServerLanguage();
  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const actionError = resolvedSearchParams.error;

  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const { data: idea, error } = await supabase.from("ideas").select("*,author:profiles!ideas_created_by_fkey(display_name),department:departments!ideas_assigned_department_id_fkey(name)").eq("id", id).maybeSingle(); if (error || !idea) notFound();
  const allowedNextStatuses = nextStatuses[idea.status] || [];
  const [{ data: resources }, { data: comments }, { data: history }, { data: tasks }] = await Promise.all([
    supabase.from("idea_resources").select("*").eq("idea_id", id).order("created_at", { ascending: false }),
    supabase.from("idea_comments").select("*,author:profiles!idea_comments_author_id_fkey(display_name)").eq("idea_id", id).order("created_at"),
    supabase.from("workflow_transitions").select("*,actor:profiles!workflow_transitions_changed_by_fkey(display_name)").eq("idea_id", id).order("created_at", { ascending: false }),
    supabase.from("tasks").select("id,title,status,due_at").eq("idea_id", id).order("due_at")
  ]);
  async function changeStatus(formData: FormData) {
    "use server";
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) redirect("/login");
    const status = String(formData.get("status") || "");
    const reason = String(formData.get("reason") || "").trim();
    const { data: current } = await client.from("ideas").select("status").eq("id", id).maybeSingle();
    if (!current || !nextStatuses[current.status]?.includes(status)) {
      redirect(`/ideas/${id}?error=${encodeURIComponent("This step is automatic or is not available from the current stage.")}`);
    }
    if (["rejected", "on_hold", "cancelled"].includes(status) && !reason) {
      redirect(`/ideas/${id}?error=${encodeURIComponent("A reason is required for rejection, hold, or cancellation.")}`);
    }

    const { error: updateError } = await client.from("ideas").update({ status, workflow_reason: reason || null }).eq("id", id);
    if (updateError) {
      redirect(`/ideas/${id}?error=${encodeURIComponent(updateError.message)}`);
    }
    revalidatePath("/");
    revalidatePath("/ideas");
    revalidatePath("/projects");
    revalidatePath("/reviews");
    revalidatePath("/publications");
    revalidatePath("/evaluations");
    redirect("/ideas/" + id);
  }
  async function saveDrive(formData: FormData) {
    "use server";
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) redirect("/login");
    const url = String(formData.get("drive") || "").trim();
    if (url && !/^https:\/\/drive\.google\.com\//i.test(url)) {
      redirect(`/ideas/${id}?error=${encodeURIComponent("Use a Google Drive URL.")}`);
    }
    const { error: updateError } = await client.from("ideas").update({ drive_folder_url: url || null }).eq("id", id);
    if (updateError) {
      redirect(`/ideas/${id}?error=${encodeURIComponent(updateError.message)}`);
    }
    redirect("/ideas/" + id);
  }
  async function addComment(formData: FormData) { "use server"; const client = await createClient(); const { data: { user } } = await client.auth.getUser(); if (!user) redirect("/login"); const body = String(formData.get("body") || "").trim(); if (!body || body.length > 10000) throw new Error("Comment must contain 1–10,000 characters."); const { error } = await client.from("idea_comments").insert({ idea_id: id, author_id: user.id, body }); if (error) throw new Error(error.message); redirect("/ideas/" + id); }
  return <main className="max-w-6xl mx-auto p-6 md:p-10"><Link href="/ideas" className="muted text-sm">{t("← Ideas board")}</Link>
    {actionError && <div className="mt-4 p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm"><strong>{t("Workflow Error:")}</strong> {actionError}</div>}
    <div className="flex flex-wrap justify-between gap-4 mt-5"><div><p className="muted text-xs uppercase tracking-wider">{t(idea.scope.replaceAll("_", " "))} · {t(idea.priority)} {t("priority")}</p><h1 className="text-2xl font-semibold mt-2">{idea.title}</h1><p className="muted text-sm mt-2">{t("Submitted by")} {idea.author?.display_name || t("Member")} · {new Date(idea.created_at).toLocaleString()}</p></div><span className="h-fit text-xs rounded-full px-3 py-2 border" style={{ borderColor: "var(--border)" }}>{t(idea.status.replaceAll("_", " "))}</span></div>
    <div className="grid lg:grid-cols-[1fr_320px] gap-5 mt-8"><div className="space-y-5"><section className="panel p-5"><h2 className="font-semibold mb-3">{t("Overview")}</h2><p className="text-sm whitespace-pre-wrap">{idea.description}</p>{idea.why_it_matters && <><h3 className="font-medium mt-5 text-sm">{t("Why it matters")}</h3><p className="muted text-sm mt-1">{idea.why_it_matters}</p></>}{idea.target_audience && <p className="muted text-sm mt-3">{t("Audience:")} {idea.target_audience}</p>}{idea.suggested_format && <p className="muted text-sm mt-1">{t("Format:")} {idea.suggested_format}</p>}</section>
      <section className="panel p-5"><h2 className="font-semibold mb-4">{t("Workflow history")}</h2><div className="space-y-3">{history?.length ? history.map((h: any) => <div key={h.id} className="flex gap-3 text-sm"><span className="accent">●</span><div><p>{t(h.from_status || "Created")} → <b>{t(h.to_status)}</b></p><p className="muted text-xs mt-1">{h.actor?.display_name || t("Member")} · {new Date(h.created_at).toLocaleString()} {h.reason}</p></div></div>) : <p className="muted text-sm">{t("No status transitions recorded yet.")}</p>}</div></section>
      <section className="panel p-5"><h2 className="font-semibold mb-4">{t("Research and resources")}</h2>{resources?.length ? resources.map((r: any) => <div key={r.id} className="py-3 border-t" style={{ borderColor: "var(--border)" }}><p className="text-sm font-medium">{r.title}</p><p className="muted text-xs mt-1">{t(r.kind)} · {new Date(r.created_at).toLocaleDateString()}</p>{r.description && <p className="text-sm mt-2">{r.description}</p>}{r.url && <a className="accent text-sm" href={r.url} target="_blank" rel="noreferrer">{t("Open resource ↗")}</a>}</div>) : <p className="muted text-sm">{t("No research resources added yet.")}</p>}</section>
      <section className="panel p-5"><h2 className="font-semibold mb-4">{t("Discussion")}</h2>{comments?.map((c: any) => <div key={c.id} className="border-t py-3" style={{ borderColor: "var(--border)" }}><p className="text-sm">{c.body}</p><p className="muted text-xs mt-1">{c.author?.display_name || t("Member")} · {new Date(c.created_at).toLocaleString()}</p></div>)}<form action={addComment} className="mt-4 space-y-3"><textarea required name="body" rows={3} placeholder={t("Add a comment…")} className="w-full p-3 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} /><button className="border rounded-lg px-4 py-2 text-sm" style={{ borderColor: "var(--border)" }}>{t("Post comment")}</button></form></section>
      </div><aside className="space-y-5"><section className="panel p-5"><h2 className="font-semibold mb-3">{t("Google Drive folder")}</h2>{idea.drive_folder_url ? <a href={idea.drive_folder_url} target="_blank" rel="noopener noreferrer" className="accent text-sm break-all">{t("Open Google Drive folder ↗")}</a> : <p className="muted text-sm">{t("No folder link has been added.")}</p>}<form action={saveDrive} className="mt-4 space-y-2"><input name="drive" type="url" defaultValue={idea.drive_folder_url || ""} placeholder="https://drive.google.com/…" className="w-full bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} /><button className="text-xs border rounded-lg px-3 py-2" style={{ borderColor: "var(--border)" }}>{t("Save folder link")}</button></form></section><section className="panel p-5"><h2 className="font-semibold mb-3">{t("Moderator workflow")}</h2><p className="muted text-xs mb-3">{t("Research and Evaluation is started manually. Approval of its Research & Editorial deliverables advances the idea to Selection. Production is a manual decision; review, publication, evaluation, and completion follow the work automatically.")}</p>{idea.status === "research_and_evaluation" && <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200">{t("Add and approve Research & Editorial deliverables to move this idea to Selection automatically.")}</p>}<form action={changeStatus} className="space-y-2"><select name="status" required className="w-full bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">{t("Move to…")}</option>{allowedNextStatuses.map(status => <option key={status} value={status}>{t(statusLabels[status] || status)}</option>)}</select><textarea name="reason" rows={2} placeholder={t("Decision reason (required for reject / hold / cancel)")} className="w-full bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}/><button disabled={!allowedNextStatuses.length} className="border rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-50" style={{ borderColor: "var(--border)" }}>{t("Update workflow")}</button></form></section><section className="panel p-5"><h2 className="font-semibold mb-3">{t("Pipeline")}</h2><ol className="space-y-2">{stages.map((s, i) => <li key={s} className={"text-xs flex gap-2 " + (s === idea.status ? "accent font-semibold" : "muted")}><span>{i + 1}.</span>{t(statusLabels[s] || s.replaceAll("_", " "))}</li>)}</ol></section><section className="panel p-5"><h2 className="font-semibold mb-3">{t("Related tasks")}</h2>{tasks?.length ? tasks.map((task: any) => <p key={task.id} className="text-sm py-2 border-t" style={{ borderColor: "var(--border)" }}>{task.title}<span className="muted block text-xs">{t(task.status)}</span></p>) : <p className="muted text-sm">{t("No tasks linked.")}</p>}</section></aside></div></main>;
}
