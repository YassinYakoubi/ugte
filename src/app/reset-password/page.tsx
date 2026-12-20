"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPassword() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setHasSession(true);
      } else {
        const hash = window.location.hash;
        if (hash && hash.includes("type=recovery")) {
          setHasSession(true);
        } else {
          setHasSession(false);
        }
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) {
        setHasSession(true);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setBusy(false);
    } else {
      setSuccess("Password successfully updated! Redirecting to login…");
      setBusy(false);
      setTimeout(() => {
        router.push("/login");
      }, 2000);
    }
  }

  if (hasSession === null) {
    return (
      <main className="min-h-screen grid place-items-center p-5">
        <div className="panel w-full max-w-md p-8 text-center muted text-sm">
          Verifying recovery session…
        </div>
      </main>
    );
  }

  if (hasSession === false) {
    return (
      <main className="min-h-screen grid place-items-center p-5">
        <div className="panel w-full max-w-md p-8 space-y-4 text-center">
          <h1 className="text-xl font-semibold text-red-400">Invalid or Expired Link</h1>
          <p className="muted text-sm">This password reset link is invalid or has expired. Please request a new one.</p>
          <Link href="/forgot-password" className="inline-block rounded-lg px-4 py-2 font-semibold text-black text-sm" style={{ background: "var(--accent)" }}>
            Request new reset link
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen grid place-items-center p-5">
      <form onSubmit={submit} className="panel w-full max-w-md p-8 space-y-5">
        <div className="text-2xl font-bold">UGTE<span className="accent">.</span></div>
        <div>
          <h1 className="text-xl font-semibold">Set new password</h1>
          <p className="muted text-sm mt-1">Please enter your new password below.</p>
        </div>
        <label className="block text-sm">
          New password
          <input required minLength={8} type="password" value={password} onChange={e => setPassword(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{ borderColor: "var(--border)" }} />
        </label>
        <label className="block text-sm">
          Confirm new password
          <input required minLength={8} type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{ borderColor: "var(--border)" }} />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        {success && <p className="text-sm text-emerald-400">{success}</p>}
        <button disabled={busy || !!success} className="w-full rounded-lg p-3 font-semibold text-black" style={{ background: "var(--accent)" }}>
          {busy ? "Updating…" : "Update password"}
        </button>
        <p className="text-sm muted">Back to <Link className="accent" href="/login">Sign in</Link></p>
      </form>
    </main>
  );
}
