import { auth, currentUser } from "@clerk/nextjs/server";
import { parseAdministrator, parseRole } from "@/lib/auth/roles";
import {
  StoreError,
  downloadAttachment,
  exportSource,
  learnerDisplayName,
  reviewableLearners,
  reviewerNames,
} from "@/lib/attempts/store";
import { getCourse } from "@/lib/content";
import { getMarkingGuidance } from "@/lib/content/tutor-guide";
import { manifestCsv, planExportImages, verifyPackage, type PlannedImageInput } from "@/lib/export/images";
import { buildExportMarkdown, canExport, type ExportAttempt, type ExportReply } from "@/lib/export/markdown";
import { loadThreads } from "@/lib/replies/store";
import { testAccountIds } from "@/lib/auth/test-accounts";
import { answerKeys } from "@/lib/placement/answer-keys";
import { RESULT_LABEL, describeAnswer, isPlacementQuestionId, latestAttemptByQuestion, overriddenKey, placementQuestionText, resultVisible, reviewerResult, type PlacementExportRow } from "@/lib/placement/logic";
import { learnerVisibleChapters, resultEvents, reviewerQuestions } from "@/lib/placement/store";
import { placementCsv } from "@/lib/export/placement";
import { createZip } from "@/lib/export/zip";

const TIME_ZONE = "Asia/Kuala_Lumpur";

/**
 * Administrator-only, read-only export. Nothing here writes to the database or
 * Storage, so queue counts, review status and "new feedback" state are unchanged.
 */
