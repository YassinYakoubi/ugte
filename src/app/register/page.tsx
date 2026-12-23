"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/lib/LanguageContext";
import { requestAccount } from "./actions";
export default function Register() {
 const router = useRouter();
 const { t, lang, setLang } = useTranslation();
 const [name,setName]=useState("");const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [message,setMessage]=useState("");const [submitted,setSubmitted]=useState(false);const [busy,setBusy]=useState(false);
 useEffect(() => {
  let active = true;
  const supabase = createClient();
  supabase.auth.getUser().then(({ data: { user } }) => {
   if (active && user) router.replace("/dashboard");
  });
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
   if (session?.user) router.replace("/dashboard");
  });
  return () => { active = false; subscription.unsubscribe(); };
 }, [router]);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage("");const data=new FormData();data.set("name",name);data.set("email",email);data.set("password",password);const result=await requestAccount(data);if(result.error){setMessage(t(result.error))}else{setSubmitted(true);setPassword("")}setBusy(false)}
 if(submitted)return <main className="min-h-screen grid place-items-center p-5"><section className="panel w-full max-w-md p-8 space-y-5 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-full border text-xl text-emerald-400" style={{borderColor:"var(--border)"}}>✓</div><h1 className="text-xl font-semibold">{t("Registration request received")}</h1><p className="muted text-sm leading-6">{t("Your account is waiting for approval from a moderator or Super Admin. You cannot access the platform until it is approved.")}</p><p className="text-sm">{t("You can try signing in later. If approval is still pending, we will tell you to wait.")}</p><Link href="/login" className="block w-full rounded-lg p-3 font-semibold text-black" style={{background:"var(--accent)"}}>{t("Go to sign in")}</Link></section></main>;
 return <main className="min-h-screen grid place-items-center p-5"><form onSubmit={submit} className="panel w-full max-w-md p-8 space-y-5"><div className="flex justify-between items-center"><div className="text-2xl font-bold">UGTE<span className="accent">.</span></div><button type="button" onClick={()=>setLang(lang === "ar" ? "en" : "ar")} className="border rounded-lg px-3 py-1.5 text-xs" style={{borderColor:"var(--border)"}}>{lang === "ar" ? "English" : "العربية"}</button></div><div><h1 className="text-xl font-semibold">{t("Create your account")}</h1><p className="muted text-sm mt-1">{t("Submit an account request for moderator or Super Admin approval.")}</p></div><label className="block text-sm">{t("Full name")}<input required value={name} onChange={e=>setName(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label><label className="block text-sm">{t("Email")}<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label><label className="block text-sm">{t("Password")}<input required minLength={10} type="password" value={password} onChange={e=>setPassword(e.target.value)} className="block w-full mt-2 rounded-lg p-3 bg-transparent border" style={{borderColor:"var(--border)"}}/></label>{message&&<p className="text-sm muted">{message}</p>}<button disabled={busy} className="w-full rounded-lg p-3 font-semibold text-black" style={{background:"var(--accent)"}}>{busy?t("Creating…"):t("Create account")}</button><p className="text-sm muted">{t("Already registered?")} <a className="accent" href="/login">{t("Sign in")}</a></p></form></main>
}
