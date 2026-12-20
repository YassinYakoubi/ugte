"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      // Log for developer troubleshooting while keeping user-facing message generic
      console.error("Supabase password reset error:", error.message);
    }
    // Always display generic success message to prevent account enumeration
    setMessage("If an account with that email exists, we have sent a password reset link.");
    setBusy(false);
  }

  return (
    <main className="min-h-screen grid place-items-center p-5">
      <form onSubmit={submit} className="panel w-full max-w-md p-8 space-y-5">
        <div className="text-2xl font-bold">UGTE<span className="accent">.</span></div>
        <div>
          <h1 className="text-xl font-semibold">Reset your password</h1>
          <p className="muted text-sm mt-1">Enter your email address and we will send you a recovery link.</p>
        </div>
        <label className="block text-sm">
          Email
          <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{ borderColor: "var(--border)" }} />
        </label>
        {message && <p className="text-sm muted">{message}</p>}
        <button disabled={busy} className="w-full rounded-lg p-3 font-semibold text-black" style={{ background: "var(--accent)" }}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
        <p className="text-sm muted">Remembered your password? <Link className="accent" href="/login">Sign in</Link></p>
      </form>
    </main>
  );
}
