import { NextResponse } from "next/server";
import { stopNotifications } from "@/lib/notifications/store";

/** The unsubscribe button that mail programs show themselves (RFC 8058): one POST, no page. */
export async function POST(_request: Request, { params }: RouteContext<"/notifications/stop/[token]/one-click">) {
  const { token } = await params;
  try {
    return new Response(null, { status: (await stopNotifications(token)) ? 200 : 404 });
  } catch {
    return new Response(null, { status: 500 });
  }
}

/** Someone who opens the address gets the normal page, where nothing happens until they press the button. */
export async function GET(request: Request, { params }: RouteContext<"/notifications/stop/[token]/one-click">) {
  const { token } = await params;
  return NextResponse.redirect(new URL(`/notifications/stop/${encodeURIComponent(token)}`, request.url));
}
