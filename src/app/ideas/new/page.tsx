import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";
async function submitIdea(formData: FormData) {
  "use server";
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const title = String(formData.get("title") || "").trim(); const description = String(formData.get("description") || "").trim();
  if (title.length < 5 || title.length > 180 || description.length < 20) throw new Error("Please provide a title and a description of at least 20 characters.");
  const { data, error } = await supabase.from("ideas").insert({ title, description, why_it_matters: String(formData.get("why_it_matters") || ""), target_audience: String(formData.get("target_audience") || ""), suggested_format: String(formData.get("suggested_format") || ""), expected_outcome: String(formData.get("expected_outcome") || ""), scope: String(formData.get("scope") || "national"), created_by: user.id, status: "submitted" }).select("id").single();
  if (error) throw new Error(error.message);
  await supabase.from("activity_logs").insert({ actor_id: user.id, action: "idea.submitted", resource_type: "idea", resource_id: data.id });
  revalidatePath("/ideas"); redirect("/ideas/" + data.id);
}
export default async function NewIdea() {
  await requireWorkspaceSection("ideas");
  const { t } = await getServerLanguage();
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  return <main className="max-w-3xl mx-auto p-6 md:p-10"><Link href="/ideas" className="muted text-sm">{t("← Back to ideas")}</Link><h1 className="text-2xl font-semibold mt-5">{t("Submit an idea")}</h1><p className="muted text-sm mt-2 mb-7">{t("Every submission enters the review queue. Submitting does not approve or select it.")}</p><form action={submitIdea} className="panel p-6 space-y-5"><label className="block text-sm">{t("Idea title *")}<input required minLength={5} maxLength={180} name="title" className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} /></label><label className="block text-sm">{t("Description *")}<textarea required minLength={20} name="description" rows={5} className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} /></label><label className="block text-sm">{t("Why does it matter?")}<textarea name="why_it_matters" rows={3} className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} /></label><div className="grid sm:grid-cols-2 gap-4"><label className="block text-sm">{t("Target audience")}<input name="target_audience" className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} /></label><label className="block text-sm">{t("Suggested format")}<input name="suggested_format" placeholder={t("Carousel, Reel, article…")} className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} /></label></div><label className="block text-sm">{t("Expected outcome")}<textarea name="expected_outcome" rows={2} className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} /></label><label className="block text-sm">{t("Relevance")}<select name="scope" className="block w-full mt-2 p-3 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }}><option value="national">{t("National — all campuses")}</option><option value="campus">{t("One campus")}</option><option value="multi_campus">{t("Selected campuses")}</option></select></label><button className="rounded-lg px-5 py-3 font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Submit for review")}</button></form></main>;
}
