import { cookies } from "next/headers";
import { localize, type UiLang } from "./uiTranslations";

export async function getServerLanguage() {
  const cookieLang = (await cookies()).get("ugte_lang")?.value;
  const lang: UiLang = cookieLang === "en" ? "en" : "ar";
  return { lang, t: (text: string) => localize(lang, text) };
}
