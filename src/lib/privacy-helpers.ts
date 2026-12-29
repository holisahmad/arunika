import crypto from "node:crypto";

export const ANONYMIZE_CONFIRM_WORD = "ANONIMKAN";

export interface AnonymizeEligibilityInput {
  role: string;
  isAnonymized: boolean;
  wallet: {
    referralBalance: number;
    cycleWithdrawableBalance: number;
    lockedStageBalance: number;
    consultantBalance: number;
    developerBalance: number;
  } | null;
  pendingDepositCount: number;
  pendingWithdrawalCount: number;
}

export function checkAnonymizeEligibility(
  input: AnonymizeEligibilityInput
): { ok: true } | { ok: false; error: string } {
  if (input.role !== "MEMBER") {
    return {
      ok: false,
      error: "Hanya akun Member reguler yang dapat dianonimisasi.",
    };
  }
  if (input.isAnonymized) {
    return {
      ok: false,
      error: "Akun ini sudah dianonimisasi sebelumnya.",
    };
  }
  if (input.pendingDepositCount > 0 || input.pendingWithdrawalCount > 0) {
    return {
      ok: false,
      error:
        "Anonimisasi ditolak karena masih terdapat transaksi deposit atau penarikan (WD) yang berstatus menunggu.",
    };
  }
  const w = input.wallet;
  const totalBalance =
    (w?.referralBalance ?? 0) +
    (w?.cycleWithdrawableBalance ?? 0) +
    (w?.lockedStageBalance ?? 0) +
    (w?.consultantBalance ?? 0) +
    (w?.developerBalance ?? 0);
  if (totalBalance > 0) {
    return {
      ok: false,
      error:
        "Anonimisasi ditolak karena saldo dompet Anda belum Rp0. Tarik atau selesaikan saldo terlebih dahulu.",
    };
  }
  return { ok: true };
}

export function isUserAnonymized(email: string, username: string): boolean {
  return (
    email.endsWith("@anonymized.arunika.internal") ||
    username.startsWith("anon_")
  );
}

export function buildAnonymizedUserData() {
  const hex = crypto.randomBytes(5).toString("hex");
  return {
    username: `anon_${hex}`,
    email: `anon_${hex}@anonymized.arunika.internal`,
    fullName: "Anggota Teranonimisasi",
    waNumber: `000000${hex}`,
    city: "-",
    referralCode: `ANON-${hex.toUpperCase()}`,
    passwordHash: null,
    googleId: null,
    isSuspended: true,
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
  };
}
