"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/LanguageContext";

type EligibleProject = {
  id: string;
  title: string;
  eligible: boolean;
  reason: string;
  deliverables: { id: string; title: string }[];
};

export default function PublicationScheduleForm({ projects, action }: {
  projects: EligibleProject[];
  action: (formData: FormData) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [projectId, setProjectId] = useState("");
  const project = projects.find((item) => item.id === projectId);
  return <form action={action} className="grid gap-3 md:grid-cols-4">
    <select required name="project_id" value={projectId} onChange={(event) => setProjectId(event.target.value)} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
      <option value="">{t("Select project")}</option>
      {projects.map((item) => <option key={item.id} value={item.id}>{item.title}{item.eligible ? "" : ` — ${t(item.reason)}`}</option>)}
    </select>
    <select required name="deliverable_id" disabled={!project?.eligible} className="bg-transparent border rounded-lg p-2 text-sm disabled:opacity-50" style={{ borderColor: "var(--border)" }}>
      <option value="">{t("Select approved deliverable")}</option>
      {project?.deliverables.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select>
    <input name="channel" required placeholder={t("Instagram, TikTok…")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    <input name="scheduled_at" type="datetime-local" className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    {project && <p className={`md:col-span-4 rounded-lg border p-3 text-xs ${project.eligible ? "text-emerald-300" : "text-amber-200"}`} style={{ borderColor: "var(--border)" }}>{t(project.eligible ? "This project is ready for publication." : project.reason)}</p>}
    <button disabled={!project?.eligible} className="md:col-span-4 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: "var(--accent)" }}>{t("Create schedule")}</button>
  </form>;
}
