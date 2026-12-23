"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function deleteProject(formData: FormData) {
  const id = formData.get("id");
  if (typeof id !== "string" || !id) throw new Error("Invalid project.");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in required.");
  const { error } = await supabase.rpc("moderator_delete_project", { target_project_id: id });
  if (error) throw new Error("Could not delete project. Check that you have moderator permissions.");
  revalidatePath("/");
  revalidatePath("/projects");
}
