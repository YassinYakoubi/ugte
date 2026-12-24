"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { AlertTriangle, ArrowRight, CircleDot, Layers3, Maximize2, Minimize2, Minus, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { useTranslation } from "@/lib/LanguageContext";
import { useBoardCamera } from "./useBoardCamera";

export type WorkflowEvent = { at: string; actor: string; label: string };
export type WorkflowItem = {
  id: string; displayId: string; recordUrl: string; type: "idea" | "project"; stage: string;
  altStatus?: "on_hold" | "rejected" | "cancelled";
  title: string; description: string; owner: string; department: string; campus: string;
  createdAt: string; deadline: string | null; priority: string;
  statusKey: "on_track" | "awaiting_review" | "needs_revision" | "overdue" | "blocked" | "on_hold" | "rejected" | "cancelled";
  statusLabel: string; progress: number | null; taskSummary: string; version: number | null;
  contributors: string[]; relatedId: string | null; history: WorkflowEvent[];
};

const STAGES = [
  { id: "idea_intake", name: "Idea Intake", phase: "Ideas", description: "New proposals awaiting initial triage" },
  { id: "selection", name: "Selection", phase: "Ideas", description: "Assessment and approval decisions" },
  { id: "production", name: "Production", phase: "Content projects", description: "Tasks, deliverables, and versioning" },
  { id: "quality_review", name: "Quality Review", phase: "Content projects", description: "Version specific peer and lead review" },
  { id: "publication", name: "Publication", phase: "Content projects", description: "Readiness and release scheduling" },
  { id: "evaluation", name: "Evaluation", phase: "Content projects", description: "Post release performance and impact" },
  { id: "completed", name: "Completed", phase: "Content projects", description: "Published and evaluated work" },
] as const;

const ALT_STATUSES = ["on_hold", "rejected", "cancelled"] as const;
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "No deadline";
const isOverdue = (item: WorkflowItem, now: number) => Boolean(item.deadline && new Date(item.deadline).getTime() < now && item.stage !== "completed");
const red = "border-red-400/30 bg-red-400/10 text-red-300";
const amber = "border-amber-400/30 bg-amber-400/10 text-amber-200";
const statusColor: Record<string, string> = {
  overdue: red, blocked: red, rejected: red, awaiting_review: amber, needs_revision: amber, on_hold: amber,
  cancelled: "border-white/10 bg-white/5 text-white/60", on_track: "border-blue-400/20 bg-blue-400/10 text-blue-200",
};
const line = { borderColor: "var(--border)" };
const control = "min-h-9 rounded-lg border bg-transparent px-3 text-xs";
const iconButton = "flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/5";

