/* eslint-disable @typescript-eslint/no-explicit-any */
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import OrganizationWorkflowBoard, { type WorkflowItem } from "@/components/OrganizationWorkflowBoard";
import { getServerLanguage } from "@/lib/serverLanguage";
import { requireApprovedAccount } from "@/lib/workspaceAccess";
import LoadingScreen from "@/components/LoadingScreen";

function workflowStage(status: string | null | undefined) {
  if (status === "research_and_evaluation") return "research_and_evaluation";
  if (status === "selection") return "selection";
  if (status === "production" || status === "quality_review" || status === "publication" || status === "evaluation" || status === "completed") return status;
  return "idea_intake";
}

function displayId(prefix: "IDEA" | "PRJ", id: string) {
  return `${prefix}-${id.replaceAll("-", "").slice(0, 6).toUpperCase()}`;
}

function buildWorkflowItems(data: {
  ideas: any[]; projects: any[]; tasks: any[]; deliverables: any[]; publications: any[];
  evaluations: any[]; transitions: any[]; ideaCampuses: any[]; profiles: any[]; departments: any[]; campuses: any[];
}): WorkflowItem[] {
  const names = new Map(data.profiles.map(profile => [profile.id, profile.display_name || "Member"]));
  const departmentNames = new Map(data.departments.map(department => [department.id, department.name]));
  const campusNames = new Map(data.campuses.map(campus => [campus.id, campus.name]));
  const campusesByIdea = new Map<string, string[]>();
  for (const entry of data.ideaCampuses) campusesByIdea.set(entry.idea_id, [...(campusesByIdea.get(entry.idea_id) || []), campusNames.get(entry.campus_id) || ""]);
  const transitionsByIdea = new Map<string, any[]>();
  for (const transition of data.transitions) transitionsByIdea.set(transition.idea_id, [...(transitionsByIdea.get(transition.idea_id) || []), transition]);
  const tasksByProject = new Map<string, any[]>();
  const tasksByIdea = new Map<string, any[]>();
  for (const task of data.tasks) {
    if (task.project_id) tasksByProject.set(task.project_id, [...(tasksByProject.get(task.project_id) || []), task]);
    if (task.idea_id) tasksByIdea.set(task.idea_id, [...(tasksByIdea.get(task.idea_id) || []), task]);
  }
  const deliverablesByProject = new Map<string, any[]>();
  for (const deliverable of data.deliverables) deliverablesByProject.set(deliverable.project_id, [...(deliverablesByProject.get(deliverable.project_id) || []), deliverable]);
  const publicationsByProject = new Map<string, any[]>();
  for (const publication of data.publications) publicationsByProject.set(publication.project_id, [...(publicationsByProject.get(publication.project_id) || []), publication]);
  const evaluationsByProject = new Map<string, any[]>();
  for (const evaluation of data.evaluations) evaluationsByProject.set(evaluation.project_id, [...(evaluationsByProject.get(evaluation.project_id) || []), evaluation]);

  const result: WorkflowItem[] = [];
  const ideasWithProject = new Set(data.projects.map(project => project.idea_id).filter(Boolean));
  for (const idea of data.ideas) {
    const status = idea.status || "submitted";
    if (!["submitted", "research_and_evaluation", "selection", "production", "quality_review", "publication", "evaluation", "completed", "on_hold", "rejected", "cancelled"].includes(status)) continue;
    // Once production creates its project, show the project as the single lifecycle card.
    // If a legacy or partially migrated idea has no project, keep the idea visible at its actual stage.
    if (ideasWithProject.has(idea.id)) continue;
    const linkedTasks = tasksByIdea.get(idea.id) || [];
    const currentTransitions = transitionsByIdea.get(idea.id) || [];
    const altStatus = ["on_hold", "rejected", "cancelled"].includes(status) ? status as "on_hold" | "rejected" | "cancelled" : undefined;
    const stage = altStatus ? "other" : workflowStage(status);
    const statusLabel = altStatus ? altStatus.replaceAll("_", " ") : status === "selection" ? "Awaiting selection" : status === "research_and_evaluation" ? "In research" : status === "production" || status === "quality_review" || status === "publication" || status === "evaluation" || status === "completed" ? `${status.replaceAll("_", " ")} · project linkage missing` : "Submitted";
    const statusKey = altStatus || (status === "selection" || status === "quality_review" ? "awaiting_review" : "on_track");
    result.push({
      id: idea.id, displayId: displayId("IDEA", idea.id), recordUrl: `/ideas/${idea.id}`, type: "idea", stage,
      altStatus, title: idea.title, description: idea.description || "", owner: names.get(idea.created_by) || "Member",
      department: departmentNames.get(idea.assigned_department_id) || "", campus: (campusesByIdea.get(idea.id) || []).filter(Boolean).join(", "), createdAt: idea.created_at,
      deadline: linkedTasks.map((task: any) => task.due_at).filter(Boolean).sort()[0] || null,
      priority: idea.priority || "normal", statusKey: statusKey as WorkflowItem["statusKey"], statusLabel,
      progress: null, taskSummary: "", version: null, contributors: [], relatedId: null,
      history: currentTransitions.map((event: any) => ({ at: event.created_at, actor: names.get(event.changed_by) || "Member", label: `${event.from_status || "Created"} → ${event.to_status}${event.reason ? ` · ${event.reason}` : ""}` })),
    });
  }

  for (const project of data.projects) {
    const origin = data.ideas.find(idea => idea.id === project.idea_id);
    const tasks = tasksByProject.get(project.id) || [];
    const deliverables = deliverablesByProject.get(project.id) || [];
    const publications = publicationsByProject.get(project.id) || [];
    const evaluations = evaluationsByProject.get(project.id) || [];
    const taskStatuses = tasks.map((task: any) => task.status);
    const deliverableStatuses = deliverables.map((deliverable: any) => deliverable.status);
    const pubStatuses = publications.map((publication: any) => publication.status);
    const status = project.status || "in_progress";
    const originStatus = origin?.status;
    // The linked idea can still read "production" after its project advances.
    // Prefer the latest downstream work state so submitted deliverables move
    // the board card into review as soon as the version is submitted.
    let stage = status === "completed" || originStatus === "completed" ? "completed" : workflowStage(originStatus);
    const hasSubmittedWork = deliverableStatuses.some((value: string) => value === "submitted" || value === "in_review");
    if (stage !== "completed" && (originStatus === "research_and_evaluation" || originStatus === "production") && hasSubmittedWork) {
      stage = "quality_review";
    } else if (stage !== "completed" && !originStatus) {
      const pendingPublication = pubStatuses.some((value: string) => value === "planned" || value === "scheduled");
      if (pendingPublication && deliverableStatuses.length && deliverableStatuses.every((value: string) => value === "approved")) stage = "publication";
      else if (pubStatuses.includes("published") && !pendingPublication) stage = "evaluation";
      else if (hasSubmittedWork) stage = "quality_review";
      else stage = "production";
    }
    const altStatus = origin && ["on_hold", "rejected", "cancelled"].includes(originStatus) ? originStatus as "on_hold" | "rejected" | "cancelled" : undefined;
    if (altStatus) stage = "other";
    const currentTransitions = origin ? transitionsByIdea.get(origin.id) || [] : [];
    const completedTasks = taskStatuses.filter((value: string) => value === "completed").length;
    const totalWork = tasks.length + deliverables.length;
    const completedWork = completedTasks + deliverables.filter((item: any) => ["approved", "published"].includes(item.status)).length;
    const progress = totalWork ? Math.round(completedWork / totalWork * 100) : null;
    const dueDates = [...tasks.map((task: any) => task.due_at), ...deliverables.map((item: any) => item.due_at)].filter(Boolean).sort();
    const contributorIds = [...new Set(deliverables.map((item: any) => item.owner_id).filter((id: string) => id && id !== project.created_by))];
    let statusKey: WorkflowItem["statusKey"] = "on_track";
    if (altStatus) statusKey = altStatus;
    else if (taskStatuses.includes("blocked")) statusKey = "blocked";
    else if (deliverableStatuses.some((value: string) => value === "revision_requested" || value === "rejected")) statusKey = "needs_revision";
    else if (stage === "quality_review" || stage === "selection") statusKey = "awaiting_review";
    const projectHistory = [
      { at: project.created_at, actor: "System", label: "Content project created from approved idea" },
      ...currentTransitions.map((event: any) => ({ at: event.created_at, actor: names.get(event.changed_by) || "Member", label: `${event.from_status || "Created"} → ${event.to_status}${event.reason ? ` · ${event.reason}` : ""}` })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    result.push({
      id: project.id, displayId: displayId("PRJ", project.id), recordUrl: "/projects", type: "project", stage, altStatus,
      title: project.title, description: project.description || origin?.description || "", owner: names.get(project.created_by) || "Member",
      department: departmentNames.get(origin?.assigned_department_id) || departmentNames.get(deliverables[0]?.department_id) || "",
      campus: campusNames.get(tasks.find((task: any) => task.campus_id)?.campus_id) || "", createdAt: project.created_at,
      deadline: dueDates[0] || null, priority: origin?.priority || "normal", statusKey, statusLabel: altStatus ? altStatus.replaceAll("_", " ") : stage === "completed" ? "Completed" : stage === "research_and_evaluation" ? "Research and evaluation" : stage === "selection" ? "Awaiting selection" : stage === "production" ? "In production" : stage === "quality_review" ? "Awaiting review" : stage === "publication" ? "Ready to publish" : stage === "evaluation" ? evaluations.length ? "Evaluation recorded" : "Published · evaluation due" : status.replaceAll("_", " "),
      progress, taskSummary: tasks.length ? `${completedTasks}/${tasks.length} tasks` : `${deliverables.filter((item: any) => ["approved", "published"].includes(item.status)).length}/${deliverables.length} deliverables`,
      version: deliverables.reduce((max: number, item: any) => Math.max(max, Number(item.current_version) || 0), 0) || null,
      contributors: contributorIds.map(id => names.get(id) || "Contributor"), relatedId: origin ? displayId("IDEA", origin.id) : null, history: projectHistory,
    });
  }
  return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function HomeContent() {
  await requireApprovedAccount();
  const { t } = await getServerLanguage();
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [ideasResult, projectsResult, tasksResult, deliverablesResult, publicationsResult, evaluationsResult, transitionsResult, ideaCampusesResult, profilesResult, departmentsResult, campusesResult] = await Promise.all([
    supabase.from("ideas").select("id,title,description,status,priority,created_at,created_by,assigned_department_id").is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
    supabase.from("projects").select("id,idea_id,title,description,status,created_by,created_at,completed_at").order("created_at", { ascending: false }).limit(500),
    supabase.from("tasks").select("project_id,idea_id,due_at,status,assignee_id,campus_id,department_id").limit(1000),
    supabase.from("deliverables").select("project_id,owner_id,due_at,status,current_version,department_id").limit(1000),
    supabase.from("publications").select("project_id,status,published_at,scheduled_at").limit(1000),
    supabase.from("performance_evaluations").select("project_id,created_at").limit(1000),
    supabase.from("workflow_transitions").select("idea_id,from_status,to_status,reason,changed_by,created_at").order("created_at", { ascending: false }).limit(2000),
    supabase.from("idea_campuses").select("idea_id,campus_id").limit(2000),
    supabase.from("profiles").select("id,display_name").limit(1000),
    supabase.from("departments").select("id,name"),
    supabase.from("campuses").select("id,name"),
  ]);
  const workflowError = ideasResult.error || projectsResult.error || tasksResult.error || deliverablesResult.error || publicationsResult.error || evaluationsResult.error || transitionsResult.error || ideaCampusesResult.error || profilesResult.error || departmentsResult.error || campusesResult.error;
  const workflowItems = workflowError ? [] : buildWorkflowItems({
    ideas: ideasResult.data || [], projects: projectsResult.data || [], tasks: tasksResult.data || [], deliverables: deliverablesResult.data || [],
    publications: publicationsResult.data || [], evaluations: evaluationsResult.data || [], transitions: transitionsResult.data || [],
    ideaCampuses: ideaCampusesResult.data || [], profiles: profilesResult.data || [], departments: departmentsResult.data || [], campuses: campusesResult.data || [],
  });
  return <main className="min-h-0 min-w-0 w-full max-w-full p-2 sm:p-3">
     <div className="min-h-0 min-w-0 w-full max-w-full">{workflowError ? <div className="panel p-5 text-sm text-amber-300">{t("Workflow visualization is temporarily unavailable because some workflow data could not be loaded.")}</div> : <OrganizationWorkflowBoard items={workflowItems} asOf={new Date().toISOString()}/>}</div>
    </main>;
}

export default function Home() {
  return <Suspense fallback={<LoadingScreen />}><HomeContent /></Suspense>;
}
