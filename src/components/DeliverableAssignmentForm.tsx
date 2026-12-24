"use client";

import { useMemo, useState } from "react";
import { createDeliverable } from "@/app/projects/actions";
import { useTranslation } from "@/lib/LanguageContext";

type Project = { id: string; title: string; ideaStatus: string | null; campusIds: string[] };
type Department = { id: string; name: string; slug: string };
type Specialist = { id: string; name: string; scopes: { departmentId: string | null; campusId: string | null }[] };

const fieldClass = "w-full bg-transparent border rounded-lg p-2 text-sm";
const fieldStyle = { borderColor: "var(--border)" };

function assignmentKey(departmentId: string, specialistId: string) {
  return `${departmentId}|${specialistId}`;
}

export default function DeliverableAssignmentForm({ projects, departments, specialists }: {
  projects: Project[];
  departments: Department[];
  specialists: Specialist[];
}) {
  const { t } = useTranslation();
  const [projectId, setProjectId] = useState("");
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [specialistAssignments, setSpecialistAssignments] = useState<string[]>([]);
  const project = projects.find((item) => item.id === projectId);
  const researchStage = project?.ideaStatus === "research_and_evaluation";
  const productionStage = !project?.ideaStatus || project.ideaStatus === "production";
  const researchDepartmentId = departments.find((department) => department.slug === "research-editorial")?.id;
  const stageBlocked = Boolean(project && !researchStage && !productionStage);
  const linkRequired = departmentIds.some((departmentId) => {
    const slug = departments.find((department) => department.id === departmentId)?.slug;
    return ["audiovisual-production", "graphic-design", "research-editorial", "strategy-development"].includes(slug || "");
  });
  const eligibleByDepartment = useMemo(() => new Map(departmentIds.map((departmentId) => [
    departmentId,
    specialists.filter((specialist) => specialist.scopes.some((scope) =>
      (!scope.departmentId || scope.departmentId === departmentId) &&
      (!scope.campusId || Boolean(project?.campusIds.includes(scope.campusId)))),
    ),
  ])), [departmentIds, project, specialists]);

  function changeProject(nextId: string) {
    setProjectId(nextId);
    setSpecialistAssignments([]);
  }

  function toggleDepartment(departmentId: string) {
    if (stageBlocked || (researchStage && departmentId !== researchDepartmentId)) return;
    const next = departmentIds.includes(departmentId)
      ? departmentIds.filter((id) => id !== departmentId)
      : [...departmentIds, departmentId];
    setDepartmentIds(next);
    setSpecialistAssignments((current) => current.filter((assignment) => next.includes(assignment.split("|")[0])));
  }

  function toggleSpecialist(departmentId: string, specialistId: string) {
    const key = assignmentKey(departmentId, specialistId);
    setSpecialistAssignments((current) => current.includes(key)
      ? current.filter((assignment) => assignment !== key)
      : [...current, key]);
  }

  const everyDepartmentHasSpecialist = departmentIds.length > 0 && departmentIds.every((departmentId) =>
    specialistAssignments.some((assignment) => assignment.startsWith(`${departmentId}|`)));

  return (
    <form action={createDeliverable} className="grid gap-3 md:grid-cols-2">
      <select required name="project_id" value={projectId} onChange={(event) => changeProject(event.target.value)} className={fieldClass} style={fieldStyle}>
        <option value="">{t("Select project")}</option>
        {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      {project && <p className="md:col-span-2 rounded-lg border p-3 text-xs" style={fieldStyle}>{stageBlocked ? t("This project must reach Production before you can create production deliverables. Research & Evaluation moves to Selection automatically after Research & Editorial work is approved.") : researchStage ? t("This idea is in Research and Evaluation. Create Research & Editorial deliverables only; their approval advances the idea to Selection.") : t("This idea is in Production. Production deliverables can now be assigned across departments.")}</p>}
      <input required name="title" minLength={2} maxLength={180} placeholder={t("Deliverable title")} className={fieldClass} style={fieldStyle} />
      <input required name="deliverable_type" minLength={2} maxLength={100} placeholder={t("Type: script, carousel, reel…")} className={fieldClass} style={fieldStyle} />
      <input type="datetime-local" name="due_at" className={fieldClass} style={fieldStyle} />
      {linkRequired && <p className="md:col-span-2 rounded-lg border p-3 text-xs" style={fieldStyle}>{t("A work link will be required for this department assignment.")}</p>}
      <textarea name="description" maxLength={5000} placeholder={t("Description (optional)")} className={`${fieldClass} md:col-span-2`} style={fieldStyle} rows={2} />

      <fieldset className="md:col-span-2 border rounded-lg p-3" style={fieldStyle}>
        <legend className="px-1 text-xs font-medium">{t("Departments")}</legend>
        {departments.length ? <div className="flex flex-wrap gap-x-5 gap-y-2">
          {departments.map((department) => <label key={department.id} className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" name="department_ids" value={department.id} checked={departmentIds.includes(department.id)} disabled={stageBlocked || (researchStage && department.id !== researchDepartmentId)} onChange={() => toggleDepartment(department.id)} />
            {department.name}
          </label>)}
        </div> : <p className="muted text-xs">{t("No departments are available in your assignment scope.")}</p>}
      </fieldset>

      <fieldset className="md:col-span-2 border rounded-lg p-3" style={fieldStyle}>
        <legend className="px-1 text-xs font-medium">{t("Choose specialists for each department")}</legend>
        {!departmentIds.length ? <p className="muted text-xs">{t("Choose departments first.")}</p> :
          <div className="grid gap-3 sm:grid-cols-2">
            {departmentIds.map((departmentId) => {
              const department = departments.find((item) => item.id === departmentId);
              const eligible = eligibleByDepartment.get(departmentId) || [];
              return <section key={departmentId} className="min-w-0 rounded-lg border p-3" style={fieldStyle}>
                <h3 className="mb-2 text-sm font-semibold">{department?.name || t("Department")}</h3>
                {eligible.length ? <div className="grid gap-2">
                  {eligible.map((specialist) => {
                    const key = assignmentKey(departmentId, specialist.id);
                    return <label key={key} className="flex min-w-0 cursor-pointer items-start gap-2 rounded-md px-2 py-2 text-sm hover:bg-white/5">
                      <input className="mt-0.5 shrink-0" type="checkbox" name="specialist_assignments" value={key} checked={specialistAssignments.includes(key)} onChange={() => toggleSpecialist(departmentId, specialist.id)} />
                      <span className="min-w-0 flex-1 break-words">{specialist.name}</span>
                      <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] muted" style={fieldStyle}>{department?.name}</span>
                    </label>;
                  })}
                </div> : <p className="muted text-xs">{t("No eligible specialists are available for this department and project campus.")}</p>}
              </section>;
            })}
          </div>}
      </fieldset>
      <button disabled={!everyDepartmentHasSpecialist || stageBlocked} className="md:col-span-2 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: "var(--accent)" }}>{t("Create deliverable")}</button>
    </form>
  );
}
