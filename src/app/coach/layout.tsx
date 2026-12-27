import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ContactAddress } from "@/components/contact-address";
import { LegalLinks } from "@/site/legal";

export const metadata: Metadata = { title: "Live Coach | Lauren Studies", robots: { index: false, follow: false } };

/** Pages opened from a private link in an email, by people without an account. */
export default function CoachLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pb-10 sm:px-8">
      <header className="py-5"><Link href="/" className="inline-flex min-h-11 items-center"><BrandLogo /></Link></header>
      <main className="flex-1 space-y-7 py-6 leading-relaxed">{children}</main>
      <footer className="mt-10 flex flex-wrap gap-x-6 border-t border-border pt-4 text-sm text-muted-foreground"><LegalLinks /><ContactAddress /></footer>
    </div>
  );
}
