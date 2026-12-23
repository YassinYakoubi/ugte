"use server";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  password: z.string().min(10).max(128),
});

export async function requestAccount(formData: FormData) {
  const parsed = registrationSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a valid name, email, and password of at least 10 characters." };

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !url) return { error: "Account registration is temporarily unavailable." };

  const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.name },
  });
  if (error) {
    if (/already registered|already exists|duplicate|already been registered/i.test(error.message)) {
      return { error: "An account with this email already exists. Sign in instead." };
    }
    return { error: "Could not submit the account request. Please try again." };
  }

  return { success: true };
}
