export type TicketStatusValue =
  | "OPEN"
  | "IN_PROGRESS"
  | "PENDING_MEMBER"
  | "PENDING_INTERNAL"
  | "RESOLVED"
  | "CLOSED";

export type TicketCategoryValue =
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "BANK_LOCK"
  | "EBOOK"
  | "ACCOUNT"
  | "OTHER";

export type TicketPriorityValue = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export const PRIORITY_RANK: Record<TicketPriorityValue, number> = {
  URGENT: 4,
  HIGH: 3,
  NORMAL: 2,
  LOW: 1,
};

export function getTicketStatusLabel(status: string): string {
  const map: Record<string, string> = {
    OPEN: "Baru",
    IN_PROGRESS: "Sedang ditangani",
    PENDING_MEMBER: "Menunggu member",
    PENDING_INTERNAL: "Menunggu internal",
    RESOLVED: "Selesai",
    CLOSED: "Ditutup/Ditolak",
  };
  return map[status] || status;
}

export function getTicketCategoryLabel(category: string): string {
  const map: Record<string, string> = {
    DEPOSIT: "Deposit",
    WITHDRAWAL: "Penarikan (WD)",
    BANK_LOCK: "Lock Rekening",
    EBOOK: "eBook",
    ACCOUNT: "Akun & Keamanan",
    OTHER: "Lainnya",
  };
  return map[category] || "Lainnya";
}

export function getTicketPriorityLabel(priority: string): string {
  const map: Record<string, string> = {
    URGENT: "Mendesak",
    HIGH: "Tinggi",
    NORMAL: "Normal",
    LOW: "Rendah",
  };
  return map[priority] || "Normal";
}

/**
 * Menentukan prioritas awal otomatis berdasarkan kategori dan isi pesan.
 * Keamanan/Lock/WD -> Tinggi, Deposit -> Tinggi, eBook/Umum -> Normal.
 */
export function inferInitialTicketPriority(
  category: TicketCategoryValue,
  subject: string,
  message: string
): TicketPriorityValue {
  const text = `${subject} ${message}`.toLowerCase();
  if (/(retas|hack|penipuan|saldo hilang|darurat)/i.test(text)) {
    return "URGENT";
  }
  if (
    category === "BANK_LOCK" ||
    category === "WITHDRAWAL" ||
    category === "ACCOUNT" ||
    category === "DEPOSIT"
  ) {
    return "HIGH";
  }
  if (/(rekening|lock|wd|penarikan|deposit|kode unik)/i.test(text)) {
    return "HIGH";
  }
  return "NORMAL";
}

/**
 * Aturan transisi status saat member mengirim balasan:
 * - Tiket RESOLVED / CLOSED ditolak (null) hingga dibuka kembali.
 * - Tiket PENDING_MEMBER / PENDING_INTERNAL otomatis kembali ke IN_PROGRESS (jika ada assignee) atau OPEN.
 */
export function resolveNextStatusOnMemberReply(
  currentStatus: TicketStatusValue,
  hasAssignee: boolean
): TicketStatusValue | null {
  if (currentStatus === "RESOLVED" || currentStatus === "CLOSED") {
    return null;
  }
  if (
    currentStatus === "PENDING_MEMBER" ||
    currentStatus === "PENDING_INTERNAL"
  ) {
    return hasAssignee ? "IN_PROGRESS" : "OPEN";
  }
  return currentStatus;
}

/**
 * Aturan transisi status saat admin mengirim balasan:
 * - Catatan internal tidak mengubah status tiket.
 * - Balasan publik pada tiket OPEN otomatis memindahkan status ke IN_PROGRESS.
 */
export function resolveNextStatusOnAdminReply(
  currentStatus: TicketStatusValue,
  isInternal: boolean
): TicketStatusValue | null {
  if (currentStatus === "RESOLVED" || currentStatus === "CLOSED") {
    return null;
  }
  if (!isInternal && currentStatus === "OPEN") {
    return "IN_PROGRESS";
  }
  return currentStatus;
}

export function canRoleReadMessage(isAdmin: boolean, isInternal: boolean): boolean {
  return isAdmin || !isInternal;
}

export function formatTicketPreview(message: string, hasImages = false): string {
  const clean = message.trim().replace(/\s+/g, " ");
  if (!clean) return hasImages ? "(Lampiran gambar)" : "";
  return clean.length > 110 ? `${clean.slice(0, 107)}...` : clean;
}

export function buildQuickReplyTemplates({
  memberName,
  categoryLabel,
}: {
  memberName: string;
  categoryLabel: string;
}) {
  const name = memberName.trim() || "Kak";
  const cat = categoryLabel.trim() || "layanan";
  return [
    {
      id: "greet",
      label: "Sapaan & cek",
      text: `Halo ${name}, terima kasih telah menghubungi Admin ARUNIKA terkait kendala ${cat}. Saat ini kami sedang memeriksa data akun Anda.`,
    },
    {
      id: "need-proof",
      label: "Minta bukti/detail",
      text: `Halo ${name}, untuk mempercepat pengecekan kendala ${cat}, mohon kirimkan tangkapan layar bukti atau rincian waktu transaksinya di sini ya.`,
    },
    {
      id: "done-deposit",
      label: "Deposit disetujui",
      text: `Halo ${name}, deposit Anda sudah diverifikasi dan disetujui. Akun Anda kini aktif dan masuk antrean FIFO. Silakan cek menu Beranda atau Jaringan.`,
    },
    {
      id: "done-wd",
      label: "Info proses WD",
      text: `Halo ${name}, pengajuan WD Anda sedang dalam antrean verifikasi Admin. Dana bersih (setelah potongan biaya admin 10%) akan dikirim ke rekening terkunci Anda.`,
    },
  ];
}
