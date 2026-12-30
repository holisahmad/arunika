/**
 * Centralized Brand Configuration
 * Ubah nama sistem, tagline, dan warna di satu tempat ini (atau via .env NEXT_PUBLIC_APP_NAME).
 */
const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "ARUNIKA";

export const BRAND_CONFIG = {
  name: APP_NAME,
  tagline:
    process.env.NEXT_PUBLIC_APP_TAGLINE ||
    "Komunitas Jaringan 3-Tahap Transparan & Terukur",
  shortDesc:
    "Platform komunitas jaringan 3-tahap berbasis antrean adil, dilengkapi edukasi eBook eksklusif & sistem keamanan berlapis.",
  primaryColor: "#DC2626",
  deepColor: "#991B1B",
  logoSvgPath: "/images/logo.svg",
  logoWebpPath: "/images/logo.webp",
  faviconPath: "/favicon.ico",
  supportWhatsappDefault: "6281200000000",
  companyBank: {
    bankName: "BCA",
    accountNumber: "8290123456",
    accountHolder: `PT ${APP_NAME.toUpperCase()} KOMUNITAS INDONESIA`,
  },
  qrisMerchantName: `${APP_NAME.toUpperCase()} OFFICIAL`,
} as const;
