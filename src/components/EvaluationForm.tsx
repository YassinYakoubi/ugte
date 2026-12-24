"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/LanguageContext";

type ProjectOption = { id: string; title: string; eligible: boolean; reason: string };

export default function EvaluationForm({ projects, action }: {
  projects: ProjectOption[];
  action: (formData: FormData) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [projectId, setProjectId] = useState("");
  const selected = projects.find((project) => project.id === projectId);
  return <form action={action} className="grid gap-3 md:grid-cols-2">
    <select required name="project_id" value={projectId} onChange={(event) => setProjectId(event.target.value)} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }}>
      <option value="">{t("Select project")}</option>
      {projects.map((project) => <option key={project.id} value={project.id}>{project.title}{project.eligible ? "" : ` — ${t(project.reason)}`}</option>)}
    </select>
    <input name="reach" type="number" min="0" placeholder={t("Reach")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    <input name="engagement" type="number" min="0" placeholder={t("Engagement")} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    <textarea name="feedback" placeholder={t("Audience feedback")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    <textarea name="observations" placeholder={t("Observations")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    <textarea name="lessons_learned" placeholder={t("Lessons learned")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    <textarea name="recommendations" placeholder={t("Recommendations")} rows={2} className="bg-transparent border rounded-lg p-2 text-sm" style={{ borderColor: "var(--border)" }} />
    {selected && <p className={`md:col-span-2 rounded-lg border p-3 text-xs ${selected.eligible ? "text-emerald-300" : "text-amber-200"}`} style={{ borderColor: "var(--border)" }}>{t(selected.eligible ? "This project is ready for evaluation." : selected.reason)}</p>}
    <button disabled={!selected?.eligible} className="md:col-span-2 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: "var(--accent)" }}>{t("Save evaluation")}</button>
  </form>;
}
