import { ConsentForm } from "@/components/attempts/consent-form";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { getViewer } from "@/lib/auth/viewer";
import { StoreError, getConsents } from "@/lib/attempts/store";
import { LegalLinks } from "@/site/legal";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const viewer = await getViewer();
  let body: React.ReactNode;
  if (viewer.role !== "learner") {
    body = <p className="text-muted-foreground">Sharing and AI settings belong to the learner account.</p>;
  } else if (!isSupabaseConfigured()) {
    body = <Alert tone="warning">Demo mode: settings cannot be saved until the database is connected.</Alert>;
  } else {
    const consents = await getConsents(viewer.userId).catch((error: unknown) =>
      error instanceof StoreError ? error.message : "Settings could not be loaded.",
    );
    body = typeof consents === "string" ? <Alert tone="error" role="alert">{consents}</Alert> : <ConsentForm current={consents} />;
  }
  return (
    <PageShell title="Settings" intro="Choose who can see your work and how it is used. Nothing is shared until you switch it on.">
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-2xl font-semibold">Sharing and AI</h2>
        {body}
      </section>
      <section className="space-y-2.5 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-2xl font-semibold">Text size</h2>
        <p className="max-w-[66ch] text-muted-foreground">Use the text-size buttons at the top of every page. Your choice is remembered on this device.</p>
      </section>
      <LegalLinks className="text-sm text-muted-foreground" />
    </PageShell>
  );
}
