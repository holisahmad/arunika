import { BRAND_CONFIG } from "@/config/brand";

export type JourneyActionType =
  | "deposit"
  | "ebooks"
  | "profile"
  | "network"
  | "wallet"
  | "help";

export interface OnboardingItem {
  id:
    | "profile"
    | "bank"
    | "ebook"
    | "deposit"
    | "share_referral"
    | "first_referral";
  title: string;
  description: string;
  done: boolean;
  actionLabel: string;
  actionType: JourneyActionType;
}

export interface OnboardingChecklistResult {
  items: OnboardingItem[];
  completedCount: number;
  totalCount: number;
  allCompleted: boolean;
}

export interface MemberJourneyInput {
  city?: string | null;
  waNumber?: string | null;
  waVerifiedAt?: string | null;
  hasLockedBank: boolean;
  hasReadEbook: boolean;
  lastReadTitle?: string | null;
  cycleNumber: number;
  cycleStatus: string;
  currentStage: number;
  filledSlots: number;
  hasPendingDeposit: boolean;
  hasRejectedDeposit: boolean;
  paidReferralCount: number;
  totalReferralCount: number;
  hasSharedReferral: boolean;
  readyWdTotal: number;
  isWdFrozen: boolean;
  latestEventTitle?: string | null;
}

export interface MemberJourneySummary {
  whereAmI: string;
  whatHappened: string;
  nextStep: {
    title: string;
    description: string;
    actionLabel: string;
    actionType: JourneyActionType;
  };
}

export function buildOnboardingChecklist(
  input: MemberJourneyInput
): OnboardingChecklistResult {
  const hasProfile = Boolean(input.city?.trim() && input.waNumber?.trim());
  const isCycleActive =
    input.currentStage > 0 &&
    input.cycleStatus !== "REGISTERED_UNPAID" &&
    input.cycleStatus !== "RESET_AWAITING_DEPOSIT";
  const hasFirstReferral =
    input.paidReferralCount >= 1 || input.totalReferralCount >= 1;
  const hasShared = input.hasSharedReferral || hasFirstReferral;

  const items: OnboardingItem[] = [
    {
      id: "profile",
      title: "Lengkapi Profil (Kota & WhatsApp)",
      description: !input.waNumber?.trim()
        ? "Pastikan kota domisili dan nomor WhatsApp aktif tercatat benar."
        : input.waVerifiedAt
        ? "Kota domisili dan nomor WhatsApp terverifikasi OTP."
        : "Nomor WhatsApp terisi, belum terverifikasi OTP.",
      done: hasProfile,
      actionLabel: "Lengkapi Profil",
      actionType: "profile",
    },
    {
      id: "bank",
      title: "Kunci Rekening Tujuan WD",
      description: "Simpan dan kunci rekening bank/e-wallet atas nama Anda.",
      done: input.hasLockedBank,
      actionLabel: "Atur Rekening",
      actionType: "profile",
    },
    {
      id: "ebook",
      title: isCycleActive ? "Baca eBook Fase Anda" : "Baca eBook Starter Gratis",
      description: isCycleActive
        ? "Manfaatkan materi edukasi di Perpustakaan eBook."
        : "Nikmati 2 eBook Starter gratis selama 30 hari sejak akun dibuat.",
      done: input.hasReadEbook,
      actionLabel: "Buka eBook",
      actionType: "ebooks",
    },
    {
      id: "deposit",
      title:
        input.cycleStatus === "RESET_AWAITING_DEPOSIT"
          ? "Deposit Ulang Siklus Baru"
          : "Bayar Deposit Aktivasi Siklus",
      description: input.hasPendingDeposit
        ? "Bukti transfer Anda sedang diverifikasi Admin Member."
        : "Masuk antrean FIFO 5-mitra dan buka kuota 20 eBook Fase 1.",
      done: isCycleActive,
      actionLabel: input.hasPendingDeposit ? "Cek Status" : "Deposit Sekarang",
      actionType: "deposit",
    },
    {
      id: "share_referral",
      title: "Bagikan Link Landing Referral",
      description: "Salin dan bagikan halaman promosi pribadi Anda ke calon member.",
      done: hasShared,
      actionLabel: "Salin Link",
      actionType: "network",
    },
    {
      id: "first_referral",
      title: "Undang Referral Pertama",
      description: "Dapatkan bonus Rp100.000 saat referral membayar Tahap 1.",
      done: hasFirstReferral,
      actionLabel: "Lihat Jaringan",
      actionType: "network",
    },
  ];

  const completedCount = items.filter((item) => item.done).length;
  return {
    items,
    completedCount,
    totalCount: items.length,
    allCompleted: completedCount === items.length,
  };
}

