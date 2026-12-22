/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import DeliverableAssignmentForm from "@/components/DeliverableAssignmentForm";
import { submitVersion } from "./actions";

export default async function Projects() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [projectsResult, depsResult, ownRolesResult, rolePermissionsResult, specialistRolesResult, mineResult] = await Promise.all([
    supabase.from("projects").select("id,title,status,created_at,idea_id,idea:ideas!projects_idea_id_fkey(title),deliverables(id,title,status,owner_id,current_version,due_at)").order("created_at", { ascending: false }),
    supabase.from("departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("user_roles").select("role_id,department_id").eq("user_id", user.id).is("revoked_at", null),
    supabase.from("role_permissions").select("role_id,permission_id"),
    supabase.from("user_roles").select("user_id,department_id,campus_id").eq("role_id", "team_specialist").is("revoked_at", null),
    supabase.from("deliverables").select("id,title,status,current_version,due_at,owner_id,project:projects!deliverables_project_id_fkey(title)").eq("owner_id", user.id).order("due_at"),
  ]);
  const projects = projectsResult.data || [];
  const departments = depsResult.data || [];
  const ownRoles = ownRolesResult.data || [];
  const permissions = rolePermissionsResult.data || [];
  const canManageAllDepartments = ownRoles.some((role) => permissions.some((link) => link.role_id === role.role_id && link.permission_id === "ideas.manage"));
  const departmentManagerRoles = ownRoles.filter((role) => permissions.some((link) => link.role_id === role.role_id && link.permission_id === "tasks.manage_department"));
  const canManageAllDepartmentsByTaskRole = departmentManagerRoles.some((role) => !role.department_id);
  const manageableDepartmentIds = new Set(departmentManagerRoles.map((role) => role.department_id).filter(Boolean));
  const assignableDepartments = canManageAllDepartments || canManageAllDepartmentsByTaskRole ? departments : departments.filter((department) => manageableDepartmentIds.has(department.id));

  const ideaIds = projects.map((project) => project.idea_id);
  const [{ data: campusRows }, { data: profiles }] = await Promise.all([
    ideaIds.length ? supabase.from("idea_campuses").select("idea_id,campus_id").in("idea_id", ideaIds) : Promise.resolve({ data: [] }),
    supabase.from("profiles").select("id,display_name,account_status").eq("account_status", "active").order("display_name"),
  ]);
  const campusByIdea = new Map<string, string[]>();
  for (const row of campusRows || []) campusByIdea.set(row.idea_id, [...(campusByIdea.get(row.idea_id) || []), row.campus_id]);
  const projectProps = projects.map((project) => ({ id: project.id, title: project.title, campusIds: campusByIdea.get(project.idea_id) || [] }));
  const profileMap = new Map((profiles || []).map((profile) => [profile.id, profile]));
  const specialistMap = new Map<string, { id: string; name: string; scopes: { departmentId: string | null; campusId: string | null }[] }>();
  for (const role of specialistRolesResult.data || []) {
    const profile = profileMap.get(role.user_id);
    if (!profile) continue;
    const entry: { id: string; name: string; scopes: { departmentId: string | null; campusId: string | null }[] } = specialistMap.get(role.user_id) || { id: role.user_id, name: profile.display_name || "Specialist", scopes: [] };
    entry.scopes.push({ departmentId: role.department_id, campusId: role.campus_id });
    specialistMap.set(role.user_id, entry);
  }

  const deliverableIds = projects.flatMap((project: any) => project.deliverables?.map((deliverable: any) => deliverable.id) || []);
  const [departmentLinks, contributorLinks, myContributorLinks] = await Promise.all([
    deliverableIds.length ? supabase.from("deliverable_departments").select("deliverable_id,department_id").in("deliverable_id", deliverableIds) : Promise.resolve({ data: [] }),
    deliverableIds.length ? supabase.from("deliverable_contributors").select("deliverable_id,user_id").in("deliverable_id", deliverableIds) : Promise.resolve({ data: [] }),
    supabase.from("deliverable_contributors").select("deliverable_id").eq("user_id", user.id),
  ]);
  const departmentNames = new Map(departments.map((department) => [department.id, department.name]));
  const departmentByDeliverable = new Map<string, string[]>();
  for (const row of departmentLinks.data || []) departmentByDeliverable.set(row.deliverable_id, [...(departmentByDeliverable.get(row.deliverable_id) || []), departmentNames.get(row.department_id) || "Department"]);
  const specialistsByDeliverable = new Map<string, string[]>();
  for (const row of contributorLinks.data || []) specialistsByDeliverable.set(row.deliverable_id, [...(specialistsByDeliverable.get(row.deliverable_id) || []), profileMap.get(row.user_id)?.display_name || "Specialist"]);

  const myIds = new Set((myContributorLinks.data || []).map((row) => row.deliverable_id));
  const myDeliverables = [...(mineResult.data || [])];
  if (myIds.size) {
    const existing = new Set(myDeliverables.map((deliverable) => deliverable.id));
    const additionalIds = [...myIds].filter((id) => !existing.has(id));
    if (additionalIds.length) {
      const { data } = await supabase.from("deliverables").select("id,title,status,current_version,due_at,owner_id,project:projects!deliverables_project_id_fkey(title)").in("id", additionalIds).order("due_at");
      myDeliverables.push(...(data || []));
    }
  }
  myDeliverables.sort((a: any, b: any) => (a.due_at || "9999").localeCompare(b.due_at || "9999"));

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">← Workspace</Link>
      <h1 className="text-2xl font-semibold mt-5">Content projects</h1>
      <p className="muted text-sm mt-2 mb-7">Projects are created automatically when an idea enters production.</p>

      <section className="panel p-5 mb-7">
        <h2 className="font-semibold mb-4">Create a deliverable</h2>
        <DeliverableAssignmentForm projects={projectProps} departments={assignableDepartments} specialists={[...specialistMap.values()]} />
      </section>

      <h2 className="font-semibold mb-3">Projects and deliverables</h2>
      {projects.length ? <div className="space-y-4">{projects.map((project: any) => (
        <section className="panel p-5" key={project.id}>
          <div className="flex justify-between gap-3"><div><h3 className="font-semibold">{project.title}</h3><p className="muted text-xs mt-1">{project.idea?.title || "Idea"} · {project.status}</p></div><span className="muted text-xs">{project.deliverables?.length || 0} deliverables</span></div>
          {project.deliverables?.map((deliverable: any) => <div key={deliverable.id} className="mt-4 pt-4 border-t" style={{ borderColor: "var(--border)" }}>
            <p className="text-sm">{deliverable.title}</p>
            <p className="muted text-xs mt-1">{deliverable.status} · v{deliverable.current_version} · {deliverable.due_at ? new Date(deliverable.due_at).toLocaleDateString() : "No deadline"}</p>
            <p className="muted text-xs mt-1">Departments: {(departmentByDeliverable.get(deliverable.id) || []).join(", ") || "—"}</p>
            <p className="muted text-xs mt-1">Specialists: {(specialistsByDeliverable.get(deliverable.id) || []).join(", ") || "—"}</p>
          </div>)}
        </section>
      ))}</div> : <div className="panel p-8 text-center muted text-sm">No projects yet. Select an idea for production to create the first project.</div>}

      <h2 className="font-semibold mt-9 mb-3">My deliverables</h2>
      {myDeliverables.length ? <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>{myDeliverables.map((deliverable: any) => <div key={deliverable.id} className="p-4">
        <div className="flex justify-between gap-3"><div><p className="text-sm font-medium">{deliverable.title}</p><p className="muted text-xs mt-1">{deliverable.project?.title} · {deliverable.status} · v{deliverable.current_version}</p></div><span className="muted text-xs">{deliverable.due_at ? new Date(deliverable.due_at).toLocaleDateString() : "No deadline"}</span></div>
        {["draft", "in_progress", "revision_requested"].includes(deliverable.status) && <form action={submitVersion} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="id" value={deliverable.id} /><input name="notes" required minLength={5} placeholder="Describe your new version…" className="flex-1 min-w-48 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} /><button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>Submit for review</button></form>}
      </div>)}</div> : <div className="panel p-6 muted text-sm">No deliverables assigned to you.</div>}
    </main>
  );
}
