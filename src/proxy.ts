import { clerkClient, clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { homeRedirect } from "@/lib/auth/landing";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { parseRole } from "@/lib/auth/roles";

/**
 * Clerk session handling for every request, plus one rule: a signed-in person
 * opening the home page ("/") goes straight to their dashboard. The role is
 * read fresh from Clerk public metadata, as on every page. Signed-out visitors
 * still see the home page. Sign-in and sign-up return to "/", so this rule
 * also decides where each person lands after signing in.
 */
const withClerk = clerkMiddleware(async (auth, request) => {
  if (request.nextUrl.pathname !== "/") return;
  const { userId } = await auth();
  if (!userId) return;
  const user = await (await clerkClient()).users.getUser(userId).catch(() => null);
  const target = homeRedirect(true, user ? parseRole(user.publicMetadata) : null);
  if (target) return NextResponse.redirect(new URL(target, request.url));
});

/** A preview without sign-in: the front page, privacy page and terms open, and everything else is turned away. */
function frontPageOnly(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (["/", "/privacy", "/terms"].includes(pathname)) return NextResponse.next();
  if (/^\/(api|trpc)(\/|$)/.test(pathname)) return NextResponse.json({ error: "Sign-in is not set up on this preview." }, { status: 503 });
  return NextResponse.redirect(new URL("/", request.url));
}

export default FRONT_PAGE_ONLY ? frontPageOnly : withClerk;

export const config = {
  matcher: [
    // /api/v1 (the lesson API) checks its own keys, which are not Clerk tokens.
    "/((?!_next|api/v1/|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api(?!/v1/)|trpc)(.*)",
  ],
};
