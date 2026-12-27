import { auth, currentUser } from "@clerk/nextjs/server";
import { StudyNav } from "@/components/nav/study-nav";
import { listPublished } from "@/lib/lessons/published";
import { canStudy, listAccess } from "@/lib/subjects/store";
import { subjects } from "@/site/site";
import { waitingCount } from "@/lib/auth/approvals";
import { parseAdministrator, parseRole } from "@/lib/auth/roles";
import { latestAttempts, reviewQueueItems } from "@/lib/attempts/progress";
import { unreadReviewIds } from "@/lib/attempts/review-status";
import { getSeenReviewIds, listOwnAttempts, reviewQueue } from "@/lib/attempts/store";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { unreadReplySummary } from "@/lib/replies/store";
import { isPlacementQuestionId } from "@/lib/placement/logic";
import { unseenPlacementResultCount } from "@/lib/placement/learner-results";
import { learnerVisibleChapters } from "@/lib/placement/store";
import { placementReviewerSummary } from "@/lib/placement/reviewer-tracking";

/**
 * Server side of the sidebar: the verified role and live counts.
 * Visibility only mirrors page permissions; the pages enforce access.
 */
export async function NavData() {
  const { userId } = await auth();
  const metadata = userId ? (await currentUser())?.publicMetadata : null;
  const role = parseRole(metadata);
  const administrator = parseAdministrator(metadata);
  const configured = isSupabaseConfigured();
  let pending = 0;
  let unread = 0;
  let placementAnswers = 0;
  if (userId && configured && role === "reviewer") {
    // The Review queue lists introductory answers; Placement answers have their own lists on Placement Results.
    pending = await reviewQueue(userId)
      .then((attempts) => reviewQueueItems(attempts.filter((attempt) => !isPlacementQuestionId(attempt.questionId))).filter((item) => item.pending).length)
      .catch(() => 0);
    // New Placement answers: waiting for review and not yet marked read.
    placementAnswers = (await placementReviewerSummary({ userId, role }))?.newAnswers ?? 0;
  }
  if (userId && configured && role === "learner") {
    unread = await Promise.all([listOwnAttempts(userId), getSeenReviewIds(userId)])
      // Placement Test reviews never count as "new feedback": they are released per chapter on the Placement Test page.
      .then(([attempts, seen]) => (seen ? unreadReviewIds(latestAttempts(attempts.filter((attempt) => !isPlacementQuestionId(attempt.questionId))), seen).length : 0))
      .catch(() => 0);
  }
  // Unread messages for the signed-in person only (messages from the other person since they last opened each thread).
  const messages = userId && configured && role ? ((await unreadReplySummary({ userId, role }))?.total ?? 0) : 0;
  // Placement results Lauren can now see but has not opened yet (her own only).
  const placementResults = userId && configured && role === "learner" ? await unseenPlacementResultCount({ userId, role }) : 0;
  // The Placement Test link is hidden for a learner until at least one chapter is visible to her (0010).
  const placementOpen =
    userId && configured && role === "learner" ? await learnerVisibleChapters({ userId, role }, userId).then((chapters) => chapters.size > 0).catch(() => false) : false;
  // People who signed up and are waiting for the Administrator.
  const signUps = administrator ? await waitingCount().catch(() => 0) : 0;
  // Students who asked for another subject.
  const asking = administrator && configured ? [...((await listAccess())?.values() ?? [])].filter((access) => access.asked.length > 0).length : 0;
  // A subject's Lessons link appears with the first lesson this person can read in it.
  const published = userId && role && configured ? await listPublished({ userId, role }).catch(() => []) : [];
  // Everything under Biology, for a student who doesn't have it.
  const closed = userId && role === "learner" && !(await canStudy({ userId, role }, "biology")) ? ["biology"] : [];
  const withoutLessons = subjects.filter((subject) => !published.some((lesson) => lesson.subject === subject.id)).map((subject) => `lessons-${subject.id}`);
  return (
    <StudyNav
      role={administrator ? "administrator" : role}
      counts={{ "pending-review": pending, "unread-feedback": unread, "unread-messages": messages, "new-placement-results": placementResults, "new-placement-answers": placementAnswers, "new-sign-ups": signUps, "subject-requests": asking }}
      hiddenIds={[...closed, ...withoutLessons, ...(role === "learner" && !placementOpen ? ["placement-test"] : [])]}
    />
  );
}
