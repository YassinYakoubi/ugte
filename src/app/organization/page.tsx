/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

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

export default async function Organization() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [deps, campuses, members, roleQueryResult] = await Promise.all([
    supabase.from("departments").select("id,name,description,is_active").order("name"),
    supabase.from("campuses").select("id,name,city,is_active,coordinator:profiles!campuses_coordinator_id_fkey(display_name)").order("name"),
    supabase.from("profiles").select("id,display_name,account_status,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("user_roles").select("role_id").eq("user_id", user.id).is("revoked_at", null)
  ]);

  const roleRows = roleQueryResult.data;
  const isSuperAdmin = roleRows?.some((r: any) => r.role_id === "super_admin") ?? false;

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-10">
      <Link href="/" className="muted text-sm">← Workspace</Link>
      <h1 className="text-2xl font-semibold mt-5">Organization</h1>
      <p className="muted text-sm mt-2 mb-7">One central organization across departments and campuses.</p>
      {(isSuperAdmin || roleRows?.some((r: any) => r.role_id === "general_moderator")) && (
        <Link href="/organization/roles" className="panel p-4 mb-7 flex items-center justify-between gap-4 hover:border-amber-400/50">
          <span><strong className="block text-sm">Members &amp; Roles</strong><span className="muted text-xs">View role capabilities and manage eligible member assignments.</span></span>
          <span className="accent text-sm">Open workspace →</span>
        </Link>
      )}

      <section className="mb-8">
        <h2 className="font-semibold mb-3">Departments</h2>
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
        <h2 className="font-semibold mb-3">Campuses</h2>
        {campuses.data?.length ? (
          <div className="grid md:grid-cols-2 gap-3">
            {campuses.data.map((c: any) => (
              <div className="panel p-4" key={c.id}>
                <p className="font-medium text-sm">{c.name}</p>
                <p className="muted text-xs mt-1">{c.city || "City not set"} · Coordinator: {c.coordinator?.display_name || "Not assigned"}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="panel p-5 muted text-sm">No campuses configured yet. A Super Admin can add the participating campuses.</div>
        )}
      </section>

      <section>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold">Members</h2>
          {isSuperAdmin && <span className="text-xs accent font-medium">Super Admin controls active</span>}
        </div>
        <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
          {members.data?.map((m: any) => (
            <div key={m.id} className="p-4 flex flex-wrap justify-between gap-3 items-center">
              <div>
                <p className="text-sm font-medium">{m.display_name || "Member"}</p>
                <p className="muted text-xs mt-1">ID: {m.id} · Joined {new Date(m.created_at).toLocaleDateString()}</p>
                <p className="muted text-xs mt-0.5">Status: {m.account_status}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="muted text-xs">{m.account_status}</span>
                {isSuperAdmin && (
                  <form action={generateUserPassword} className="flex items-center gap-2">
                    <input type="hidden" name="target_user_id" value={m.id} />
                    <input required minLength={8} name="new_password" type="password" placeholder="New password" className="bg-transparent border rounded-lg p-1.5 text-xs" style={{ borderColor: "var(--border)" }} />
                    <button className="border rounded-lg px-2.5 py-1.5 text-xs font-semibold" style={{ borderColor: "var(--border)" }}>Set password</button>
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
