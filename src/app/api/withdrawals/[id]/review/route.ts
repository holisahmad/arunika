import { NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/config/brand";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  finalizeGatewayWithdrawalFailure,
  reviewWithdrawal,
} from "@/lib/wallet-service";
import { recordAuditLog } from "@/lib/audit";
import {
  computeProofSha256,
  evaluateWithdrawalApprovalStep,
} from "@/lib/anti-fraud";
import { sanitizeAndCompressToWebp } from "@/lib/file-security";
import {
  createGatewayDisbursement,
  getGatewayRuntimeConfig,
} from "@/lib/payment-gateway";

const WD_PROOF_DIR = path.resolve("storage/wd-proofs");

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
  let savedProofPath: string | null = null;
  try {
    let rawAction: unknown;
    let rawRejectReason: unknown;
    let rawNote: unknown;
    let proofFile: File | null = null;

    const ct = request.headers.get("content-type") || "";
    if (ct.includes("multipart/form-data")) {
      const form = await request.formData();
      rawAction = form.get("action");
      rawRejectReason = form.get("rejectReason") || undefined;
      rawNote = form.get("note") || undefined;
      const f = form.get("proof");
      if (f instanceof File && f.size > 0) proofFile = f;
    } else {
      const body = await request.json();
      rawAction = body?.action;
      rawRejectReason = body?.rejectReason;
      rawNote = body?.note;
    }

    const parsed = reviewSchema.safeParse({
      action: rawAction,
      rejectReason: rawRejectReason,
      note: rawNote,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Input review tidak valid." },
        { status: 400 }
      );
    }

    let transferProofUrl: string | undefined;
    let transferProofHash: string | undefined;
    if (proofFile && parsed.data.action === "APPROVED") {
      if (proofFile.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Ukuran bukti transfer maksimal 5 MB." },
          { status: 400 }
        );
      }
      const rawBuf = Buffer.from(await proofFile.arrayBuffer());
      const webpBuf = await sanitizeAndCompressToWebp(rawBuf);
      transferProofHash = computeProofSha256(webpBuf);
      await fs.promises.mkdir(WD_PROOF_DIR, { recursive: true });
      const fileName = `wd-proof-${id}-${Date.now()}.webp`;
      savedProofPath = path.join(WD_PROOF_DIR, fileName);
      await fs.promises.writeFile(savedProofPath, webpBuf);
      transferProofUrl = `/api/withdrawals/proof/${fileName}`;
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
            description: `Penarikan dana ${BRAND_CONFIG.name} (${wd.id})`,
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

    if (transferProofUrl && res.status === "APPROVED") {
      await prisma.withdrawal.update({
        where: { id },
        data: { transferProofUrl, transferProofHash },
      });
    } else if (savedProofPath && fs.existsSync(savedProofPath)) {
      await fs.promises.unlink(savedProofPath).catch(() => null);
      savedProofPath = null;
    }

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
        hasTransferProof: Boolean(transferProofUrl),
        transferProofHash: transferProofHash || undefined,
      },
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    if (savedProofPath && fs.existsSync(savedProofPath)) {
      await fs.promises.unlink(savedProofPath).catch(() => null);
    }
    const msg =
      err instanceof Error ? err.message : "Gagal memproses review WD.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
