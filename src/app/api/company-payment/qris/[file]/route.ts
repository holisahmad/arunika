import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getServerSession } from "@/lib/auth";

const QRIS_DIR = path.resolve("storage/qris");

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const { file } = await context.params;
  const safeName = path.basename(file);
  const fullPath = path.join(QRIS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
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
