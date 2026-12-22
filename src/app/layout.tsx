import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/lib/LanguageContext";
import SplashIntro from "@/components/SplashIntro";
import AppShell from "@/components/AppShell";

export const metadata: Metadata = {
  title: "UGTE | Organization Workspace",
  description: "Centralized research, content production and publishing operations.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark">
      <body>
        <LanguageProvider>
          <SplashIntro />
          <AppShell>
            {children}
          </AppShell>
        </LanguageProvider>
      </body>
    </html>
  );
}
