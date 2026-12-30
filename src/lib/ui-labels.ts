/**
 * Pusat pemetaan seluruh enum/kode internal ke label Bahasa Indonesia yang ramah pengguna.
 * Fallback selalu berupa label Bahasa Indonesia yang aman (tidak pernah mengembalikan enum mentah).
 */

export const ROLE_LABELS: Record<string, string> = {
  COMPANY_MAIN: "Akun Utama Perusahaan",
  ADMIN_MEMBER: "Admin Layanan Member",
  CONSULTANT: "Konsultan",
  DEVELOPER: "Pengembang Sistem",
  MEMBER: "Member",
};

export function formatRoleLabel(role?: string | null): string {
  return (role && ROLE_LABELS[role]) || "Pengguna";
}

export function formatRupiahSafe(value: unknown): string {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "Rp0";
  const rounded = Math.round(num);
  const absFormatted = Math.abs(rounded).toLocaleString("id-ID");
  return rounded < 0 ? `-Rp${absFormatted}` : `Rp${absFormatted}`;
}

export function formatNumberId(value: unknown): string {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "0";
  return Math.round(num).toLocaleString("id-ID");
}

export function formatDateTimeId(
  value: Date | string | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }
): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("id-ID", options);
}

export const CYCLE_STATUS_OPTIONS = [
  { key: "REGISTERED_UNPAID", label: "Terdaftar Belum Bayar" },
  { key: "STAGE_1_ACTIVE", label: "Siklus Tahap 1 Aktif" },
  { key: "STAGE_1_QUALIFIED", label: "Siklus Tahap 1 Lolos" },
  { key: "STAGE_2_ACTIVE", label: "Siklus Tahap 2 Aktif" },
  { key: "STAGE_2_QUALIFIED", label: "Siklus Tahap 2 Lolos" },
  { key: "STAGE_3_ACTIVE", label: "Siklus Tahap 3 Aktif" },
  { key: "STAGE_3_COMPLETED", label: "Siklus Tahap 3 Selesai" },
  { key: "RESET_AWAITING_DEPOSIT", label: "Reset Menunggu Deposit Ulang" },
] as const;

const CYCLE_STATUS_MAP: Record<string, string> = Object.fromEntries(
  CYCLE_STATUS_OPTIONS.map((o) => [o.key, o.label])
);

export function formatCycleStatusLabel(status?: string | null): string {
  if (!status) return "Terdaftar Belum Bayar";
  return CYCLE_STATUS_MAP[status] || "Status Siklus Tidak Dikenal";
}

export const DEPOSIT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Menunggu Verifikasi",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

export function formatDepositStatusLabel(status?: string | null): string {
  return (status && DEPOSIT_STATUS_LABELS[status]) || "Status Deposit";
}

