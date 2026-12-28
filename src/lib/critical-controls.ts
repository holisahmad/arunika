export const GLOBAL_FREEZE_KEYS = [
  "FREEZE_WD",
  "FREEZE_DEPOSIT",
  "FREEZE_REGISTER",
  "FREEZE_ALL",
] as const;

export type GlobalFreezeKey = (typeof GLOBAL_FREEZE_KEYS)[number];

export const CRITICAL_CONFIRM_WORD = "BEKUKAN";
export const MIN_CRITICAL_REASON_LENGTH = 5;
export const MAX_CRITICAL_REASON_LENGTH = 300;

export interface CriticalImpactDetails {
  target: string;
  stopped: string;
  inFlight: string;
}

export interface CriticalControlMeta {
  title: string;
  description: string;
  confirmLabel: string;
  variant: "danger" | "primary";
  requireConfirmWord: boolean;
  impactDetails: CriticalImpactDetails;
}

export function isGlobalFreezeKey(key: string): key is GlobalFreezeKey {
  return (GLOBAL_FREEZE_KEYS as readonly string[]).includes(key);
}

export function validateCriticalReason(
  reason: unknown
): { ok: true; reason: string } | { ok: false; error: string } {
  if (typeof reason !== "string") {
    return {
      ok: false,
      error: `Alasan darurat wajib diisi (minimal ${MIN_CRITICAL_REASON_LENGTH} karakter).`,
    };
  }
  const trimmed = reason.trim();
  if (trimmed.length < MIN_CRITICAL_REASON_LENGTH) {
    return {
      ok: false,
      error: `Alasan darurat wajib diisi (minimal ${MIN_CRITICAL_REASON_LENGTH} karakter).`,
    };
  }
  if (trimmed.length > MAX_CRITICAL_REASON_LENGTH) {
    return {
      ok: false,
      error: `Alasan darurat maksimal ${MAX_CRITICAL_REASON_LENGTH} karakter.`,
    };
  }
  return { ok: true, reason: trimmed };
}

export function validateCriticalConfirmWord(
  confirmWord: unknown,
  expectedWord = CRITICAL_CONFIRM_WORD
): { ok: true } | { ok: false; error: string } {
  if (typeof confirmWord !== "string" || confirmWord.trim() !== expectedWord) {
    return {
      ok: false,
      error: `Ketik kata konfirmasi ${expectedWord} dengan tepat untuk melanjutkan tindakan darurat ini.`,
    };
  }
  return { ok: true };
}

export function requiresConfirmWordForControl(
  action: "TOGGLE_SETTING" | "SUSPEND_ALL_MEMBERS" | "FREEZE_USER_WD" | "SUSPEND_USER",
  params: { key?: string; value?: string; suspended?: boolean }
): boolean {
  if (action === "TOGGLE_SETTING") {
    return params.key === "FREEZE_ALL" && params.value === "true";
  }
  if (action === "SUSPEND_ALL_MEMBERS") {
    return params.suspended === true;
  }
  return false;
}

export function formatControlStatusLabel(
  key: GlobalFreezeKey,
  isActive: boolean
): string {
  if (!isActive) return "Normal";
  return key === "FREEZE_ALL" ? "Aktif" : "Dibekukan";
}

export function formatControlActionLabel(
  key: GlobalFreezeKey,
  isActive: boolean
): string {
  if (key === "FREEZE_ALL") {
    return isActive ? "Matikan" : "Aktifkan";
  }
  return isActive ? "Buka Kembali" : "Bekukan";
}

export function formatControlSuccessToast(
  key: GlobalFreezeKey,
  nextActive: boolean
): string {
  switch (key) {
    case "FREEZE_WD":
      return nextActive
        ? "Pengajuan penarikan dana (WD) global berhasil dibekukan."
        : "Pengajuan penarikan dana (WD) global berhasil dibuka kembali.";
    case "FREEZE_DEPOSIT":
      return nextActive
        ? "Modul deposit global berhasil dibekukan."
        : "Modul deposit global berhasil dibuka kembali.";
    case "FREEZE_REGISTER":
      return nextActive
        ? "Pendaftaran member baru berhasil dibekukan."
        : "Pendaftaran member baru berhasil dibuka kembali.";
    case "FREEZE_ALL":
      return nextActive
        ? "Mode pemeliharaan sistem berhasil diaktifkan."
        : "Mode pemeliharaan sistem berhasil dimatikan.";
  }
}

