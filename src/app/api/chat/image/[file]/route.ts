import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";

const CHAT_IMG_DIR = path.resolve("storage/chat");

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const { file } = await context.params;
  if (!file || file.includes("/") || file.includes("\\") || file.includes("..")) {
    return NextResponse.json({ error: "Lokasi berkas tidak valid." }, { status: 400 });
  }

  const safeName = path.basename(file);
  if (!/^chat-[a-zA-Z0-9_-]+\.webp$/.test(safeName)) {
    return NextResponse.json({ error: "Nama berkas tidak valid." }, { status: 400 });
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (!isAdmin) {
    // Member hanya boleh membuka gambar dari pesan non-internal pada tiket/ruang miliknya
    // (termasuk lampiran yang dikirim oleh Admin pada tiket miliknya).
    const msg = await prisma.supportChatMessage.findFirst({
      where: {
        imageUrlsJson: { contains: safeName },
        isInternal: false,
        OR: [
          { ticket: { userId: session.userId } },
          { roomUserId: session.userId },
        ],
      },
      select: { id: true },
    });
    if (!msg) {
      return NextResponse.json({ error: "Anda tidak memiliki izin untuk mengakses data ini." }, { status: 403 });
    }
  }

  const fullPath = path.resolve(CHAT_IMG_DIR, safeName);
  if (!fullPath.startsWith(CHAT_IMG_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Data atau berkas tidak ditemukan." }, { status: 404 });
  }

  const data = fs.readFileSync(fullPath);
  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
