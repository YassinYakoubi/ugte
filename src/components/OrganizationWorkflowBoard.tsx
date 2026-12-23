"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, ChevronDown, ChevronRight, CircleDot, Layers3, Maximize2, Minus, Plus, Search, X } from "lucide-react";
import { useTranslation } from "@/lib/LanguageContext";

export type WorkflowEvent = { at: string; actor: string; label: string };
export type WorkflowItem = {
  id: string;
  displayId: string;
  recordUrl: string;
  type: "idea" | "project";
  stage: string;
  altStatus?: "on_hold" | "rejected" | "cancelled";
  title: string;
  description: string;
  owner: string;
  department: string;
  campus: string;
  createdAt: string;
  deadline: string | null;
  priority: string;
  statusKey: "on_track" | "awaiting_review" | "needs_revision" | "overdue" | "blocked" | "on_hold" | "rejected" | "cancelled";
  statusLabel: string;
  progress: number | null;
  taskSummary: string;
  version: number | null;
  contributors: string[];
  relatedId: string | null;
  history: WorkflowEvent[];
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
const statusColor: Record<string, string> = {
  overdue: "border-red-400/30 bg-red-400/10 text-red-300", blocked: "border-red-400/30 bg-red-400/10 text-red-300",
  awaiting_review: "border-amber-400/30 bg-amber-400/10 text-amber-200", needs_revision: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  on_hold: "border-amber-400/30 bg-amber-400/10 text-amber-200", rejected: "border-red-400/30 bg-red-400/10 text-red-300",
  cancelled: "border-white/10 bg-white/5 text-white/60", on_track: "border-blue-400/20 bg-blue-400/10 text-blue-200",
};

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
  const [zoom, setZoom] = useState(100);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [focusedStage, setFocusedStage] = useState<string | null>(null);
  const [selected, setSelected] = useState<WorkflowItem | null>(null);
  const [showOther, setShowOther] = useState(false);
  const [altTab, setAltTab] = useState<string>("all");
  const [mobileStage, setMobileStage] = useState<string>(() => STAGES.find(stage => items.some(item => item.stage === stage.id))?.id || STAGES[0].id);

  const departments = useMemo(() => [...new Set(items.map(item => item.department).filter(Boolean))].sort(), [items]);
  const campuses = useMemo(() => [...new Set(items.map(item => item.campus).filter(Boolean))].sort(), [items]);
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
    if (search && !`${item.displayId} ${item.title} ${item.owner} ${item.department} ${item.campus}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())) return false;
    return true;
  }), [items, viewMode, department, campus, dateRange, statusFilter, attentionOnly, search, now]);
  const otherItems = items.filter(item => item.altStatus && (altTab === "all" || item.altStatus === altTab));
  const activeCount = filtered.filter(item => item.stage !== "completed").length;
  const attentionCount = filtered.filter(item => isOverdue(item, now) || item.statusKey === "blocked").length;
  const reviewCount = filtered.filter(item => item.stage === "quality_review" || item.statusKey === "awaiting_review").length;
  const overdueCount = filtered.filter(item => isOverdue(item, now)).length;
  const completedCount = filtered.filter(item => item.stage === "completed").length;
  const hasFilters = viewMode !== "all" || Boolean(search) || department !== "all" || campus !== "all" || dateRange !== "all" || statusFilter !== "all" || attentionOnly;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setSelected(null); setShowOther(false); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function resetFilters() {
    setViewMode("all"); setSearch(""); setDepartment("all"); setCampus("all"); setDateRange("all"); setStatusFilter("all"); setAttentionOnly(false);
  }

  const zoomDensity = zoom <= 75 ? "overview" : zoom >= 115 ? "detailed" : "normal";

  return <section className="workflow-shell panel w-full min-w-0 max-w-full overflow-hidden" aria-label={t("Organization workflow")}>
    <header className="border-b px-4 py-4 md:px-6" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0"><div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-md font-bold text-black" style={{ background: "var(--accent)" }}>U</span><h2 className="text-lg font-semibold">{t("Organization workflow")}</h2></div><p className="muted mt-1 text-xs">{t("Ideas move through selection into production, review, publication, and evaluation.")}</p></div>
        <div className="workflow-overview-actions flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}><CircleDot size={13} className="accent" />{activeCount} {t("active")}</span>
          <button type="button" onClick={() => setAttentionOnly(value => !value)} aria-pressed={attentionOnly} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${attentionOnly ? "text-red-200" : "text-red-300"}`} style={{ borderColor: "var(--border)", background: attentionOnly ? "rgba(248,113,113,.14)" : "transparent" }}><AlertTriangle size={14} />{attentionCount} {t("blocked / overdue")}</button>
          <div role="tablist" aria-label={t("Work type")} className="flex rounded-lg border p-1" style={{ borderColor: "var(--border)" }}>{(["all", "idea", "project"] as const).map(mode => <button key={mode} role="tab" aria-selected={viewMode === mode} onClick={() => setViewMode(mode)} className={`rounded-md px-3 py-1.5 text-xs ${viewMode === mode ? "text-black" : "muted"}`} style={viewMode === mode ? { background: "var(--accent)" } : undefined}>{t(mode === "all" ? "All work" : mode === "idea" ? "Ideas" : "Content projects")}</button>)}</div>
        </div>
      </div>
      <div className="workflow-filter-controls mt-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1 sm:max-w-xs"><Search size={15} className="muted absolute left-3 top-1/2 -translate-y-1/2"/><input aria-label={t("Search workflow items")} value={search} onChange={e => setSearch(e.target.value)} placeholder={t("Search title, ID, owner…")} className="w-full rounded-lg border bg-transparent py-2 pl-9 pr-3 text-xs outline-none" style={{ borderColor: "var(--border)" }}/></label>
        <select aria-label={t("Filter by department")} value={department} onChange={e => setDepartment(e.target.value)} className="rounded-lg border bg-transparent px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="all">{t("All departments")}</option>{departments.map(value => <option key={value}>{value}</option>)}</select>
        <select aria-label={t("Filter by campus")} value={campus} onChange={e => setCampus(e.target.value)} className="rounded-lg border bg-transparent px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="all">{t("All campuses")}</option>{campuses.map(value => <option key={value}>{value}</option>)}</select>
        <select aria-label={t("Filter by date")} value={dateRange} onChange={e => setDateRange(e.target.value)} className="rounded-lg border bg-transparent px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="all">{t("All dates")}</option><option value="7d">{t("Last 7 days")}</option><option value="30d">{t("Last 30 days")}</option><option value="quarter">{t("This quarter")}</option></select>
        <select aria-label={t("Filter by status")} value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border bg-transparent px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}><option value="all">{t("All statuses")}</option><option value="on_track">{t("On track")}</option><option value="awaiting_review">{t("Awaiting review")}</option><option value="needs_revision">{t("Needs revision")}</option><option value="overdue">{t("Overdue")}</option><option value="blocked">{t("Blocked")}</option></select>
        {hasFilters && <button type="button" onClick={resetFilters} className="accent px-2 py-2 text-xs">{t("Reset filters")}</button>}
      </div>
    </header>

    <div className="workflow-summary flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-6" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
      <div className="workflow-metric-list flex flex-wrap gap-x-5 gap-y-2 text-xs"><Metric label={t("Active ideas")} value={filtered.filter(i => i.type === "idea").length}/><Metric label={t("Active projects")} value={filtered.filter(i => i.type === "project" && i.stage !== "completed").length} accent/><Metric label={t("Awaiting review")} value={reviewCount}/><Metric label={t("Overdue")} value={overdueCount} alert/><Metric label={t("Completed")} value={completedCount} success/></div>
      <button type="button" onClick={() => setShowOther(true)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs" style={{ borderColor: "var(--border)" }}><Layers3 size={14}/> {t("Other statuses")} <span className="rounded px-1.5 py-0.5" style={{ background: "var(--elevated)" }}>{items.filter(i => i.altStatus).length}</span></button>
    </div>

    <div className="border-b px-4 py-2 md:hidden" style={{ borderColor: "var(--border)" }}><label className="sr-only" htmlFor="workflow-stage-mobile">{t("Select stage")}</label><select id="workflow-stage-mobile" value={mobileStage} onChange={e => setMobileStage(e.target.value)} className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }}>{STAGES.map(stage => <option key={stage.id} value={stage.id}>{t(stage.name)} ({filtered.filter(item => item.stage === stage.id).length})</option>)}</select></div>

    <div className="hidden items-center gap-1 overflow-x-auto border-b px-4 py-2 md:flex" style={{ borderColor: "var(--border)" }} aria-label={t("Workflow stage navigation")}>{STAGES.map(stage => <button key={stage.id} onClick={() => { setFocusedStage(stage.id); document.getElementById(`workflow-stage-${stage.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); }} className="shrink-0 rounded-md px-2.5 py-1.5 text-xs hover:bg-white/5"><span className="muted">{t(stage.name)}</span><span className="accent ml-2">{filtered.filter(item => item.stage === stage.id).length}</span></button>)}{focusedStage && <button onClick={() => setFocusedStage(null)} className="ml-auto shrink-0 rounded-md px-2.5 py-1.5 text-xs accent">{t("Clear focus ×")}</button>}</div>

    <div className="workflow-viewport overflow-x-auto p-3 md:p-4" style={{ background: "var(--bg)" }}>
      <div className="workflow-board flex w-max items-stretch gap-3" data-density={zoomDensity} style={{ transform: `scale(${zoom / 100})`, transformOrigin: "top left" }}>
        {STAGES.map((stage, index) => {
          const stageItems = filtered.filter(item => item.stage === stage.id);
          const isCollapsed = collapsed.includes(stage.id);
          const isFaded = focusedStage !== null && focusedStage !== stage.id;
          return <section key={stage.id} id={`workflow-stage-${stage.id}`} data-stage-id={stage.id} aria-label={`${t(stage.name)}, ${stageItems.length} ${t("items")}`} className={`workflow-stage min-w-0 flex-col rounded-xl border transition-opacity ${mobileStage === stage.id ? "flex" : "hidden md:flex"} ${isCollapsed ? "workflow-stage-collapsed" : ""} ${isFaded ? "opacity-40" : ""}`} style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
            <header className="flex items-start justify-between gap-2 border-b p-3" style={{ borderColor: "var(--border)" }}><div className="min-w-0"><p className="muted text-[10px] uppercase tracking-wider">{t(stage.phase)}</p><h3 className="mt-1 truncate text-sm font-semibold">{t(stage.name)}</h3><p className="muted mt-1 line-clamp-2 text-[10px]">{t(stage.description)}</p></div><div className="flex shrink-0 items-center gap-1"><span className="rounded-md px-2 py-1 text-xs" style={{ background: "var(--elevated)" }}>{stageItems.length}</span><button type="button" onClick={() => setFocusedStage(focusedStage === stage.id ? null : stage.id)} className="muted rounded p-1 hover:bg-white/5" title={t("Focus this stage")}><Maximize2 size={13}/></button><button type="button" onClick={() => setCollapsed(value => isCollapsed ? value.filter(id => id !== stage.id) : [...value, stage.id])} className="muted rounded p-1 hover:bg-white/5" title={t(isCollapsed ? "Expand stage" : "Collapse stage")}>{isCollapsed ? <ChevronRight size={14}/> : <ChevronDown size={14}/>}</button></div></header>
            {!isCollapsed && <div className="workflow-stage-items flex flex-col gap-2 overflow-y-auto p-2">{stageItems.length ? stageItems.map(item => <WorkflowCard key={`${item.type}-${item.id}`} item={item} density={zoomDensity} now={now} onOpen={() => setSelected(item)}/>) : <p className="muted rounded-lg border border-dashed p-4 text-center text-xs" style={{ borderColor: "var(--border)" }}>{t("No work in this stage")}</p>}</div>}
            {index < STAGES.length - 1 && <span aria-hidden="true" className="workflow-stage-arrow">→</span>}
          </section>;
        })}
      </div>
    </div>

    <div className="workflow-controls sticky bottom-2 z-10 mx-auto mb-2 hidden items-center gap-2 rounded-xl border px-2 py-1.5 shadow-xl md:flex" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
      {([65, 100, 125] as const).map(value => <button key={value} type="button" onClick={() => setZoom(value)} className={`rounded-md px-2 py-1 text-[11px] ${zoomDensity === (value === 65 ? "overview" : value === 125 ? "detailed" : "normal") ? "text-black" : "muted"}`} style={zoomDensity === (value === 65 ? "overview" : value === 125 ? "detailed" : "normal") ? { background: "var(--accent)" } : undefined}>{t(value === 65 ? "Overview" : value === 100 ? "Normal" : "Detailed")}</button>)}
      <span className="muted px-1 text-xs">│</span><button aria-label={t("Zoom out")} onClick={() => setZoom(value => Math.max(55, value - 10))} className="muted rounded p-1 hover:bg-white/5"><Minus size={15}/></button><span className="w-10 text-center font-mono text-xs">{zoom}%</span><button aria-label={t("Zoom in")} onClick={() => setZoom(value => Math.min(140, value + 10))} className="muted rounded p-1 hover:bg-white/5"><Plus size={15}/></button><button onClick={() => { setZoom(65); setFocusedStage(null); }} className="muted ml-1 rounded px-2 py-1 text-xs hover:bg-white/5">{t("Fit")}</button><button onClick={() => { setZoom(100); setFocusedStage(null); }} className="muted rounded px-2 py-1 text-xs hover:bg-white/5">{t("Reset")}</button>
    </div>

    {showOther && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setShowOther(false); }}><section role="dialog" aria-modal="true" aria-labelledby="other-work-title" className="panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden"><header className="flex items-center justify-between border-b p-4" style={{ borderColor: "var(--border)" }}><div><h3 id="other-work-title" className="font-semibold">{t("Other statuses")}</h3><p className="muted mt-1 text-xs">{t("On hold, rejected, and canceled work stays outside the forward workflow.")}</p></div><button aria-label={t("Close other statuses")} onClick={() => setShowOther(false)} className="muted rounded p-2 hover:bg-white/5"><X size={17}/></button></header><div className="flex gap-2 border-b p-3" style={{ borderColor: "var(--border)" }}>{["all", ...ALT_STATUSES].map(tab => <button key={tab} onClick={() => setAltTab(tab)} className={`rounded-lg px-3 py-2 text-xs ${altTab === tab ? "text-black" : "muted"}`} style={altTab === tab ? { background: "var(--accent)" } : undefined}>{tab === "all" ? `${t("All")} (${items.filter(i => i.altStatus).length})` : `${t(tab.replaceAll("_", " "))} (${items.filter(i => i.altStatus === tab).length})`}</button>)}</div><div className="flex flex-col gap-2 overflow-y-auto p-3">{otherItems.map(item => <button key={`${item.type}-${item.id}`} onClick={() => { setSelected(item); setShowOther(false); }} className="rounded-lg border p-3 text-left hover:border-amber-400/60" style={{ borderColor: "var(--border)" }}><span className="accent font-mono text-[11px]">{item.displayId}</span><span className="ml-2 text-xs font-medium">{item.title}</span><p className="muted mt-1 line-clamp-2 text-xs">{item.description}</p></button>)}{!otherItems.length && <p className="muted p-8 text-center text-sm">{t("No items in this status.")}</p>}</div></section></div>}

    {selected && <><button aria-label={t("Close item details")} className="fixed inset-0 z-40 cursor-default bg-black/40" onClick={() => setSelected(null)}/><aside role="dialog" aria-modal="true" aria-labelledby="workflow-drawer-title" className="panel fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-hidden rounded-none border-y-0 border-r-0 shadow-2xl"><header className="border-b p-4" style={{ borderColor: "var(--border)" }}><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="accent font-mono text-xs">{selected.displayId}</span><span className="muted rounded border px-2 py-0.5 text-[10px]" style={{ borderColor: "var(--border)" }}>{t(selected.type === "idea" ? "Idea" : "Content project")}</span></div><h3 id="workflow-drawer-title" className="mt-3 font-semibold">{selected.title}</h3><span className={`mt-2 inline-flex rounded px-2 py-1 text-[10px] ${statusColor[selected.statusKey]}`}>{t(selected.statusLabel)}</span></div><button aria-label={t("Close details")} onClick={() => setSelected(null)} className="muted rounded p-2 hover:bg-white/5"><X size={17}/></button></div><p className="muted mt-3 text-xs">{t("Last activity:")} {selected.history[0] ? dateLabel(selected.history[0].at) : dateLabel(selected.createdAt)}</p></header><div className="flex-1 space-y-5 overflow-y-auto p-4"><section><h4 className="muted mb-2 text-xs font-semibold uppercase tracking-wider">{t("Description")}</h4><p className="whitespace-pre-wrap text-sm leading-6">{selected.description || t("No description provided.")}</p></section><dl className="grid grid-cols-2 gap-3 rounded-xl border p-3 text-xs" style={{ borderColor: "var(--border)", background: "var(--bg)" }}><Detail label={t("Current stage")} value={selected.altStatus ? selected.altStatus.replaceAll("_", " ") : STAGES.find(stage => stage.id === selected.stage)?.name || "—"}/><Detail label={t("Priority")} value={selected.priority}/><Detail label={t("Department")} value={selected.department || "Unassigned"}/><Detail label={t("Campus")} value={selected.campus || "Organization wide"}/><Detail label={t("Created")} value={dateLabel(selected.createdAt)}/><Detail label={t(selected.type === "idea" ? "Target review" : "Deadline")} value={dateLabel(selected.deadline)}/>{selected.type === "project" && <><Detail label={t("Progress")} value={selected.taskSummary}/><Detail label={t("Current version")} value={selected.version ? `v${selected.version}` : t("No submissions")}/></>}</dl><section><h4 className="muted mb-2 text-xs font-semibold uppercase tracking-wider">{t("Owner and contributors")}</h4><p className="text-sm">{selected.owner || t("Unassigned")}</p>{selected.contributors.length > 0 && <p className="muted mt-1 text-xs">{t("Also contributing:")} {selected.contributors.join(", ")}</p>}</section>{selected.relatedId && <section className="rounded-lg border p-3" style={{ borderColor: "var(--border)" }}><h4 className="muted text-xs">{t("Lifecycle lineage")}</h4><p className="mt-1 text-sm">{t(selected.type === "project" ? "Originating idea" : "Content project")}: <span className="accent font-mono text-xs">{selected.relatedId}</span></p></section>}<section><h4 className="muted mb-3 text-xs font-semibold uppercase tracking-wider">{t("Lifecycle timeline")}</h4><ol className="space-y-3 border-l pl-4" style={{ borderColor: "var(--border)" }}>{selected.history.length ? selected.history.map((event, index) => <li key={`${event.at}-${index}`} className="relative"><span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full" style={{ background: "var(--accent)" }}/><p className="muted text-[10px]">{new Date(event.at).toLocaleString()} · {event.actor}</p><p className="mt-0.5 text-xs">{event.label}</p></li>) : <li className="muted text-xs">{t("No workflow history recorded.")}</li>}</ol></section></div><footer className="border-t p-4" style={{ borderColor: "var(--border)" }}><Link href={selected.recordUrl} className="inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-black" style={{ background: "var(--accent)" }}>{t("Open full record")} <ArrowRight size={15}/></Link></footer></aside></>}
  </section>;
}

function Metric({ label, value, accent, alert, success }: { label: string; value: number; accent?: boolean; alert?: boolean; success?: boolean }) {
  return <span className="workflow-metric inline-flex items-center gap-2"><span className="muted">{label}</span><b className={alert ? "text-red-300" : success ? "text-green-300" : accent ? "accent" : ""}>{value}</b></span>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="muted">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>; }

function WorkflowCard({ item, density, now, onOpen }: { item: WorkflowItem; density: "overview" | "normal" | "detailed"; now: number; onOpen: () => void }) {
  const { t } = useTranslation();
  const statusKey = isOverdue(item, now) ? "overdue" : item.statusKey;
  const label = t(statusKey === "overdue" ? "Overdue" : item.statusLabel);
  return <button type="button" onClick={onOpen} className="workflow-card flex w-full flex-col gap-2 rounded-lg border p-3 text-left transition-colors hover:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
    <div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><span className={`h-2 w-2 shrink-0 rounded-full ${item.priority === "high" || item.priority === "urgent" ? "bg-red-400" : item.priority === "normal" ? "bg-amber-400" : "bg-white/30"}`}/><span className="accent truncate font-mono text-[10px]">{item.displayId}</span></span><span className={`shrink-0 rounded px-2 py-1 text-[9px] ${statusColor[statusKey]}`}>{label}</span></div>
    <div><h4 className="line-clamp-2 text-xs font-semibold leading-5">{item.title}</h4>{density !== "overview" && <p className="muted mt-1 line-clamp-2 text-[10px]">{item.type === "project" && item.relatedId ? `From ${item.relatedId} · ` : ""}{item.description}</p>}</div>
    {item.type === "project" && item.progress !== null && density !== "overview" && <div><div className="muted mb-1 flex justify-between text-[9px]"><span>{item.taskSummary}</span><span>{item.progress}%</span></div><div className="h-1 overflow-hidden rounded bg-white/10"><span className="block h-full rounded" style={{ width: `${item.progress}%`, background: "var(--accent)" }}/></div></div>}
    {density === "detailed" && <p className="muted truncate text-[10px]">{item.campus || t("Organization wide")}{item.version ? ` · v${item.version}` : ""}</p>}
    {density !== "overview" && <div className="muted flex items-center justify-between gap-2 border-t pt-2 text-[10px]" style={{ borderColor: "var(--border)" }}><span className="truncate">{item.owner || t("Unassigned")}</span><span className="shrink-0">{t(item.type === "idea" ? dateLabel(item.createdAt) : dateLabel(item.deadline))}</span></div>}
  </button>;
}
