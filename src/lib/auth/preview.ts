/**
 * Vercel previews of a pull request have no Clerk keys, so nobody can sign in
 * there, and without this every page would fail. Such a preview shows the
 * public front page only: src/proxy.ts turns every other page away. Previews
 * share the live database, so this must stay closed. Never true in production.
 */
export function isFrontPageOnly(vercelEnv: string | undefined, clerkKey: string | undefined): boolean {
  return vercelEnv === "preview" && !clerkKey;
}

export const FRONT_PAGE_ONLY = isFrontPageOnly(process.env.VERCEL_ENV, process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
