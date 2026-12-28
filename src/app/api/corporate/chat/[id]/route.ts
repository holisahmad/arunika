import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

function maskAccountNumber(num: string): string {
  if (num.length <= 4) return num;
  return `•••• ${num.slice(-4)}`;
}

/**
 * Konteks member ringkas & aman untuk kolom 3 Workspace Chat Admin (/corporate/chat).
 * Tidak pernah mengirim password, token, atau nomor rekening penuh.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: ticketId } = await context.params;
  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { userId: true },
  });

  if (!ticket) {
    return NextResponse.json(
      { error: "Tiket tidak ditemukan." },
      { status: 404 }
    );
  }

  const [user, cycle, bankAccount, deposits, withdrawals, ticketHistory] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: ticket.userId },
        select: {
          id: true,
          username: true,
          fullName: true,
          waNumber: true,
          city: true,
          role: true,
          isSuspended: true,
          isWdFrozen: true,
          createdAt: true,
          referredBy: { select: { username: true, fullName: true } },
        },
      }),
      prisma.matrixCycle.findFirst({
        where: { userId: ticket.userId },
        orderBy: { cycleNumber: "desc" },
        select: {
          cycleNumber: true,
          status: true,
          currentStage: true,
          stage1RefCount: true,
          stage2RefCount: true,
          stage3RefCount: true,
          slots: {
            orderBy: { stage: "desc" },
            take: 1,
            select: { stage: true, childrenCount: true, isFull: true },
          },
        },
      }),
      prisma.bankAccount.findUnique({
        where: { userId: ticket.userId },
        select: {
          bankName: true,
          accountNumber: true,
          accountHolderName: true,
          isLocked: true,
        },
      }),
      prisma.deposit.findMany({
        where: { userId: ticket.userId },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: {
          id: true,
          totalAmount: true,
          status: true,
          rejectReason: true,
          createdAt: true,
        },
      }),
      prisma.withdrawal.findMany({
        where: { userId: ticket.userId },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: {
          id: true,
          sourceType: true,
          grossAmount: true,
          netAmount: true,
          status: true,
          rejectReason: true,
          createdAt: true,
        },
      }),
      prisma.supportTicket.findMany({
        where: { userId: ticket.userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          subject: true,
          category: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

  return NextResponse.json({
    member: user,
    cycle,
    bankAccount: bankAccount
      ? {
          bankName: bankAccount.bankName,
          maskedNumber: maskAccountNumber(bankAccount.accountNumber),
          accountHolderName: bankAccount.accountHolderName,
          isLocked: bankAccount.isLocked,
        }
      : null,
    deposits,
    withdrawals,
    ticketHistory,
  });
}
