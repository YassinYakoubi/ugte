"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/lib/LanguageContext";
export default function Login() {
 const { t, lang, setLang } = useTranslation();
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");const supabase=createClient();const {error}=await supabase.auth.signInWithPassword({email,password});if(error){setError(error.message);setBusy(false)}else location.href="/"}
 return <main className="min-h-screen grid place-items-center p-5"><form onSubmit={submit} className="panel w-full max-w-md p-8 space-y-5"><div className="flex justify-between items-center"><div className="text-2xl font-bold">UGTE<span className="accent">.</span></div><button type="button" onClick={()=>setLang(lang === "ar" ? "en" : "ar")} className="border rounded-lg px-3 py-1.5 text-xs" style={{borderColor:"var(--border)"}}>{lang === "ar" ? "English" : "العربية"}</button></div><div><h1 className="text-xl font-semibold">{t("Sign in")}</h1><p className="muted text-sm mt-1">{t("Access your organization workspace.")}</p></div><label className="block text-sm">{t("Email")}<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label><label className="block text-sm">{t("Password")}<input required type="password" value={password} onChange={e=>setPassword(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label>{error&&<p className="text-sm text-red-400">{error}</p>}<button disabled={busy} className="w-full rounded-lg p-3 font-semibold text-black" style={{background:"var(--accent)"}}>{busy?t("Signing in…"):t("Sign in")}</button><p className="text-sm muted">{t("New here?")} <Link className="accent" href="/register">{t("Create an account")}</Link></p></form></main>
}
