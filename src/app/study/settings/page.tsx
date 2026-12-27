import { ConsentForm } from "@/components/attempts/consent-form";
import { WithdrawForm } from "@/components/account/withdraw-form";
import { ContactAddress } from "@/components/contact-address";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { getAccountConsent } from "@/lib/auth/account-consents";
import { getViewer } from "@/lib/auth/viewer";
import { StoreError, getConsents } from "@/lib/attempts/store";
import { NotificationForm } from "@/components/notifications/settings-form";
import { KIND_TEXT, kindsFor } from "@/lib/notifications/rules.ts";
import { ownNotifications } from "@/lib/notifications/store";
import { LegalLinks } from "@/site/legal";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const viewer = await getViewer();
  const notifications = ownNotifications();
  let body: React.ReactNode;
  // Read alongside the settings. Accounts from before this question have no parent on record.
  const agreement = viewer.role === "learner" ? getAccountConsent(viewer.userId).catch(() => null) : null;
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
  const parent = (await agreement)?.guardian ?? null;
  const own = await notifications;
  return (
    <PageShell title="Settings" intro="Choose who can see your work and how it is used. Nothing is shared until you switch it on.">
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-2xl font-semibold">Sharing and AI</h2>
        {body}
      </section>
      {own ? (
        <section id="email" className="scroll-mt-6 space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="font-heading text-2xl font-semibold">Email notifications</h2>
          {own.stopped ? <p>{own.address} asked us for no more email, so we don’t write to it. If you want emails again, write to us.</p> : (
            <>
              <p className="max-w-[66ch] text-muted-foreground">We write to {own.address}, at most once an hour. An email only says that something is waiting. It never contains answers, messages or grades.</p>
              <NotificationForm items={kindsFor(own.role).map((kind) => ({ kind, ...KIND_TEXT[kind], on: own.choices[kind] }))} />
            </>
          )}
        </section>
      ) : null}
      <section className="space-y-2.5 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-2xl font-semibold">Text size</h2>
        <p className="max-w-[66ch] text-muted-foreground">Use the text-size buttons at the top of every page. Your choice is remembered on this device.</p>
      </section>
      {parent ? (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="font-heading text-2xl font-semibold">For your parent or guardian</h2>
          <p>{parent.name} agreed to this account. They can take that back at any time.</p>
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-semibold">Withdraw my agreement</summary>
            <div className="pt-3"><WithdrawForm /></div>
          </details>
        </section>
      ) : null}
      <div className="flex flex-wrap gap-x-6 text-sm text-muted-foreground"><LegalLinks /><ContactAddress /></div>
    </PageShell>
  );
}
