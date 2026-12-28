/**
 * Pure helpers for Indonesian Bank / E-Wallet validation and name normalization.
 */

export const SUPPORTED_BANK_OPTIONS = [
  { value: "BCA", kind: "BANK" as const, minDigits: 10, maxDigits: 12 },
  { value: "BRI", kind: "BANK" as const, minDigits: 12, maxDigits: 16 },
  { value: "Mandiri", kind: "BANK" as const, minDigits: 10, maxDigits: 15 },
  { value: "BNI", kind: "BANK" as const, minDigits: 9, maxDigits: 12 },
  { value: "BSI", kind: "BANK" as const, minDigits: 9, maxDigits: 12 },
  { value: "BTN", kind: "BANK" as const, minDigits: 10, maxDigits: 16 },
  { value: "CIMB Niaga", kind: "BANK" as const, minDigits: 10, maxDigits: 16 },
  { value: "Permata", kind: "BANK" as const, minDigits: 10, maxDigits: 16 },
  { value: "Danamon", kind: "BANK" as const, minDigits: 10, maxDigits: 16 },
  { value: "SeaBank", kind: "BANK" as const, minDigits: 10, maxDigits: 14 },
  { value: "Bank Jago", kind: "BANK" as const, minDigits: 10, maxDigits: 14 },
  { value: "GoPay", kind: "EWALLET" as const, minDigits: 10, maxDigits: 15 },
  { value: "OVO", kind: "EWALLET" as const, minDigits: 10, maxDigits: 15 },
  { value: "DANA", kind: "EWALLET" as const, minDigits: 10, maxDigits: 15 },
  { value: "ShopeePay", kind: "EWALLET" as const, minDigits: 10, maxDigits: 15 },
  { value: "LinkAja", kind: "EWALLET" as const, minDigits: 10, maxDigits: 15 },
] as const;

const BANK_MAP = new Map<string, (typeof SUPPORTED_BANK_OPTIONS)[number]>(
  SUPPORTED_BANK_OPTIONS.map((b) => [b.value.toLowerCase(), b])
);

export function normalizeAccountHolderName(raw: string): string {
  return (raw || "").trim().replace(/\s+/g, " ");
}

export function normalizeCityName(raw: string): string {
  return (raw || "").trim().replace(/\s+/g, " ");
}

export function validateBankAccountInput(input: {
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}): {
  valid: boolean;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  error?: string;
} {
  const bankNameRaw = (input.bankName || "").trim();
  const bankRule = BANK_MAP.get(bankNameRaw.toLowerCase());
  if (!bankRule) {
    return {
      valid: false,
      bankName: bankNameRaw,
      accountNumber: "",
      accountHolderName: "",
      error: "Pilih bank atau e-wallet Indonesia yang didukung.",
    };
  }

  const digits = (input.accountNumber || "").replace(/[^0-9]/g, "");
  if (bankRule.kind === "EWALLET") {
    const normalizedPhone = digits.startsWith("628")
      ? `0${digits.slice(2)}`
      : digits;
    if (!/^08[0-9]{8,13}$/.test(normalizedPhone)) {
      return {
        valid: false,
        bankName: bankRule.value,
        accountNumber: digits,
        accountHolderName: "",
        error: `Nomor ${bankRule.value} harus berupa nomor HP Indonesia (diawali 08, 10–15 digit).`,
      };
    }
    const holder = normalizeAccountHolderName(input.accountHolderName);
    if (holder.length < 2 || holder.length > 80) {
      return {
        valid: false,
        bankName: bankRule.value,
        accountNumber: normalizedPhone,
        accountHolderName: holder,
        error: "Nama pemilik akun minimal 2 karakter.",
      };
    }
    return {
      valid: true,
      bankName: bankRule.value,
      accountNumber: normalizedPhone,
      accountHolderName: holder,
    };
  }

  if (digits.length < bankRule.minDigits || digits.length > bankRule.maxDigits) {
    return {
      valid: false,
      bankName: bankRule.value,
      accountNumber: digits,
      accountHolderName: "",
      error: `Nomor rekening ${bankRule.value} harus ${bankRule.minDigits}–${bankRule.maxDigits} digit angka.`,
    };
  }

  const holder = normalizeAccountHolderName(input.accountHolderName);
  if (holder.length < 2 || holder.length > 80) {
    return {
      valid: false,
      bankName: bankRule.value,
      accountNumber: digits,
      accountHolderName: holder,
      error: "Nama pemilik rekening minimal 2 karakter.",
    };
  }

  return {
    valid: true,
    bankName: bankRule.value,
    accountNumber: digits,
    accountHolderName: holder,
  };
}
