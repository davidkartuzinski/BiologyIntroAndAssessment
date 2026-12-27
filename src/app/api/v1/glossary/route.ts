import { getGlossaryWords } from "@/lib/lessons/api";

/** The words a subject already has, for tools that build lessons. */
export async function GET(request: Request) {
  return getGlossaryWords(request);
}
