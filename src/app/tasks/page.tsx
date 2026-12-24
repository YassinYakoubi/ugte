/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";
import { submitVersion } from "@/app/projects/actions";

async function updateTask(formData: FormData) {
  "use server";
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const id = String(formData.get("id") || ""); const status = String(formData.get("status") || "");
  if (!["todo", "in_progress", "blocked", "in_review", "completed"].includes(status)) throw new Error("Invalid task status.");
  const { error } = await supabase.from("tasks").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/tasks");
}

export default async function Tasks() {
  await requireWorkspaceSection("tasks");
  const { t } = await getServerLanguage();
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const [{ data: tasks, error: tasksError }, { data: assignmentRows, error: assignmentsError }] = await Promise.all([
    supabase.from("tasks").select("id,title,description,status,priority,due_at,idea:ideas!tasks_idea_id_fkey(title),department:departments!tasks_department_id_fkey(name)").eq("assignee_id", user.id).order("due_at"),
    supabase.from("deliverable_contributors").select("deliverable_id,department_id").eq("user_id", user.id).eq("response_status", "accepted"),
  ]);
  const acceptedAssignments = assignmentRows || [];
  const deliverableIds = [...new Set(acceptedAssignments.map((row) => row.deliverable_id))];
  const departmentIds = [...new Set(acceptedAssignments.map((row) => row.department_id))];
  const [{ data: deliverables, error: deliverablesError }, { data: departments, error: departmentsError }] = await Promise.all([
    deliverableIds.length
      ? supabase.from("deliverables").select("id,title,status,current_version,due_at,project:projects!deliverables_project_id_fkey(title)").in("id", deliverableIds)
      : Promise.resolve({ data: [], error: null }),
    departmentIds.length
      ? supabase.from("departments").select("id,name,slug").in("id", departmentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const departmentsByDeliverable = new Map<string, Set<string>>();
  const departmentNames = new Map((departments || []).map((department) => [department.id, department.name]));
  const linkKindsByDeliverable = new Map<string, Set<"content" | "document">>();
  for (const assignment of acceptedAssignments) {
    const name = departmentNames.get(assignment.department_id);
    if (!name) continue;
    const names = departmentsByDeliverable.get(assignment.deliverable_id) || new Set<string>();
    names.add(name);
    departmentsByDeliverable.set(assignment.deliverable_id, names);
    const slug = departments?.find((department) => department.id === assignment.department_id)?.slug;
    const kind = slug === "audiovisual-production" || slug === "graphic-design"
      ? "content"
      : slug === "research-editorial" || slug === "strategy-development"
        ? "document"
        : null;
    if (kind) {
      const kinds = linkKindsByDeliverable.get(assignment.deliverable_id) || new Set<"content" | "document">();
      kinds.add(kind);
      linkKindsByDeliverable.set(assignment.deliverable_id, kinds);
    }
  }
  const error = tasksError || assignmentsError || deliverablesError || departmentsError;
  const acceptedDeliverables = deliverables || [];
  return <main className="max-w-5xl mx-auto p-6 md:p-10"><Link href="/" className="muted text-sm">{t("← Workspace")}</Link><h1 className="text-2xl font-semibold mt-5">{t("My tasks")}</h1><p className="muted text-sm mt-2 mb-7">{t("Work assigned to your account. Updates are enforced by database permissions.")}</p>{error ? <p className="text-red-400">{error.message}</p> : tasks?.length || acceptedDeliverables.length ? <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
    {tasks?.map((task: any) => <div key={task.id} className="p-4 sm:p-5 flex flex-wrap justify-between gap-3"><div className="min-w-0 flex-1"><p className="font-medium text-sm">{task.title}</p><p className="muted text-xs mt-1">{task.idea?.title || t("General task")} · {task.department?.name || t("Unassigned department")}</p><p className="muted text-xs mt-1">{task.due_at ? t("Due ") + new Date(task.due_at).toLocaleDateString() : t("No deadline")} · {task.priority} {t(" priority")}</p></div><form action={updateTask} className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><input type="hidden" name="id" value={task.id} /><select name="status" defaultValue={task.status} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs sm:flex-none" style={{ borderColor: "var(--border)" }}><option value="todo">{t("To do")}</option><option value="in_progress">{t("In progress")}</option><option value="blocked">{t("Blocked")}</option><option value="in_review">{t("In review")}</option><option value="completed">{t("Completed")}</option></select><button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>{t("Save")}</button></form></div>)}
    {acceptedDeliverables.map((deliverable: any) => <article key={deliverable.id} className="p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="font-medium text-sm">{deliverable.title}</p><p className="muted text-xs mt-1">{deliverable.project?.title || t("Content project")} · {t("Departments:")} {[...(departmentsByDeliverable.get(deliverable.id) || [])].join(", ")}</p><p className="muted text-xs mt-1">{t(deliverable.status)} · v{deliverable.current_version} · {deliverable.due_at ? t("Due ") + new Date(deliverable.due_at).toLocaleDateString() : t("No deadline")}</p></div><Link href={`/projects#deliverable-${deliverable.id}`} className="accent text-xs">{t("Open deliverable →")}</Link></div>
      {["draft", "in_progress", "revision_requested"].includes(deliverable.status) && <form action={submitVersion} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="id" value={deliverable.id} />{linkKindsByDeliverable.has(deliverable.id) && <input name="external_url" type="url" required placeholder={t(linkKindsByDeliverable.get(deliverable.id)?.size === 2 ? "Paste a link to the related work" : linkKindsByDeliverable.get(deliverable.id)?.has("content") ? "Paste a link to the created content" : "Paste a link to the research or strategy document")} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} />}<input name="notes" required minLength={5} placeholder={t("Describe your new version…")} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} /><button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>{t("Submit for review")}</button></form>}
    </article>)}
  </div> : <div className="panel p-10 text-center muted text-sm">{t("No tasks assigned to you yet.")}</div>}</main>;
}
