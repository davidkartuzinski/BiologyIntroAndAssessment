import Link from "next/link";
import { ExportForm } from "@/components/attempts/export-form";
import { PageShell } from "@/components/page-shell";
import { requireAdministrator } from "@/lib/auth/viewer";
import { learnerDisplayName, reviewableLearners } from "@/lib/attempts/store";
import { testAccountIds } from "@/lib/auth/test-accounts";

export default async function ExportPage() {
  const viewer = await requireAdministrator();
  const assigned = await reviewableLearners(viewer.userId).catch(() => [] as string[]);
  const tests = await testAccountIds(assigned);
  // Real learners are offered by default; test accounts only behind an explicit "test account" choice.
  const learners = await Promise.all(assigned.map(async (id) => ({ id, name: await learnerDisplayName(id), test: tests.has(id) })));
  return (
    <PageShell title="Export assessment for course planning" intro="A manual download of the assessment evidence. Nothing is sent anywhere.">
      <Link href="/study/review" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Review queue</Link>
      {learners.length ? (
        <ExportForm learners={learners} />
      ) : (
        <p className="text-muted-foreground">There is no learner you can export. A learner must be assigned to you and have turned on reviewer access.</p>
      )}
    </PageShell>
  );
}
