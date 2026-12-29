import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { getUserEbookAccessContext } from "@/lib/ebook-starter";
import { isWithinRecentDays } from "@/lib/dashboard-helpers";
import { isBankCooldownActive } from "@/lib/admin-assistance";

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  href: string;
  tone: "info" | "success" | "warning" | "error";
  createdAt: string;
  alwaysKeep?: boolean;
  isUnread?: boolean;
}

async function buildMemberNotifications(
  userId: string,
  opts?: { starterOptOut?: boolean }
): Promise<NotificationItem[]> {
  const items: NotificationItem[] = [];
  const [
    latestCycle,
    refLedgers,
    deposits,
    withdrawals,
    bankAccount,
    tickets,
    ebookCtx,
    freezeSettings,
  ] = await Promise.all([
    prisma.matrixCycle.findFirst({
      where: { userId },
      orderBy: { cycleNumber: "desc" },
      include: {
        slots: {
          orderBy: { stage: "desc" },
          take: 1,
          select: {
            id: true,
            stage: true,
            childrenCount: true,
            qualifiedAt: true,
          },
        },
      },
    }),
    prisma.ledgerTransaction.findMany({
      where: {
        userId,
        bucket: "REFERRAL_BALANCE",
        amount: { gt: 0 },
      },
      orderBy: { createdAt: "desc" },
      take: 2,
      select: { id: true, amount: true, description: true, createdAt: true },
    }),
    prisma.deposit.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 2,
      select: {
        id: true,
        totalAmount: true,
        status: true,
        rejectReason: true,
        updatedAt: true,
      },
    }),
    prisma.withdrawal.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 2,
      select: {
        id: true,
        netAmount: true,
        status: true,
        rejectReason: true,
        firstCheckedById: true,
        firstCheckedAt: true,
        updatedAt: true,
      },
    }),
    prisma.bankAccount.findUnique({
      where: { userId },
      select: {
        bankName: true,
        isLocked: true,
        lockedAt: true,
        wdCooldownUntil: true,
      },
    }),
    prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: {
        id: true,
        subject: true,
        status: true,
        updatedAt: true,
        messages: {
          where: { isInternal: false },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { senderId: true, createdAt: true },
        },
      },
    }),
    getUserEbookAccessContext(userId),
    prisma.systemSetting.findMany({
      where: {
        key: { in: ["FREEZE_WD", "FREEZE_ALL", "MAINTENANCE_MODE"] },
        value: "true",
      },
      select: { key: true, updatedAt: true },
    }),
  ]);

  if (latestCycle && latestCycle.status !== "REGISTERED_UNPAID") {
    const stageText =
      latestCycle.currentStage > 0
        ? `Tahap ${latestCycle.currentStage} aktif`
        : "Siklus selesai / menunggu deposit ulang";
    items.push({
      id: `cycle-${latestCycle.id}-${latestCycle.status}`,
      title: `Siklus #${latestCycle.cycleNumber}: ${stageText}`,
      description: "Pantau progres 5 mitra dan syarat naik tahap Anda.",
      href: "/dashboard?tab=network",
      tone: "info",
      createdAt: latestCycle.updatedAt.toISOString(),
    });
  }

  const activeSlot = latestCycle?.slots[0];
  if (activeSlot && activeSlot.childrenCount > 0) {
    items.push({
      id: `slot-${activeSlot.id}-${activeSlot.childrenCount}`,
      title: `${activeSlot.childrenCount} dari 5 mitra terisi (Tahap ${activeSlot.stage})`,
      description:
        activeSlot.childrenCount >= 5
          ? "Semua 5 mitra tahap ini telah terisi."
          : "Antrean FIFO mengisi mitra di bawah Anda.",
      href: "/dashboard?tab=network",
      tone: activeSlot.childrenCount >= 5 ? "success" : "info",
      createdAt: activeSlot.qualifiedAt.toISOString(),
    });
  }

  for (const rl of refLedgers) {
    items.push({
      id: `ref-${rl.id}`,
      title: `Bonus referral +Rp${rl.amount.toLocaleString("id-ID")}`,
      description: rl.description,
      href: "/dashboard?tab=wallet",
      tone: "success",
      createdAt: rl.createdAt.toISOString(),
    });
  }

  for (const d of deposits) {
    items.push({
      id: `dep-${d.id}-${d.status}`,
      title:
        d.status === "APPROVED"
          ? "Deposit Tahap 1 disetujui"
          : d.status === "REJECTED"
          ? "Deposit ditolak admin"
          : "Deposit menunggu verifikasi",
      description:
        d.status === "REJECTED" && d.rejectReason
          ? `Alasan: ${d.rejectReason}`
          : `Nominal Rp${d.totalAmount.toLocaleString("id-ID")}`,
      href: "/dashboard?tab=deposit",
      tone:
        d.status === "APPROVED"
          ? "success"
          : d.status === "REJECTED"
          ? "error"
          : "warning",
      createdAt: d.updatedAt.toISOString(),
      alwaysKeep: d.status === "PENDING",
    });
  }

  for (const w of withdrawals) {
    const isSecondWait =
      w.status === "PENDING" && Boolean(w.firstCheckedById);
    items.push({
      id: `wd-${w.id}-${w.status}-${isSecondWait ? "2nd" : "1st"}`,
      title:
        w.status === "APPROVED"
          ? "WD disetujui & dibayar"
          : w.status === "REJECTED"
          ? "Pengajuan WD ditolak"
          : isSecondWait
          ? "WD lolos pemeriksa ke-1 (menunggu persetujuan kedua)"
          : "Pengajuan WD menunggu proses",
      description:
        w.status === "REJECTED" && w.rejectReason
          ? `Alasan: ${w.rejectReason}`
          : `Diterima bersih Rp${w.netAmount.toLocaleString("id-ID")}`,
      href: "/dashboard?tab=wallet",
      tone:
        w.status === "APPROVED"
          ? "success"
          : w.status === "REJECTED"
          ? "error"
          : "info",
      createdAt: (isSecondWait && w.firstCheckedAt
        ? w.firstCheckedAt
        : w.updatedAt
      ).toISOString(),
      alwaysKeep: w.status === "PENDING",
    });
  }

  if (bankAccount?.isLocked && bankAccount.lockedAt) {
    items.push({
      id: `bank-locked-${bankAccount.bankName}`,
      title: `Rekening ${bankAccount.bankName} terkunci`,
      description: "Rekening tujuan WD Anda terlindungi sistem Bank Lock.",
      href: "/dashboard?tab=profile",
      tone: "success",
      createdAt: bankAccount.lockedAt.toISOString(),
    });
  } else if (isBankCooldownActive(bankAccount?.wdCooldownUntil)) {
    items.push({
      id: `bank-cooldown-${bankAccount?.wdCooldownUntil?.toISOString()}`,
      title: "Rekening baru dibuka kunci (masa tunggu 24 jam)",
      description:
        "Penarikan dana ditahan sementara selama 24 jam demi keamanan akun.",
      href: "/dashboard?tab=profile",
      tone: "warning",
      createdAt: new Date(
        (bankAccount?.wdCooldownUntil?.getTime() ?? Date.now()) -
          24 * 3_600_000
      ).toISOString(),
      alwaysKeep: true,
    });
  }

  for (const fsSetting of freezeSettings) {
    if (fsSetting.key === "MAINTENANCE_MODE" || fsSetting.key === "FREEZE_ALL") {
      items.push({
        id: `sys-${fsSetting.key}`,
        title: "Pemeliharaan / pembekuan sementara sistem aktif",
        description:
          "Saldo dan posisi FIFO Anda aman. Sebagian transaksi ditunda sementara.",
        href: "/dashboard",
        tone: "warning",
        createdAt: fsSetting.updatedAt.toISOString(),
        alwaysKeep: true,
      });
    } else if (fsSetting.key === "FREEZE_WD") {
      items.push({
        id: "sys-FREEZE_WD",
        title: "Penarikan dana (WD) sedang dibekukan sementara",
        description:
          "Pengajuan WD baru ditahan sementara oleh admin hingga dibuka kembali.",
        href: "/dashboard?tab=wallet",
        tone: "warning",
        createdAt: fsSetting.updatedAt.toISOString(),
        alwaysKeep: true,
      });
    }
  }

  for (const t of tickets) {
    if (t.status === "CLOSED") continue;
    const lastPublicMsg = t.messages[0];
    const hasAdminReply = lastPublicMsg && lastPublicMsg.senderId !== userId;
    if (hasAdminReply || t.status === "RESOLVED") {
      items.push({
        id: `tkt-${t.id}-${t.status}-${lastPublicMsg?.createdAt.getTime() ?? 0}`,
        title:
          t.status === "RESOLVED"
            ? `Tiket selesai: ${t.subject}`
            : `Balasan admin: ${t.subject}`,
        description: "Ketuk untuk membaca balasan di Pusat Bantuan.",
        href: "/help",
        tone: t.status === "RESOLVED" ? "success" : "info",
        createdAt: (lastPublicMsg?.createdAt ?? t.updatedAt).toISOString(),
      });
    }
  }

  // Timestamp deterministik berbasis starterExpiresAt (tidak pakai new Date() tiap fetch)
  const expiresMs = new Date(ebookCtx.starterExpiresAt).getTime();
  if (
    !opts?.starterOptOut &&
    !ebookCtx.isActiveMember &&
    ebookCtx.isStarterActive &&
    ebookCtx.starterRemainingDays <= 7
  ) {
    const windowStartIso = new Date(expiresMs - 7 * 86_400_000).toISOString();
    items.push({
      id: `starter-expiring-${ebookCtx.starterRemainingDays}`,
      title: `Akses eBook Starter tersisa ${ebookCtx.starterRemainingDays} hari`,
      description: "Aktivasi Tahap 1 untuk membuka kuota 20 eBook permanen.",
      href: "/ebooks",
      tone: "warning",
      createdAt: windowStartIso,
      alwaysKeep: true,
    });
  } else if (!ebookCtx.isActiveMember && ebookCtx.isStarterExpired) {
    items.push({
      id: "starter-expired",
      title: "Masa akses eBook Starter 30 hari berakhir",
      description: "Lakukan aktivasi Tahap 1 untuk membuka kembali akses baca.",
      href: "/dashboard?tab=deposit",
      tone: "warning",
      createdAt: ebookCtx.starterExpiresAt,
    });
  }

  return items;
}

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const viewer = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      lastNotifSeenAt: true,
      notifStarterOptOut: true,
    },
  });
  const seenMs = viewer?.lastNotifSeenAt?.getTime() ?? 0;

  function finalizeNotifications(rawItems: NotificationItem[]) {
    const withUnread = rawItems.map((n) => ({
      ...n,
      isUnread: new Date(n.createdAt).getTime() > seenMs,
    }));
    const unreadCount = withUnread.filter((n) => n.isUnread).length;
    return NextResponse.json({
      viewerKey: session!.userId,
      lastNotifSeenAt: viewer?.lastNotifSeenAt?.toISOString() ?? null,
      unreadCount,
      notifications: withUnread,
    });
  }

  const items: NotificationItem[] = [];

  if (
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER
  ) {
    const [pendingDep, latestDep, pendingWd, latestWd, openTickets, latestTicket] =
      await Promise.all([
        prisma.deposit.count({ where: { status: "PENDING" } }),
        prisma.deposit.findFirst({
          where: { status: "PENDING" },
          orderBy: { updatedAt: "desc" },
          select: { updatedAt: true },
        }),
        prisma.withdrawal.count({ where: { status: "PENDING" } }),
        prisma.withdrawal.findFirst({
          where: { status: "PENDING" },
          orderBy: { updatedAt: "desc" },
          select: { updatedAt: true },
        }),
        prisma.supportTicket.count({
          where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
        }),
        prisma.supportTicket.findFirst({
          where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            subject: true,
            updatedAt: true,
            messages: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { senderId: true, createdAt: true },
            },
          },
        }),
      ]);

    if (pendingDep > 0 && latestDep) {
      items.push({
        id: `admin-dep-${pendingDep}-${latestDep.updatedAt.getTime()}`,
        title: `${pendingDep} deposit menunggu verifikasi`,
        description: "Periksa bukti transfer member di Panel Korporat.",
        href: "/corporate#corp-antrean",
        tone: "warning",
        createdAt: latestDep.updatedAt.toISOString(),
        alwaysKeep: true,
      });
    }
    if (pendingWd > 0 && latestWd) {
      items.push({
        id: `admin-wd-${pendingWd}-${latestWd.updatedAt.getTime()}`,
        title: `${pendingWd} pengajuan WD menunggu`,
        description: "Tinjau dan proses antrean penarikan dana.",
        href: "/corporate#corp-antrean",
        tone: "warning",
        createdAt: latestWd.updatedAt.toISOString(),
        alwaysKeep: true,
      });
    }
    if (openTickets > 0 && latestTicket) {
      const hasMemberMsg =
        latestTicket.messages[0] &&
        latestTicket.messages[0].senderId !== session.userId;
      items.push({
        id: `admin-tkt-${openTickets}-${latestTicket.id}-${latestTicket.updatedAt.getTime()}`,
        title: hasMemberMsg
          ? `Balasan member pada tiket (${openTickets} terbuka)`
          : `${openTickets} tiket bantuan terbuka`,
        description: `Terbaru: ${latestTicket.subject}`,
        href: "/corporate/chat",
        tone: "info",
        createdAt: latestTicket.updatedAt.toISOString(),
        alwaysKeep: true,
      });
    }

    return finalizeNotifications(items.slice(0, 10));
  }

  if (session.role === UserRole.COMPANY_MAIN) {
    const [activeCycles, approvedWd, latestCycle, latestWd] = await Promise.all([
      prisma.matrixCycle.count({
        where: { status: { not: "REGISTERED_UNPAID" } },
      }),
      prisma.withdrawal.count({ where: { status: "APPROVED" } }),
      prisma.matrixCycle.findFirst({
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
      prisma.withdrawal.findFirst({
        where: { status: "APPROVED" },
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
    ]);

    const latestTs = Math.max(
      latestCycle?.updatedAt.getTime() ?? 0,
      latestWd?.updatedAt.getTime() ?? 0
    );
    if (latestTs > 0) {
      items.push({
        id: `company-summary-${activeCycles}-${approvedWd}`,
        title: "Ringkasan operasional korporat",
        description: `${activeCycles} siklus aktif · ${approvedWd} penarikan selesai.`,
        href: "/corporate",
        tone: "info",
        createdAt: new Date(latestTs).toISOString(),
      });
    }
    return finalizeNotifications(items);
  }

  if (session.role === UserRole.CONSULTANT) {
    const [ledger, memberItems] = await Promise.all([
      prisma.ledgerTransaction.findMany({
        where: {
          userId: session.userId,
          bucket: "CONSULTANT_BALANCE",
          amount: { gt: 0 },
        },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: { id: true, amount: true, description: true, createdAt: true },
      }),
      buildMemberNotifications(session.userId),
    ]);

    for (const l of ledger) {
      items.push({
        id: `cons-led-${l.id}`,
        title: `Dana aktivasi +Rp${l.amount.toLocaleString("id-ID")}`,
        description: l.description,
        href: "/corporate",
        tone: "success",
        createdAt: l.createdAt.toISOString(),
      });
    }
    items.push(...memberItems);

    const recent = items
      .filter((n) => n.alwaysKeep || isWithinRecentDays(n.createdAt, 30))
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    return finalizeNotifications(recent.slice(0, 10));
  }

  // MEMBER: strictly own triggers only, recent 30 days (unless pending)
  const memberItems = await buildMemberNotifications(session.userId, {
    starterOptOut: Boolean(viewer?.notifStarterOptOut),
  });
  const filtered = memberItems
    .filter((n) => n.alwaysKeep || isWithinRecentDays(n.createdAt, 30))
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  return finalizeNotifications(filtered.slice(0, 10));
}
