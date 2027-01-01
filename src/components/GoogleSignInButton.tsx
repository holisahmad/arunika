"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BRAND_CONFIG } from "@/config/brand";
import {
  getDefaultHomeForRole,
  normalizeWhatsappId,
  sanitizeNextPath,
} from "@/lib/auth-helpers";
import { Button } from "@/components/ui/Button";
import { FormField, inputBaseClass } from "@/components/ui/FormField";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  onError,
  nextPath,
  initialReferralCode = "",
}: {
  onError?: (msg: string) => void;
  nextPath?: string | null;
  initialReferralCode?: string;
}) {
  const router = useRouter();
  const btnRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [pendingProfile, setPendingProfile] = useState<{
    email: string;
    fullName: string;
  } | null>(null);
  const [waNumber, setWaNumber] = useState("");
  const [city, setCity] = useState("");
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (initialReferralCode && !referralCode) {
      setReferralCode(initialReferralCode);
    }
  }, [initialReferralCode, referralCode]);

  const finishLogin = (role?: string) => {
    const safeNext = sanitizeNextPath(nextPath);
    router.push(safeNext || getDefaultHomeForRole(role));
    router.refresh();
  };

  useEffect(() => {
    if (!clientId || pendingToken) return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response.credential) {
            onError?.("Token Google tidak diterima.");
            return;
          }
          onError?.("");
          const res = await fetch("/api/auth/google", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken: response.credential }),
          });
          const data = await res.json();
          if (!res.ok) {
            onError?.(data.error || "Login Google gagal.");
            return;
          }
          if (data.requiresProfileCompletion) {
            setPendingToken(response.credential);
            setPendingProfile(data.profile || null);
            return;
          }
          finishLogin(data.user?.role);
        },
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: "outline",
        size: "large",
        width: "100%",
        text: "continue_with",
        shape: "pill",
      });
      setReady(true);
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, pendingToken]);

  async function handleCompleteProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingToken || submitting) return;
    setLocalError("");

    const waCheck = normalizeWhatsappId(waNumber);
    if (!waCheck.valid) {
      setLocalError(waCheck.error || "Nomor WhatsApp tidak valid.");
      return;
    }
    if (city.trim().length < 2) {
      setLocalError("Kota domisili wajib diisi.");
      return;
    }
    if (!agreed) {
      setLocalError("Centang persetujuan Ketentuan Penggunaan & Privasi.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken: pendingToken,
          waNumber: waCheck.normalized,
          city: city.trim(),
          referralCode: referralCode.trim() || undefined,
          agreed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(data.error || "Gagal menyelesaikan pendaftaran Google.");
        return;
      }
      const safeNext = sanitizeNextPath(nextPath);
      if (safeNext) {
        router.push(safeNext);
      } else if (data.user?.role === "MEMBER") {
        router.push("/dashboard?tab=profile&onboarding=1");
      } else {
        router.push(getDefaultHomeForRole(data.user?.role));
      }
      router.refresh();
    } catch {
      setLocalError("Koneksi bermasalah. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!clientId) return null;

  if (pendingToken) {
    return (
      <form
        onSubmit={handleCompleteProfile}
        className="mt-4 p-4 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] space-y-3"
      >
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            LENGKAPI PROFIL GOOGLE
          </div>
          <p className="text-xs text-zinc-600 mt-0.5">
            Akun{" "}
            <strong className="text-zinc-900">
              {pendingProfile?.fullName || pendingProfile?.email}
            </strong>{" "}
            ({pendingProfile?.email}) belum terdaftar. Lengkapi nomor WhatsApp
            aktif &amp; kota domisili sebelum akun dibuat.
          </p>
        </div>

        {localError && (
          <div
            role="alert"
            aria-live="polite"
            className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2 font-medium"
          >
            {localError}
          </div>
        )}

        <FormField label="Nomor WhatsApp aktif" htmlFor="g-wa">
          <input
            id="g-wa"
            type="tel"
            inputMode="tel"
            required
            placeholder="0812xxxxxxxx atau 62812xxxxxxxx"
            value={waNumber}
            onChange={(e) => setWaNumber(e.target.value)}
            className={inputBaseClass}
          />
        </FormField>

        <div className="grid sm:grid-cols-2 gap-3">
          <FormField label="Kota domisili" htmlFor="g-city">
            <input
              id="g-city"
              type="text"
              required
              placeholder="Contoh: Surabaya"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <FormField label="Kode referral (opsional)" htmlFor="g-ref">
            <input
              id="g-ref"
              type="text"
              placeholder="Kode pengajak"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-zinc-700 cursor-pointer select-none min-h-[44px] py-1">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 w-5 h-5 rounded border-zinc-300 text-[#DC2626] focus:ring-[#DC2626]"
          />
          <span>
            Saya menyetujui{" "}
            <Link
              href="/ketentuan"
              target="_blank"
              className="font-semibold text-[#991B1B] underline"
            >
              ketentuan penggunaan dan kebijakan privasi
            </Link>{" "}
            {BRAND_CONFIG.name}.
          </span>
        </label>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setPendingToken(null);
              setPendingProfile(null);
              setLocalError("");
            }}
          >
            Batal
          </Button>
          <Button type="submit" fullWidth loading={submitting}>
            Selesaikan Pendaftaran Google
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3 mt-4">
      <div className="relative flex items-center justify-center">
        <div className="border-t border-zinc-200 w-full" />
        <span className="bg-white px-3 text-[11px] text-zinc-600 font-medium">
          atau
        </span>
        <div className="border-t border-zinc-200 w-full" />
      </div>
      <div ref={btnRef} className="flex justify-center min-h-[44px]" />
      {!ready && (
        <div className="text-center text-[11px] text-zinc-600">
          Memuat tombol Google...
        </div>
      )}
    </div>
  );
}
