"use client";
import React, { createContext, useContext, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { localize } from "@/lib/uiTranslations";

type Lang = "en" | "ar";

const translations: Record<Lang, Record<string, string>> = {
  en: {
    workspace: "Workspace",
    overview: "Overview",
    ideasBoard: "Ideas board",
    myTasks: "My tasks",
    organization: "Organization",
    qualityReview: "Quality review",
    contentProjects: "Content projects",
    publications: "Publications",
    evaluations: "Evaluations",
    notifications: "Notifications",
    signOut: "Sign out",
    centralAdmin: "Central coordination · Multi-campus",
    goodEvening: "Good evening",
    hereIsWhat: "Here is what is happening across your organization.",
    totalIdeas: "Total ideas",
    awaitingReview: "Awaiting review",
    myOpenTasks: "My open tasks",
    recentlySubmitted: "Recently submitted ideas",
    sharedPipeline: "The shared organizational pipeline",
    openBoard: "Open board",
    noIdeasYet: "No ideas have been submitted yet.",
    language: "اللغة: العربية",
    footerText: "UGTE Platform — Centralized Organization Workspace",
    submitIdea: "Submit an idea",
    searchIdeas: "Search ideas…",
    allStatuses: "All statuses",
    filter: "Filter",
    noIdeasFound: "No ideas found",
    submitFirstIdea: "Submit the first idea or change your filters.",
    backToIdeas: "← Back to ideas",
    submitForReview: "Submit for review",
    moderatorWorkflow: "Moderator workflow",
    googleDriveFolder: "Google Drive folder",
    discussion: "Discussion",
    postComment: "Post comment",
    workflowHistory: "Workflow history",
    researchAndResources: "Research and resources",
    relatedTasks: "Related tasks",
    pipeline: "Pipeline",
    scheduledPublications: "Schedule a publication",
    createSchedule: "Create schedule",
    performanceEvaluations: "Performance evaluations",
    recordEvaluation: "Record an evaluation",
    saveEvaluation: "Save evaluation",
    reviewsQueue: "Quality review",
    reviewQueueClear: "Review queue is clear",
    noDeliverablesAwaiting: "No deliverables are currently awaiting review.",
    myDeliverables: "My deliverables",
    createDeliverable: "Create a deliverable",
    projectsAndDeliverables: "Projects and deliverables",
    departments: "Departments",
    campuses: "Campuses",
    members: "Members",
    updatesRelevantToWork: "Updates relevant to your work.",
    allCaughtUp: "You're all caught up."
  },
  ar: {
    workspace: "مساحة العمل",
    overview: "نظرة عامة",
    ideasBoard: "لوحة الأفكار",
    myTasks: "مهامي",
    organization: "المؤسسة",
    qualityReview: "مراجعة الجودة",
    contentProjects: "مشاريع المحتوى",
    publications: "النشرات",
    evaluations: "التقييمات",
    notifications: "الإشعارات",
    signOut: "تسجيل الخروج",
    centralAdmin: "التنسيق المركزي · متعدد الفروع",
    goodEvening: "مساء الخير",
    hereIsWhat: "إليك ما يحدث عبر مؤسستك.",
    totalIdeas: "إجمالي الأفكار",
    awaitingReview: "في انتظار المراجعة",
    myOpenTasks: "مهامي المفتوحة",
    recentlySubmitted: "الأفكار المقدمة مؤحراً",
    sharedPipeline: "خط العمل التنظيمي المشترك",
    openBoard: "فتح اللوحة",
    noIdeasYet: "لم يتم تقديم أي أفكار بعد.",
    language: "Language: English",
    footerText: "منصة UGTE — مساحة العمل التنظيمية المركزية",
    submitIdea: "تقديم فكرة",
    searchIdeas: "البحث في الأفكار…",
    allStatuses: "جميع الحالات",
    filter: "تصفية",
    noIdeasFound: "لم يتم العثور على أفكار",
    submitFirstIdea: "قدم الفكرة الأولى أو قم بتغيير عوامل التصفية.",
    backToIdeas: "← العودة إلى الأفكار",
    submitForReview: "إرسال للمراجعة",
    moderatorWorkflow: "سير عمل المشرفين",
    googleDriveFolder: "مجلد جوجل درايف",
    discussion: "النقاش",
    postComment: "نشر تعليق",
    workflowHistory: "سجل سير العمل",
    researchAndResources: "البحث والموارد",
    relatedTasks: "المهام ذات الصلة",
    pipeline: "مسار العمل",
    scheduledPublications: "جدولة نشر",
    createSchedule: "إنشاء جدول",
    performanceEvaluations: "تقييمات الأداء",
    recordEvaluation: "تسجيل تقييم",
    saveEvaluation: "حفظ التقييم",
    reviewsQueue: "مراجعة الجودة",
    reviewQueueClear: "قائمة المراجعة فارغة",
    noDeliverablesAwaiting: "لا توجد مخرجات في انتظار المراجعة حالياً.",
    myDeliverables: "مخرجاتي",
    createDeliverable: "إنشاء مخرج",
    projectsAndDeliverables: "المشاريع والمخرجات",
    departments: "الأقسام",
    campuses: "الفروع",
    members: "الأعضاء",
    updatesRelevantToWork: "تحديثات متعلقة بعملك.",
    allCaughtUp: "أنت على اطلاع بكل جديد."
  }
};

interface LanguageContextType {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  lang: "ar",
  setLang: () => {},
  t: (key) => key
});

export function LanguageProvider({ children, initialLang = "ar" }: { children: React.ReactNode; initialLang?: Lang }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const router = useRouter();

  const setLang = (newLang: Lang) => {
    setLangState(newLang);
    localStorage.setItem("ugte_lang", newLang);
    document.cookie = `ugte_lang=${newLang}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = newLang;
    document.documentElement.dir = newLang === "ar" ? "rtl" : "ltr";
    router.refresh();
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const t = (key: string) => localize(lang, translations[lang][key] || translations["en"][key] || key);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}
