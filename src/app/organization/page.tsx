/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Crown, UserRound } from "lucide-react";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireApprovedAccount } from "@/lib/workspaceAccess";

async function generateUserPassword(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const roleQueryResult = await supabase.from("user_roles").select("role_id").eq("user_id", user.id).is("revoked_at", null);
  const roleRows = roleQueryResult.data;
  const isSuperAdmin = roleRows?.some((r: any) => r.role_id === "super_admin") ?? false;
  if (!isSuperAdmin) throw new Error("Unauthorized: Only a Super Admin can reset user passwords.");

  const targetUserId = String(formData.get("target_user_id") || "");
  const newPassword = String(formData.get("new_password") || "");
  if (!targetUserId || !newPassword || newPassword.length < 8) {
    throw new Error("Target user ID and a password of at least 8 characters are required.");
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY environment variable is not configured on the server.");
  }

  const adminClient = createSupabaseAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: { persistSession: false }
  });

  const { error } = await adminClient.auth.admin.updateUserById(targetUserId, { password: newPassword });
  if (error) throw new Error(error.message);

  revalidatePath("/organization");
}

async function approveMember(formData: FormData) {
  "use server";
  const userId = String(formData.get("user_id") || "");
  if (!userId) throw new Error("Member ID is required.");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.rpc("approve_member_account", { target_user_id: userId });
  if (error) throw new Error(error.message);
  revalidatePath("/organization");
}