export function formatMemberControlSuccessToast(
  action: "FREEZE_USER_WD" | "SUSPEND_USER",
  nextActive: boolean,
  username: string
): string {
  if (action === "FREEZE_USER_WD") {
    return nextActive
      ? `Penarikan dana (WD) untuk @${username} berhasil dibekukan.`
      : `Penarikan dana (WD) untuk @${username} berhasil dibuka kembali.`;
  }
  return nextActive
    ? `Akun @${username} berhasil ditangguhkan.`
    : `Penangguhan akun @${username} berhasil dibuka kembali.`;
}

export function getCriticalControlMeta(
  key: GlobalFreezeKey,
  isActivating: boolean
): CriticalControlMeta {
  switch (key) {
    case "FREEZE_WD":
      return isActivating
        ? {
            title: "Bekukan Pengajuan WD Global?",
            description:
              "Tindakan darurat ini menghentikan seluruh pengajuan penarikan dana baru dari semua akun.",
            confirmLabel: "Bekukan WD Global",
            variant: "danger",
            requireConfirmWord: false,
            impactDetails: {
              target: "Seluruh Member dan Konsultan.",
              stopped: "Pengajuan penarikan dana (WD) baru di Dompet.",
              inFlight:
                "Pengajuan WD yang sudah berstatus Menunggu tetap dapat direview admin; saldo member tetap aman.",
            },
          }
        : {
            title: "Buka Kembali Pengajuan WD Global?",
            description:
              "Pengajuan penarikan dana baru akan dibuka kembali untuk seluruh akun yang tidak dibekukan perorangan.",
            confirmLabel: "Buka Kembali WD",
            variant: "primary",
            requireConfirmWord: false,
            impactDetails: {
              target: "Seluruh Member dan Konsultan yang memenuhi syarat WD.",
              stopped: "Tidak ada — fitur pengajuan WD kembali normal.",
              inFlight:
                "Antrean WD sebelumnya tetap berjalan sesuai urutan review admin.",
            },
          };

    case "FREEZE_DEPOSIT":
      return isActivating
        ? {
            title: "Bekukan Modul Deposit Global?",
            description:
              "Tindakan darurat ini menutup pembuatan tagihan dan unggah bukti deposit baru.",
            confirmLabel: "Bekukan Deposit Global",
            variant: "danger",
            requireConfirmWord: false,
            impactDetails: {
              target: "Seluruh Member yang belum aktivasi atau hendak reset siklus.",
              stopped: "Pembuatan kode unik deposit dan unggah bukti transfer baru.",
              inFlight:
                "Deposit yang sudah berstatus Menunggu Verifikasi tetap dapat disetujui atau ditolak admin.",
            },
          }
        : {
            title: "Buka Kembali Modul Deposit Global?",
            description:
              "Member dapat kembali membuat tagihan deposit dengan kode unik dan mengunggah bukti transfer.",
            confirmLabel: "Buka Kembali Deposit",
            variant: "primary",
            requireConfirmWord: false,
            impactDetails: {
              target: "Seluruh Member yang memenuhi syarat deposit.",
              stopped: "Tidak ada — modul deposit kembali normal.",
              inFlight:
                "Antrean verifikasi deposit yang sudah masuk tetap diproses normal.",
            },
          };

    case "FREEZE_REGISTER":
      return isActivating
        ? {
            title: "Bekukan Pendaftaran Member Baru?",
            description:
              "Tindakan darurat ini menutup sementara registrasi akun baru melalui halaman daftar maupun tautan referral.",
            confirmLabel: "Bekukan Pendaftaran",
            variant: "danger",
            requireConfirmWord: false,
            impactDetails: {
              target: "Calon pendaftar baru (termasuk dari tautan referral /r/[username]).",
              stopped: "Pembuatan akun baru via form registrasi dan daftar Google.",
              inFlight:
                "Member yang sudah terdaftar tetap dapat login, membaca eBook, dan bertransaksi normal.",
            },
          }
        : {
            title: "Buka Kembali Pendaftaran Member Baru?",
            description:
              "Calon member baru dapat kembali mendaftar melalui halaman registrasi dan tautan referral.",
            confirmLabel: "Buka Kembali Pendaftaran",
            variant: "primary",
            requireConfirmWord: false,
            impactDetails: {
              target: "Calon pendaftar baru dan pengajak referral.",
              stopped: "Tidak ada — pendaftaran baru kembali normal.",
              inFlight: "Akun yang sudah ada tidak terpengaruh.",
            },
          };

    case "FREEZE_ALL":
      return isActivating
        ? {
            title: "Aktifkan Mode Pemeliharaan Sistem?",
            description:
              "Tindakan darurat tingkat tertinggi: menghentikan pendaftaran, deposit, dan pengajuan WD secara serentak di seluruh sistem.",
            confirmLabel: "Aktifkan Mode Pemeliharaan",
            variant: "danger",
            requireConfirmWord: true,
            impactDetails: {
              target: "Seluruh pengguna (calon pendaftar, Member, dan Konsultan).",
              stopped:
                "Pendaftaran baru, pengajuan deposit baru, dan pengajuan WD baru berhenti total.",
              inFlight:
                "Transaksi yang sudah masuk antrean tetap tersimpan aman dan menunggu keputusan admin.",
            },
          }
        : {
            title: "Matikan Mode Pemeliharaan Sistem?",
            description:
              "Akses pendaftaran, deposit, dan penarikan dana akan kembali mengikuti status masing-masing kontrol.",
            confirmLabel: "Matikan Pemeliharaan",
            variant: "primary",
            requireConfirmWord: false,
            impactDetails: {
              target: "Seluruh pengguna sistem.",
              stopped:
                "Tidak ada — kontrol kembali mengikuti status masing-masing modul.",
              inFlight:
                "Antrean deposit dan WD yang tertunda dapat langsung dilanjutkan.",
            },
          };
  }
}

