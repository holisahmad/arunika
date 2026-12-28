"use client";

import { useEffect } from "react";

export function RefCookieSetter({ referralCode }: { referralCode: string }) {
  useEffect(() => {
    if (!referralCode) return;
    // Simpan kode referral di cookie browser selama 30 hari
    const maxAge = 60 * 60 * 24 * 30;
    document.cookie = `arunika_ref=${encodeURIComponent(
      referralCode
    )}; path=/; max-age=${maxAge}; SameSite=Lax`;
  }, [referralCode]);

  return null;
}
