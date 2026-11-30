import { isIP } from "node:net";

/**
 * The visitor's address, for counting attempts and for the audit log.
 *
 * Trustworthy on Vercel, which overwrites x-forwarded-for with the address it
 * actually saw. On a host that passes the client's own header through, a visitor
 * could choose this value, so put such a host behind a proxy that sets it.
 */
export function requestIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip")?.trim();
  return ip && isIP(ip) ? ip : "unknown";
}
