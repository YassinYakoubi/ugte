/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const roleInput = z.object({
  userId: z.string().uuid(),
  roleId: z.string().min(1).max(100),
  operation: z.enum(["grant", "revoke"]),
  departmentId: z.union([z.literal(""), z.string().uuid()]).optional(),
  campusId: z.union([z.literal(""), z.string().uuid()]).optional(),
});

async function updateMemberRole(formData: FormData) {
  "use server";
  const parsed = roleInput.safeParse({
    userId: formData.get("userId"), roleId: formData.get("roleId"), operation: formData.get("operation"),
    departmentId: formData.get("departmentId") || "", campusId: formData.get("campusId") || "",
  });
  if (!parsed.success) throw new Error("Invalid role assignment.");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const input = parsed.data;
  const { error } = await supabase.rpc("manage_member_role", {
    target_user_id: input.userId,
    target_role_id: input.roleId,
    assignment_action: input.operation,
    assignment_department_id: input.departmentId || null,
    assignment_campus_id: input.campusId || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/organization/roles");
  revalidatePath("/organization");
}

export default async function MemberRoles({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; department?: string; campus?: string }> }) {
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
  const manageableRoles = (roleDefs || []).filter((r: any) => !["super_admin", "general_moderator", "moderator", "content_moderator"].includes(r.id));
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
    <Link href="/organization" className="muted text-sm">← Organization</Link>
    <div className="mt-5 mb-7"><p className="muted text-sm">Organization / Members &amp; Roles</p><h1 className="text-2xl font-semibold mt-2">Members &amp; Roles</h1><p className="muted text-sm mt-2">Role grants combine capabilities. System roles are protected; every assignment is checked and recorded by the database.</p></div>
    {error && <div className="panel p-4 mb-5 text-amber-300 text-sm">Role assignments could not be loaded: {error.message}</div>}
    <section className="panel p-5 mb-7"><h2 className="font-semibold mb-3">Roles and capabilities</h2><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{(roleDefs || []).map((role: any) => <article key={role.id} className="rounded-lg border p-4" style={{ borderColor: "var(--border)" }}><div className="flex justify-between gap-2"><h3 className="font-medium text-sm">{role.name}</h3><span className="muted text-[10px] uppercase">{role.is_system ? "System protected" : "Configurable"}</span></div><p className="muted text-xs mt-2">{role.description || "No description"}</p><ul className="mt-3 flex flex-wrap gap-1">{(capabilityMap.get(role.id) || []).map(id => { const p = (permissions || []).find((x: any) => x.id === id); return <li key={id} title={p?.description} className="rounded-full border px-2 py-1 text-[10px] muted">{id}</li>; })}</ul></article>)}</div></section>
    <section><div className="flex flex-wrap items-center justify-between gap-3 mb-3"><div><h2 className="font-semibold">Members ({members.length})</h2><p className="muted mt-1 text-xs">Assigning a role adds it to the member. Their existing roles stay active, so capabilities combine.</p></div><span className="muted text-xs">{isAdmin ? "Administrator role controls" : "Limited moderator controls"}</span></div>
      <form className="panel p-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-2 mb-4"><input name="q" defaultValue={params.q} placeholder="Search name or ID" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}/><select name="role" defaultValue={params.role || ""} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}><option value="">All roles</option>{(roleDefs || []).map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}</select><select name="department" defaultValue={params.department || ""} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}><option value="">All departments</option>{(departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select><select name="campus" defaultValue={params.campus || ""} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}><option value="">All campuses</option>{(campuses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="border rounded-lg px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }}>Filter members</button></form>
      <div className="space-y-3">{members.map(member => <article key={member.id} className="panel p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-medium text-sm">{member.name}</h3><p className="muted text-xs mt-1">{member.id} · {member.status}</p></div><div className="flex flex-wrap gap-1">{member.roles.length ? member.roles.map((r: any) => <span key={`${r.role_id}:${r.department_id}:${r.campus_id}`} className="rounded-full border px-2 py-1 text-xs">{r.role_name}{r.department_id ? " · scoped" : ""}{(isAdmin || (isModerator && !["super_admin", "general_moderator", "moderator", "content_moderator"].includes(r.role_id))) && <form action={updateMemberRole} className="inline ml-2"><input type="hidden" name="userId" value={member.id}/><input type="hidden" name="roleId" value={r.role_id}/><input type="hidden" name="operation" value="revoke"/><input type="hidden" name="departmentId" value={r.department_id || ""}/><input type="hidden" name="campusId" value={r.campus_id || ""}/><button aria-label={`Remove ${r.role_name}`} className="text-red-400">×</button></form>}</span>) : <span className="muted text-xs">No active role assignment</span>}</div></div>
        {(isAdmin || isModerator) && <form action={updateMemberRole} className="grid sm:grid-cols-4 gap-2 mt-4"><input type="hidden" name="userId" value={member.id}/><input type="hidden" name="operation" value="grant"/><select name="roleId" required className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">Assign role…</option>{manageableRoles.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}</select><select name="departmentId" className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">Organization wide</option>{(departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select><select name="campusId" className="bg-transparent border rounded-lg p-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="">All campuses</option>{(campuses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="rounded-lg px-3 py-2 text-xs font-semibold text-black" style={{ background: "var(--accent)" }}>Assign role</button></form>}</article>)}</div>
    </section>
  </main>;
}
