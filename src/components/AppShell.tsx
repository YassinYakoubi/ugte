"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/lib/LanguageContext";
import { LayoutDashboard, Lightbulb, ListTodo, Users, ShieldCheck, FolderKanban, Send, BarChart3, Bell, Menu, X, Languages, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import FooterLogo from "@/components/FooterLogo";
import GlobalNotificationBar from "@/components/GlobalNotificationBar";
import type { WorkspaceAccess } from "@/lib/workspaceAccess";

export default function AppShell({ children, workspaceAccess }: { children: React.ReactNode; workspaceAccess: WorkspaceAccess }) {
  const { lang, setLang, t } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const pathname = usePathname();

  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isAuthPage) {
    return <div className="min-h-screen">{children}</div>;
  }

  if (!workspaceAccess.accountApproved && pathname !== "/pending-approval") {
    return <main className="min-h-screen grid place-items-center p-6"><section className="panel max-w-lg p-8 text-center"><h1 className="text-xl font-semibold">{t("Account awaiting approval")}</h1><p className="muted mt-3 text-sm">{t("Your account is pending approval by an administrator or moderator. You can access the platform after approval.")}</p><form action="/auth/signout" method="post" className="mt-6"><button className="border rounded-lg px-4 py-2 text-sm" style={{borderColor:"var(--border)"}}>{t("Sign out")}</button></form></section></main>;
  }

  const navItems = [
    { href: "/dashboard", labelKey: "overview", icon: LayoutDashboard },
    ...(workspaceAccess.ideas ? [{ href: "/ideas", labelKey: "ideasBoard", icon: Lightbulb }] : []),
    ...(workspaceAccess.tasks ? [{ href: "/tasks", labelKey: "myTasks", icon: ListTodo }] : []),
    { href: "/organization", labelKey: "organization", icon: Users },
    ...(workspaceAccess.reviews ? [{ href: "/reviews", labelKey: "qualityReview", icon: ShieldCheck }] : []),
    ...(workspaceAccess.projects ? [{ href: "/projects", labelKey: "contentProjects", icon: FolderKanban }] : []),
    ...(workspaceAccess.publications ? [{ href: "/publications", labelKey: "publications", icon: Send }] : []),
    ...(workspaceAccess.evaluations ? [{ href: "/evaluations", labelKey: "evaluations", icon: BarChart3 }] : []),
    { href: "/notifications", labelKey: "notifications", icon: Bell },
  ];

  return (
    <div className="app-shell min-h-dvh w-full min-w-0 flex flex-col md:flex-row">
      {/* Mobile Header with Sandwich Menu */}
      <header className="md:hidden flex items-center justify-between p-4 border-b bg-[var(--surface,#141721)] sticky top-0 z-30" style={{ borderColor: "var(--border)" }}>
        <div className="flex items-center gap-2.5">
          <Image src="/logo.webp" alt="UGTE Logo" width={32} height={32} className="rounded-lg object-cover shadow" />
          <span className="text-lg font-bold">UGTE<span className="text-amber-400">.</span></span>
        </div>
        <button onClick={() => setMobileOpen(!mobileOpen)} className="p-2 rounded-lg border" style={{ borderColor: "var(--border)" }}>
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex">
          <div className="w-72 bg-[var(--surface,#141721)] p-5 flex flex-col gap-6 h-full border-r shadow-2xl" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Image src="/logo.webp" alt="UGTE Logo" width={34} height={34} className="rounded-xl object-cover" />
                <span className="text-xl font-bold">UGTE<span className="text-amber-400">.</span></span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-1"><X size={20} /></button>
            </div>
            <div className="text-[10px] uppercase tracking-[.2em] muted">{t("workspace")}</div>
            <nav className="grid gap-1 overflow-y-auto flex-1">
              {navItems.map(({ href, labelKey, icon: Icon }) => {
                const active = pathname === href || (href === "/dashboard" && pathname === "/");
                return (
                  <Link key={href} href={href === "/dashboard" ? "/" : href} onClick={() => setMobileOpen(false)} className={`flex gap-3 items-center px-3 py-2.5 rounded-lg text-sm transition-colors ${active ? "bg-amber-400/10 text-amber-400 font-semibold" : "hover:bg-white/5"}`}>
                    <Icon size={17} />
                    <span>{t(labelKey)}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="pt-4 border-t flex flex-col gap-3" style={{ borderColor: "var(--border)" }}>
              <button onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="flex items-center justify-between w-full px-3 py-2 rounded-lg border text-xs" style={{ borderColor: "var(--border)" }}>
                <span className="flex items-center gap-2"><Languages size={15} /> {lang === "ar" ? "English" : "العربية"}</span>
                <span className="muted font-mono">{lang.toUpperCase()}</span>
              </button>
              <form action="/auth/signout" method="post">
                <button className="w-full text-center text-xs border rounded-lg py-2" style={{ borderColor: "var(--border)" }}>{t("signOut")}</button>
              </form>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Desktop Sidebar (Always present, logo next to UGTE word) */}
      {desktopSidebarOpen && <aside className="hidden md:flex w-64 shrink-0 flex-col gap-6 border-r p-5 transition-[width] duration-200 sticky top-0 h-dvh overflow-y-auto" style={{ borderColor: "var(--border)", background: "var(--surface,#141721)" }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <Image src="/logo.webp" alt="UGTE Logo" width={38} height={38} className="shrink-0 rounded-xl object-cover shadow-md" />
            <div className="min-w-0"><div className="truncate text-xl font-bold tracking-wide">UGTE<span className="text-amber-400">.</span></div><p className="muted truncate text-[11px] font-normal">{t("Organization workspace")}</p></div>
          </div>
          <button type="button" onClick={() => setDesktopSidebarOpen(false)} aria-label={t("Close sidebar")} title={t("Close sidebar")} className="muted shrink-0 rounded-lg border p-2 hover:bg-white/5" style={{ borderColor: "var(--border)" }}><PanelLeftClose size={17}/></button>
        </div>
        <div className="muted text-[10px] uppercase tracking-[.2em]">{t("workspace")}</div>
        <nav className="grid flex-1 gap-1">
          {navItems.map(({ href, labelKey, icon: Icon }) => {
            const active = pathname === href || (href === "/dashboard" && pathname === "/");
            return <Link key={href} href={href === "/dashboard" ? "/" : href} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${active ? "bg-amber-400/10 font-semibold text-amber-400" : "hover:bg-white/5"}`}><Icon size={17}/><span>{t(labelKey)}</span></Link>;
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <button onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors hover:bg-white/5" style={{ borderColor: "var(--border)" }}><span className="flex items-center gap-2"><Languages size={15}/> {lang === "ar" ? "English" : "العربية"}</span><span className="muted font-mono">{lang.toUpperCase()}</span></button>
          <div className="muted text-xs">{t("centralAdmin")}</div>
        </div>
      </aside>}

      {/* Main Content Area + Footer Logo */}
      <div className="flex min-h-dvh w-full min-w-0 flex-1 flex-col">
        {!desktopSidebarOpen && <div className="hidden items-center border-b px-3 py-2 md:flex" style={{ borderColor: "var(--border)" }}><button type="button" onClick={() => setDesktopSidebarOpen(true)} aria-label={t("Open sidebar")} title={t("Open sidebar")} className="muted inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs hover:bg-white/5" style={{ borderColor: "var(--border)" }}><PanelLeftOpen size={16}/> {t("Open workspace menu")}</button></div>}
        <main className="w-full min-w-0 flex-1">
          {children}
        </main>
        <FooterLogo />
      </div>
      <GlobalNotificationBar userId={workspaceAccess.userId} initialNotifications={workspaceAccess.initialNotifications} initialUnreadCount={workspaceAccess.unreadNotificationCount} />
    </div>
  );
}
