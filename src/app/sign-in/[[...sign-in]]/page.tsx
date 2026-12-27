import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { ThemeToggle } from "@/components/theme-toggle";

export default function SignInPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b border-border/80 bg-background">
        <div className="mx-auto flex min-h-20 w-full max-w-5xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-xl">
            <BrandLogo compact />
          </Link>
          <ThemeToggle showLabel />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <Suspense fallback={<div className="h-96 w-full max-w-md rounded-2xl bg-muted" />}>
          {FRONT_PAGE_ONLY ? null : <SignIn />}
        </Suspense>
      </main>
    </div>
  );
}