export function buildMemberJourneySummary(
  input: MemberJourneyInput
): MemberJourneySummary {
  const isUnpaid =
    input.currentStage === 0 ||
    input.cycleStatus === "REGISTERED_UNPAID" ||
    input.cycleStatus === "RESET_AWAITING_DEPOSIT";

  let whereAmI = `Siklus ${input.cycleNumber} · Tahap ${input.currentStage} (${input.filledSlots}/5 mitra terisi)`;
  if (input.cycleStatus === "RESET_AWAITING_DEPOSIT") {
    whereAmI = `Siklus ${input.cycleNumber} · Menunggu Deposit Ulang`;
  } else if (isUnpaid && input.hasPendingDeposit) {
    whereAmI = `Siklus ${input.cycleNumber} · Menunggu Verifikasi Deposit`;
  } else if (isUnpaid) {
    whereAmI = `Terdaftar (Belum Aktivasi) · Siklus ${input.cycleNumber}`;
  } else if (input.cycleStatus === "STAGE_3_COMPLETED") {
    whereAmI = `Siklus ${input.cycleNumber} · Tahap 3 Selesai`;
  }

  let whatHappened = input.latestEventTitle || `Akun terdaftar di ${BRAND_CONFIG.name}.`;
  if (!input.latestEventTitle) {
    if (input.hasPendingDeposit) {
      whatHappened = "Bukti deposit sudah dikirim dan menunggu pemeriksaan Admin.";
    } else if (input.hasRejectedDeposit) {
      whatHappened = "Pengajuan deposit sebelumnya ditolak Admin; cek alasannya.";
    } else if (input.lastReadTitle) {
      whatHappened = `Terakhir membaca "${input.lastReadTitle}".`;
    } else if (!isUnpaid) {
      whatHappened = `Aktif di antrean FIFO Tahap ${input.currentStage} dengan ${input.filledSlots}/5 mitra terisi.`;
    }
  }

  let nextStep: MemberJourneySummary["nextStep"];
  if (input.hasPendingDeposit) {
    nextStep = {
      title: "Pantau verifikasi atau baca eBook Starter",
      description:
        "Sambil menunggu verifikasi deposit oleh Admin, Anda dapat membaca eBook yang tersedia.",
      actionLabel: "Lihat Status Deposit",
      actionType: "deposit",
    };
  } else if (isUnpaid) {
    nextStep = {
      title:
        input.cycleStatus === "RESET_AWAITING_DEPOSIT"
          ? "Lakukan Deposit Ulang Siklus"
          : "Lakukan Deposit Aktivasi Tahap 1",
      description:
        "Transfer sesuai kode unik agar akun Anda masuk antrean FIFO 5-mitra dan membuka kuota 20 eBook.",
      actionLabel:
        input.cycleStatus === "RESET_AWAITING_DEPOSIT"
          ? "Deposit Ulang"
          : "Deposit Sekarang",
      actionType: "deposit",
    };
  } else if (!input.hasLockedBank) {
    nextStep = {
      title: "Kunci rekening tujuan penarikan",
      description:
        "Saldo hanya bisa ditarik ke rekening atas nama Anda yang sudah dikunci.",
      actionLabel: "Atur & Kunci Rekening",
      actionType: "profile",
    };
  } else if (input.readyWdTotal >= 100000 && !input.isWdFrozen) {
    nextStep = {
      title: "Saldo siap ditarik tersedia",
      description:
        "Anda memiliki saldo siap WD. Ajukan penarikan atau pantau progres mitra jaringan Anda.",
      actionLabel: "Ajukan WD",
      actionType: "wallet",
    };
  } else if (input.paidReferralCount === 0) {
    nextStep = {
      title: "Undang referral langsung pertama",
      description:
        "Bagikan link landing referral Anda untuk memenuhi syarat naik tahap dan meraih bonus Rp100.000.",
      actionLabel: "Bagikan Link Referral",
      actionType: "network",
    };
  } else {
    nextStep = {
      title: "Pantau mitra & lanjutkan edukasi eBook",
      description:
        "Periksa progres 5-mitra tahap Anda dan lanjutkan bacaan eBook sesuai fase.",
      actionLabel: "Pantau Jaringan",
      actionType: "network",
    };
  }

  return { whereAmI, whatHappened, nextStep };
}

