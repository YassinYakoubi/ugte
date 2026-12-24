import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { LanguageProvider } from "@/lib/LanguageContext";
import AppShell from "@/components/AppShell";
import LoadingScreen from "@/components/LoadingScreen";
import { cookies } from "next/headers";
import { getWorkspaceAccess } from "@/lib/workspaceAccess";

export const metadata: Metadata = {
  title: "UGTE | Organization Workspace",
  description: "Centralized research, content production and publishing operations.",
};

async function WorkspaceFrame({ children }: { children: React.ReactNode }) {
  const workspaceAccess = await getWorkspaceAccess();
  return <AppShell workspaceAccess={workspaceAccess}>{children}</AppShell>;
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const savedLang = (await cookies()).get("ugte_lang")?.value;
  const lang = savedLang === "en" ? "en" : "ar";
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} data-theme="dark">
      <body>
        <LanguageProvider initialLang={lang}>
          <Suspense fallback={<LoadingScreen />}>
            <WorkspaceFrame>{children}</WorkspaceFrame>
          </Suspense>
        </LanguageProvider>
      </body>
    </html>
  );
}