export const WITHDRAWAL_STATUS_LABELS: Record<string, string> = {
  PENDING: "Menunggu Verifikasi",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

export function formatWithdrawalStatusLabel(status?: string | null): string {
  return (status && WITHDRAWAL_STATUS_LABELS[status]) || "Status Penarikan";
}

export const WITHDRAWAL_SOURCE_LABELS: Record<string, string> = {
  REFERRAL: "Saldo Referral",
  CYCLE: "Saldo Siklus",
  CONSULTANT: "Saldo Konsultan",
  DEVELOPER: "Saldo Pengembang",
};

export function formatWithdrawalSourceLabel(source?: string | null): string {
  return (source && WITHDRAWAL_SOURCE_LABELS[source]) || "Sumber Saldo";
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  TRANSFER_MANUAL: "Transfer Bank Manual",
  QRIS: "QRIS Manual",
  QRIS_AUTO: "QRIS Otomatis",
  VA_AUTO: "Virtual Account Otomatis",
};

export function formatPaymentMethodLabel(method?: string | null): string {
  return (method && PAYMENT_METHOD_LABELS[method]) || "Transfer Bank Manual";
}

export function formatGatewayStatusLabel(
  status?: string | null,
  kind: "DEPOSIT" | "WITHDRAWAL" = "DEPOSIT"
): string {
  if (!status) return kind === "DEPOSIT" ? "Manual" : "Manual";
  const map: Record<string, string> = {
    PENDING: "Menunggu pembayaran",
    PAID: "Terbayar otomatis",
    EXPIRED: "Kedaluwarsa",
    FAILED: kind === "WITHDRAWAL" ? "Gagal (Saldo dikembalikan)" : "Gagal",
    PROCESSING: "Diproses gateway",
    COMPLETED: "Berhasil dikirim",
    WAITING_MAKER_CHECKER: "Menunggu pemeriksaan nominal besar",
    WAITING_GATEWAY: "Menunggu gateway",
    MANUAL: "Proses manual admin",
  };
  return map[status] || "Status gateway";
}

export const LEDGER_BUCKET_LABELS: Record<string, string> = {
  REFERRAL_BALANCE: "Saldo Referral",
  CYCLE_WITHDRAWABLE: "Saldo Siklus (Siap WD)",
  LOCKED_STAGE: "Saldo Terkunci",
  CONSULTANT_BALANCE: "Saldo Konsultan",
  DEVELOPER_BALANCE: "Saldo Pengembang",
  COMPANY_POOL: "Dana Perusahaan",
  UNIQUE_CODE_POOL: "Kode Unik",
  DEVELOPER_FEE: "Biaya Pengembang",
  DEVELOPER_BANK_FEE: "Biaya Bank (Pengembang)",
  PROMO_RETURN: "Pengembalian Program Promosi",
};

export function formatLedgerBucketLabel(bucket?: string | null): string {
  return (bucket && LEDGER_BUCKET_LABELS[bucket]) || "Mutasi Saldo";
}

export const TICKET_STATUS_LABELS: Record<string, string> = {
  OPEN: "Baru",
  IN_PROGRESS: "Sedang ditangani",
  PENDING_MEMBER: "Menunggu member",
  PENDING_INTERNAL: "Menunggu internal",
  RESOLVED: "Selesai",
  CLOSED: "Ditutup/Ditolak",
};

export function formatTicketStatusLabel(status?: string | null): string {
  return (status && TICKET_STATUS_LABELS[status]) || "Status Tiket";
}

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  DEPOSIT: "Deposit",
  WITHDRAWAL: "Penarikan (WD)",
  BANK_LOCK: "Kunci Rekening",
  EBOOK: "eBook",
  ACCOUNT: "Akun & Keamanan",
  OTHER: "Lainnya",
};

export function formatTicketCategoryLabel(category?: string | null): string {
  return (category && TICKET_CATEGORY_LABELS[category]) || "Lainnya";
}

export const TICKET_PRIORITY_LABELS: Record<string, string> = {
  URGENT: "Mendesak",
  HIGH: "Tinggi",
  NORMAL: "Normal",
  LOW: "Rendah",
};

export function formatTicketPriorityLabel(priority?: string | null): string {
  return (priority && TICKET_PRIORITY_LABELS[priority]) || "Normal";
}

export const SYSTEM_CONTROL_LABELS: Record<string, string> = {
  FREEZE_ALL: "Mode Pemeliharaan (Bekukan Semua)",
  FREEZE_WD: "Bekukan Pengajuan WD",
  FREEZE_DEPOSIT: "Bekukan Modul Deposit",
  FREEZE_REGISTER: "Bekukan Pendaftaran Baru",
  APP_NAME: "Nama Aplikasi",
  WD_FEE_PERCENT: "Biaya Admin WD (%)",
  WD_COMPANY_SHARE_PERCENT: "Porsi Perusahaan (%)",
  WD_DEVELOPER_SHARE_PERCENT: "Porsi Pengembang (%)",
  DEPOSIT_BANK_FEE: "Biaya Bank Deposit (Rp)",
  WD_BANK_FEE: "Biaya Bank WD (Rp)",
  GATEWAY_QRIS_ENABLED: "QRIS Otomatis",
  GATEWAY_VA_ENABLED: "Virtual Account Otomatis",
  GATEWAY_DISBURSEMENT_ENABLED: "Disbursement WD Otomatis",
  GATEWAY_VA_BANKS: "Daftar Bank VA Otomatis",
};

export function formatSystemControlLabel(key?: string | null): string {
  return (key && SYSTEM_CONTROL_LABELS[key]) || "Pengaturan Sistem";
}

export const GATEWAY_PROVIDER_LABELS: Record<string, string> = {
  manual: "Transfer Manual",
  xendit: "Xendit",
  atc: "ATC via SIP",
  mock: "Simulasi Lokal",
};

export function formatGatewayProviderLabel(provider?: string | null): string {
  const key = (provider || "manual").trim().toLowerCase();
  return GATEWAY_PROVIDER_LABELS[key] || "Gateway Lainnya";
}
