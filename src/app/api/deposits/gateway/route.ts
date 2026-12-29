import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession, isModuleFrozen } from "@/lib/auth";
import { calculateDepositBreakdown } from "@/lib/matrix-math";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  clearReservedDepositInvoice,
  getOrReserveDepositInvoice,
  isDepositEligible,
} from "@/lib/deposit-invoice";
import {
  createGatewayQrisCharge,
  createGatewayVirtualAccount,
  getGatewayRuntimeConfig,
} from "@/lib/payment-gateway";
import { recordAuditLog } from "@/lib/audit";

const gatewayDepositSchema = z.object({
  method: z.enum(["QRIS_AUTO", "VA_AUTO"]),
  bankCode: z.string().trim().min(2).max(20).optional(),
  uniqueCode: z.number().int().min(1).max(999).optional(),
});

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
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
          "Pembuatan tagihan deposit tidak diizinkan saat Mode Bantuan Admin aktif (hanya baca).",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`dep-gw:${session.userId}:${ip}`, 6, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan tagihan. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  if (await isModuleFrozen("FREEZE_DEPOSIT")) {
    return NextResponse.json(
      { error: "Modul deposit sedang dibekukan sementara." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const parsed = gatewayDepositSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Pilihan metode deposit otomatis tidak valid." },
        { status: 400 }
      );
    }

    const cfg = await getGatewayRuntimeConfig();
    if (parsed.data.method === "QRIS_AUTO" && !cfg.qrisEnabled) {
      return NextResponse.json(
        {
          error:
            "QRIS otomatis belum aktif di server. Silakan gunakan Transfer Bank Manual.",
        },
        { status: 503 }
      );
    }
    if (parsed.data.method === "VA_AUTO") {
      if (!cfg.vaEnabled) {
        return NextResponse.json(
          {
            error:
              "Virtual Account otomatis belum aktif di server. Silakan gunakan Transfer Bank Manual.",
          },
          { status: 503 }
        );
      }
      if (!parsed.data.bankCode || !cfg.vaBanks.includes(parsed.data.bankCode.toUpperCase())) {
        return NextResponse.json(
          { error: "Pilih bank Virtual Account yang tersedia." },
          { status: 400 }
        );
      }
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, fullName: true, role: true, isSuspended: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    }

    const [latestCycle, pendingExists] = await Promise.all([
      prisma.matrixCycle.findFirst({
        where: { userId: session.userId },
        orderBy: { cycleNumber: "desc" },
        select: { cycleNumber: true, status: true },
      }),
      prisma.deposit.findFirst({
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
      return NextResponse.json(
        { error: eligibility.reason || "Akun tidak memenuhi syarat deposit." },
        { status: 409 }
      );
    }

    const cycleNumber = latestCycle?.cycleNumber ?? 1;
    const reserved = getOrReserveDepositInvoice(
      session.userId,
      cycleNumber,
      new Set()
    );
    const uniqueCode = parsed.data.uniqueCode ?? reserved.uniqueCode;
    const breakdown = calculateDepositBreakdown(uniqueCode, cfg.depositBankFee);

    const externalId = `ARN-DEP-${session.userId.slice(-6).toUpperCase()}-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    let provider = cfg.provider;
    let gatewayPayCode = "";
    let gatewayBankCode: string | null = null;
    let gatewaySummary: Record<string, unknown> = {};

    if (parsed.data.method === "QRIS_AUTO") {
      const qris = await createGatewayQrisCharge({
        externalId,
        amount: breakdown.totalAmount,
        expiresAt,
      });
      provider = qris.provider;
      gatewayPayCode = qris.qrString;
      gatewaySummary = qris.summary;
    } else {
      const va = await createGatewayVirtualAccount({
        externalId,
        bankCode: parsed.data.bankCode!.toUpperCase(),
        accountName: user.fullName,
        amount: breakdown.totalAmount,
        expiresAt,
      });
      provider = va.provider;
      gatewayPayCode = va.accountNumber;
      gatewayBankCode = va.bankCode;
      gatewaySummary = va.summary;
    }

    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "User" WHERE id = ${session.userId} FOR UPDATE
      `;
      const pendingAgain = await tx.deposit.findFirst({
        where: { userId: session.userId, status: "PENDING" },
        select: { id: true },
      });
      if (pendingAgain) {
        throw new Error("Anda masih memiliki tagihan deposit yang menunggu pembayaran.");
      }
      return tx.deposit.create({
        data: {
          userId: session.userId,
          cycleNumber,
          baseAmount: breakdown.baseAmount,
          activationFee: breakdown.activationFee,
          bankFee: breakdown.bankFee,
          uniqueCode: breakdown.uniqueCode,
          totalAmount: breakdown.totalAmount,
          paymentMethod: parsed.data.method,
          provider,
          externalId,
          gatewayStatus: "PENDING",
          gatewayBankCode,
          gatewayPayCode,
          gatewayExpiresAt: expiresAt,
          gatewaySummaryJson: JSON.stringify(gatewaySummary),
        },
        select: {
          id: true,
          cycleNumber: true,
          baseAmount: true,
          activationFee: true,
          bankFee: true,
          uniqueCode: true,
          totalAmount: true,
          paymentMethod: true,
          provider: true,
          externalId: true,
          gatewayStatus: true,
          gatewayBankCode: true,
          gatewayPayCode: true,
          gatewayExpiresAt: true,
          status: true,
          createdAt: true,
        },
      });
    });

    clearReservedDepositInvoice(session.userId, cycleNumber);

    await recordAuditLog({
      actorId: session.userId,
      action: "GATEWAY_DEPOSIT_CREATED",
      targetUserId: session.userId,
      ipAddress: ip,
      metadata: {
        depositId: created.id,
        method: parsed.data.method,
        provider,
        externalId,
        totalAmount: created.totalAmount,
        bankFee: created.bankFee,
      },
    });

    return NextResponse.json({ ok: true, deposit: created });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal membuat tagihan deposit otomatis.";
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("menunggu") ? 409 : 400 }
    );
  }
}
