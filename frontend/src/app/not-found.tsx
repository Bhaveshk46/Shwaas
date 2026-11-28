import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] px-4 text-center">
      <Image
        src="/Shwaas_Clean_Air_Urban_Logo.webp"
        alt="Shwaas – clean air for urban families"
        width={180}
        height={56}
        priority
        className="h-12 w-auto object-contain mb-6 dark:hidden"
      />
      <Image
        src="/Shwaas_Clean_Air_Urban_Logo_dark.webp"
        alt="Shwaas – clean air for urban families"
        width={180}
        height={56}
        priority
        className="h-12 w-auto object-contain mb-6 hidden dark:block"
      />
      <h1 className="text-3xl font-extrabold tracking-tight mb-2">Page Not Found</h1>
      <p className="text-sm text-[var(--text-secondary)] max-w-md mb-6">
        The page you requested does not exist. Return to the Shwaas dashboard to check live air
        quality and your clean air plan.
      </p>
      <Link
        href="/"
        className="btn-touch inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-sm font-semibold transition-colors"
      >
        Return to Dashboard
      </Link>
    </main>
  );
}
