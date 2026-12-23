/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";

async function createPublication(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const project_id = String(formData.get("project_id") || "");
  const channel = String(formData.get("channel") || "").trim();
  const deliverable_id = String(formData.get("deliverable_id") || "").trim() || null;
  const scheduled_at = String(formData.get("scheduled_at") || "") || null;
  if (!project_id || !channel) throw new Error("Project and channel are required.");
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
  const url = String(formData.get("url") || "").trim();
  if (!/^https?:\/\//.test(url)) throw new Error("Enter a valid publication URL.");
  const { error } = await supabase.from("publications").update({
    status: "published",
    published_at: new Date().toISOString(),
    publisher_id: user.id,
    publication_url: url
  }).eq("id", id);
  if (error) throw new Error(error.message);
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
    supabase.from("publications").select("id,channel,status,scheduled_at,published_at,publication_url,project:projects!publications_project_id_fkey(title)").order("created_at", { ascending: false }),
    supabase.from("projects").select("id,title").order("created_at", { ascending: false })
  ]);

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">{t("← Workspace")}</Link>
      <h1 className="text-2xl font-semibold mt-5">{t("Publications")}</h1>
      <p className="muted text-sm mt-2 mb-7">{t("Plan distribution after quality approval and moderator authorization.")}</p>

      <section className="panel p-5 mb-6">
        <h2 className="font-semibold mb-4">{t("Schedule a publication")}</h2>
        <form action={createPublication} className="grid md:grid-cols-4 gap-3">
          <select name="project_id" required className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
            <option value="">{t("Select project")}</option>
            {projects.data?.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <input name="channel" required placeholder={t("Instagram, TikTok…")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <input name="deliverable_id" placeholder={t("Approved deliverable UUID (optional)")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <input name="scheduled_at" type="datetime-local" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <button className="md:col-span-4 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Create schedule")}</button>
        </form>
      </section>

      {pubs.data?.length ? (
        <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
          {pubs.data.map((p: any) => (
            <div key={p.id} className="p-4 flex flex-wrap justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-sm">{p.project?.title || t("Project")} · {p.channel}</p>
                <p className="muted text-xs mt-1">{p.scheduled_at ? new Date(p.scheduled_at).toLocaleString() : t("Not scheduled")}</p>
                {p.publication_url && <a className="accent text-xs" href={p.publication_url} target="_blank" rel="noreferrer">{t("Open publication ↗")}</a>}
                {p.status !== "published" && (
                  <form action={publishPublication} className="mt-3 flex w-full flex-wrap gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="url" required type="url" placeholder={t("Published URL")} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} />
                    <button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>{t("Mark published")}</button>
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
