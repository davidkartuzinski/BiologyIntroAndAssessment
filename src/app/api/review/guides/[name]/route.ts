import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth, currentUser } from "@clerk/nextjs/server";
import { parseAdministrator, parseRole } from "@/lib/auth/roles";
import { isLessonGuide } from "@/lib/lessons/guide-files";

/**
 * Administrators-only download of a guide: for other AI tools, or a step in how we make lessons. It sends the file in
 * guides/ from the running deployment, which a test keeps in step with the
 * lesson checks, so nobody downloads an old copy.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/review/guides/[name]">) {
  const { isAuthenticated, userId } = await auth();
  if (!isAuthenticated || !userId) return Response.json({ error: "Please sign in." }, { status: 401 });
  const metadata = (await currentUser())?.publicMetadata;
  const { name } = await params;
  if (parseRole(metadata) !== "reviewer" || !parseAdministrator(metadata)) return Response.json({ error: "Not found." }, { status: 404 });
  if (!isLessonGuide(name)) return Response.json({ error: "Not found." }, { status: 404 });

  return new Response(await readFile(path.join(process.cwd(), "guides", name)), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
