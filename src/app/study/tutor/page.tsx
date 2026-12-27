import { notFound } from "next/navigation";
import { AI_FEATURES_ENABLED } from "@/lib/ai/feature";
import { TutorChat } from "@/components/tutor-chat";
import { getViewer } from "@/lib/auth/viewer";

export default async function TutorPage() {
  await getViewer();
  if (!AI_FEATURES_ENABLED) notFound();

  return <TutorChat />;
}
