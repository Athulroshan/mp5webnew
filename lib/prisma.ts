/**
 * Prisma client singleton with reachability circuit-breaker for HTTPS REST fallback
 * Prevents repeated 10s TCP connect stalls when Postgres port 6543 is filtered locally.
 */
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaOfflineUntil?: number;
};

/** Shared Prisma client instance */
export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export function isPrismaCircuitOpen(): boolean {
  return Boolean(
    globalForPrisma.prismaOfflineUntil &&
      globalForPrisma.prismaOfflineUntil > Date.now()
  );
}

export function markPrismaCircuitOpen(ms = 30_000): void {
  globalForPrisma.prismaOfflineUntil = Date.now() + ms;
}

function isConnectivityOrSchemaError(err: unknown): boolean {
  const msg = String((err as any)?.message || "");
  const code = String((err as any)?.code || "");
  return (
    msg.includes("Can't reach database server") ||
    msg.includes("P1001") ||
    msg.includes("P1002") ||
    code === "P1001" ||
    code === "P1002"
  );
}

/**
 * Run a Prisma query; if Postgres TCP connectivity is blocked, opens a 30s circuit
 * and immediately invokes the HTTPS Supabase REST fallback.
 */
export async function prismaOrFallback<T>(
  prismaFn: () => Promise<T>,
  fallbackFn: () => Promise<T>
): Promise<T> {
  if (isPrismaCircuitOpen()) {
    return fallbackFn();
  }
  try {
    return await prismaFn();
  } catch (err: any) {
    if (err?.code === "P2002") throw err;
    if (isConnectivityOrSchemaError(err)) {
      markPrismaCircuitOpen();
    }
    return fallbackFn();
  }
}
