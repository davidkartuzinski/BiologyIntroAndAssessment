import { clerkClient, clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { homeRedirect } from "@/lib/auth/landing";
import { parseRole } from "@/lib/auth/roles";

/**
 * Clerk session handling for every request, plus one rule: a signed-in person
 * opening the home page ("/") goes straight to their dashboard. The role is
 * read fresh from Clerk public metadata, as on every page. Signed-out visitors
 * still see the home page. Sign-in and sign-up return to "/", so this rule
 * also decides where each person lands after signing in.
 */
export default clerkMiddleware(async (auth, request) => {
  if (request.nextUrl.pathname !== "/") return;
  const { userId } = await auth();
  if (!userId) return;
  const user = await (await clerkClient()).users.getUser(userId).catch(() => null);
  const target = homeRedirect(true, user ? parseRole(user.publicMetadata) : null);
  if (target) return NextResponse.redirect(new URL(target, request.url));
});

export const config = {
  matcher: [
    // /api/v1 (the lesson API) checks its own keys, which are not Clerk tokens.
    "/((?!_next|api/v1/|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api(?!/v1/)|trpc)(.*)",
  ],
};
