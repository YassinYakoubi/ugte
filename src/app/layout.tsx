import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/lib/LanguageContext";
import AppShell from "@/components/AppShell";
import { cookies } from "next/headers";
import { getWorkspaceAccess } from "@/lib/workspaceAccess";

export const metadata: Metadata = {
  title: "UGTE | Organization Workspace",
  description: "Centralized research, content production and publishing operations.",
  icons: {
    icon: [{ url: "/logo.webp", type: "image/webp" }],
    shortcut: [{ url: "/logo.webp", type: "image/webp" }],
  },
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
          <WorkspaceFrame>{children}</WorkspaceFrame>
        </LanguageProvider>
      </body>
    </html>
  );
}
