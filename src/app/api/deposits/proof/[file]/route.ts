import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";

const PROOF_DIR = path.resolve("storage/proofs");

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { file } = await context.params;
  if (!file || file.includes("/") || file.includes("\\") || file.includes("..")) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const safeName = path.basename(file);
  if (!/^proof-[a-zA-Z0-9_-]+\.webp$/.test(safeName)) {
    return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (!isAdmin) {
    const owner = await prisma.deposit.findFirst({
      where: {
        proofImageUrl: `/api/deposits/proof/${safeName}`,
        userId: session.userId,
      },
      select: { id: true },
    });
    if (!owner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const fullPath = path.resolve(PROOF_DIR, safeName);
  if (!fullPath.startsWith(PROOF_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const data = fs.readFileSync(fullPath);
  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
