"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
export default function Login() {
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");const supabase=createClient();const {error}=await supabase.auth.signInWithPassword({email,password});if(error){setError(error.message);setBusy(false)}else location.href="/"}
 return <main className="min-h-screen grid place-items-center p-5"><form onSubmit={submit} className="panel w-full max-w-md p-8 space-y-5"><div className="text-2xl font-bold">UGTE<span className="accent">.</span></div><div><h1 className="text-xl font-semibold">Sign in</h1><p className="muted text-sm mt-1">Access your organization workspace.</p></div><label className="block text-sm">Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label><label className="block text-sm">Password<input required type="password" value={password} onChange={e=>setPassword(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label>{error&&<p className="text-sm text-red-400">{error}</p>}<button disabled={busy} className="w-full rounded-lg p-3 font-semibold text-black" style={{background:"var(--accent)"}}>{busy?"Signing in…":"Sign in"}</button><p className="text-sm muted">New here? <Link className="accent" href="/register">Create an account</Link></p></form></main>
}
