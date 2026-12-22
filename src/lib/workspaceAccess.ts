import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type WorkspaceSection = "ideas" | "tasks" | "reviews" | "projects" | "publications" | "evaluations" | "organizationRoles";

export type WorkspaceAccess = Record<WorkspaceSection, boolean> & {
  organization: true;
  notifications: true;
};

export async function getWorkspaceAccess(): Promise<WorkspaceAccess> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const roleRows = user
    ? (await supabase.from("user_roles").select("role_id").eq("user_id", user.id).is("revoked_at", null)).data || []
    : [];
  const roleIds = [...new Set(roleRows.map((row) => row.role_id))];
  const permissionRows = roleIds.length
    ? (await supabase.from("role_permissions").select("role_id,permission_id").in("role_id", roleIds)).data || []
    : [];
  const permissions = new Set(permissionRows.map((row) => row.permission_id));
  const roles = new Set(roleIds);
  const isAdmin = roles.has("super_admin");
  const isCentralCoordinator = roles.has("general_moderator");
  const hasAnyPermission = (...keys: string[]) => keys.some((key) => permissions.has(key));

  return {
    ideas: isAdmin || isCentralCoordinator || roles.has("observer") || hasAnyPermission("ideas.submit", "ideas.manage"),
    tasks: isAdmin || isCentralCoordinator || roles.has("department_head") || roles.has("team_specialist") || hasAnyPermission("tasks.manage_department", "tasks.update_assigned", "tasks.view_assigned", "deliverables.submit"),
    reviews: isAdmin || roles.has("quality_reviewer") || hasAnyPermission("deliverables.review"),
    projects: isAdmin || isCentralCoordinator || roles.has("department_head") || roles.has("team_specialist") || hasAnyPermission("ideas.manage", "tasks.manage_department", "deliverables.submit"),
    publications: isAdmin || isCentralCoordinator || hasAnyPermission("publication.manage", "publication.authorize"),
    evaluations: isAdmin || isCentralCoordinator || hasAnyPermission("performance.record"),
    organizationRoles: isAdmin || isCentralCoordinator || hasAnyPermission("roles.manage"),
    organization: true,
    notifications: true,
  };
}

export async function requireWorkspaceSection(section: WorkspaceSection) {
  const access = await getWorkspaceAccess();
  if (!access[section]) redirect("/");
  return access;
}
