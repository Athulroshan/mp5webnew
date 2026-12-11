import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  INSPECTOR_SESSION_COOKIE,
  createVisitorId,
  signVisitorSession,
  verifyVisitorSession,
} from "@/lib/session-token";

/**
 * Automatically issues a per-browser/per-device signed HttpOnly session cookie
 * for inspection routes so users never see a login prompt while keeping every
 * user's drafts, photos, and reports strictly isolated.
 */
export function proxy(request: NextRequest) {
  const existingCookie = request.cookies.get(INSPECTOR_SESSION_COOKIE)?.value;
  const existingVisitorId = existingCookie ? verifyVisitorSession(existingCookie) : null;

  if (existingVisitorId) {
    return NextResponse.next();
  }

  const newVisitorId = createVisitorId();
  const signedToken = signVisitorSession(newVisitorId);

  // Inject the new cookie into the forwarded request headers so Server Components
  // and Route Handlers read the exact same visitor identity on the first request.
  const requestHeaders = new Headers(request.headers);
  const rawCookies = request.headers.get("cookie") || "";
  const filteredCookies = rawCookies
    .split(";")
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(`${INSPECTOR_SESSION_COOKIE}=`));
  filteredCookies.push(`${INSPECTOR_SESSION_COOKIE}=${signedToken}`);
  requestHeaders.set("cookie", filteredCookies.join("; "));

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.cookies.set(INSPECTOR_SESSION_COOKIE, signedToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}

export const config = {
  matcher: [
    "/inspections",
    "/inspections/:path*",
    "/api/inspections",
    "/api/inspections/:path*",
    "/api/upload",
  ],
};
