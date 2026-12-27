import type { Metadata } from "next";

export const metadata: Metadata = { title: "Email notifications | Lauren Studies", robots: { index: false, follow: false } };

/** Pages opened from a private link in an email, without signing in. */
export { default } from "@/app/coach/layout";
