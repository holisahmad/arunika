import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const EBOOK_DIR = path.resolve("storage/ebooks");

/**
 * Jalur PDF mentah ditutup untuk member guna mencegah auto-capture oleh IDM.
 * Member membaca melalui endpoint WebP per halaman (/api/ebooks/[id]/pages/[page]).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (!isAdmin) {
    return NextResponse.json(
      {
        error:
          "Akses PDF langsung dinonaktifkan. Gunakan ruang baca halaman WebP.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const ebook = await prisma.ebook.findUnique({ where: { id } });
  if (!ebook) {
    return NextResponse.json({ error: "eBook tidak ditemukan." }, { status: 404 });
  }

  const safeName = path.basename(ebook.filePath);
  const fullPath = path.join(EBOOK_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "File PDF tidak tersedia." }, { status: 404 });
  }

  const pdfBytes = fs.readFileSync(fullPath);
  await recordAuditLog({
    actorId: session.userId,
    action: "ADMIN_VIEW_EBOOK_PDF",
    metadata: { ebookId: id },
  });
  return new NextResponse(pdfBytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": "no-store, private, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
