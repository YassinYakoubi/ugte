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
  const specialistAssignments = formData.getAll("specialist_assignments").map(String).map((value) => {
    const [departmentId, specialistId, extra] = value.split("|");
    return { departmentId, specialistId, valid: Boolean(departmentId && specialistId && !extra) };
  });

  if (!projectId || title.length < 2 || title.length > 180 || type.length < 2 || type.length > 100) {
    throw new Error("Enter a project, title and deliverable type.");
  }
  if (description.length > 5000) throw new Error("Description must be 5,000 characters or fewer.");
  if (departmentIds.length === 0 || specialistAssignments.length === 0 || specialistAssignments.some((assignment) => !assignment.valid)) {
    throw new Error("Choose at least one department and a specialist for each department.");
  }
  const assignmentDepartmentIds = specialistAssignments.map((assignment) => assignment.departmentId);
  const specialistIds = specialistAssignments.map((assignment) => assignment.specialistId);
  if (departmentIds.some((departmentId) => !assignmentDepartmentIds.includes(departmentId)) ||
      assignmentDepartmentIds.some((departmentId) => !departmentIds.includes(departmentId))) {
    throw new Error("Choose at least one eligible specialist for every selected department.");
  }
  const dueAt = dueValue ? new Date(dueValue) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) throw new Error("Enter a valid deadline.");

  const { data: project, error: projectError } = await supabase.from("projects")
    .select("id,idea:ideas!projects_idea_id_fkey(status)").eq("id", projectId).maybeSingle();
  if (projectError || !project) throw new Error("Project could not be loaded. Refresh and try again.");
  const linkedIdea = Array.isArray(project.idea) ? project.idea[0] : project.idea;
  if (linkedIdea?.status === "research_and_evaluation") {
    const { data: selectedDepartments } = await supabase.from("departments").select("id,slug").in("id", departmentIds);
    if (selectedDepartments?.length !== departmentIds.length || selectedDepartments.some((department) => department.slug !== "research-editorial")) {
      throw new Error("During Research and Evaluation, create Research & Editorial deliverables only.");
    }
  } else if (linkedIdea && linkedIdea.status !== "production") {
    throw new Error("This idea must be in Production before you can assign production deliverables.");
  }

  const { error } = await supabase.rpc("create_deliverable_with_department_assignments", {
    target_project_id: projectId,
    target_title: title,
    target_description: description,
    target_type: type,
    target_due_at: dueAt?.toISOString() ?? null,
    assigned_department_ids: departmentIds,
    assigned_specialist_department_ids: assignmentDepartmentIds,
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
  const externalUrlInput = String(formData.get("external_url") || "").trim();
  if (notes.length < 5) throw new Error("Describe the submitted work.");

  const [{ data: deliverable, error }, { data: assignments }] = await Promise.all([
    supabase.from("deliverables").select("id,current_version,owner_id,department_id").eq("id", id).single(),
    supabase.from("deliverable_contributors").select("department_id").eq("deliverable_id", id).eq("user_id", user.id),
  ]);
  if (error || !deliverable || (deliverable.owner_id !== user.id && !assignments?.length)) {
    throw new Error("You are not assigned to this deliverable.");
  }
  const assignmentDepartmentIds = [...new Set((assignments || []).map((assignment) => assignment.department_id))];
  const departmentIds = assignmentDepartmentIds.length ? assignmentDepartmentIds : [deliverable.department_id];
  const { data: assignedDepartments } = departmentIds.length
    ? await supabase.from("departments").select("slug").in("id", departmentIds)
    : { data: [] };
  const requiresExternalUrl = (assignedDepartments || []).some((department) => [
    "audiovisual-production", "graphic-design", "research-editorial", "strategy-development",
  ].includes(department.slug));
  if (requiresExternalUrl && !externalUrlInput) {
    throw new Error("Add the work link before submitting this deliverable.");
  }
  let externalUrl: string | null = null;
  if (externalUrlInput) {
    try {
      const parsedUrl = new URL(externalUrlInput);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("Unsupported URL protocol");
      externalUrl = parsedUrl.toString();
    } catch {
      throw new Error("Enter a valid HTTP or HTTPS link to the work.");
    }
  }
  const next = deliverable.current_version + 1;
  const { error: versionError } = await supabase.from("deliverable_versions").insert({
    deliverable_id: id, version_number: next, submitted_by: user.id, notes, external_url: externalUrl,
  });
  if (versionError) throw new Error(versionError.message);
  const { error: updateError } = await supabase.from("deliverables").update({ current_version: next, status: "submitted" }).eq("id", id);
  if (updateError) throw new Error(updateError.message);
  revalidatePath("/projects");
  revalidatePath("/tasks");
  revalidatePath("/");
  revalidatePath("/reviews");
}

export async function respondToAssignment(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const decision = String(formData.get("decision") || "");
  const note = String(formData.get("response_note") || "").trim();
  if (!id || !["accepted", "rejected"].includes(decision)) throw new Error("Choose whether to accept or reject this assignment.");
  if (note.length > 1000) throw new Error("Response note must be 1,000 characters or fewer.");
  const { error } = await supabase.rpc("respond_to_deliverable_assignment", {
    target_deliverable_id: id,
    target_decision: decision,
    target_response_note: note || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/projects");
  revalidatePath("/tasks");
  revalidatePath("/notifications");
  revalidatePath("/");
}
