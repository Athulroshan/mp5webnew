import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Protects /inspections pages at the edge so signed-out visitors are
 * immediately redirected to /login before accessing QA Inspection pages.
 * Full DB + role validation happens inside every Server Component and API route.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const authToken = request.cookies.get("auth_token")?.value;
  const authHeader = request.headers.get("authorization");
  const hasBearer = Boolean(authHeader && authHeader.startsWith("Bearer "));

  if (pathname.startsWith("/api/")) {
    if (!authToken && !hasBearer) {
      return NextResponse.json(
        { success: false, message: "Authentication required" },
        {
          status: 401,
          headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" },
        }
      );
    }
    return NextResponse.next();
  }

  if (!authToken) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", `${pathname}${search || ""}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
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
