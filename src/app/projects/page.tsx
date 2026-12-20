/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

async function createDeliverable(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const project_id = String(formData.get("project_id") || "");
  const title = String(formData.get("title") || "").trim();
  const deliverable_type = String(formData.get("deliverable_type") || "").trim();
  const owner_id = String(formData.get("owner_id") || "");
  const department_id = String(formData.get("department_id") || "");
  const due = String(formData.get("due_at") || "");
  if (!title || !deliverable_type || !project_id || !owner_id || !department_id) {
    throw new Error("Complete all required fields.");
  }
  const { error } = await supabase.from("deliverables").insert({
    project_id,
    title,
    deliverable_type,
    owner_id,
    department_id,
    due_at: due || null
  });
  if (error) throw new Error(error.message);
  revalidatePath("/projects");
}

async function submitVersion(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const notes = String(formData.get("notes") || "").trim();
  if (notes.length < 5) throw new Error("Describe the submitted work.");
  const { data: d, error } = await supabase.from("deliverables").select("id,current_version,owner_id").eq("id", id).single();
  if (error || !d || d.owner_id !== user.id) throw new Error("You are not the assigned owner of this deliverable.");
  const next = d.current_version + 1;
  const { error: ve } = await supabase.from("deliverable_versions").insert({
    deliverable_id: id,
    version_number: next,
    submitted_by: user.id,
    notes
  });
  if (ve) throw new Error(ve.message);
  const { error: ue } = await supabase.from("deliverables").update({
    current_version: next,
    status: "submitted"
  }).eq("id", id);
  if (ue) throw new Error(ue.message);
  revalidatePath("/projects");
}

export default async function Projects() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [projects, people, deps, mine] = await Promise.all([
    supabase.from("projects").select("id,title,status,created_at,idea:ideas!projects_idea_id_fkey(title),deliverables(id,title,status,owner_id,current_version,due_at)").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id,display_name").order("display_name"),
    supabase.from("departments").select("id,name").order("name"),
    supabase.from("deliverables").select("id,title,status,current_version,due_at,owner_id,project:projects!deliverables_project_id_fkey(title)").eq("owner_id", user.id).order("due_at")
  ]);

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">← Workspace</Link>
      <h1 className="text-2xl font-semibold mt-5">Content projects</h1>
      <p className="muted text-sm mt-2 mb-7">Projects are created automatically when an idea enters production.</p>

      <section className="panel p-5 mb-7">
        <h2 className="font-semibold mb-4">Create a deliverable</h2>
        <form action={createDeliverable} className="grid md:grid-cols-2 gap-3">
          <select required name="project_id" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
            <option value="">Select project</option>
            {projects.data?.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <input required name="title" placeholder="Deliverable title" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <input required name="deliverable_type" placeholder="Type: script, carousel, reel…" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <select required name="department_id" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
            <option value="">Department</option>
            {deps.data?.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select required name="owner_id" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
            <option value="">Assign specialist</option>
            {people.data?.map((p: any) => <option key={p.id} value={p.id}>{p.display_name || p.id}</option>)}
          </select>
          <input type="datetime-local" name="due_at" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
          <button className="md:col-span-2 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black" style={{ background: "var(--accent)" }}>Create deliverable</button>
        </form>
      </section>

      <h2 className="font-semibold mb-3">Projects and deliverables</h2>
      {projects.data?.length ? (
        <div className="space-y-4">
          {projects.data.map((p: any) => (
            <section className="panel p-5" key={p.id}>
              <div className="flex justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{p.title}</h3>
                  <p className="muted text-xs mt-1">{p.idea?.title || "Idea"} · {p.status}</p>
                </div>
                <span className="muted text-xs">{p.deliverables?.length || 0} deliverables</span>
              </div>
              {p.deliverables?.map((d: any) => (
                <div key={d.id} className="mt-4 pt-4 border-t flex justify-between gap-3" style={{ borderColor: "var(--border)" }}>
                  <div>
                    <p className="text-sm">{d.title}</p>
                    <p className="muted text-xs mt-1">{d.status} · v{d.current_version} · {d.due_at ? new Date(d.due_at).toLocaleDateString() : "No deadline"}</p>
                  </div>
                </div>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="panel p-8 text-center muted text-sm">No projects yet. Select an idea for production to create the first project.</div>
      )}

      <h2 className="font-semibold mt-9 mb-3">My deliverables</h2>
      {mine.data?.length ? (
        <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
          {mine.data.map((d: any) => (
            <div key={d.id} className="p-4">
              <div className="flex justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{d.title}</p>
                  <p className="muted text-xs mt-1">{d.project?.title} · {d.status} · v{d.current_version}</p>
                </div>
                <span className="muted text-xs">{d.due_at ? new Date(d.due_at).toLocaleDateString() : "No deadline"}</span>
              </div>
              {["draft", "in_progress", "revision_requested"].includes(d.status) && (
                <form action={submitVersion} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={d.id} />
                  <input name="notes" required minLength={5} placeholder="Describe your new version…" className="flex-1 min-w-48 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} />
                  <button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>Submit for review</button>
                </form>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="panel p-6 muted text-sm">No deliverables assigned to you.</div>
      )}
    </main>
  );
}
