import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "UGTE | Organization Workspace", description: "Centralized research, content production and publishing operations." };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="en" data-theme="dark"><body>{children}</body></html>;
}
