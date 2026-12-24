/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";
import PublicationScheduleForm from "@/components/PublicationScheduleForm";

async function createPublication(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const project_id = String(formData.get("project_id") || "");
  const channel = String(formData.get("channel") || "").trim();
  const deliverable_id = String(formData.get("deliverable_id") || "").trim();
  const scheduled_at = String(formData.get("scheduled_at") || "") || null;
  if (!project_id || !deliverable_id || !channel) throw new Error("Choose a project, an approved deliverable and a publication channel.");
  const { data: project, error: projectError } = await supabase.from("projects")
    .select("id,idea:ideas!projects_idea_id_fkey(status),deliverables(id,status)").eq("id", project_id).maybeSingle();
  if (projectError || !project) throw new Error("Project could not be loaded. Refresh and try again.");
  const linkedIdea = Array.isArray(project.idea) ? project.idea[0] : project.idea;
  const deliverables = project.deliverables || [];
  if (linkedIdea?.status !== "publication") throw new Error("The idea must reach Publication after Quality Review before scheduling.");
  if (!deliverables.length || deliverables.some((item: any) => item.status !== "approved")) throw new Error("Every production deliverable must pass Quality Review before publication.");
  if (!deliverables.some((item: any) => item.id === deliverable_id && item.status === "approved")) throw new Error("Choose an approved deliverable from this project.");
  const { error } = await supabase.from("publications").insert({
    project_id,
    deliverable_id,
    channel,
    scheduled_at,
    status: scheduled_at ? "scheduled" : "planned",
    publisher_id: user.id
  });
  if (error) throw new Error(error.message);
  revalidatePath("/publications");
  revalidatePath("/");
}

async function publishPublication(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const deliverableId = String(formData.get("deliverable_id") || "");
  const url = String(formData.get("url") || "").trim();
  if (!/^https?:\/\//.test(url)) throw new Error("Enter a valid publication URL.");
  if (!deliverableId) throw new Error("Choose the approved deliverable that was published.");
  const { data: publication, error: publicationError } = await supabase.from("publications")
    .select("id,project:projects!publications_project_id_fkey(idea:ideas!projects_idea_id_fkey(status),deliverables(id,status))")
    .eq("id", id).maybeSingle();
  if (publicationError || !publication) throw new Error("Publication schedule could not be loaded. Refresh and try again.");
  const project = Array.isArray(publication.project) ? publication.project[0] : publication.project;
  const linkedIdea = project && (Array.isArray(project.idea) ? project.idea[0] : project.idea);
  if (linkedIdea?.status !== "publication" || !project?.deliverables?.length || project.deliverables.some((item: any) => item.status !== "approved")) {
    throw new Error("Publication can proceed after the idea reaches Publication and all deliverables pass Quality Review.");
  }
  if (!project.deliverables.some((item: any) => item.id === deliverableId && item.status === "approved")) throw new Error("Choose an approved deliverable from this project.");
  const { error } = await supabase.from("publications").update({
    status: "published",
    published_at: new Date().toISOString(),
    publisher_id: user.id,
    publication_url: url,
    deliverable_id: deliverableId,
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/publications");
  revalidatePath("/");
  revalidatePath("/evaluations");
}

async function cancelPublication(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const { data, error } = await supabase.from("publications").update({ status: "cancelled" })
    .eq("id", id).in("status", ["planned", "scheduled"]).select("id").maybeSingle();
  if (error || !data) throw new Error(error?.message || "This publication is no longer awaiting publication.");
  revalidatePath("/publications");
  revalidatePath("/");
  revalidatePath("/evaluations");
}

export default async function Publications() {
  await requireWorkspaceSection("publications");
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [pubs, projects] = await Promise.all([
    supabase.from("publications").select("id,channel,status,scheduled_at,published_at,publication_url,deliverable_id,project:projects!publications_project_id_fkey(id,title)").order("created_at", { ascending: false }),
    supabase.from("projects").select("id,title,idea:ideas!projects_idea_id_fkey(status),deliverables(id,title,status)").order("created_at", { ascending: false })
  ]);
  const projectOptions = (projects.data || []).map((project: any) => {
    const idea = Array.isArray(project.idea) ? project.idea[0] : project.idea;
    const deliverables = project.deliverables || [];
    const ready = idea?.status === "publication" && deliverables.length > 0 && deliverables.every((item: any) => item.status === "approved");
    const reason = !deliverables.length
      ? "Add production deliverables before scheduling publication."
      : idea?.status === "selection"
        ? "Advance the idea to Production, then finish and approve its deliverables before publication."
        : deliverables.some((item: any) => item.status !== "approved") || idea?.status === "production" || idea?.status === "quality_review"
          ? "All production deliverables must pass Quality Review before publication."
          : idea?.status !== "publication"
            ? "The idea must reach Publication after Quality Review before scheduling."
            : "All production deliverables must pass Quality Review before publication.";
    return { id: project.id, title: project.title, eligible: ready, reason, deliverables: deliverables.filter((item: any) => item.status === "approved").map((item: any) => ({ id: item.id, title: item.title })) };
  });

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">{t("← Workspace")}</Link>
      <h1 className="text-2xl font-semibold mt-5">{t("Publications")}</h1>
      <p className="muted text-sm mt-2 mb-7">{t("Plan distribution after quality approval and moderator authorization.")}</p>

      <section className="panel p-5 mb-6">
        <h2 className="font-semibold mb-4">{t("Schedule a publication")}</h2>
        <PublicationScheduleForm projects={projectOptions} action={createPublication} />
      </section>

      {pubs.data?.length ? (
        <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
          {pubs.data.map((p: any) => (
            <div key={p.id} className="p-4 flex flex-wrap justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-sm">{p.project?.title || t("Project")} · {p.channel}</p>
                <p className="muted text-xs mt-1">{p.scheduled_at ? new Date(p.scheduled_at).toLocaleString() : t("Not scheduled")}</p>
                {p.publication_url && <a className="accent text-xs" href={p.publication_url} target="_blank" rel="noreferrer">{t("Open publication ↗")}</a>}
                {["planned", "scheduled"].includes(p.status) && (
                  <form action={publishPublication} className="mt-3 flex w-full flex-wrap gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <select name="deliverable_id" required defaultValue={p.deliverable_id || ""} disabled={!projectOptions.find((project) => project.id === p.project?.id)?.eligible} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs disabled:opacity-50" style={{ borderColor: "var(--border)" }}>
                      <option value="">{t("Select approved deliverable")}</option>
                      {projectOptions.find((project) => project.id === p.project?.id)?.deliverables.map((item: { id: string; title: string }) => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                    <input name="url" required type="url" placeholder={t("Published URL")} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} />
                    <button disabled={!projectOptions.find((project) => project.id === p.project?.id)?.eligible} className="border rounded-lg px-3 py-2 text-xs disabled:opacity-50" style={{ borderColor: "var(--border)" }}>{t("Mark published")}</button>
                    <button formAction={cancelPublication} className="border rounded-lg px-3 py-2 text-xs text-red-300" style={{ borderColor: "var(--border)" }}>{t("Cancel schedule")}</button>
                    {!projectOptions.find((project) => project.id === p.project?.id)?.eligible && <p className="w-full text-xs text-amber-200">{t(projectOptions.find((project) => project.id === p.project?.id)?.reason || "All production deliverables must pass Quality Review before publication.")}</p>}
                  </form>
                )}
              </div>
              <span className="muted text-xs">{t(p.status)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="panel p-8 text-center muted text-sm">{t("No publication records yet.")}</div>
      )}
    </main>
  );
}
