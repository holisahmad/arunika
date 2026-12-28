export const SETTING_KEY_LABELS: Record<string, string> = {
  APP_NAME: "Nama Aplikasi",
  WD_FEE_PERCENT: "Persentase Biaya WD",
  WD_COMPANY_SHARE_PERCENT: "Porsi Perusahaan",
  WD_DEVELOPER_SHARE_PERCENT: "Porsi Developer",
  FREEZE_ALL: "Mode Pemeliharaan Sistem",
  FREEZE_WD: "Pembekuan Pengajuan WD",
  FREEZE_DEPOSIT: "Pembekuan Modul Deposit",
  FREEZE_REGISTER: "Pembekuan Pendaftaran Baru",
};

const EXACT_TRANSLATIONS: Array<[RegExp, string]> = [
  [/^unauthorized$/i, "Sesi Anda telah berakhir. Silakan login kembali."],
  [/^unauthorized:\s*/i, "Sesi login tidak valid. Silakan masuk kembali: "],
  [/^forbidden$/i, "Anda tidak memiliki izin untuk melakukan tindakan ini."],
  [/^forbidden:\s*/i, "Akses ditolak: "],
  [/^invalid path$/i, "Lokasi berkas tidak valid. Pilih ulang berkas yang benar."],
  [/^invalid file name$/i, "Nama berkas tidak valid. Gunakan nama berkas yang aman."],
  [/^not found$/i, "Data atau berkas yang diminta tidak ditemukan."],
  [/^bad request$/i, "Permintaan tidak valid. Periksa kembali data yang diisi."],
  [/^internal server error$/i, "Terjadi gangguan pada server. Silakan coba beberapa saat lagi."],
  [/failed to fetch|networkerror|network request failed/i, "Koneksi ke server terputus. Periksa jaringan internet Anda lalu coba lagi."],
];

/**
 * Menormalkan pesan error dari API/network menjadi Bahasa Indonesia yang aman,
 * bebas kode teknis/enum mentah, dan menyertakan langkah berikutnya bila perlu.
 */
export function normalizeUserErrorMessage(
  raw: unknown,
  fallbackMessage = "Terjadi kendala saat memproses permintaan. Silakan coba lagi."
): string {
  if (typeof raw !== "string" || !raw.trim()) {
    return fallbackMessage;
  }

  let msg = raw.trim();

  for (const [pattern, replacement] of EXACT_TRANSLATIONS) {
    if (pattern.test(msg)) {
      msg = msg.replace(pattern, replacement).trim();
      if (msg.endsWith(":")) {
        return fallbackMessage;
      }
      return msg;
    }
  }

  // Ganti nama kunci pengaturan mentah bila muncul di pesan
  for (const [key, label] of Object.entries(SETTING_KEY_LABELS)) {
    if (msg.includes(key)) {
      msg = msg.replaceAll(key, label);
    }
  }

  // Ganti istilah teknis Inggris yang tersisa
  msg = msg
    .replace(/\bdisuspend\b/gi, "ditangguhkan")
    .replace(/\bsuspend\b/gi, "tangguhkan")
    .replace(/\bfreeze\b/gi, "pembekuan")
    .replace(/\bmaintenance\b/gi, "pemeliharaan sistem")
    .replace(/\bbackground\b/gi, "otomatis")
    .replace(/\bimpersonate\b/gi, "mode layanan admin");

  // Hindari kebocoran stack trace atau detail internal
  if (/\bat\s+\S+\s+\(|Error:\s|PrismaClient/i.test(msg)) {
    return fallbackMessage;
  }

  return msg;
}
