import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { listSignUps, type SignUp } from "@/lib/auth/approvals";
import { requireAdministrator } from "@/lib/auth/viewer";
import { DecisionForm } from "./decision-form";

function People({ people }: { people: SignUp[] }) {
  return (
    <ul className="border-t-2 border-foreground">
      {people.map((person) => (
        <li key={person.userId} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-border py-4">
          <div className="min-w-0">
            <p className="font-semibold break-words">{person.name}</p>
            <p className="text-sm break-all text-muted-foreground">{person.email}</p>
            <p className="text-sm text-muted-foreground">
              Signed up on <time dateTime={person.signedUpAt}>{new Date(person.signedUpAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" })}</time>
            </p>
          </div>
          <DecisionForm userId={person.userId} name={person.name} declined={person.approval === "declined"} />
        </li>
      ))}
    </ul>
  );
}

export default async function SignUpsPage() {
  await requireAdministrator();
  const loaded = await listSignUps().catch((error: unknown) => {
    console.error("[approvals] list failed", error);
    return null;
  });
  const waiting = loaded?.signUps.filter((person) => person.approval === "waiting") ?? [];
  const declined = loaded?.signUps.filter((person) => person.approval === "declined") ?? [];
  return (
    <PageShell title="Sign-ups" intro="Nobody can open a lesson until you approve them. Approving someone makes them a student.">
      {!loaded ? <Alert tone="error" role="alert">The list could not be loaded. Nothing was changed. Reload the page to try again.</Alert> : null}
      {loaded && !loaded.complete ? <Alert tone="warning">There are too many accounts to show here. Only the newest are listed.</Alert> : null}
      {loaded ? (
        <>
          <section className="space-y-4" aria-labelledby="waiting-heading">
            <h2 id="waiting-heading" className="font-heading text-2xl font-medium">Waiting for you ({waiting.length})</h2>
            {waiting.length ? <People people={waiting} /> : <p className="text-muted-foreground">Nobody is waiting.</p>}
          </section>
          {declined.length ? (
            <section className="space-y-4" aria-labelledby="declined-heading">
              <h2 id="declined-heading" className="font-heading text-2xl font-medium">Declined</h2>
              <p className="text-sm text-muted-foreground">These people still cannot open anything. You can approve them later if you change your mind.</p>
              <People people={declined} />
            </section>
          ) : null}
        </>
      ) : null}
    </PageShell>
  );
}