export default function OrganizationWorkflowBoard({ items, asOf }: { items: WorkflowItem[]; asOf: string }) {
  const { t } = useTranslation();
  const now = new Date(asOf).getTime();
  const [viewMode, setViewMode] = useState<"all" | "idea" | "project">("all");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [campus, setCampus] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [selected, setSelected] = useState<WorkflowItem | null>(null);
  const [showOther, setShowOther] = useState(false);
  const [altTab, setAltTab] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  const departments = useMemo(() => [...new Set(items.map(i => i.department).filter(Boolean))].sort(), [items]);
  const campuses = useMemo(() => [...new Set(items.map(i => i.campus).filter(Boolean))].sort(), [items]);
  const filtered = useMemo(() => items.filter(item => {
    if (item.altStatus) return false;
    if (viewMode !== "all" && item.type !== viewMode) return false;
    if (department !== "all" && item.department !== department) return false;
    if (campus !== "all" && item.campus !== campus) return false;
    const days = (now - new Date(item.createdAt).getTime()) / 86400000;
    if (dateRange === "7d" && days > 7) return false;
    if (dateRange === "30d" && days > 30) return false;
    if (dateRange === "quarter" && days > 92) return false;
    const key = isOverdue(item, now) ? "overdue" : item.statusKey;
    if (statusFilter !== "all" && key !== statusFilter) return false;
    if (attentionOnly && key !== "overdue" && key !== "blocked") return false;
    return !search || `${item.displayId} ${item.title} ${item.owner} ${item.department} ${item.campus}`.toLocaleLowerCase().includes(search.toLocaleLowerCase());
  }), [items, viewMode, department, campus, dateRange, statusFilter, attentionOnly, search, now]);

  const cam = useBoardCamera(`${filtered.map(i => i.id).join()}|${fullScreen}`);
  const far = cam.view.k < 0.45;
  const otherItems = items.filter(i => i.altStatus && (altTab === "all" || i.altStatus === altTab));
  const activeCount = filtered.filter(i => i.stage !== "completed").length;
  const overdueCount = filtered.filter(i => isOverdue(i, now)).length;
  const attentionCount = filtered.filter(i => isOverdue(i, now) || i.statusKey === "blocked").length;
  const reviewCount = filtered.filter(i => i.stage === "quality_review" || i.statusKey === "awaiting_review").length;
  const hasFilters = viewMode !== "all" || Boolean(search) || department !== "all" || campus !== "all" || dateRange !== "all" || statusFilter !== "all" || attentionOnly;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setSelected(null); setShowOther(false); setFullScreen(false); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function resetFilters() {
    setViewMode("all"); setSearch(""); setDepartment("all"); setCampus("all"); setDateRange("all"); setStatusFilter("all"); setAttentionOnly(false);
  }

  return <section ref={cam.shellRef} aria-label={t("Organization workflow")} className={`panel flex w-full min-w-0 max-w-full flex-col overflow-hidden ${fullScreen ? "fixed inset-0 z-30 rounded-none" : ""}`} style={{ height: fullScreen ? "100dvh" : cam.height }}>
    <header className="shrink-0 border-b px-3 py-2 md:px-6 md:py-3" style={{ ...line, background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-base font-semibold md:text-lg">{t("Organization workflow")}</h2><p className="muted hidden text-xs md:block">{t("Ideas move through selection into production, review, publication, and evaluation.")}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`${control} inline-flex items-center gap-2`} style={line}><CircleDot size={13} className="accent"/>{activeCount} {t("active")}</span>
          <button type="button" onClick={() => setAttentionOnly(v => !v)} aria-pressed={attentionOnly} className={`${control} inline-flex items-center gap-2 text-red-300`} style={{ ...line, background: attentionOnly ? "rgba(248,113,113,.14)" : "transparent" }}><AlertTriangle size={14}/>{attentionCount} {t("blocked / overdue")}</button>
          <div role="group" aria-label={t("Work type")} className="flex rounded-lg border p-1" style={line}>{(["all", "idea", "project"] as const).map(mode => <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)} className={`rounded-md px-3 py-1.5 text-xs ${viewMode === mode ? "text-black" : "muted"}`} style={viewMode === mode ? { background: "var(--accent)" } : undefined}>{t(mode === "all" ? "All work" : mode === "idea" ? "Ideas" : "Content projects")}</button>)}</div>
          <button type="button" onClick={() => setShowFilters(v => !v)} aria-expanded={showFilters} className={`${control} inline-flex items-center gap-2 md:hidden`} style={line}><SlidersHorizontal size={14}/>{t("Filters")}{hasFilters ? " •" : ""}</button>
        </div>
      </div>
      <div className={`${showFilters ? "flex" : "hidden"} mt-2 flex-wrap items-center gap-2 md:flex`}>
        <label className="relative min-w-52 flex-1 sm:max-w-xs"><Search size={15} className="muted absolute left-3 top-1/2 -translate-y-1/2"/><input aria-label={t("Search workflow items")} value={search} onChange={e => setSearch(e.target.value)} placeholder={t("Search title, ID, owner…")} className={`${control} w-full pl-9`} style={line}/></label>
        <select aria-label={t("Filter by department")} value={department} onChange={e => setDepartment(e.target.value)} className={control} style={line}><option value="all">{t("All departments")}</option>{departments.map(v => <option key={v}>{v}</option>)}</select>
        <select aria-label={t("Filter by campus")} value={campus} onChange={e => setCampus(e.target.value)} className={control} style={line}><option value="all">{t("All campuses")}</option>{campuses.map(v => <option key={v}>{v}</option>)}</select>
        <select aria-label={t("Filter by date")} value={dateRange} onChange={e => setDateRange(e.target.value)} className={control} style={line}><option value="all">{t("All dates")}</option><option value="7d">{t("Last 7 days")}</option><option value="30d">{t("Last 30 days")}</option><option value="quarter">{t("This quarter")}</option></select>
        <select aria-label={t("Filter by status")} value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={control} style={line}><option value="all">{t("All statuses")}</option><option value="on_track">{t("On track")}</option><option value="awaiting_review">{t("Awaiting review")}</option><option value="needs_revision">{t("Needs revision")}</option><option value="overdue">{t("Overdue")}</option><option value="blocked">{t("Blocked")}</option></select>
        {hasFilters && <button type="button" onClick={resetFilters} className="accent px-2 py-2 text-xs">{t("Reset filters")}</button>}
      </div>
    </header>

    <div className="flex shrink-0 items-center justify-between gap-3 border-b px-3 py-1.5 md:px-6" style={line}>
      <div className="flex min-w-0 gap-x-5 overflow-x-auto whitespace-nowrap text-xs">
        <Metric label={t("Active ideas")} value={filtered.filter(i => i.type === "idea" && i.stage !== "completed").length}/>
        <Metric label={t("Active projects")} value={filtered.filter(i => i.type === "project" && i.stage !== "completed").length} tone="accent"/>
        <Metric label={t("Awaiting review")} value={reviewCount}/>
        <Metric label={t("Overdue")} value={overdueCount} tone="text-red-300"/>
        <Metric label={t("Completed")} value={filtered.length - activeCount} tone="text-green-300"/>
      </div>
      <button type="button" onClick={() => setShowOther(true)} className={`${control} inline-flex shrink-0 items-center gap-2`} style={line}><Layers3 size={14}/>{t("Other statuses")} {items.filter(i => i.altStatus).length}</button>
    </div>

    <nav className="flex shrink-0 gap-1 overflow-x-auto border-b px-2 py-1" style={line} aria-label={t("Workflow stage navigation")}>{STAGES.map(stage => <button key={stage.id} type="button" onClick={() => cam.focusStage(stage.id)} className="min-h-9 shrink-0 rounded-md px-2.5 text-xs hover:bg-white/5"><span className="muted">{t(stage.name)}</span><span className="accent ml-2">{filtered.filter(i => i.stage === stage.id).length}</span></button>)}</nav>

    <div className="relative min-h-0 flex-1" style={{ background: "var(--bg)" }}>
      <div ref={cam.viewportRef} {...cam.handlers} dir="ltr" tabIndex={0} aria-label={t("Workflow board. Drag to move, pinch or use the buttons to zoom.")} className="absolute inset-0 cursor-grab select-none overflow-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 active:cursor-grabbing" style={{ touchAction: "none", backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)", backgroundSize: `${Math.max(14, 28 * cam.view.k)}px ${Math.max(14, 28 * cam.view.k)}px`, backgroundPosition: `${cam.view.x}px ${cam.view.y}px` }}>
        <div ref={cam.boardRef} className={`absolute left-0 top-0 flex w-max items-stretch gap-8 ${cam.animate ? "transition-transform duration-300 motion-reduce:transition-none" : ""}`} style={{ transformOrigin: "0 0", transform: `translate(${cam.view.x}px, ${cam.view.y}px) scale(${cam.view.k})`, minHeight: cam.minBoardHeight, "--inv": 1 / cam.view.k } as CSSProperties}>
          {STAGES.map((stage, index) => {
            const stageItems = filtered.filter(i => i.stage === stage.id);
            const alerts = stageItems.filter(i => isOverdue(i, now) || i.statusKey === "blocked").length;
            return <section key={stage.id} data-stage-id={stage.id} aria-label={`${t(stage.name)}, ${stageItems.length} ${t("items")}`} className="relative flex w-64 flex-col rounded-xl border" style={{ ...line, background: "var(--surface)" }}>
              <header className="border-b p-3" style={line}><p className="muted text-[11px]">{t(stage.phase)}</p><h3 className="mt-1 flex justify-between gap-2 text-sm font-semibold"><span>{t(stage.name)}</span><span className="accent">{stageItems.length}</span></h3><p className="muted mt-1 text-[11px]">{t(stage.description)}</p></header>
              <div className={`flex flex-col gap-2 p-2 ${far ? "invisible" : ""}`}>{stageItems.length ? stageItems.map(item => <WorkflowCard key={`${item.type}-${item.id}`} item={item} now={now} onOpen={() => setSelected(item)}/>) : <p className="muted rounded-lg border border-dashed p-4 text-center text-xs" style={line}>{t("No work in this stage")}</p>}</div>
              {far && <button type="button" onClick={() => cam.focusStage(stage.id)} className="absolute inset-0 flex flex-col items-center rounded-xl pt-[20%] font-semibold" style={{ background: "var(--surface)", gap: "calc(10px * var(--inv))" }}>
                <span className="accent" style={{ fontSize: "calc(18px * var(--inv))" }}>{stageItems.length}</span>
                <span style={{ fontSize: "calc(13px * var(--inv))", writingMode: "vertical-rl" }}>{t(stage.name)}</span>
                {alerts > 0 && <span className="text-red-300" style={{ fontSize: "calc(12px * var(--inv))" }}>!{alerts}</span>}
              </button>}
              {index < STAGES.length - 1 && <span aria-hidden="true" className="muted absolute -right-6 top-6">→</span>}
            </section>;
          })}
        </div>
      </div>

      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border p-1 shadow-xl" style={{ ...line, background: "var(--surface)", marginBottom: "env(safe-area-inset-bottom, 0px)" }}>
        <button type="button" aria-label={t("Zoom out")} onClick={() => cam.zoomBy(1 / 1.3)} className={iconButton}><Minus size={16}/></button>
        <span className="w-11 text-center font-mono text-xs">{Math.round(cam.view.k * 100)}%</span>
        <button type="button" aria-label={t("Zoom in")} onClick={() => cam.zoomBy(1.3)} className={iconButton}><Plus size={16}/></button>
        <button type="button" onClick={cam.fit} className="h-10 rounded-lg px-3 text-xs hover:bg-white/5">{t("Fit")}</button>
        <button type="button" aria-label={t(fullScreen ? "Exit full screen" : "Full screen")} onClick={() => setFullScreen(v => !v)} className={iconButton}>{fullScreen ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
      </div>
    </div>

    {showOther && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setShowOther(false); }}><section role="dialog" aria-modal="true" aria-labelledby="other-work-title" className="panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden"><header className="flex items-center justify-between border-b p-4" style={line}><div><h3 id="other-work-title" className="font-semibold">{t("Other statuses")}</h3><p className="muted mt-1 text-xs">{t("On hold, rejected, and canceled work stays outside the forward workflow.")}</p></div><button aria-label={t("Close other statuses")} onClick={() => setShowOther(false)} className="muted rounded p-2 hover:bg-white/5"><X size={17}/></button></header><div className="flex flex-wrap gap-2 border-b p-3" style={line}>{["all", ...ALT_STATUSES].map(tab => <button key={tab} onClick={() => setAltTab(tab)} className={`rounded-lg px-3 py-2 text-xs ${altTab === tab ? "text-black" : "muted"}`} style={altTab === tab ? { background: "var(--accent)" } : undefined}>{tab === "all" ? `${t("All")} (${items.filter(i => i.altStatus).length})` : `${t(tab.replaceAll("_", " "))} (${items.filter(i => i.altStatus === tab).length})`}</button>)}</div><div className="flex flex-col gap-2 overflow-y-auto p-3">{otherItems.map(item => <button key={`${item.type}-${item.id}`} onClick={() => { setSelected(item); setShowOther(false); }} className="rounded-lg border p-3 text-left hover:border-amber-400/60" style={line}><span className="accent font-mono text-[11px]">{item.displayId}</span><span className="ml-2 text-xs font-medium">{item.title}</span><p className="muted mt-1 line-clamp-2 text-xs">{item.description}</p></button>)}{!otherItems.length && <p className="muted p-8 text-center text-sm">{t("No items in this status.")}</p>}</div></section></div>}

    {selected && <><button aria-label={t("Close item details")} className="fixed inset-0 z-40 cursor-default bg-black/40" onClick={() => setSelected(null)}/><aside role="dialog" aria-modal="true" aria-labelledby="workflow-drawer-title" className="panel fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-hidden rounded-none border-y-0 border-r-0 shadow-2xl">
      <header className="border-b p-4" style={line}><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="accent font-mono text-xs">{selected.displayId}</span><span className="muted rounded border px-2 py-0.5 text-[10px]" style={line}>{t(selected.type === "idea" ? "Idea" : "Content project")}</span></div><h3 id="workflow-drawer-title" className="mt-3 font-semibold">{selected.title}</h3><span className={`mt-2 inline-flex rounded px-2 py-1 text-[10px] ${statusColor[selected.statusKey]}`}>{t(selected.statusLabel)}</span></div><button aria-label={t("Close details")} onClick={() => setSelected(null)} className="muted rounded p-2 hover:bg-white/5"><X size={17}/></button></div><p className="muted mt-3 text-xs">{t("Last activity:")} {dateLabel(selected.history[0]?.at ?? selected.createdAt)}</p></header>
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <section><h4 className="muted mb-2 text-xs font-semibold">{t("Description")}</h4><p className="whitespace-pre-wrap text-sm leading-6">{selected.description || t("No description provided.")}</p></section>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border p-3 text-xs" style={{ ...line, background: "var(--bg)" }}><Detail label={t("Current stage")} value={selected.altStatus ? selected.altStatus.replaceAll("_", " ") : STAGES.find(s => s.id === selected.stage)?.name || "—"}/><Detail label={t("Priority")} value={selected.priority}/><Detail label={t("Department")} value={selected.department || "Unassigned"}/><Detail label={t("Campus")} value={selected.campus || "Organization wide"}/><Detail label={t("Created")} value={dateLabel(selected.createdAt)}/><Detail label={t(selected.type === "idea" ? "Target review" : "Deadline")} value={dateLabel(selected.deadline)}/>{selected.type === "project" && <><Detail label={t("Progress")} value={selected.taskSummary}/><Detail label={t("Current version")} value={selected.version ? `v${selected.version}` : t("No submissions")}/></>}</dl>
        <section><h4 className="muted mb-2 text-xs font-semibold">{t("Owner and contributors")}</h4><p className="text-sm">{selected.owner || t("Unassigned")}</p>{selected.contributors.length > 0 && <p className="muted mt-1 text-xs">{t("Also contributing:")} {selected.contributors.join(", ")}</p>}</section>
        {selected.relatedId && <section className="rounded-lg border p-3" style={line}><h4 className="muted text-xs">{t("Lifecycle lineage")}</h4><p className="mt-1 text-sm">{t(selected.type === "project" ? "Originating idea" : "Content project")}: <span className="accent font-mono text-xs">{selected.relatedId}</span></p></section>}
        <section><h4 className="muted mb-3 text-xs font-semibold">{t("Lifecycle timeline")}</h4><ol className="space-y-3 border-l pl-4" style={line}>{selected.history.length ? selected.history.map((event, i) => <li key={`${event.at}-${i}`} className="relative"><span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full" style={{ background: "var(--accent)" }}/><p className="muted text-[10px]">{new Date(event.at).toLocaleString()} · {event.actor}</p><p className="mt-0.5 text-xs">{event.label}</p></li>) : <li className="muted text-xs">{t("No workflow history recorded.")}</li>}</ol></section>
      </div>
      <footer className="border-t p-4" style={line}><Link href={selected.recordUrl} className="inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Open full record")} <ArrowRight size={15}/></Link></footer>
    </aside></>}
  </section>;
}

