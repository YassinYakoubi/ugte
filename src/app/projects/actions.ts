"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createDeliverable(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const projectId = String(formData.get("project_id") || "");
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const type = String(formData.get("deliverable_type") || "").trim();
  const dueValue = String(formData.get("due_at") || "");
  const departmentIds = formData.getAll("department_ids").map(String);
  const specialistIds = formData.getAll("specialist_ids").map(String);

  if (!projectId || title.length < 2 || title.length > 180 || type.length < 2 || type.length > 100) {
    throw new Error("Enter a project, title and deliverable type.");
  }
  if (description.length > 5000) throw new Error("Description must be 5,000 characters or fewer.");
  if (departmentIds.length === 0 || specialistIds.length === 0) {
    throw new Error("Choose at least one department and one eligible specialist.");
  }
  const dueAt = dueValue ? new Date(dueValue) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) throw new Error("Enter a valid deadline.");

  const { error } = await supabase.rpc("create_deliverable_with_assignments", {
    target_project_id: projectId,
    target_title: title,
    target_description: description,
    target_type: type,
    target_due_at: dueAt?.toISOString() ?? null,
    assigned_department_ids: departmentIds,
    assigned_specialist_ids: specialistIds,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/projects");
  revalidatePath("/");
  revalidatePath("/reviews");
}

export async function submitVersion(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const notes = String(formData.get("notes") || "").trim();
  if (notes.length < 5) throw new Error("Describe the submitted work.");

  const [{ data: deliverable, error }, { data: assignment }] = await Promise.all([
    supabase.from("deliverables").select("id,current_version,owner_id").eq("id", id).single(),
    supabase.from("deliverable_contributors").select("deliverable_id").eq("deliverable_id", id).eq("user_id", user.id).limit(1).maybeSingle(),
  ]);
  if (error || !deliverable || (deliverable.owner_id !== user.id && !assignment)) {
    throw new Error("You are not assigned to this deliverable.");
  }
  const next = deliverable.current_version + 1;
  const { error: versionError } = await supabase.from("deliverable_versions").insert({
    deliverable_id: id, version_number: next, submitted_by: user.id, notes,
  });
  if (versionError) throw new Error(versionError.message);
  const { error: updateError } = await supabase.from("deliverables").update({ current_version: next, status: "submitted" }).eq("id", id);
  if (updateError) throw new Error(updateError.message);
  revalidatePath("/projects");
  revalidatePath("/");
  revalidatePath("/reviews");
}
