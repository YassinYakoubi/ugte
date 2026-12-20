/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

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
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login");
  const { data: tasks, error } = await supabase.from("tasks").select("id,title,description,status,priority,due_at,idea:ideas!tasks_idea_id_fkey(title),department:departments!tasks_department_id_fkey(name)").eq("assignee_id", user.id).order("due_at");
  return <main className="max-w-5xl mx-auto p-6 md:p-10"><Link href="/" className="muted text-sm">← Workspace</Link><h1 className="text-2xl font-semibold mt-5">My tasks</h1><p className="muted text-sm mt-2 mb-7">Work assigned to your account. Updates are enforced by database permissions.</p>{error ? <p className="text-red-400">{error.message}</p> : tasks?.length ? <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>{tasks.map((t: any) => <div key={t.id} className="p-5 flex flex-wrap justify-between gap-3"><div><p className="font-medium text-sm">{t.title}</p><p className="muted text-xs mt-1">{t.idea?.title || "General task"} · {t.department?.name || "Unassigned department"}</p><p className="muted text-xs mt-1">{t.due_at ? "Due " + new Date(t.due_at).toLocaleDateString() : "No deadline"} · {t.priority} priority</p></div><form action={updateTask} className="flex items-center gap-2"><input type="hidden" name="id" value={t.id} /><select name="status" defaultValue={t.status} className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="in_review">In review</option><option value="completed">Completed</option></select><button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>Save</button></form></div>)}</div> : <div className="panel p-10 text-center muted text-sm">No tasks assigned to you yet.</div>}</main>;
}
