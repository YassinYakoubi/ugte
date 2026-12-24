/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import DeliverableAssignmentForm from "@/components/DeliverableAssignmentForm";
import { respondToAssignment, submitVersion } from "./actions";
import { deleteProject } from "./moderation-actions";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";

export default async function Projects() {
  await requireWorkspaceSection("projects");
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [projectsResult, depsResult, ownRolesResult, rolePermissionsResult, specialistRolesResult, mineResult] = await Promise.all([
    supabase.from("projects").select("id,title,status,created_at,idea_id,idea:ideas!projects_idea_id_fkey(title,status),deliverables(id,title,status,owner_id,current_version,due_at)").order("created_at", { ascending: false }),
    supabase.from("departments").select("id,name,slug").eq("is_active", true).order("name"),
    supabase.from("user_roles").select("role_id,department_id").eq("user_id", user.id).is("revoked_at", null),
    supabase.from("role_permissions").select("role_id,permission_id"),
    supabase.from("user_roles").select("user_id,department_id,campus_id").eq("role_id", "team_specialist").is("revoked_at", null),
    supabase.from("deliverables").select("id,title,status,current_version,due_at,owner_id,requires_external_url,project:projects!deliverables_project_id_fkey(title)").eq("owner_id", user.id).order("due_at"),
  ]);
  const projects = projectsResult.data || [];
  const departments = depsResult.data || [];
  const ownRoles = ownRolesResult.data || [];
  const permissions = rolePermissionsResult.data || [];
  const canManageAllDepartments = ownRoles.some((role) => permissions.some((link) => link.role_id === role.role_id && link.permission_id === "ideas.manage"));
  const departmentManagerRoles = ownRoles.filter((role) => permissions.some((link) => link.role_id === role.role_id && link.permission_id === "tasks.manage_department"));
  const canManageAllDepartmentsByTaskRole = departmentManagerRoles.some((role) => !role.department_id);
  const manageableDepartmentIds = new Set(departmentManagerRoles.map((role) => role.department_id).filter(Boolean));
  const canDeleteProjects = ownRoles.some((role) => ["super_admin", "general_moderator", "moderator", "content_moderator"].includes(role.role_id));
  const assignableDepartments = canManageAllDepartments || canManageAllDepartmentsByTaskRole ? departments : departments.filter((department) => manageableDepartmentIds.has(department.id));

  const ideaIds = projects.map((project) => project.idea_id);
  const [{ data: campusRows }, { data: profiles }] = await Promise.all([
    ideaIds.length ? supabase.from("idea_campuses").select("idea_id,campus_id").in("idea_id", ideaIds) : Promise.resolve({ data: [] }),
    supabase.from("profiles").select("id,display_name,account_status").eq("account_status", "active").order("display_name"),
  ]);
  const campusByIdea = new Map<string, string[]>();
  for (const row of campusRows || []) campusByIdea.set(row.idea_id, [...(campusByIdea.get(row.idea_id) || []), row.campus_id]);
  const projectProps = projects.map((project: any) => ({ id: project.id, title: project.title, ideaStatus: project.idea?.status || null, campusIds: campusByIdea.get(project.idea_id) || [] }));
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
    deliverableIds.length ? supabase.from("deliverable_contributors").select("deliverable_id,department_id,user_id,response_status").in("deliverable_id", deliverableIds) : Promise.resolve({ data: [] }),
    supabase.from("deliverable_contributors").select("deliverable_id,department_id,response_status,response_note").eq("user_id", user.id),
  ]);
  const departmentNames = new Map(departments.map((department) => [department.id, department.name]));
  const departmentsById = new Map(departments.map((department) => [department.id, department]));
  const departmentByDeliverable = new Map<string, string[]>();
  for (const row of departmentLinks.data || []) departmentByDeliverable.set(row.deliverable_id, [...(departmentByDeliverable.get(row.deliverable_id) || []), departmentNames.get(row.department_id) || "Department"]);
  const specialistsByDeliverable = new Map<string, string[]>();
  for (const row of contributorLinks.data || []) specialistsByDeliverable.set(row.deliverable_id, [...(specialistsByDeliverable.get(row.deliverable_id) || []), `${profileMap.get(row.user_id)?.display_name || "Specialist"} — ${departmentNames.get(row.department_id) || "Department"} (${row.response_status})`]);

  const myAssignmentByDeliverable = new Map<string, { status: string; note: string | null; linkKinds: Set<"content" | "document"> }>();
  for (const row of myContributorLinks.data || []) {
    const departmentSlug = departmentsById.get(row.department_id)?.slug;
    const kind = departmentSlug === "audiovisual-production" || departmentSlug === "graphic-design"
      ? "content"
      : departmentSlug === "research-editorial" || departmentSlug === "strategy-development"
        ? "document"
        : null;
    const assignment = myAssignmentByDeliverable.get(row.deliverable_id) || { status: row.response_status, note: row.response_note, linkKinds: new Set<"content" | "document">() };
    if (kind) assignment.linkKinds.add(kind);
    myAssignmentByDeliverable.set(row.deliverable_id, assignment);
  }
  const myIds = new Set(myAssignmentByDeliverable.keys());
  const myDeliverables = [...(mineResult.data || [])];
  if (myIds.size) {
    const existing = new Set(myDeliverables.map((deliverable) => deliverable.id));
    const additionalIds = [...myIds].filter((id) => !existing.has(id));
    if (additionalIds.length) {
      const { data } = await supabase.from("deliverables").select("id,title,status,current_version,due_at,owner_id,requires_external_url,project:projects!deliverables_project_id_fkey(title)").in("id", additionalIds).order("due_at");
      myDeliverables.push(...(data || []));
    }
  }
  myDeliverables.sort((a: any, b: any) => (a.due_at || "9999").localeCompare(b.due_at || "9999"));

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">{t("← Workspace")}</Link>
      <h1 className="text-2xl font-semibold mt-5">{t("Content projects")}</h1>
      <p className="muted text-sm mt-2 mb-7">{t("Projects are created when an idea enters Research and Evaluation. Only Research & Editorial work can be assigned before Selection; production work opens after a moderator advances the idea to Production.")}</p>

      <section className="panel p-5 mb-7">
        <h2 className="font-semibold mb-4">{t("Create a deliverable")}</h2>
        <DeliverableAssignmentForm projects={projectProps} departments={assignableDepartments} specialists={[...specialistMap.values()]} />
      </section>

      <h2 className="font-semibold mb-3">{t("Projects and deliverables")}</h2>
      {projects.length ? <div className="space-y-4">{projects.map((project: any) => (
        <section className="panel p-5" key={project.id}>
          <div className="flex justify-between gap-3"><div><h3 className="font-semibold">{project.title}</h3><p className="muted text-xs mt-1">{project.idea?.title || t("Idea")} · {t(project.status)}</p></div><div className="flex items-center gap-3"><span className="muted text-xs">{project.deliverables?.length || 0} {t("deliverables")}</span>{canDeleteProjects && <form action={deleteProject}><input type="hidden" name="id" value={project.id}/><button className="text-xs text-red-400">{t("Delete project")}</button></form>}</div></div>
          {project.deliverables?.map((deliverable: any) => <div id={`deliverable-${deliverable.id}`} key={deliverable.id} className="mt-4 pt-4 border-t scroll-mt-20" style={{ borderColor: "var(--border)" }}>
            <p className="text-sm">{deliverable.title}</p>
            <p className="muted text-xs mt-1">{t(deliverable.status)} · v{deliverable.current_version} · {deliverable.due_at ? new Date(deliverable.due_at).toLocaleDateString() : t("No deadline")}</p>
            <p className="muted text-xs mt-1">{t("Departments:")} {(departmentByDeliverable.get(deliverable.id) || []).join(", ") || "—"}</p>
            <p className="muted text-xs mt-1">{t("Specialists:")} {(specialistsByDeliverable.get(deliverable.id) || []).join(", ") || "—"}</p>
          </div>)}
        </section>
      ))}</div> : <div className="panel p-8 text-center muted text-sm">{t("No projects yet. Move a submitted idea into Research and Evaluation to start its research work.")}</div>}

      <h2 className="font-semibold mt-9 mb-3">{t("My deliverables")}</h2>
      {myDeliverables.length ? <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>{myDeliverables.map((deliverable: any) => {
        const assignment = myAssignmentByDeliverable.get(deliverable.id);
        return <div id={`deliverable-${deliverable.id}`} key={deliverable.id} className="p-4 scroll-mt-20">
        <div className="flex justify-between gap-3"><div><p className="text-sm font-medium">{deliverable.title}</p><p className="muted text-xs mt-1">{deliverable.project?.title} · {t(deliverable.status)} · v{deliverable.current_version}</p></div><span className="muted text-xs">{deliverable.due_at ? new Date(deliverable.due_at).toLocaleDateString() : t("No deadline")}</span></div>
        {assignment?.status === "pending" && <div className="mt-3 rounded-lg border p-3" style={{ borderColor: "var(--border)" }}><p className="text-xs font-medium">{t("This assignment needs your response.")}</p><form action={respondToAssignment} className="mt-2 space-y-2"><input type="hidden" name="id" value={deliverable.id} /><textarea name="response_note" maxLength={1000} rows={2} placeholder={t("Optional note for the assigning moderator")} className="w-full bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} /><div className="flex gap-2"><button name="decision" value="accepted" className="rounded-lg px-3 py-2 text-xs font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Accept task")}</button><button name="decision" value="rejected" className="border rounded-lg px-3 py-2 text-xs text-red-400" style={{ borderColor: "var(--border)" }}>{t("Reject task")}</button></div></form></div>}
        {assignment && assignment.status !== "pending" && <p className="muted text-xs mt-3">{t("Assignment ")}{t(assignment.status)}{assignment.note ? ` · ${assignment.note}` : ""}</p>}
        {(!assignment || assignment.status === "accepted") && ["draft", "in_progress", "revision_requested"].includes(deliverable.status) && <form action={submitVersion} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="id" value={deliverable.id} />{assignment?.linkKinds.size ? <input name="external_url" type="url" required placeholder={t(assignment.linkKinds.size === 2 ? "Paste a link to the related work" : assignment.linkKinds.has("content") ? "Paste a link to the created content" : "Paste a link to the research or strategy document")} className="min-w-0 flex-1 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} /> : null}<input name="notes" required minLength={5} placeholder={t("Describe your new version…")} className="flex-1 min-w-48 bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }} /><button className="border rounded-lg px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}>{t("Submit for review")}</button></form>}
      </div>})}</div> : <div className="panel p-6 muted text-sm">{t("No deliverables assigned to you.")}</div>}
    </main>
  );
}
