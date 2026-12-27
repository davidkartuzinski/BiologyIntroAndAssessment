import { auth, currentUser } from "@clerk/nextjs/server";
import { checkUpload } from "@/lib/attempts/logic";
import { parseAdministrator, parseRole } from "@/lib/auth/roles";
import { storeLessonImage } from "@/lib/lessons/image-store";
import { MAX_LESSON_IMAGE_BYTES, uploadedImageUrl } from "@/lib/lessons/images";
import { LessonStoreError } from "@/lib/lessons/store";

const refuse = (status: number, error: string) => Response.json({ error }, { status });

/** A picture for a lesson, sent by the editor as the request body. */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return refuse(401, "Please sign in.");
  const metadata = (await currentUser())?.publicMetadata;
  if (!parseRole(metadata) || !parseAdministrator(metadata)) return refuse(403, "Only an administrator can add pictures to lessons.");
  const tooLarge = "This picture is larger than 4 MB. Make it smaller and try again.";
  if (Number(request.headers.get("content-length") ?? 0) > MAX_LESSON_IMAGE_BYTES) return refuse(413, tooLarge);
  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > MAX_LESSON_IMAGE_BYTES) return refuse(413, tooLarge);
    const verdict = checkUpload(bytes, 0, 1);
    if (!verdict.ok) return refuse(422, verdict.message);
    return Response.json({ url: uploadedImageUrl(await storeLessonImage(bytes, verdict.type)) }, { status: 201 });
  } catch (error) {
    if (error instanceof LessonStoreError) return refuse(500, error.message);
    console.error("[lesson images] upload failed", error);
    return refuse(500, "The picture could not be uploaded. Please try again.");
  }
}
