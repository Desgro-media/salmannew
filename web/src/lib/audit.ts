import { prisma } from "@/lib/db";
import { requestIp } from "@/lib/request-ip";

interface AuditEntry {
  action: string;
  actorId?: string;
  actorEmail?: string;
  target?: string;
}

/**
 * Writes one line of the staff audit log (see the AuditLog model). A failure to
 * log is reported and swallowed, so it never blocks the work being logged.
 */
export async function audit(request: Request, entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        ...entry,
        actorEmail: entry.actorEmail?.slice(0, 254),
        target: entry.target ?? new URL(request.url).pathname,
        ip: requestIp(request),
      },
    });
  } catch (error) {
    console.error("[audit] could not record", entry.action, error);
  }
}
