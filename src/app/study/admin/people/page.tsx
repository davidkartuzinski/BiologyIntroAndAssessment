import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { listPeople } from "@/lib/auth/approvals";
import { requireAdministrator } from "@/lib/auth/viewer";
import { NO_SUBJECTS } from "@/lib/subjects/rules.ts";
import { listAccess } from "@/lib/subjects/store";
import { RoleForm } from "./role-form";
import { SubjectsForm } from "./subjects-form";

const ROLES = [
  { name: "Student", can: "Opens lessons in their own subjects, answers questions and sends messages." },
  { name: "Reviewer", can: "Grades and answers messages for the students linked to them. Cannot open Sign-ups, People, Lesson Drafts or Export, and cannot change the dictionary." },
  { name: "Administrator", can: "Does everything a reviewer does, and runs the site: accounts, roles, lesson drafts, the dictionary and exports." },
  { name: "No access", can: "Sees only a page saying the account was not approved. Their work is kept, and you can approve them again from Sign-ups." },
];

export default async function PeoplePage() {
  const viewer = await requireAdministrator();
  const access = await listAccess();
  const loaded = await listPeople().catch((error: unknown) => {
    console.error("[people] list failed", error);
    return null;
  });
  return (
    <PageShell title="People" intro="Everyone who can open the site, what each person can do, and which subjects each student has. A change works from the next page they open.">
      {!loaded ? <Alert tone="error" role="alert">The list could not be loaded. Nothing was changed. Reload the page to try again.</Alert> : null}
      {loaded && !loaded.complete ? <Alert tone="warning">There are too many accounts to show here. Only the newest are listed.</Alert> : null}
      {loaded && !access ? <Alert tone="warning">The subjects could not be loaded. If this keeps happening, check that database script 0020 has been run.</Alert> : null}
      {loaded ? (
        <ul className="border-t-2 border-foreground">
          {loaded.people.map((person) => (
            <li key={person.userId} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-border py-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2.5 font-semibold break-words">
                  {person.name}
                  {person.testAccount ? <Badge variant="warning">Test account</Badge> : null}
                </p>
                <p className="text-sm break-all text-muted-foreground">{person.email}</p>
              </div>
              {person.userId === viewer.userId ? (
                <p className="text-sm sm:text-right"><span className="font-semibold">Administrator</span><br /><span className="text-muted-foreground">You cannot change your own role.</span></p>
              ) : (
                <RoleForm key={person.role} userId={person.userId} name={person.name} role={person.role} />
              )}
              {person.role === "student" && access ? <SubjectsForm userId={person.userId} name={person.name} access={access.get(person.userId) ?? NO_SUBJECTS} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm">New accounts wait in <Link href="/study/admin/sign-ups" className="font-semibold text-primary underline underline-offset-4">Sign-ups</Link> until you approve them.</p>
      <section className="space-y-3" aria-labelledby="roles-heading">
        <h2 id="roles-heading" className="font-heading text-2xl font-medium">What each role can do</h2>
        <dl className="divide-y divide-border border-y border-border text-sm">
          {ROLES.map((role) => (
            <div key={role.name} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-5">
              <dt className="font-semibold">{role.name}</dt>
              <dd className="text-muted-foreground">{role.can}</dd>
            </div>
          ))}
        </dl>
      </section>
    </PageShell>
  );
}
