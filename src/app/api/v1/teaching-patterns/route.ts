import { withApiKey } from "@/lib/lessons/api";
import { describePatterns } from "@/lib/lessons/describe";

/** Every Teaching Pattern with its props as JSON Schema, for tools that build lessons. */
export async function GET(request: Request) {
  return withApiKey(request, async () => Response.json({ ok: true, patterns: describePatterns() }, { headers: { "Cache-Control": "no-store" } }));
}
