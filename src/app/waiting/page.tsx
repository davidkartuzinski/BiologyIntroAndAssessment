import { SignOutButton } from "@clerk/nextjs";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { approvalOf } from "@/lib/auth/approval-rules";
import { dashboardFor } from "@/lib/auth/landing";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { parseRole } from "@/lib/auth/roles";

/** Reads the role again: an approved person goes to their dashboard, anyone else stays here. */
async function checkAgain() {
  "use server";
  await auth.protect();
  redirect(dashboardFor(parseRole((await currentUser())?.publicMetadata)));
}

/**
 * Where a signed-in account waits until the Administrator approves it.
 * It shows the person's own email and nothing from the lessons.
 */
export default async function WaitingPage() {
  if (FRONT_PAGE_ONLY) return null;
  await auth.protect();
  const user = await currentUser();
  const role = user ? parseRole(user.publicMetadata) : null;
  if (role) redirect(dashboardFor(role));
  const declined = approvalOf(user?.publicMetadata) === "declined";
  const email = user?.primaryEmailAddress?.emailAddress;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col justify-center gap-6 px-5 py-16">
      <BrandLogo />
      <h1 className="font-heading text-4xl font-medium text-foreground">{declined ? "Your account was not approved" : "Your account is waiting for approval"}</h1>
      <p>
        {declined
          ? "An administrator checked this account and did not approve it. If you think this is a mistake, contact the person who told you about this site."
          : "An administrator checks every new account. Once yours is approved, sign in here and your lessons will be open."}
      </p>
      {email ? <p className="text-muted-foreground">Signed up as {email}</p> : null}
      <div className="flex flex-wrap gap-3">
        <form action={checkAgain}>
          <Button type="submit">Check again</Button>
        </form>
        <SignOutButton redirectUrl="/">
          <Button variant="outline">Sign out</Button>
        </SignOutButton>
      </div>
    </main>
  );
}
