import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  finalizeGatewayWithdrawalFailure,
  reviewWithdrawal,
} from "@/lib/wallet-service";
import { recordAuditLog } from "@/lib/audit";
import { evaluateWithdrawalApprovalStep } from "@/lib/anti-fraud";
import {
  createGatewayDisbursement,
  getGatewayRuntimeConfig,
} from "@/lib/payment-gateway";

const reviewSchema = z.object({
  action: z.enum(["APPROVED", "REJECTED"]),
  rejectReason: z.string().optional(),
  note: z.string().max(200).optional(),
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
      select: {
        id: true,
        userId: true,
        grossAmount: true,
        netAmount: true,
        status: true,
        firstCheckedById: true,
        externalId: true,
        gatewayStatus: true,
        bankSnapshotJson: true,
      },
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

    // Jika WD nominal besar (2nd approval) dan disbursement gateway aktif,
    // kirim ke gateway setelah persetujuan kedua (status tetap PENDING sampai webhook selesai).
    if (parsed.data.action === "APPROVED" && wd.status === "PENDING") {
      const stepCheck = evaluateWithdrawalApprovalStep({
        grossAmount: wd.grossAmount,
        ownerId: wd.userId,
        actorId: auth.session.userId,
        firstCheckedById: wd.firstCheckedById,
      });
      if (!stepCheck.ok) {
        return NextResponse.json({ error: stepCheck.error }, { status: 400 });
      }
      if (stepCheck.step === "FINAL_APPROVE" && wd.firstCheckedById) {
        const cfg = await getGatewayRuntimeConfig();
        if (cfg.disbursementEnabled) {
          const externalId =
            wd.externalId || `ARN-WD-${wd.userId.slice(-6).toUpperCase()}-${Date.now()}`;
          const bank = JSON.parse(wd.bankSnapshotJson) as {
            bankName: string;
            accountNumber: string;
            accountHolderName: string;
          };
          const disb = await createGatewayDisbursement({
            externalId,
            bankName: bank.bankName,
            accountNumber: bank.accountNumber,
            accountHolderName: bank.accountHolderName,
            amount: wd.netAmount,
            description: `Penarikan dana Arunika (${wd.id})`,
          });
          if (!disb.ok) {
            await finalizeGatewayWithdrawalFailure(wd.id, disb.error);
            await recordAuditLog({
              actorId: auth.session.userId,
              action: "GATEWAY_WD_FAILED_REFUNDED",
              targetUserId: wd.userId,
              metadata: { withdrawalId: id, externalId, reason: disb.error },
            });
            return NextResponse.json({ error: disb.error }, { status: 502 });
          }
          await prisma.withdrawal.update({
            where: { id: wd.id },
            data: {
              provider: disb.provider,
              externalId,
              gatewayStatus: "PROCESSING",
              reviewedById: auth.session.userId,
              gatewaySummaryJson: JSON.stringify(disb.summary),
            },
          });
          await recordAuditLog({
            actorId: auth.session.userId,
            action: "GATEWAY_WD_DISBURSED",
            targetUserId: wd.userId,
            metadata: { withdrawalId: id, externalId, provider: disb.provider },
          });
          return NextResponse.json({
            ok: true,
            status: "PROCESSING",
            gatewayDisbursed: true,
          });
        }
      }
    }

    const res = await reviewWithdrawal(
      id,
      auth.session.userId,
      parsed.data.action,
      parsed.data.rejectReason,
      parsed.data.note
    );

    await recordAuditLog({
      actorId: auth.session.userId,
      action:
        res.status === "FIRST_CHECKED"
          ? "FIRST_CHECK_WD"
          : res.status === "APPROVED"
          ? "APPROVE_WD"
          : "REJECT_WD",
      targetUserId: wd.userId,
      metadata: {
        withdrawalId: id,
        note: parsed.data.note?.trim() || undefined,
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