export default async function Organization() {
  await requireApprovedAccount();
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [deps, campuses, members, roleQueryResult, directory] = await Promise.all([
    supabase.from("departments").select("id,name,description,is_active").order("name"),
    supabase.from("campuses").select("id,name,city,is_active,coordinator:profiles!campuses_coordinator_id_fkey(display_name)").order("name"),
    supabase.from("profiles").select("id,display_name,account_status,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("user_roles").select("role_id").eq("user_id", user.id).is("revoked_at", null),
    supabase.rpc("organization_directory")
  ]);

  const roleRows = roleQueryResult.data;
  const isSuperAdmin = roleRows?.some((r: any) => r.role_id === "super_admin") ?? false;
  const { data: ownRolePermissions } = roleRows?.length
    ? await supabase.from("role_permissions").select("permission_id").in("role_id", roleRows.map((row: any) => row.role_id))
    : { data: [] };
  const canManageRoles = isSuperAdmin || roleRows?.some((r: any) => ["general_moderator", "moderator", "content_moderator"].includes(r.role_id)) || ownRolePermissions?.some((permission: any) => permission.permission_id === "roles.manage");
  const directoryRows = directory.data || [];
  const departmentMembers = (departmentName: string, roleId: string): string[] => directoryRows
    .filter((row: any) => row.department_name === departmentName && row.role_id === roleId)
    .map((row: any) => row.display_name);
  const organizationRoles = ["super_admin", "general_moderator", "quality_reviewer", "platform_developer"];
  const organizationRoleNames: Record<string, string> = {
    super_admin: "Super Admin",
    general_moderator: "Central Coordinator",
    quality_reviewer: "Quality Reviewer",
    platform_developer: "Platform Developer",
  };
  const visibleSpecialists = 4;
  const specialistItems = (names: string[]) => names.map((name, index) => (
    <li key={`${name}:${index}`} className="flex min-w-0 items-center gap-2.5" title={name}>
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border accent" style={{ borderColor: "var(--border)" }}><UserRound size={14} /></span>
      <span className="sr-only">{t("Department Specialists")}: </span>
      <span className="truncate text-xs">{name}</span>
    </li>
  ));

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">{t("← Workspace")}</Link>
      <h1 className="text-2xl font-semibold mt-5">{t("Organization")}</h1>
      <p className="muted text-sm mt-2 mb-7">{t("One central organization across departments and campuses.")}</p>
      <section className="mb-8">
        <h2 className="font-semibold mb-3">{t("Organization directory")}</h2>
        {directory.error ? <div className="panel p-4 text-sm text-amber-300">{t("The organization directory is not available yet. Apply the latest Supabase migration to enable it.")}</div> : <>
          <h3 className="muted text-xs uppercase tracking-wide mb-2">{t("Department teams")}</h3>
          <div className="muted mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5"><Crown size={13} className="accent" aria-hidden="true" />{t("Department Head")}</span>
            <span className="inline-flex items-center gap-1.5"><UserRound size={13} className="accent" aria-hidden="true" />{t("Department Specialists")}</span>
          </div>
          <div className="grid items-start sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-6">
            {deps.data?.map((department: any) => {
              const heads = departmentMembers(department.name, "department_head");
              const specialists = departmentMembers(department.name, "team_specialist");
              const rest = specialists.slice(visibleSpecialists);
              return <article className="panel overflow-hidden transition hover:-translate-y-0.5 hover:border-amber-400/50 hover:shadow-xl motion-reduce:transform-none" key={department.id}>
                <header className="flex items-center justify-between gap-2 border-b px-4 py-3" style={{ borderColor: "var(--border)" }}>
                  <h4 className="min-w-0 truncate text-sm font-semibold">{department.name}</h4>
                  <span className="muted shrink-0 text-xs">{heads.length + specialists.length}</span>
                </header>
                <div className="p-4">
                  {heads.length ? (
                    <ul className="space-y-2">
                      {heads.map((name, index) => (
                        <li key={`${name}:${index}`} className="flex min-w-0 items-center gap-2.5" title={name}>
                          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-black" style={{ background: "var(--accent)" }}><Crown size={17} /></span>
                          <span className="sr-only">{t("Department Head")}: </span>
                          <span className="truncate text-sm font-semibold">{name}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted flex items-center gap-2.5 text-xs">
                      <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed" style={{ borderColor: "var(--border)" }}><Crown size={15} /></span>
                      <span className="sr-only">{t("Department Head")}: </span>{t("Not assigned")}
                    </p>
                  )}
                  <div className="ml-[18px] mt-2 border-l pl-4 pt-1" style={{ borderColor: "var(--border)" }}>
                    {specialists.length
                      ? <ul className="space-y-2">{specialistItems(specialists.slice(0, visibleSpecialists))}</ul>
                      : <p className="muted text-xs">{t("No specialists assigned")}</p>}
                    {rest.length > 0 && (
                      <details className="mt-2">
                        <summary className="accent cursor-pointer py-1 text-xs">+{rest.length}</summary>
                        <ul className="mt-2 space-y-2">{specialistItems(rest)}</ul>
                      </details>
                    )}
                  </div>
                </div>
              </article>;
            })}
          </div>
          <h3 className="muted text-xs uppercase tracking-wide mb-2">{t("Organization and campus roles")}</h3>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {organizationRoles.map((roleId) => {
              const people = directoryRows.filter((row: any) => row.role_id === roleId);
              return <article className="panel p-4" key={roleId}>
                <h4 className="font-medium text-sm">{t(organizationRoleNames[roleId])}</h4>
                {people.length ? <ul className="mt-3 space-y-1">{people.map((person: any, index: number) => <li key={`${person.display_name}:${person.campus_name || ""}:${index}`} className="text-sm">{person.display_name}{roleId === "campus_coordinator" && person.campus_name ? <span className="muted"> · {person.campus_name}</span> : null}</li>)}</ul> : <p className="muted text-sm mt-3">{t("No one assigned")}</p>}
              </article>;
            })}
          </div>
        </>}
      </section>
      {canManageRoles && (
        <Link href="/organization/roles" className="panel p-4 mb-7 flex items-center justify-between gap-4 hover:border-amber-400/50">
          <span><strong className="block text-sm">{t("Members & Roles")}</strong><span className="muted text-xs">{t("View role capabilities and manage eligible member assignments.")}</span></span>
          <span className="accent text-sm">{t("Open workspace →")}</span>
        </Link>
      )}

      <section className="mb-8">
        <h2 className="font-semibold mb-3">{t("Departments")}</h2>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {deps.data?.map((d: any) => (
            <div className="panel p-4" key={d.id}>
              <p className="font-medium text-sm">{d.name}</p>
              <p className="muted text-xs mt-2">{d.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="font-semibold mb-3">{t("Campuses")}</h2>
        {campuses.data?.length ? (
          <div className="grid md:grid-cols-2 gap-3">
            {campuses.data.map((c: any) => (
              <div className="panel p-4" key={c.id}>
                <p className="font-medium text-sm">{c.name}</p>
                <p className="muted text-xs mt-1">{c.city || t("City not set")} · {t("Coordinator:")} {c.coordinator?.display_name || t("Not assigned")}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="panel p-5 muted text-sm">{t("No campuses configured yet. A Super Admin can add the participating campuses.")}</div>
        )}
      </section>

      <section>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold">{t("Members")}</h2>
          {isSuperAdmin && <span className="text-xs accent font-medium">{t("Super Admin controls active")}</span>}
        </div>
        <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
          {members.data?.map((m: any) => (
            <div key={m.id} className="p-4 flex flex-wrap justify-between gap-3 items-center">
              <div>
                <p className="text-sm font-medium">{m.display_name || "Member"}</p>
                <p className="muted text-xs mt-1">{t("ID:")} {m.id} · {t("Joined")} {new Date(m.created_at).toLocaleDateString()}</p>
                <p className="muted text-xs mt-0.5">{t("Status:")} {t(m.account_status)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="muted text-xs">{t(m.account_status)}</span>
                {canManageRoles && m.account_status === "pending" && <form action={approveMember}><input type="hidden" name="user_id" value={m.id}/><button className="rounded-lg border px-3 py-1.5 text-xs text-emerald-400" style={{borderColor:"var(--border)"}}>{t("Approve account")}</button></form>}
                {isSuperAdmin && (
                  <form action={generateUserPassword} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <input type="hidden" name="target_user_id" value={m.id} />
                    <input required minLength={8} name="new_password" type="password" placeholder={t("New password")} className="min-w-0 flex-1 bg-transparent border rounded-lg p-1.5 text-xs sm:flex-none" style={{ borderColor: "var(--border)" }} />
                    <button className="border rounded-lg px-2.5 py-1.5 text-xs font-semibold" style={{ borderColor: "var(--border)" }}>{t("Set password")}</button>
                  </form>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
