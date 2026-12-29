"use client";

import { useEffect } from "react";

/**
 * Menangkap parameter ?ref= dari URL di halaman mana pun dan menyimpannya
 * ke cookie arunika_ref selama 30 hari.
 */
export function ReferralCapture() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref")?.trim();
    if (ref) {
      const maxAge = 60 * 60 * 24 * 30;
      document.cookie = `arunika_ref=${encodeURIComponent(
        ref
      )}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
    const pl = params.get("pl")?.trim();
    if (pl && pl.length >= 16 && pl.length <= 128) {
      const plMaxAge = 60 * 60 * 24 * 7;
      document.cookie = `arunika_pl=${encodeURIComponent(
        pl
      )}; path=/; max-age=${plMaxAge}; SameSite=Lax`;
    }
  }, []);

  return null;
}
