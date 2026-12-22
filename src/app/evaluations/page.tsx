/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";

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
  const { error } = await supabase.from("performance_evaluations").insert({ project_id, recorded_by: user.id, reach, engagement, feedback, observations, lessons_learned, recommendations });
  if (error) throw new Error(error.message);
  revalidatePath("/evaluations");
  revalidatePath("/");
}

export default async function Evaluations() {
  await requireWorkspaceSection("evaluations");
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [projects, records] = await Promise.all([
    supabase.from("projects").select("id,title").order("created_at", { ascending: false }),
    supabase.from("performance_evaluations").select("id,reach,engagement,feedback,observations,lessons_learned,recommendations,created_at,project:projects!performance_evaluations_project_id_fkey(title),author:profiles!performance_evaluations_recorded_by_fkey(display_name)").order("created_at", { ascending: false })
  ]);
  return (
    <main className="max-w-5xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">{t("← Workspace")}</Link>
      <h1 className="text-2xl font-semibold mt-5">{t("Performance evaluations")}</h1>
      <p className="muted text-sm mt-2 mb-7">{t("Capture reach, engagement, outcomes and lessons learned after publication.")}</p>
      <section className="panel p-5 mb-6">
        <h2 className="font-semibold mb-4">{t("Record an evaluation")}</h2>
        <form action={recordEvaluation} className="grid md:grid-cols-2 gap-3">
          <select required name="project_id" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
            <option value="">{t("Select project")}</option>
            {projects.data?.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <input name="reach" type="number" min="0" placeholder={t("Reach")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <input name="engagement" type="number" min="0" placeholder={t("Engagement")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <textarea name="feedback" placeholder={t("Audience feedback")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <textarea name="observations" placeholder={t("Observations")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <textarea name="lessons_learned" placeholder={t("Lessons learned")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <textarea name="recommendations" placeholder={t("Recommendations")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <button className="md:col-span-2 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Save evaluation")}</button>
        </form>
        {projects.error ? <p className="mt-3 text-xs text-red-400">{t("Projects could not be loaded:")} {projects.error.message}</p> : !projects.data?.length ? <p className="muted mt-3 text-xs">{t("No content projects are available yet. An approved idea creates its project when it enters Production. Publish project content before recording its evaluation.")}</p> : null}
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
