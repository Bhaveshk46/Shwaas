import type { Metadata } from "next";
import { headers } from "next/headers";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/bricolage-grotesque/800.css";
import "./globals.css";
import { SkipLink } from "../components/common/SkipLink";
import { I18nProvider } from "../hooks/useI18n";
import { AqiScaleProvider } from "../hooks/useAqiScale";

export const metadata: Metadata = {
  title: "Shwaas | AirAssist – Clean Air Guidance & Exposure Reduction",
  description:
    "GenAI-powered clinical environmental assistant helping families navigate severe winter smog and urban air pollution with actionable routines, indoor hacks, and direct impact calculations.",
  icons: {
    icon: "/favicon.ico",
    apple: "/app-icon.png",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read per-request CSP nonce header so Next.js attaches the nonce to SSR hydration scripts
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning data-csp-nonce={nonce ? "active" : undefined}>
      <body className="antialiased min-h-screen flex flex-col transition-colors selection:bg-[var(--brand-sky-400)] selection:text-white">
        <SkipLink />
        <I18nProvider>
          <AqiScaleProvider>{children}</AqiScaleProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
