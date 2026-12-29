import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getOrCreateRequestId,
  logStructured,
  sendOpsAlert,
} from "@/lib/logger";

export const dynamic = "force-dynamic";

const HEALTH_QUERY_TIMEOUT_MS = 2_000;

export async function GET(request: Request) {
  const requestId = getOrCreateRequestId(request);
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("DB timeout")), HEALTH_QUERY_TIMEOUT_MS)
      ),
    ]);

    return NextResponse.json(
      { status: "ok", database: "connected" },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "x-request-id": requestId,
        },
      }
    );
  } catch (err) {
    logStructured({
      level: "error",
      event: "HEALTH_CHECK_FAILED",
      requestId,
      route: "/api/health",
      msg: "Database health check gagal atau timeout.",
      meta: err,
    });
    sendOpsAlert({
      event: "HEALTH_CHECK_FAILED",
      requestId,
      route: "/api/health",
      msg: "Koneksi database health check gagal (503).",
    });
    return NextResponse.json(
      { status: "unavailable", database: "disconnected" },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "x-request-id": requestId,
        },
      }
    );
  }
}