function Metric({ label, value, tone = "" }: { label: string; value: number; tone?: string }) {
  return <span className="inline-flex items-center gap-2"><span className="muted">{label}</span><b className={tone}>{value}</b></span>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="muted">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>; }

function WorkflowCard({ item, now, onOpen }: { item: WorkflowItem; now: number; onOpen: () => void }) {
  const { t } = useTranslation();
  const statusKey = isOverdue(item, now) ? "overdue" : item.statusKey;
  return <button type="button" onClick={onOpen} className="flex w-full flex-col gap-2 rounded-lg border p-3 text-left transition hover:-translate-y-0.5 hover:border-amber-400/60 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 motion-reduce:transform-none" style={{ ...line, background: "var(--bg)" }}>
    <div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><span className={`h-2 w-2 shrink-0 rounded-full ${item.priority === "high" || item.priority === "urgent" ? "bg-red-400" : item.priority === "normal" ? "bg-amber-400" : "bg-white/30"}`}/><span className="accent truncate font-mono text-[10px]">{item.displayId}</span></span><span className={`shrink-0 rounded px-2 py-1 text-[9px] ${statusColor[statusKey]}`}>{t(statusKey === "overdue" ? "Overdue" : item.statusLabel)}</span></div>
    <div><h4 className="line-clamp-2 text-xs font-semibold leading-5">{item.title}</h4><p className="muted mt-1 line-clamp-2 text-[10px]">{item.type === "project" && item.relatedId ? `From ${item.relatedId} · ` : ""}{item.description}</p></div>
    {item.type === "project" && item.progress !== null && <div><div className="muted mb-1 flex justify-between text-[9px]"><span>{item.taskSummary}</span><span>{item.progress}%</span></div><div className="h-1 overflow-hidden rounded bg-white/10"><span className="block h-full rounded" style={{ width: `${item.progress}%`, background: "var(--accent)" }}/></div></div>}
    <p className="muted truncate text-[10px]">{item.campus || t("Organization wide")}{item.version ? ` · v${item.version}` : ""}</p>
    <div className="muted flex items-center justify-between gap-2 border-t pt-2 text-[10px]" style={line}><span className="truncate">{item.owner || t("Unassigned")}</span><span className="shrink-0">{t(dateLabel(item.type === "idea" ? item.createdAt : item.deadline))}</span></div>
  </button>;
}
