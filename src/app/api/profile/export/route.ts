import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { maskAccountNumber } from "@/lib/dashboard-helpers";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }

  if (session.impersonatorId) {
    return NextResponse.json(
      { error: "Ekspor data pribadi tidak diizinkan saat Mode Bantuan admin." },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`export:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan ekspor data. Coba lagi dalam 1 menit." },
      { status: 429 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      waNumber: true,
      city: true,
      role: true,
      referralCode: true,
      termsVersion: true,
      termsAcceptedAt: true,
      createdAt: true,
      bankAccount: {
        select: {
          bankName: true,
          accountNumber: true,
          accountHolderName: true,
          isLocked: true,
          lockedAt: true,
        },
      },
      wallet: {
        select: {
          referralBalance: true,
          cycleWithdrawableBalance: true,
          lockedStageBalance: true,
          consultantBalance: true,
          totalWithdrawn: true,
        },
      },
      cycles: {
        orderBy: { cycleNumber: "asc" },
        select: {
          cycleNumber: true,
          status: true,
          currentStage: true,
          activatedAt: true,
          completedAt: true,
        },
      },
      deposits: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          cycleNumber: true,
          baseAmount: true,
          activationFee: true,
          bankFee: true,
          uniqueCode: true,
          totalAmount: true,
          paymentMethod: true,
          status: true,
          createdAt: true,
        },
      },
      withdrawals: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          sourceType: true,
          grossAmount: true,
          feeAmount: true,
          bankFee: true,
          netAmount: true,
          status: true,
          createdAt: true,
        },
      },
      ebookReadProgress: {
        orderBy: { updatedAt: "desc" },
        select: {
          maxPageReached: true,
          totalPages: true,
          maxPercent: true,
          updatedAt: true,
          ebook: { select: { title: true } },
        },
      },
      supportTickets: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          category: true,
          subject: true,
          status: true,
          createdAt: true,
          messages: {
            where: { isInternal: false },
            orderBy: { createdAt: "asc" },
            select: {
              sender: { select: { role: true } },
              message: true,
              createdAt: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json(
      { error: "Akun tidak ditemukan." },
      { status: 404 }
    );
  }

  await recordAuditLog({
    actorId: user.id,
    action: "MEMBER_DATA_EXPORTED",
    ipAddress: ip,
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      waNumber: user.waNumber,
      city: user.city,
      role: user.role,
      referralCode: user.referralCode,
      termsVersion: user.termsVersion,
      termsAcceptedAt: user.termsAcceptedAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
    },
    bankAccount: user.bankAccount
      ? {
          bankName: user.bankAccount.bankName,
          maskedAccountNumber: maskAccountNumber(user.bankAccount.accountNumber),
          accountHolderName: user.bankAccount.accountHolderName,
          isLocked: user.bankAccount.isLocked,
          lockedAt: user.bankAccount.lockedAt?.toISOString() ?? null,
        }
      : null,
    wallet: user.wallet,
    cycles: user.cycles.map((c) => ({
      ...c,
      activatedAt: c.activatedAt?.toISOString() ?? null,
      completedAt: c.completedAt?.toISOString() ?? null,
    })),
    deposits: user.deposits.map((d) => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
    })),
    withdrawals: user.withdrawals.map((w) => ({
      ...w,
      createdAt: w.createdAt.toISOString(),
    })),
    ebookProgress: user.ebookReadProgress.map((p) => ({
      ebookTitle: p.ebook.title,
      maxPageReached: p.maxPageReached,
      totalPages: p.totalPages,
      maxPercent: p.maxPercent,
      updatedAt: p.updatedAt.toISOString(),
    })),
    supportTickets: user.supportTickets.map((t) => ({
      id: t.id,
      category: t.category,
      subject: t.subject,
      status: t.status,
      createdAt: t.createdAt.toISOString(),
      messages: t.messages.map((m) => ({
        senderRole: m.sender.role,
        message: m.message,
        createdAt: m.createdAt.toISOString(),
      })),
    })),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="data-pribadi-${user.username}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
