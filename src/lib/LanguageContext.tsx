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
    allCaughtUp: "You're all caught up.",
    "Recent notifications": "Recent notifications",
    "Browser alerts on": "Browser alerts on",
    "Browser alerts blocked in settings": "Browser alerts blocked in settings",
    "In-app alerts active": "In-app alerts active",
    "Enable browser alerts": "Enable browser alerts",
    "View all notifications": "View all notifications",
    "Close notifications": "Close notifications",
    "Mark all as read": "Mark all as read",
    "Open related work →": "Open related work →",
    "You have a new workspace update.": "You have a new workspace update.",
    "unread notifications": "unread notifications"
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
    allCaughtUp: "أنت على اطلاع بكل جديد.",
    "Research & Evaluation": "البحث والتقييم",
    "Research and Evaluation is started manually. Approval of its Research & Editorial deliverables advances the idea to Selection. Production is a manual decision; review, publication, evaluation, and completion follow the work automatically.": "تبدأ مرحلة البحث والتقييم يدوياً. تؤدي الموافقة على مخرجات البحث والتحرير إلى نقل الفكرة تلقائياً إلى مرحلة الاختيار. يقرر المنسق بدء الإنتاج يدوياً، ثم تتقدم المراجعة والنشر والتقييم والإكمال تلقائياً حسب سير العمل.",
    "Add and approve Research & Editorial deliverables to move this idea to Selection automatically.": "أضف مخرجات لقسم البحث والتحرير واحصل على الموافقة عليها لنقل الفكرة تلقائياً إلى مرحلة الاختيار.",
    "Projects are created when an idea enters Research and Evaluation. Only Research & Editorial work can be assigned before Selection; production work opens after a moderator advances the idea to Production.": "يُنشأ المشروع عند انتقال الفكرة إلى مرحلة البحث والتقييم. يمكن تكليف قسم البحث والتحرير فقط قبل الاختيار، وتتاح مهام الإنتاج بعد نقل المشرف الفكرة إلى مرحلة الإنتاج.",
    "No projects yet. Move a submitted idea into Research and Evaluation to start its research work.": "لا توجد مشاريع بعد. انقل فكرة مقدمة إلى مرحلة البحث والتقييم لبدء العمل البحثي.",
    "This project must reach Production before you can create production deliverables. Research & Evaluation moves to Selection automatically after Research & Editorial work is approved.": "يجب أن يصل المشروع إلى مرحلة الإنتاج قبل إنشاء مخرجات الإنتاج. تنتقل مرحلة البحث والتقييم تلقائياً إلى الاختيار بعد الموافقة على عمل قسم البحث والتحرير.",
    "This idea is in Research and Evaluation. Create Research & Editorial deliverables only; their approval advances the idea to Selection.": "الفكرة في مرحلة البحث والتقييم. أنشئ مخرجات لقسم البحث والتحرير فقط؛ تنقل الموافقة عليها الفكرة تلقائياً إلى مرحلة الاختيار.",
    "This idea is in Production. Production deliverables can now be assigned across departments.": "الفكرة في مرحلة الإنتاج. يمكنك الآن تكليف الأقسام المختلفة بمخرجات الإنتاج.",
    "During Research and Evaluation, create Research & Editorial deliverables only.": "خلال مرحلة البحث والتقييم، أنشئ مخرجات لقسم البحث والتحرير فقط.",
    "The idea must reach Publication after Quality Review before scheduling.": "يجب أن تصل الفكرة إلى مرحلة النشر بعد اجتياز مراجعة الجودة قبل جدولة النشر.",
    "Add production deliverables before scheduling publication.": "أضف مخرجات الإنتاج قبل جدولة النشر.",
    "All production deliverables must pass Quality Review before publication.": "يجب أن تجتاز جميع مخرجات الإنتاج مراجعة الجودة قبل النشر.",
    "Advance the idea to Production, then finish and approve its deliverables before publication.": "انقل الفكرة إلى مرحلة الإنتاج، ثم أكمل مخرجاتها واحصل على الموافقة عليها قبل النشر.",
    "This project is ready for publication.": "هذا المشروع جاهز للنشر.",
    "Select approved deliverable": "اختر مخرجاً تمت الموافقة عليه",
    "Publish an approved deliverable before recording its evaluation.": "انشر مخرجاً تمت الموافقة عليه قبل تسجيل تقييمه.",
    "Mark every scheduled publication as published before recording an evaluation.": "حدد جميع المنشورات المجدولة كمنشورة قبل تسجيل التقييم.",
    "This project already has its completion evaluation.": "لدى هذا المشروع تقييم إكمال مسجل بالفعل.",
    "This project is ready for evaluation.": "هذا المشروع جاهز للتقييم.",
    "The idea must complete Production and Quality Review before publication": "يجب أن تكمل الفكرة مرحلتي الإنتاج ومراجعة الجودة قبل النشر.",
    "A publication must be marked published before evaluation": "يجب تحديد النشر كمنشور قبل التقييم.",
    "A performance evaluation must be recorded after publication before the project is completed.": "يجب تسجيل تقييم الأداء بعد النشر قبل إكمال المشروع.",
    "This workflow step advances automatically after its required work is complete": "تتقدم هذه المرحلة تلقائياً بعد اكتمال العمل المطلوب.",
    "The idea has not reached Evaluation yet.": "لم تصل الفكرة إلى مرحلة التقييم بعد.",
    "Cancel schedule": "إلغاء الجدولة",
    "unread notifications": "إشعارات غير مقروءة",
    "Recent notifications": "أحدث الإشعارات",
    "Browser alerts on": "إشعارات المتصفح مفعّلة",
    "Browser alerts blocked in settings": "إشعارات المتصفح محظورة من الإعدادات",
    "In-app alerts active": "إشعارات المنصة مفعّلة",
    "Enable browser alerts": "تفعيل إشعارات المتصفح",
    "View all notifications": "عرض كل الإشعارات",
    "Close notifications": "إغلاق الإشعارات",
    "Mark all as read": "تحديد الكل كمقروء",
    "Open related work →": "فتح العمل المرتبط ←",
    "You have a new workspace update.": "لديك تحديث جديد في مساحة العمل."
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
