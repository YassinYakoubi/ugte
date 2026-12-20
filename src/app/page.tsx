import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { LayoutDashboard, Lightbulb, ListTodo, Users, ShieldCheck, ArrowUpRight, FolderKanban, Send, BarChart3, Bell } from "lucide-react";

const navigation = [
  {href:"/dashboard",label:"Overview",icon:LayoutDashboard},
  {href:"/ideas",label:"Ideas board",icon:Lightbulb},
  {href:"/tasks",label:"My tasks",icon:ListTodo},
  {href:"/organization",label:"Organization",icon:Users},
  {href:"/reviews",label:"Quality review",icon:ShieldCheck},\n  {href:"/projects",label:"Content projects",icon:FolderKanban},\n  {href:"/publications",label:"Publications",icon:Send},\n  {href:"/evaluations",label:"Evaluations",icon:BarChart3},\n  {href:"/notifications",label:"Notifications",icon:Bell}
];
export default async function Home() {
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const {data:profile} = await supabase.from("profiles").select("display_name").eq("id",user.id).maybeSingle();
  const {count:ideasCount} = await supabase.from("ideas").select("*",{count:"exact",head:true});
  const {count:submittedCount} = await supabase.from("ideas").select("*",{count:"exact",head:true}).eq("status","submitted");
  const {count:taskCount} = await supabase.from("tasks").select("*",{count:"exact",head:true}).eq("assignee_id",user.id).neq("status","completed");
  const {data:recent} = await supabase.from("ideas").select("id,title,status,created_at").order("created_at",{ascending:false}).limit(5);
  return <main className="min-h-screen flex">
    <aside className="hidden md:flex w-64 shrink-0 flex-col border-r p-5 gap-8" style={{borderColor:"var(--border)",background:"var(--surface)"}}>
      <div className="text-xl font-bold tracking-wide">UGTE<span className="accent">.</span><p className="text-xs muted font-normal mt-1">Organization workspace</p></div>
      <div className="text-[10px] uppercase tracking-[.2em] muted">Workspace</div>
      <nav className="grid gap-2">{navigation.map(({href,label,icon:Icon})=><Link key={href} href={href} className="flex gap-3 items-center px-3 py-2.5 rounded-lg hover:bg-white/5"><Icon size={17}/><span className="text-sm">{label}</span></Link>)}</nav>
      <div className="mt-auto text-xs muted">Central administration · Multi-campus</div>
    </aside>
    <section className="flex-1 min-w-0 p-6 md:p-10 max-w-7xl mx-auto w-full">
      <header className="flex justify-between items-center mb-10"><div><p className="muted text-sm">Workspace / Overview</p><h1 className="text-2xl font-semibold mt-2">Good evening, {profile?.display_name || user.email?.split("@")[0]}</h1><p className="muted text-sm mt-1">Here is what is happening across your organization.</p></div><form action="/auth/signout" method="post"><button className="text-sm border rounded-lg px-3 py-2" style={{borderColor:"var(--border)"}}>Sign out</button></form></header>
      <div className="grid sm:grid-cols-3 gap-4 mb-8">{[{label:"Total ideas",value:ideasCount},{label:"Awaiting review",value:submittedCount},{label:"My open tasks",value:taskCount}].map(x=><div className="panel p-5" key={x.label}><p className="muted text-sm">{x.label}</p><p className="text-3xl font-semibold mt-3">{x.value ?? "—"}</p></div>)}</div>
      <div className="panel p-5"><div className="flex justify-between items-center mb-5"><div><h2 className="font-semibold">Recently submitted ideas</h2><p className="muted text-sm mt-1">The shared organizational pipeline</p></div><Link className="accent text-sm flex gap-1 items-center" href="/ideas">Open board <ArrowUpRight size={15}/></Link></div>
      {recent?.length ? <div className="divide-y" style={{borderColor:"var(--border)"}}>{recent.map(i=><Link key={i.id} href={"/ideas/"+i.id} className="py-4 flex justify-between gap-4 items-center border-t" style={{borderColor:"var(--border)"}}><span className="text-sm">{i.title}</span><span className="muted text-xs">{i.status.replaceAll("_"," ")}</span></Link>)}</div>:<p className="muted text-sm py-8 text-center">No ideas have been submitted yet.</p>}</div>
      <div className="grid sm:grid-cols-2 gap-4 mt-5">{navigation.slice(1).map(({href,label,icon:Icon})=><Link href={href} key={href} className="panel p-4 flex items-center gap-3 hover:border-amber-400/50"><Icon className="accent" size={18}/><span className="text-sm">{label}</span><ArrowUpRight className="ml-auto muted" size={15}/></Link>)}</div>
    </section>
  </main>;
}
