"use client";

import { useMemo, useState } from "react";
import { createDeliverable } from "@/app/projects/actions";
import { useTranslation } from "@/lib/LanguageContext";

type Project = { id: string; title: string; campusIds: string[] };
type Department = { id: string; name: string };
type Specialist = { id: string; name: string; scopes: { departmentId: string | null; campusId: string | null }[] };

const fieldClass = "w-full bg-transparent border rounded-lg p-2 text-sm";
const fieldStyle = { borderColor: "var(--border)" };

export default function DeliverableAssignmentForm({ projects, departments, specialists }: {
  projects: Project[];
  departments: Department[];
  specialists: Specialist[];
}) {
  const { t } = useTranslation();
  const [projectId, setProjectId] = useState("");
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [specialistIds, setSpecialistIds] = useState<string[]>([]);
  const project = projects.find((item) => item.id === projectId);
  const eligibleSpecialists = useMemo(() => specialists.filter((specialist) =>
    departmentIds.length > 0 && departmentIds.every((departmentId) => specialist.scopes.some((scope) =>
      (!scope.departmentId || scope.departmentId === departmentId) &&
      (!scope.campusId || Boolean(project?.campusIds.includes(scope.campusId)))))),
  [departmentIds, project, specialists]);

  function changeProject(nextId: string) {
    setProjectId(nextId);
    setSpecialistIds([]);
  }
  function toggleDepartment(departmentId: string) {
    const next = departmentIds.includes(departmentId)
      ? departmentIds.filter((id) => id !== departmentId)
      : [...departmentIds, departmentId];
    setDepartmentIds(next);
    setSpecialistIds((current) => current.filter((id) => {
      const specialist = specialists.find((item) => item.id === id);
      return Boolean(specialist && next.length && next.every((depId) => specialist.scopes.some((scope) =>
        (!scope.departmentId || scope.departmentId === depId) &&
        (!scope.campusId || Boolean(project?.campusIds.includes(scope.campusId))))));
    }));
  }

  return (
    <form action={createDeliverable} className="grid md:grid-cols-2 gap-3">
      <select required name="project_id" value={projectId} onChange={(event) => changeProject(event.target.value)} className={fieldClass} style={fieldStyle}>
        <option value="">{t("Select project")}</option>
        {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      <input required name="title" minLength={2} maxLength={180} placeholder={t("Deliverable title")} className={fieldClass} style={fieldStyle} />
      <input required name="deliverable_type" minLength={2} maxLength={100} placeholder={t("Type: script, carousel, reel…")} className={fieldClass} style={fieldStyle} />
      <input type="datetime-local" name="due_at" className={fieldClass} style={fieldStyle} />
      <textarea name="description" maxLength={5000} placeholder={t("Description (optional)")} className={`${fieldClass} md:col-span-2`} style={fieldStyle} rows={2} />

      <fieldset className="md:col-span-2 border rounded-lg p-3" style={fieldStyle}>
        <legend className="px-1 text-xs font-medium">{t("Departments")}</legend>
        {departments.length ? <div className="flex flex-wrap gap-x-5 gap-y-2">
          {departments.map((department) => <label key={department.id} className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" name="department_ids" value={department.id} checked={departmentIds.includes(department.id)} onChange={() => toggleDepartment(department.id)} />
            {department.name}
          </label>)}
        </div> : <p className="muted text-xs">{t("No departments are available in your assignment scope.")}</p>}
      </fieldset>

      <fieldset className="md:col-span-2 border rounded-lg p-3" style={fieldStyle}>
        <legend className="px-1 text-xs font-medium">{t("Specialists (select one or more)")}</legend>
        {!departmentIds.length ? <p className="muted text-xs">{t("Choose departments first.")}</p> : eligibleSpecialists.length ?
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {eligibleSpecialists.map((specialist) => <label key={specialist.id} className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="specialist_ids" value={specialist.id} checked={specialistIds.includes(specialist.id)} onChange={() => setSpecialistIds((current) => current.includes(specialist.id) ? current.filter((id) => id !== specialist.id) : [...current, specialist.id])} />
              {specialist.name}
            </label>)}
        </div> : <p className="muted text-xs">{t("No active Production Specialists have roles covering every selected department and project campus.")}</p>}
      </fieldset>
      <button disabled={!departmentIds.length || !specialistIds.length} className="md:col-span-2 justify-self-start rounded-lg px-4 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: "var(--accent)" }}>{t("Create deliverable")}</button>
    </form>
  );
}
