import { getDrafts, postDraft } from "@/lib/lessons/api";

export async function GET(request: Request) {
  return getDrafts("lesson-plan", request);
}

export async function POST(request: Request) {
  return postDraft("lesson-plan", request);
}