export function getMemberControlMeta(
  action: "FREEZE_USER_WD" | "SUSPEND_USER",
  isActivating: boolean,
  username: string
): CriticalControlMeta {
  if (action === "FREEZE_USER_WD") {
    return isActivating
      ? {
          title: `Bekukan WD @${username}?`,
          description:
            "Penarikan dana untuk akun ini akan dihentikan sementara sampai dibuka kembali oleh admin.",
          confirmLabel: "Bekukan WD Member",
          variant: "danger",
          requireConfirmWord: false,
          impactDetails: {
            target: `Akun @${username}.`,
            stopped: "Pengajuan penarikan dana (WD) baru dari akun ini.",
            inFlight:
              "Pengajuan WD yang sudah berstatus Menunggu tetap dapat direview admin; login dan akses eBook tetap berjalan.",
          },
        }
      : {
          title: `Buka Kembali WD @${username}?`,
          description:
            "Akun ini akan diizinkan kembali mengajukan penarikan dana sesuai syarat saldo dan rekening terkunci.",
          confirmLabel: "Buka Kembali WD",
          variant: "primary",
          requireConfirmWord: false,
          impactDetails: {
            target: `Akun @${username}.`,
            stopped: "Tidak ada — pengajuan WD untuk akun ini kembali normal.",
            inFlight:
              "Saldo siap WD yang tersedia dapat langsung diajukan sesuai ketentuan biaya WD 10%.",
          },
        };
  }

  return isActivating
    ? {
        title: `Tangguhkan Akun @${username}?`,
        description:
          "Akun ini akan dinonaktifkan sementara untuk alasan keamanan atau pelanggaran.",
        confirmLabel: "Tangguhkan Akun",
        variant: "danger",
        requireConfirmWord: false,
        impactDetails: {
          target: `Akun @${username}.`,
          stopped:
            "Login, pengajuan deposit, pengajuan WD, dan impersonasi ke akun ini.",
          inFlight:
            "Saldo dan riwayat transaksi tetap tersimpan aman untuk keperluan audit.",
        },
      }
    : {
        title: `Aktifkan Kembali Akun @${username}?`,
        description:
          "Status penangguhan akun ini akan dicabut sehingga member dapat mengakses akunnya lagi.",
        confirmLabel: "Aktifkan Kembali",
        variant: "primary",
        requireConfirmWord: false,
        impactDetails: {
          target: `Akun @${username}.`,
          stopped: "Tidak ada — akses akun kembali normal.",
          inFlight: "Saldo dan siklus terakhir member tetap utuh.",
        },
      };
}
