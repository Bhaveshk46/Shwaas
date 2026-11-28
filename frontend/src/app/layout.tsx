import type { Metadata } from "next";
import { DM_Sans, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { SkipLink } from "../components/common/SkipLink";
import { I18nProvider } from "../hooks/useI18n";
import { AqiScaleProvider } from "../hooks/useAqiScale";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Shwaas | AirAssist – Clean Air Guidance & Exposure Reduction",
  description:
    "GenAI-powered clinical environmental assistant helping families navigate severe winter smog and urban air pollution with actionable routines, indoor hacks, and direct impact calculations.",
  icons: {
    icon: "/favicon.ico",
    apple: "/app-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} ${bricolage.variable}`} suppressHydrationWarning>
      <body className="antialiased min-h-screen flex flex-col transition-colors selection:bg-[var(--brand-sky-400)] selection:text-white">
        <SkipLink />
        <I18nProvider>
          <AqiScaleProvider>{children}</AqiScaleProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
