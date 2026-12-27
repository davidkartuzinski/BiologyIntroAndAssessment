import { CoachReplyCard } from "@/components/coaching/coach-reply";
import { DeliveryTest } from "@/components/coaching/delivery-test";
import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { StoreError } from "@/lib/attempts/store";
import { requireRole } from "@/lib/auth/viewer";
import type { InvitationState } from "@/lib/coaching/rules.ts";
import { CoachError, listCourseNews, listForReviewer, testAddresses } from "@/lib/coaching/store";
import { isSupabaseConfigured } from "@/lib/supabase/server";

const STATE: Record<InvitationState, string> = {
  waiting_parent: "Waiting for a parent or guardian", refused: "Not approved by a parent or guardian", sending: "Being sent", sent: "Emailed, no reply yet", failed: "Email not sent",
  cancelled: "Cancelled", declined: "Couldn’t help this time", stopped: "Asked for no more email", expired: "Ran out without a reply", answered: "Replied",
};

/** What Live Coaches said about the students this reviewer may review. */
export default async function CoachesPage() {
  const viewer = await requireRole("reviewer");
  const testing = viewer.administrator ? testAddresses() : [];
  const loaded = isSupabaseConfigured()
    ? await Promise.all([listForReviewer(viewer.userId), viewer.administrator ? listCourseNews() : []]).catch((error: unknown) => {
        if (error instanceof CoachError || error instanceof StoreError) return error.message;
        throw error;
      })
    : "The database is not connected.";
  return (
    <PageShell title="Live Coaches" intro="People your students explained or showed something to, and what they said. A reply is not a grade.">
      {testing.length > 0 ? <DeliveryTest addresses={testing} /> : null}
      {typeof loaded === "string" ? <Alert tone="warning">{loaded}</Alert> : (
        <>
          <FreshOnShow label="Check for new replies" />
          {loaded[0].length === 0 ? <p className="text-muted-foreground">No student has asked a Live Coach yet. Students appear here once they let you review their work.</p> : (
            <ul className="divide-y divide-border border-t-2 border-b border-t-foreground border-b-border">
              {loaded[0].map((item) => (
                <li key={item.id} className="space-y-3 py-5">
                  <div>
                    <h2 className="font-heading text-xl font-medium">{item.studentName}: {item.topic}</h2>
                    <p className="text-sm text-muted-foreground">
                      {item.lessonTitle}. Coach: {item.coachName}{viewer.administrator && item.coachEmail ? `, ${item.coachEmail}` : ""}. {STATE[item.state]}, asked on <time dateTime={item.createdAt} suppressHydrationWarning>{new Date(item.createdAt).toLocaleDateString()}</time>.
                    </p>
                  </div>
                  {item.reply ? <CoachReplyCard name={item.coachName} reply={item.reply} /> : null}
                </li>
              ))}
            </ul>
          )}
          {loaded[1].length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-heading text-2xl font-medium">Would like to hear about courses</h2>
              <p className="text-muted-foreground">These coaches ticked that box. The site sends them nothing by itself.</p>
              <ul className="list-disc space-y-1.5 pl-6">{loaded[1].map((person) => <li key={person.email}>{person.name}, {person.email}</li>)}</ul>
            </section>
          ) : null}
        </>
      )}
    </PageShell>
  );
}
