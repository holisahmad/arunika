import crypto from "node:crypto";
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession, isModuleFrozen } from "@/lib/auth";
import { calculateDepositBreakdown } from "@/lib/matrix-math";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sanitizeAndCompressToWebp } from "@/lib/file-security";
import {
  clearReservedDepositInvoice,
  getReservedDepositInvoice,
  isDepositEligible,
} from "@/lib/deposit-invoice";

const PROOF_DIR = path.resolve("storage/proofs");

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }
  if (session.mustChangePassword) {
    return NextResponse.json(
      {
        error: "Anda wajib membuat password baru terlebih dahulu.",
        mustChangePassword: true,
      },
      { status: 403 }
    );
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  const deposits = await prisma.deposit.findMany({
    where: isAdmin ? {} : { userId: session.userId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      userId: true,
      cycleNumber: true,
      baseAmount: true,
      activationFee: true,
      uniqueCode: true,
      totalAmount: true,
      paymentMethod: true,
      proofImageUrl: isAdmin,
      status: true,
      rejectReason: true,
      createdAt: true,
      reviewedAt: true,
      user: { select: { username: true, fullName: true, city: true } },
    },
  });

  return NextResponse.json({ deposits });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }
  if (session.mustChangePassword) {
    return NextResponse.json(
      {
        error: "Anda wajib membuat password baru terlebih dahulu.",
        mustChangePassword: true,
      },
      { status: 403 }
    );
  }
  if (session.impersonatorId) {
    return NextResponse.json(
      {
        error:
          "Pengajuan deposit tidak diizinkan saat Mode Bantuan Admin aktif (hanya baca).",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`deposit:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak pengajuan deposit. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  if (await isModuleFrozen("FREEZE_DEPOSIT")) {
    return NextResponse.json(
      { error: "Modul deposit sedang dibekukan sementara." },
      { status: 503 }
    );
  }

  let writtenPath: string | null = null;

  try {
    const formData = await request.formData();
    const file = formData.get("proof") as File | null;
    const uniqueCodeRaw = Number(formData.get("uniqueCode"));
    const paymentMethodRaw = String(
      formData.get("paymentMethod") || "TRANSFER_MANUAL"
    );
    const paymentMethod =
      paymentMethodRaw === "QRIS" ? "QRIS" : "TRANSFER_MANUAL";

    if (!file || file.size === 0) {
      return NextResponse.json(
        { error: "Bukti transfer wajib diunggah." },
        { status: 400 }
      );
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran gambar maksimal 5 MB." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(uniqueCodeRaw) ||
      uniqueCodeRaw < 1 ||
      uniqueCodeRaw > 999
    ) {
      return NextResponse.json(
        {
          error:
            "Kode unik tagihan tidak valid. Muat ulang halaman Deposit untuk mendapatkan tagihan resmi.",
        },
        { status: 400 }
      );
    }

    const breakdown = calculateDepositBreakdown(uniqueCodeRaw);

    // Validasi magic bytes + metadata + kompresi aman ke WebP sebelum transaksi
    const inputBuf = Buffer.from(await file.arrayBuffer());
    let webpBuf: Buffer;
    try {
      webpBuf = await sanitizeAndCompressToWebp(inputBuf);
    } catch (imgErr) {
      return NextResponse.json(
        {
          error:
            imgErr instanceof Error
              ? imgErr.message
              : "File bukti transfer tidak valid.",
        },
        { status: 400 }
      );
    }

    fs.mkdirSync(PROOF_DIR, { recursive: true });
    const fileName = `proof-${crypto.randomUUID()}.webp`;
    const destPath = path.join(PROOF_DIR, fileName);
    fs.writeFileSync(destPath, webpBuf);
    writtenPath = destPath;

    const deposit = await prisma.$transaction(async (tx) => {
      // Lock baris user agar klik dobel / race tidak membuat dua pending
      const users = await tx.$queryRaw<
        Array<{ id: string; role: UserRole; isSuspended: boolean }>
      >`
        SELECT id, role, "isSuspended"
        FROM "User"
        WHERE id = ${session.userId}
        FOR UPDATE
      `;
      const user = users[0];
      if (!user) {
        throw new Error("Akun tidak ditemukan.");
      }

      const [latestCycle, pendingExists] = await Promise.all([
        tx.matrixCycle.findFirst({
          where: { userId: session.userId },
          orderBy: { cycleNumber: "desc" },
          select: { cycleNumber: true, status: true },
        }),
        tx.deposit.findFirst({
          where: { userId: session.userId, status: "PENDING" },
          select: { id: true },
        }),
      ]);

      const eligibility = isDepositEligible({
        role: user.role,
        isSuspended: user.isSuspended,
        hasPendingDeposit: Boolean(pendingExists),
        cycleStatus: latestCycle?.status ?? null,
      });
      if (!eligibility.eligible) {
        throw new Error(eligibility.reason || "Akun tidak memenuhi syarat deposit.");
      }

      const cycleNumber = latestCycle?.cycleNumber ?? 1;
      const reserved = getReservedDepositInvoice(session.userId, cycleNumber);
      if (reserved && reserved.uniqueCode !== uniqueCodeRaw) {
        throw new Error(
          "Nominal kode unik tidak cocok dengan tagihan aktif. Muat ulang halaman Deposit."
        );
      }

      const created = await tx.deposit.create({
        data: {
          userId: session.userId,
          cycleNumber,
          baseAmount: breakdown.baseAmount,
          activationFee: breakdown.activationFee,
          uniqueCode: breakdown.uniqueCode,
          totalAmount: breakdown.totalAmount,
          paymentMethod,
          proofImageUrl: `/api/deposits/proof/${fileName}`,
        },
        select: {
          id: true,
          cycleNumber: true,
          totalAmount: true,
          uniqueCode: true,
          paymentMethod: true,
          status: true,
          createdAt: true,
        },
      });

      clearReservedDepositInvoice(session.userId, cycleNumber);
      return created;
    });

    return NextResponse.json({ ok: true, deposit });
  } catch (err) {
    // Hapus file bukti yatim jika validasi/DB transaksi gagal
    if (writtenPath && fs.existsSync(writtenPath)) {
      try {
        fs.unlinkSync(writtenPath);
      } catch {
        // ignore cleanup error
      }
    }
    const msg =
      err instanceof Error ? err.message : "Gagal memproses pengajuan deposit.";
    const status =
      msg.includes("menunggu verifikasi") || msg.includes("sudah aktif")
        ? 409
        : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
