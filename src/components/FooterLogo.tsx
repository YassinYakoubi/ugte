import Image from "next/image";
import { useTranslation } from "@/lib/LanguageContext";

export default function FooterLogo() {
  const { t } = useTranslation();
  return (
    <footer className="mt-auto pt-10 pb-12 border-t flex flex-col items-center justify-center gap-3 text-center" style={{ borderColor: "var(--border)" }}>
      <Image src="/logo.webp" alt="UGTE Logo" width={40} height={40} className="rounded-xl object-cover opacity-80 hover:opacity-100 transition-opacity" />
      <p className="text-xs muted">UGTE Platform · {t("Centralized Organization Workspace")}</p>
    </footer>
  );
}
