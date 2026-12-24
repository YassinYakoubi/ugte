/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";
import EvaluationForm from "@/components/EvaluationForm";

async function recordEvaluation(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const project_id = String(formData.get("project_id") || "");
  const reach = Number(formData.get("reach") || 0);
  const engagement = Number(formData.get("engagement") || 0);
  const feedback = String(formData.get("feedback") || "");
  const observations = String(formData.get("observations") || "");
  const lessons_learned = String(formData.get("lessons_learned") || "");
  const recommendations = String(formData.get("recommendations") || "");
  if (!project_id || reach < 0 || engagement < 0) throw new Error("Provide a project and non-negative metrics.");
  const { data: projectPublications, error: publicationError } = await supabase.from("publications")
    .select("id,status").eq("project_id", project_id);
  if (publicationError || !projectPublications?.some((publication) => publication.status === "published")) throw new Error("Publish an approved deliverable before recording its evaluation.");
  if (projectPublications.some((publication) => publication.status === "planned" || publication.status === "scheduled")) throw new Error("Mark every scheduled publication as published before recording an evaluation.");
  const { data: project } = await supabase.from("projects").select("status,idea:ideas!projects_idea_id_fkey(status)").eq("id", project_id).maybeSingle();
  if (!project) throw new Error("Project could not be loaded. Refresh and try again.");
  const linkedIdea = Array.isArray(project.idea) ? project.idea[0] : project.idea;
  if (linkedIdea && linkedIdea.status !== "evaluation") throw new Error("This idea has not reached the Evaluation stage yet.");
  if (project.status === "completed") throw new Error("This project already has its completion evaluation.");
  const { error } = await supabase.from("performance_evaluations").insert({ project_id, recorded_by: user.id, reach, engagement, feedback, observations, lessons_learned, recommendations });
  if (error) throw new Error(error.message);
  revalidatePath("/evaluations");
  revalidatePath("/");
  revalidatePath("/projects");
}

export default async function Evaluations() {
  await requireWorkspaceSection("evaluations");
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [projects, records] = await Promise.all([
    supabase.from("projects").select("id,title,status,idea:ideas!projects_idea_id_fkey(status),publications(status)").order("created_at", { ascending: false }),
    supabase.from("performance_evaluations").select("id,reach,engagement,feedback,observations,lessons_learned,recommendations,created_at,project:projects!performance_evaluations_project_id_fkey(id,title),author:profiles!performance_evaluations_recorded_by_fkey(display_name)").order("created_at", { ascending: false })
  ]);
  const evaluatedProjectIds = new Set((records.data || []).map((record: any) => Array.isArray(record.project) ? record.project[0]?.id : record.project?.id).filter(Boolean));
  const projectOptions = (projects.data || []).map((project: any) => {
    const publicationsForProject = project.publications || [];
    const published = publicationsForProject.some((publication: any) => publication.status === "published");
    const pendingPublication = publicationsForProject.some((publication: any) => publication.status === "planned" || publication.status === "scheduled");
    const idea = Array.isArray(project.idea) ? project.idea[0] : project.idea;
    const alreadyEvaluated = evaluatedProjectIds.has(project.id) || project.status === "completed";
    const eligible = published && !pendingPublication && idea?.status === "evaluation" && !alreadyEvaluated;
    return {
      id: project.id,
      title: project.title,
      eligible,
      reason: !published
        ? "Publish an approved deliverable before recording an evaluation."
        : pendingPublication
          ? "Mark every scheduled publication as published before recording an evaluation."
          : idea?.status !== "evaluation"
            ? "The idea has not reached Evaluation yet."
          : alreadyEvaluated
            ? "This project already has its completion evaluation."
            : "Publish an approved deliverable before recording an evaluation.",
    };
  });
  return (
    <main className="max-w-5xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">{t("← Workspace")}</Link>
      <h1 className="text-2xl font-semibold mt-5">{t("Performance evaluations")}</h1>
      <p className="muted text-sm mt-2 mb-7">{t("Capture reach, engagement, outcomes and lessons learned after publication.")}</p>
      <section className="panel p-5 mb-6">
        <h2 className="font-semibold mb-4">{t("Record an evaluation")}</h2>
        <EvaluationForm projects={projectOptions} action={recordEvaluation} />
        {projects.error ? <p className="mt-3 text-xs text-red-400">{t("Projects could not be loaded:")} {projects.error.message}</p> : !projects.data?.length ? <p className="muted mt-3 text-xs">{t("No content projects are available yet. An idea creates its project when it enters Research and Evaluation.")}</p> : null}
      </section>
      {records.data?.length ? (
        <div className="space-y-3">
          {records.data.map((r: any) => (
            <section className="panel p-5" key={r.id}>
              <div className="flex justify-between gap-3">
                <h2 className="font-semibold text-sm">{r.project?.title || t("Project")}</h2>
                <span className="muted text-xs">{new Date(r.created_at).toLocaleDateString()}</span>
              </div>
              <p className="muted text-xs mt-2">Reach: {r.reach ?? "—"} · Engagement: {r.engagement ?? "—"} · {r.author?.display_name || "Member"}</p>
              {r.feedback && <p className="text-sm mt-3">{r.feedback}</p>}
              {r.observations && <p className="muted text-sm mt-2">{r.observations}</p>}
              {r.lessons_learned && <p className="muted text-sm mt-2">{t("Lessons:")} {r.lessons_learned}</p>}
              {r.recommendations && <p className="muted text-sm mt-2">{t("Next:")} {r.recommendations}</p>}
            </section>
          ))}
        </div>
      ) : (
        <div className="panel p-8 text-center muted text-sm">{t("No evaluations recorded yet.")}</div>
      )}
    </main>
  );
}