export async function GET(request: Request) {
  const { isAuthenticated, userId } = await auth();
  if (!isAuthenticated || !userId) return Response.json({ error: "Please sign in." }, { status: 401 });
  const metadata = (await currentUser())?.publicMetadata;
  const role = parseRole(metadata);
  if (role !== "reviewer" || !parseAdministrator(metadata)) return Response.json({ error: "Not found." }, { status: 404 });

  const url = new URL(request.url);
  // Real learners by default. A test account is exported only when chosen on purpose (test=1).
  const assigned = await reviewableLearners(userId).catch(() => [] as string[]);
  const tests = await testAccountIds(assigned);
  const learners = assigned.filter((id) => !tests.has(id));
  const learnerId = url.searchParams.get("learner") ?? learners[0] ?? "";
  const testAccount = tests.has(learnerId);
  if (testAccount && url.searchParams.get("test") !== "1") {
    return Response.json({ error: "Test accounts are only exported when chosen on purpose." }, { status: 404 });
  }
  if (!canExport(role, testAccount ? assigned : learners, learnerId)) return Response.json({ error: "Not found." }, { status: 404 });

  const format = url.searchParams.get("format") === "zip" ? "zip" : "md";
  const includeGuidance = url.searchParams.get("guidance") === "1";
  const neutral = url.searchParams.get("label") === "neutral";

  try {
    const unit = getCourse().units[0];
    const { attempts, attachments } = await exportSource(userId, learnerId);
    const names = await reviewerNames(attempts.flatMap((attempt) => attempt.humanReviews.map((review) => review.reviewerId)));
    const questionNumber = new Map(unit.assessment.questions.map((question) => [question.id, question.number]));

    // Plan every image once; its path is reused for the ZIP entry, manifest, and report link.
    const inputs: PlannedImageInput[] = [];
    for (const attempt of attempts) {
      const photos = attachments.filter((photo) => photo.attemptId === attempt.id);
      for (const [index, photo] of photos.entries()) {
        inputs.push({
          attachmentId: photo.id,
          questionId: attempt.questionId,
          questionNumber: questionNumber.get(attempt.questionId) ?? 0,
          attemptId: attempt.id,
          attemptNumber: attempt.attemptNumber,
          index,
          recordedType: photo.contentType,
          bytes: format === "zip" ? await downloadAttachment(photo.storagePath) : undefined,
        });
      }
    }
    const planned = planExportImages(inputs, format === "zip");

    const exportAttempts: ExportAttempt[] = attempts.map((attempt) => ({
      id: attempt.id,
      questionId: attempt.questionId,
      attemptNumber: attempt.attemptNumber,
      submittedAt: attempt.submittedAt,
      answer: attempt.answer,
      assistance: attempt.assistance,
      unclearWords: attempt.unclearWords,
      reviews: attempt.humanReviews.map((review) => ({
        id: review.id,
        reviewerName: names.get(review.reviewerId) ?? "Reviewer",
        outcome: review.outcome,
        comments: review.comments,
        reviewedAt: review.reviewedAt,
      })),
      images: planned
        .filter((image) => image.attemptId === attempt.id)
        .map((image) => ({ attachmentId: image.attachmentId, path: image.path, status: image.status })),
    }));

    // Reply threads (read-only: exporting never marks replies as read).
    const learnerLabel = neutral ? "Learner A" : await learnerDisplayName(learnerId);
    const threads = await loadThreads({ userId, role }, learnerId).catch(() => null);
    let replies: Map<string, ExportReply[]> | undefined;
    if (threads) {
      const replyNames = await reviewerNames(threads.replies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId));
      const attemptNumbers = new Map(attempts.map((attempt) => [attempt.id, attempt.attemptNumber]));
      replies = new Map();
      for (const reply of threads.replies) {
        replies.set(reply.questionId, [
          ...(replies.get(reply.questionId) ?? []),
          {
            senderLabel: reply.senderRole === "learner" ? learnerLabel : `${replyNames.get(reply.senderId) ?? "Reviewer"} (reviewer)`,
            sentAt: reply.createdAt,
            body: reply.body,
            attemptNumber: reply.attemptId ? (attemptNumbers.get(reply.attemptId) ?? null) : null,
          },
        ]);
      }
    }

    // Placement Test: one row per question, with David's result and the private teaching note.
    const viewer = { userId, role } as const;
    const placementQuestions = await reviewerQuestions(viewer).catch(() => null);
    let placement: PlacementExportRow[] = [];
    if (placementQuestions?.length) {
      const keys = await answerKeys(viewer, placementQuestions.map((question) => ({ id: question.id, version: question.version })));
      // "Visible to learner" follows what she actually sees: a reviewed answer, not withdrawn, in a chapter open to her.
      const [events, open] = await Promise.all([resultEvents(viewer, learnerId), learnerVisibleChapters(viewer, learnerId)]);
      const latest = latestAttemptByQuestion(attempts.filter((attempt) => isPlacementQuestionId(attempt.questionId)));
      placement = placementQuestions.map((question) => {
        const attempt = latest.get(question.id);
        const category = reviewerResult(question.type, attempt);
        const key = keys.get(question.id);
        const correct = question.options?.find((option) => option.id === key?.correctOption);
        return {
          chapter: question.chapter,
          questionId: question.id,
          questionText: placementQuestionText(question),
          tier: question.tier,
          type: question.type,
          firstPrinciples: question.firstPrinciples,
          skill: question.skill,
          syllabusRef: question.syllabusRef,
          answer: describeAnswer(question, attempt?.answer),
          result: RESULT_LABEL[category],
          category,
          overriddenKey: overriddenKey(question.type, attempt, key),
          // Visible to the learner now (per-question release; withdrawn results count as not visible).
          released: Boolean(attempt && open.has(question.chapter) && resultVisible(attempt.humanReviews, events.get(attempt.id) ?? [])),
          // Private reviewer guidance:
          correctOption: correct ? `${correct.id}) ${correct.text ?? "(picture)"}` : null,
          modelAnswer: key?.modelAnswer ?? "",
          keyPoints: key?.keyPoints ?? [],
          teachingNote: key?.teachingNote ?? "",
        };
      });
    }
    const placementChapterTitles = new Map(getCourse().syllabusTopics.map((topic) => [topic.number, topic.title]));

    const guidance = includeGuidance
      ? new Map(unit.assessment.questions.flatMap((question) => {
          const entry = getMarkingGuidance(question.id);
          return entry ? [[question.id, entry] as const] : [];
        }))
      : undefined;

    const markdown = buildExportMarkdown({
      unit,
      learnerLabel,
      attempts: exportAttempts,
      exportedAt: new Date(),
      timeZone: TIME_ZONE,
      guidance,
      imagesIncluded: format === "zip",
      replies,
      placement,
      placementChapterTitles,
      testAccount,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `assessment-evidence-${unit.id}-${stamp}`;
    const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

    if (format === "md") {
      return new Response(markdown, {
        headers: { ...headers, "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.md"` },
      });
    }
    const encoder = new TextEncoder();
    const manifest = manifestCsv(planned, (questionId) => questionNumber.get(questionId));
    const entries = new Map<string, Uint8Array>([
      ["report.md", encoder.encode(markdown)],
      ["manifest.csv", encoder.encode(manifest)],
      ...(placement.length ? [["placement.csv", encoder.encode(placementCsv(placement))] as [string, Uint8Array]] : []),
      ...planned.filter((image) => image.bytes).map((image) => [image.path, image.bytes!] as [string, Uint8Array]),
    ]);
    const problems = verifyPackage(markdown, manifest, entries);
    if (problems.length > 0) {
      console.error("[export] package failed its consistency check", problems);
      return Response.json({ error: "The export package failed its consistency check. Nothing was changed." }, { status: 500 });
    }
    const zip = createZip([...entries].map(([name, data]) => ({ name, data })));
    return new Response(zip as unknown as BodyInit, {
      headers: { ...headers, "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${base}.zip"` },
    });
  } catch (error) {
    console.error("[export] failed", error instanceof StoreError ? error.message : error);
    return Response.json({ error: "The export could not be created. Nothing was changed." }, { status: 500 });
  }
}
