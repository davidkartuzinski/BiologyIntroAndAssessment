import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { listAgreements, listSignUps, type SignUp } from "@/lib/auth/approvals";
import { hasAgreed, NO_CONSENT, type AccountConsent } from "@/lib/auth/consent-rules";
import { requireAdministrator } from "@/lib/auth/viewer";
import { site } from "@/site/site";
import { DecisionForm } from "./decision-form";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

/** Who agreed to the privacy page and terms, in one or two lines. */
function Agreement({ consent }: { consent: AccountConsent }) {
  if (consent.status === "none" || !consent.at) return <p className="text-sm">Has not said yet whether they are 18 or older. They are asked when they sign in.</p>;
  if (consent.status === "withdrawn") {
    return (
      <p className="text-sm font-semibold">
        {consent.guardian?.name} withdrew their agreement on {day(consent.at)}{consent.deletionRequested ? " and asked us to delete everything" : ""}. Contact: <span className="break-all">{consent.guardian?.email}</span>
      </p>
    );
  }
  return (
    <>
      <p className="text-sm">
        {consent.guardian
          ? <><b>Under 18.</b> {consent.guardian.name}, parent or guardian, agreed on {day(consent.at)}. Contact: <span className="break-all">{consent.guardian.email}</span></>
          : <>Says they are 18 or older, and agreed on {day(consent.at)}.</>}
      </p>
      {consent.changedToAdult ? <p className="text-sm font-semibold">An earlier answer said this account is for someone under 18. Check before you approve it.</p> : null}
      {hasAgreed(consent, site.policyVersion) ? null : <p className="text-sm">The privacy page has changed since then. They are asked again when they sign in.</p>}
    </>
  );
}

function People({ people, agreements }: { people: SignUp[]; agreements: Map<string, AccountConsent> | null }) {
  return (
    <ul className="border-t-2 border-foreground">
      {people.map((person) => {
        const consent = agreements?.get(person.userId) ?? NO_CONSENT;
        return (
        <li key={person.userId} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-border py-4">
          <div className="min-w-0 max-w-xl space-y-1">
            <p className="font-semibold break-words">{person.name}</p>
            <p className="text-sm break-all text-muted-foreground">{person.email}</p>
            <p className="text-sm text-muted-foreground">
              Signed up on <time dateTime={person.signedUpAt}>{day(person.signedUpAt)}</time>
            </p>
            {agreements ? <Agreement consent={consent} /> : null}
          </div>
          <DecisionForm userId={person.userId} name={person.name} declined={person.approval === "declined"} blocked={!hasAgreed(consent, site.policyVersion)} parentEmail={consent.status === "parent" && hasAgreed(consent, site.policyVersion) ? consent.guardian?.email ?? null : null} />
        </li>
        );
      })}
    </ul>
  );
}

export default async function SignUpsPage() {
  await requireAdministrator();
  const loaded = await listSignUps().catch((error: unknown) => {
    console.error("[approvals] list failed", error);
    return null;
  });
  const agreements = loaded ? await listAgreements(loaded.signUps) : null;
  const waiting = loaded?.signUps.filter((person) => person.approval === "waiting") ?? [];
  const declined = loaded?.signUps.filter((person) => person.approval === "declined") ?? [];
  return (
    <PageShell title="Sign-ups" intro="Nobody can open a lesson until you approve them. Approving someone makes them a student. Then choose their subjects in People. If they are under 18, check with their parent or guardian first.">
      {!loaded ? <Alert tone="error" role="alert">The list could not be loaded. Nothing was changed. Reload the page to try again.</Alert> : null}
      {loaded && !loaded.complete ? <Alert tone="warning">There are too many accounts to show here. Only the newest are listed.</Alert> : null}
      {loaded && !agreements ? <Alert tone="error" role="alert">The agreements could not be loaded, so nobody can be approved right now. If this keeps happening, check that database script 0014 has been run.</Alert> : null}
      {loaded ? (
        <>
          <section className="space-y-4" aria-labelledby="waiting-heading">
            <h2 id="waiting-heading" className="font-heading text-2xl font-medium">Waiting for you ({waiting.length})</h2>
            {waiting.length ? <People people={waiting} agreements={agreements} /> : <p className="text-muted-foreground">Nobody is waiting.</p>}
          </section>
          {declined.length ? (
            <section className="space-y-4" aria-labelledby="declined-heading">
              <h2 id="declined-heading" className="font-heading text-2xl font-medium">Declined</h2>
              <p className="text-sm text-muted-foreground">These people still cannot open anything. You can approve them later if you change your mind.</p>
              <People people={declined} agreements={agreements} />
            </section>
          ) : null}
        </>
      ) : null}
    </PageShell>
  );
}
