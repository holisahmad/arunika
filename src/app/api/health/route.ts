import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const HEALTH_QUERY_TIMEOUT_MS = 2_000;

export async function GET() {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("DB timeout")), HEALTH_QUERY_TIMEOUT_MS)
      ),
    ]);

    return NextResponse.json(
      { status: "ok", database: "connected" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "unavailable", database: "disconnected" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
