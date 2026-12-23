import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getServerLanguage } from "@/lib/serverLanguage";

export default async function PendingApprovalPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("account_status").eq("id", user.id).maybeSingle();
  if (profile?.account_status === "active") redirect("/");
  const { t } = await getServerLanguage();
  return <main className="min-h-screen grid place-items-center p-6"><section className="panel max-w-lg p-8 text-center"><h1 className="text-xl font-semibold">{t("Account awaiting approval")}</h1><p className="muted mt-3 text-sm">{t("Your account is pending approval by an administrator or moderator. You can access the platform after approval.")}</p><form action="/auth/signout" method="post" className="mt-6"><button className="border rounded-lg px-4 py-2 text-sm" style={{borderColor:"var(--border)"}}>{t("Sign out")}</button></form></section></main>;
}