export interface MergedMemberActivity {
  id: string;
  title: string;
  category: "deposit" | "withdrawal" | "ledger" | "ebook";
  createdAt: string;
  ts: number;
}

export function mergeMemberActivities(
  params: {
    deposits: Array<{
      id?: string;
      status: string;
      totalAmount: number;
      createdAt: string;
    }>;
    withdrawals: Array<{
      id?: string;
      status: string;
      grossAmount: number;
      createdAt?: string;
    }>;
    ledgerEntries?: Array<{
      id: string;
      amount: number;
      description: string;
      createdAt: string;
    }>;
    readLogs?: Array<{
      ebookId: string;
      title: string;
      lastPageReached: number;
      totalPages: number;
      lastReadAt: string;
    }>;
  },
  limit = 6
): MergedMemberActivity[] {
  const items: MergedMemberActivity[] = [];

  for (const d of params.deposits) {
    const label =
      d.status === "APPROVED"
        ? "Deposit disetujui"
        : d.status === "REJECTED"
        ? "Deposit ditolak"
        : "Deposit menunggu verifikasi";
    const ts = new Date(d.createdAt).getTime() || 0;
    items.push({
      id: `dep-${d.id || d.createdAt}`,
      title: `${label} · Rp${d.totalAmount.toLocaleString("id-ID")}`,
      category: "deposit",
      createdAt: d.createdAt,
      ts,
    });
  }

  for (const w of params.withdrawals) {
    const label =
      w.status === "APPROVED"
        ? "WD disetujui"
        : w.status === "REJECTED"
        ? "WD ditolak"
        : "WD diajukan";
    const ts = w.createdAt ? new Date(w.createdAt).getTime() || 0 : 0;
    items.push({
      id: `wd-${w.id || ts}`,
      title: `${label} · Rp${w.grossAmount.toLocaleString("id-ID")}`,
      category: "withdrawal",
      createdAt: w.createdAt || new Date(0).toISOString(),
      ts,
    });
  }

  for (const l of params.ledgerEntries || []) {
    if (l.amount <= 0) continue;
    const ts = new Date(l.createdAt).getTime() || 0;
    items.push({
      id: `led-${l.id}`,
      title: `${l.description} (+Rp${l.amount.toLocaleString("id-ID")})`,
      category: "ledger",
      createdAt: l.createdAt,
      ts,
    });
  }

  for (const r of params.readLogs || []) {
    const ts = new Date(r.lastReadAt).getTime() || 0;
    items.push({
      id: `read-${r.ebookId}`,
      title: `Membaca "${r.title}" (Hal. ${r.lastPageReached}/${r.totalPages || "?"})`,
      category: "ebook",
      createdAt: r.lastReadAt,
      ts,
    });
  }

  items.sort((a, b) => b.ts - a.ts);
  return items.slice(0, limit);
}
