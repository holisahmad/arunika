import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { reviewWithdrawal } from "@/lib/wallet-service";
import { recordAuditLog } from "@/lib/audit";

const reviewSchema = z.object({
  action: z.enum(["APPROVED", "REJECTED"]),
  rejectReason: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (auth.session.impersonatorId) {
    return NextResponse.json(
      { error: "Tidak dapat memproses review WD saat mode impersonate." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Input review tidak valid." },
        { status: 400 }
      );
    }

    const wd = await prisma.withdrawal.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });
    if (!wd) {
      return NextResponse.json(
        { error: "Pengajuan WD tidak ditemukan." },
        { status: 404 }
      );
    }
    if (wd.userId === auth.session.userId) {
      return NextResponse.json(
        { error: "Tidak dapat memproses review WD akun sendiri." },
        { status: 403 }
      );
    }

    const res = await reviewWithdrawal(
      id,
      auth.session.userId,
      parsed.data.action,
      parsed.data.rejectReason
    );

    await recordAuditLog({
      actorId: auth.session.userId,
      action:
        parsed.data.action === "APPROVED" ? "APPROVE_WD" : "REJECT_WD",
      targetUserId: wd.userId,
      metadata: {
        withdrawalId: id,
        rejectReason: parsed.data.rejectReason?.trim() || undefined,
      },
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal memproses review WD.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
