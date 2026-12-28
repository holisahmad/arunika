import { NextResponse } from "next/server";
import { DepositStatus, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { approveDepositAndPlaceSlot } from "@/lib/matrix-engine";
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
      { error: "Tidak dapat memproses review deposit saat mode impersonate." },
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

    const depCheck = await prisma.deposit.findUnique({
      where: { id },
      select: { id: true, userId: true, status: true },
    });
    if (!depCheck) {
      return NextResponse.json(
        { error: "Pengajuan deposit tidak ditemukan." },
        { status: 404 }
      );
    }
    if (depCheck.userId === auth.session.userId) {
      return NextResponse.json(
        { error: "Tidak dapat memproses review deposit akun sendiri." },
        { status: 403 }
      );
    }

    if (parsed.data.action === "REJECTED") {
      const reason = parsed.data.rejectReason?.trim() || "";
      if (reason.length < 3) {
        return NextResponse.json(
          { error: "Alasan penolakan wajib diisi." },
          { status: 400 }
        );
      }

      const rejected = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{ id: string; userId: string; status: DepositStatus }>
        >`
          SELECT id, "userId", status
          FROM "Deposit"
          WHERE id = ${id}
          FOR UPDATE
        `;
        const row = rows[0];
        if (!row) {
          throw new Error("Pengajuan deposit tidak ditemukan.");
        }
        if (row.status !== DepositStatus.PENDING) {
          throw new Error("Deposit ini sudah diproses sebelumnya.");
        }

        return tx.deposit.update({
          where: { id },
          data: {
            status: DepositStatus.REJECTED,
            rejectReason: reason,
            reviewedById: auth.session.userId,
            reviewedAt: new Date(),
          },
          select: { id: true, userId: true },
        });
      });

      await recordAuditLog({
        actorId: auth.session.userId,
        action: "REJECT_DEPOSIT",
        targetUserId: rejected.userId,
        metadata: { depositId: id, reason },
      });

      return NextResponse.json({ ok: true, status: "REJECTED" });
    }

    const result = await approveDepositAndPlaceSlot(id, auth.session.userId);
    await recordAuditLog({
      actorId: auth.session.userId,
      action: "APPROVE_DEPOSIT",
      targetUserId: depCheck.userId,
      metadata: { depositId: id, cycleId: result.cycleId },
    });

    return NextResponse.json({ ok: true, status: "APPROVED", ...result });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal memproses review deposit.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
