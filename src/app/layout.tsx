import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/lib/LanguageContext";
import SplashIntro from "@/components/SplashIntro";
import AppShell from "@/components/AppShell";
import { cookies } from "next/headers";
import { getWorkspaceAccess } from "@/lib/workspaceAccess";

export const metadata: Metadata = {
  title: "UGTE | Organization Workspace",
  description: "Centralized research, content production and publishing operations.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const savedLang = (await cookies()).get("ugte_lang")?.value;
  const lang = savedLang === "en" ? "en" : "ar";
  const workspaceAccess = await getWorkspaceAccess();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} data-theme="dark">
      <body>
        <LanguageProvider initialLang={lang}>
          <SplashIntro />
          <AppShell workspaceAccess={workspaceAccess}>
            {children}
          </AppShell>
        </LanguageProvider>
      </body>
    </html>
  );
}
