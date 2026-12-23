/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireWorkspaceSection } from "@/lib/workspaceAccess";

const roleInput = z.object({
  userId: z.string().uuid(),
  roleId: z.string().min(1).max(100),
  operation: z.enum(["grant", "revoke"]),
  departmentId: z.union([z.literal(""), z.string().uuid()]).optional(),
  campusId: z.union([z.literal(""), z.string().uuid()]).optional(),
});

const roleNames: Record<string, string> = {
  campus_coordinator: "Campus Coordinator (retired)",
  department_head: "Department Head",
  team_specialist: "Department Specialist",
};

const roleDescriptions: Record<string, string> = {
  general_moderator: "Coordinates organization-wide work across all departments and campuses. This role can be assigned by a Super Admin.",
  department_head: "Leads one assigned department, coordinates its specialists and work, and is accountable for that department’s output.",
  team_specialist: "Executes work assigned within one assigned department and submits deliverables for review.",
};

function roleName(roleId: string, currentName: string | null) {
  return roleNames[roleId] || currentName || "Member";
}

function roleDescription(roleId: string, currentDescription: string | null) {
  return roleDescriptions[roleId] || currentDescription || "No description";
}

async function updateMemberRole(formData: FormData) {
  "use server";
  const parsed = roleInput.safeParse({
    userId: formData.get("userId"), roleId: formData.get("roleId"), operation: formData.get("operation"),
    departmentId: formData.get("departmentId") || "", campusId: formData.get("campusId") || "",
  });
  if (!parsed.success) throw new Error("Invalid role assignment.");
  if (parsed.data.operation === "grant" && ["department_head", "team_specialist"].includes(parsed.data.roleId) && !parsed.data.departmentId) {
    throw new Error("Department Heads and Department Specialists must be assigned to a department.");
  }
  if (parsed.data.operation === "grant" && parsed.data.roleId === "campus_coordinator" && !parsed.data.campusId) {
    throw new Error("A Campus Coordinator must be assigned to a campus.");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const input = parsed.data;
  const organizationWideRoles = ["general_moderator", "platform_developer", "quality_reviewer"];
  if (input.operation === "grant" && organizationWideRoles.includes(input.roleId) && (input.departmentId || input.campusId)) {
    throw new Error("This role applies across the organization and must not have a department or campus scope.");
  }
  const { error } = await supabase.rpc("manage_member_role", {
    target_user_id: input.userId,
    target_role_id: input.roleId,
    assignment_action: input.operation,
    assignment_department_id: input.departmentId || null,
    assignment_campus_id: input.campusId || null,
  });
  if (error?.message.includes("one_active_department_head_per_department")) {
    throw new Error("This department already has a Department Head.");
  }
  if (error) throw new Error(error.message);
  revalidatePath("/organization/roles");
  revalidatePath("/organization");
}

export default async function MemberRoles({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; department?: string; campus?: string }> }) {
  await requireWorkspaceSection("organizationRoles");
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const [{ data: ownRoles }, { data: roleDefs }, { data: permissions }, { data: assignments, error }, { data: departments }, { data: campuses }] = await Promise.all([
    supabase.from("user_roles").select("role_id").eq("user_id", user.id).is("revoked_at", null),
    supabase.from("roles").select("id,name,description,is_system").order("name"),
    supabase.from("permissions").select("id,description,category").order("category"),
    supabase.rpc("organization_role_assignments"),
    supabase.from("departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("campuses").select("id,name").eq("is_active", true).order("name"),
  ]);
  const roleIds = ownRoles?.map((r: any) => r.role_id) || [];
  const isAdmin = roleIds.includes("super_admin");
  const isModerator = roleIds.includes("general_moderator");
  if (!isAdmin && !isModerator) redirect("/organization");

  const { data: rolePermissions } = await supabase.from("role_permissions").select("role_id,permission_id");
  const capabilityMap = new Map<string, string[]>();
  for (const link of rolePermissions || []) capabilityMap.set(link.role_id, [...(capabilityMap.get(link.role_id) || []), link.permission_id]);
  const retiredRoleIds = ["campus_coordinator"];
  const visibleRoleDefs = (roleDefs || []).filter((r: any) => !retiredRoleIds.includes(r.id));
  const manageableRoles = visibleRoleDefs.filter((r: any) => {
    if (["super_admin", "moderator", "content_moderator"].includes(r.id)) return false;
    return r.id !== "general_moderator" || isAdmin;
  });
  const departmentNames = new Map((departments || []).map((department: any) => [department.id, department.name]));
  const campusNames = new Map((campuses || []).map((campus: any) => [campus.id, campus.name]));
  const memberMap = new Map<string, { id: string; name: string; status: string; roles: any[] }>();
  for (const row of assignments || []) {
    const member: { id: string; name: string; status: string; roles: any[] } = memberMap.get(row.user_id) || { id: row.user_id, name: row.display_name || "Member", status: row.account_status, roles: [] };
    if (row.role_id) member.roles.push(row);
    memberMap.set(row.user_id, member);
  }
  const query = (params.q || "").trim().toLocaleLowerCase();
  const members = [...memberMap.values()].filter(m => (!query || `${m.name} ${m.id}`.toLocaleLowerCase().includes(query))
    && (!params.role || m.roles.some(r => r.role_id === params.role))
    && (!params.department || m.roles.some(r => r.department_id === params.department))
    && (!params.campus || m.roles.some(r => r.campus_id === params.campus)));

  return <main className="max-w-7xl mx-auto p-6 md:p-10">
    <Link href="/organization" className="muted text-sm">{t("← Organization")}</Link>
    <div className="mt-5 mb-7"><p className="muted text-sm">{t("Organization / Members & Roles")}</p><h1 className="text-2xl font-semibold mt-2">{t("Members & Roles")}</h1><p className="muted text-sm mt-2">{t("Role grants combine capabilities. Members may hold several roles. System roles are protected; every assignment is checked and recorded by the database.")}</p><p className="muted text-xs mt-2">{t("Each department has one Department Head, who leads the department, and may have multiple Department Specialists, who carry out assigned work. Both roles require a department assignment. Central Coordinators, Platform Developers, and Quality Reviewers work across all departments and campuses. Only a Super Admin can assign Central Coordinator. Campus Coordinator is retired; existing assignments can be removed and replaced.")}</p></div>
    {error && <div className="panel p-4 mb-5 text-amber-300 text-sm">{t("Role assignments could not be loaded:")} {error.message}</div>}
    <section className="panel p-5 mb-7"><h2 className="font-semibold mb-3">{t("Roles and capabilities")}</h2><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{visibleRoleDefs.map((role: any) => <article key={role.id} className="rounded-lg border p-4" style={{ borderColor: "var(--border)" }}><div className="flex justify-between gap-2"><h3 className="font-medium text-sm">{t(roleName(role.id, role.name))}</h3><span className="muted text-[10px] uppercase">{role.is_system ? t("System protected") : t("Configurable")}</span></div><p className="muted text-xs mt-2">{t(roleDescription(role.id, role.description))}</p><ul className="mt-3 flex flex-wrap gap-1">{(capabilityMap.get(role.id) || []).map(id => { const p = (permissions || []).find((x: any) => x.id === id); return <li key={id} title={p?.description} className="rounded-full border px-2 py-1 text-[10px] muted">{id}</li>; })}</ul></article>)}</div></section>
    <section><div className="flex flex-wrap items-center justify-between gap-3 mb-3"><div><h2 className="font-semibold">{t("Members")} ({members.length})</h2><p className="muted mt-1 text-xs">{t("Role grants combine capabilities. Members may hold several roles. System roles are protected; every assignment is checked and recorded by the database.")}</p></div><span className="muted text-xs">{isAdmin ? t("Administrator role controls") : t("Limited moderator controls")}</span></div>
      <form className="panel p-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-2 mb-4"><input name="q" defaultValue={params.q} placeholder={t("Search name or ID")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}/><select name="role" defaultValue={params.role || ""} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}><option value="">{t("All roles")}</option>{visibleRoleDefs.map((r: any) => <option key={r.id} value={r.id}>{t(roleName(r.id, r.name))}</option>)}</select><select name="department" defaultValue={params.department || ""} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}><option value="">{t("All departments")}</option>{(departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select><select name="campus" defaultValue={params.campus || ""} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}><option value="">{t("All campuses")}</option>{(campuses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="border rounded-lg px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }}>{t("Filter members")}</button></form>
      <div className="space-y-3">{members.map(member => <article key={member.id} className="panel p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-medium text-sm">{member.name}</h3><p className="muted text-xs mt-1">{member.id} · {t(member.status)}</p></div><div className="flex flex-wrap gap-1">{member.roles.length ? member.roles.map((r: any) => <span key={`${r.role_id}:${r.department_id}:${r.campus_id}`} className="rounded-full border px-2 py-1 text-xs">{t(roleName(r.role_id, r.role_name))}{r.department_id ? ` · ${departmentNames.get(r.department_id) || t("Department")}` : ["department_head", "team_specialist"].includes(r.role_id) ? ` · ${t("Missing department scope")}` : ""}{r.campus_id ? ` · ${campusNames.get(r.campus_id) || t("Campus")}` : r.role_id === "campus_coordinator" ? ` · ${t("Missing campus scope")}` : ""}{(isAdmin || (isModerator && !["super_admin", "general_moderator", "moderator", "content_moderator"].includes(r.role_id))) && <form action={updateMemberRole} className="inline ml-2"><input type="hidden" name="userId" value={member.id}/><input type="hidden" name="roleId" value={r.role_id}/><input type="hidden" name="operation" value="revoke"/><input type="hidden" name="departmentId" value={r.department_id || ""}/><input type="hidden" name="campusId" value={r.campus_id || ""}/><button aria-label={`${t("Remove")} ${t(roleName(r.role_id, r.role_name))}`} className="text-red-400">×</button></form>}</span>) : <span className="muted text-xs">{t("No active role assignment")}</span>}</div></div>
        {(isAdmin || isModerator) && <form action={updateMemberRole} className="grid sm:grid-cols-4 gap-2 mt-4"><input type="hidden" name="userId" value={member.id}/><input type="hidden" name="operation" value="grant"/><select name="roleId" required className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">{t("Assign role…")}</option>{manageableRoles.map((r: any) => <option key={r.id} value={r.id}>{t(roleName(r.id, r.name))}</option>)}</select><select name="departmentId" className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">{t("Select department (required for department roles)")}</option>{(departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select><select name="campusId" className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">{t("All campuses")}</option>{(campuses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="rounded-lg px-3 py-2 text-xs font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Assign role")}</button></form>}</article>)}</div>
    </section>
  </main>;
}
