import { auth, currentUser } from "@clerk/nextjs/server";
import { parseRole } from "@/lib/auth/roles";
import { readLessonImage, studentMayReadImage } from "@/lib/lessons/image-store";
import { isImageId } from "@/lib/lessons/images";

/**
 * Sends a lesson picture to staff, and to students who can read a lesson it is
 * in. Nobody else gets it. The browser may keep a copy but must ask again each time, so the
 * account is checked on every view. A picture never changes, so its ID is
 * enough to say "you already have it".
 */
export async function GET(request: Request, { params }: RouteContext<"/api/lesson-images/[id]">) {
  const { userId } = await auth();
  if (!userId) return new Response("Please sign in.", { status: 401 });
  const role = parseRole((await currentUser())?.publicMetadata);
  if (!role) return new Response("This account has not been approved.", { status: 403 });
  const { id } = await params;
  if (!isImageId(id)) return new Response("Not found", { status: 404 });
  if (role === "learner" && !(await studentMayReadImage(userId, id))) return new Response("Not found", { status: 404 });
  const headers = { "Cache-Control": "private, no-cache", ETag: `"${id}"` };
  if (request.headers.get("if-none-match")?.includes(id)) return new Response(null, { status: 304, headers });
  const image = await readLessonImage(id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(image, { headers: { ...headers, "Content-Type": image.type } });
}
