import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";

const WD_PROOF_DIR = path.resolve("storage/wd-proofs");

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }

  const { file } = await context.params;
  if (!file || file.includes("/") || file.includes("\\") || file.includes("..")) {
    return NextResponse.json(
      { error: "Lokasi berkas tidak valid." },
      { status: 400 }
    );
  }

  const safeName = path.basename(file);
  if (!/^wd-proof-[a-zA-Z0-9_-]+\.webp$/.test(safeName)) {
    return NextResponse.json(
      { error: "Nama berkas tidak valid." },
      { status: 400 }
    );
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (!isAdmin) {
    const owner = await prisma.withdrawal.findFirst({
      where: {
        transferProofUrl: `/api/withdrawals/proof/${safeName}`,
        userId: session.userId,
      },
      select: { id: true },
    });
    if (!owner) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin untuk mengakses data ini." },
        { status: 403 }
      );
    }
  }

  const fullPath = path.resolve(WD_PROOF_DIR, safeName);
  if (!fullPath.startsWith(WD_PROOF_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return NextResponse.json(
      { error: "Data atau berkas tidak ditemukan." },
      { status: 404 }
    );
  }

  const data = await fs.promises.readFile(fullPath);
  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
