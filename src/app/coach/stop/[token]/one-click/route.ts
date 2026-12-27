import { NextResponse } from "next/server";
import { stopEmails } from "@/lib/coaching/store";

/** The unsubscribe button that mail programs show themselves (RFC 8058): one POST, no page. */
export async function POST(_request: Request, { params }: RouteContext<"/coach/stop/[token]/one-click">) {
  const { token } = await params;
  try {
    return new Response(null, { status: (await stopEmails(token)) ? 200 : 404 });
  } catch {
    return new Response(null, { status: 500 });
  }
}

/** Someone who opens the address gets the normal page, where nothing happens until they press the button. */
export async function GET(request: Request, { params }: RouteContext<"/coach/stop/[token]/one-click">) {
  const { token } = await params;
  return NextResponse.redirect(new URL(`/coach/stop/${encodeURIComponent(token)}`, request.url));
}
