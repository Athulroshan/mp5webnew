import crypto from "crypto";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret";

export const INSPECTOR_SESSION_COOKIE = "mpss_inspector_session";

/** Generate a cryptographically random anonymous inspector ID */
export function createVisitorId(): string {
  return `anon_${crypto.randomUUID()}`;
}

/** Sign an HttpOnly session token for an anonymous inspector/device */
export function signVisitorSession(visitorId: string): string {
  return jwt.sign({ id: visitorId, type: "visitor" }, JWT_SECRET, {
    expiresIn: "365d",
  });
}

/** Verify an anonymous inspector session token and return the visitorId, or null */
export function verifyVisitorSession(token: string): string | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { id?: string; type?: string };
    if (
      payload &&
      typeof payload.id === "string" &&
      payload.id.startsWith("anon_")
    ) {
      return payload.id;
    }
    return null;
  } catch {
    return null;
  }
}
