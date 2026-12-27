import { SignOutButton } from "@clerk/nextjs";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { AgreementForm } from "@/components/account/agreement-form";
import { WithdrawForm } from "@/components/account/withdraw-form";
import { ContactAddress } from "@/components/contact-address";
import { BrandLogo } from "@/components/brand-logo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getAccountConsent } from "@/lib/auth/account-consents";
import { approvalOf } from "@/lib/auth/approval-rules";
import { hasAgreed } from "@/lib/auth/consent-rules";
import { dashboardFor } from "@/lib/auth/landing";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { parseRole } from "@/lib/auth/roles";
import { site } from "@/site/site";

/** Reads the role again: an approved person goes to their dashboard, anyone else stays here. */
async function checkAgain() {
  "use server";
  await auth.protect();
  redirect(dashboardFor(parseRole((await currentUser())?.publicMetadata)));
}

/**
 * Where a signed-in account waits until the Administrator approves it.
 * It shows the person's own email and nothing from the lessons. It also asks
 * who agreed to the privacy page and terms: without that answer nobody can be approved.
 */
export default async function WaitingPage() {
  if (FRONT_PAGE_ONLY) return null;
  await auth.protect();
  const user = await currentUser();
  const role = user ? parseRole(user.publicMetadata) : null;
  if (role) redirect(dashboardFor(role));
  const declined = approvalOf(user?.publicMetadata) === "declined";
  const consent = user ? await getAccountConsent(user.id).catch(() => null) : null;
  const withdrawn = consent?.status === "withdrawn";
  const agreed = consent ? hasAgreed(consent, site.policyVersion) : false;
  const asked = user?.unsafeMetadata?.accountFor;
  const form = <AgreementForm initial={asked === "adult" || asked === "parent" ? asked : null} />;
  const [title, text] = withdrawn
    ? ["This account is closed", consent.deletionRequested
      ? "You withdrew your agreement and asked us to delete the information. An administrator will do that and write to you."
      : "You withdrew your agreement. The work is still saved, but nobody can open or review it here."]
    : declined
      ? ["Your account was not approved", "An administrator checked this account and did not approve it. If you think this is a mistake, contact us."]
      : consent && !agreed
        ? ["One more step", "An administrator can approve this account after you answer this question."]
        : ["Your account is waiting for approval", consent?.status === "parent" && consent.guardian
          ? `Thank you, ${consent.guardian.name}. An administrator will write to you at ${consent.guardian.email} to check, and then open the account.`
          : "An administrator checks every new account. Once yours is approved, sign in here and your lessons will be open."];
  const email = user?.primaryEmailAddress?.emailAddress;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col justify-center gap-6 px-5 py-16">
      <BrandLogo />
      <h1 className="font-heading text-4xl font-medium text-foreground">{title}</h1>
      <p>{text}</p>
      {email ? <p className="text-muted-foreground">Signed up as {email}</p> : null}
      {!consent ? <Alert tone="error" role="alert">We could not check the agreement for this account. Reload the page to try again.</Alert> : null}
      {consent && !agreed && !declined && !withdrawn ? form : null}
      <div className="flex flex-wrap gap-3">
        {!consent || agreed ? (
          <form action={checkAgain}>
            <Button type="submit">Check again</Button>
          </form>
        ) : null}
        <SignOutButton redirectUrl="/">
          <Button variant="outline">Sign out</Button>
        </SignOutButton>
      </div>
      {consent && (agreed || declined || withdrawn) ? (
        <details className="border-t border-border pt-4">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">{withdrawn ? "Agree again" : agreed ? "Change my answer about who this account is for" : "Answer who this account is for"}</summary>
          <div className="pt-4">{form}</div>
        </details>
      ) : null}
      {consent?.guardian && agreed ? (
        <details className="border-t border-border pt-4">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Withdraw my agreement as a parent or guardian</summary>
          <div className="pt-4"><WithdrawForm /></div>
        </details>
      ) : null}
      <p className="border-t border-border pt-4 text-sm text-muted-foreground">Questions? <ContactAddress /></p>
    </main>
  );
}
