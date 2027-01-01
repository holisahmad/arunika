"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";
import { getDefaultHomeForRole } from "@/lib/auth-helpers";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { StatusBanner } from "@/components/ui/StatusBanner";

export function LoginClient({ nextPath }: { nextPath: string | null }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setError("Identitas login (username / @myfifoglobal.com) dan password wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: cleanId, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal. Periksa kembali data Anda.");
      } else if (data.mustChangePassword) {
        router.push("/buat-password-baru");
        router.refresh();
      } else {
        router.push(nextPath || getDefaultHomeForRole(data.user?.role));
        router.refresh();
      }
    } catch {
      setError("Koneksi bermasalah. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicShell activeKey="auth" breadcrumb="Akses akun">
      <div className="space-y-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            AKSES {BRAND_CONFIG.name}
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Masuk atau buat akun
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Lanjutkan ke ruang member atau buat akun baru untuk bergabung.
          </p>
        </div>

        <div className="grid md:grid-cols-12 gap-5 items-start">
          <Card padding="lg" className="md:col-span-7 space-y-4">
            <div>
              <h2 className="font-heading text-xl font-bold text-zinc-900">
                Masuk
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Sudah punya akun {BRAND_CONFIG.name}?
              </p>
            </div>

            {error && (
              <div role="alert" aria-live="polite">
                <StatusBanner
                  tone="error"
                  title="Tidak dapat masuk"
                  description={error}
                />
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField
                label="Identitas login manual"
                htmlFor="login-id"
                hint="Gunakan username atau username@myfifoglobal.com (bukan kotak masuk email sungguhan)."
              >
                <input
                  id="login-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="contoh: holis atau holis@myfifoglobal.com"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Password" htmlFor="login-pw">
                <div className="relative">
                  <input
                    id="login-pw"
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) =>
                      setCapsLockOn(e.getModifierState("CapsLock"))
                    }
                    onKeyDown={(e) =>
                      setCapsLockOn(e.getModifierState("CapsLock"))
                    }
                    placeholder="••••••••"
                    className={`${inputBaseClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-800"
                  >
                    {showPw ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {capsLockOn && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">
                    Perhatian: Caps Lock sedang aktif.
                  </p>
                )}
              </FormField>

              <Button type="submit" fullWidth loading={loading}>
                {loading ? "Memverifikasi..." : "Masuk"}
              </Button>
            </form>

            <GoogleSignInButton onError={setError} nextPath={nextPath} />

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs border-t border-zinc-100">
              <Link
                href="/register"
                className="inline-flex items-center min-h-[44px] font-semibold text-[#991B1B] hover:underline"
              >
                Belum punya akun? Daftar
              </Link>
              <Link
                href="/help?q=keamanan"
                className="inline-flex items-center min-h-[44px] text-zinc-600 hover:text-zinc-900 hover:underline"
              >
                Lupa password? Hubungi Admin via Pusat Bantuan
              </Link>
            </div>
          </Card>

          <Card padding="lg" className="md:col-span-5 space-y-3 bg-white">
            <div className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
              PENDAFTARAN MEMBER
            </div>
            <h3 className="font-heading text-lg font-bold text-zinc-900">
              Daftar gratis &amp; pelajari sistem secara transparan
            </h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Buat akun dengan nomor WhatsApp aktif dan kota domisili. Setelah
              mendaftar, Anda dapat mengakses katalog eBook Starter yang tersedia
              selama 30 hari sebelum aktivasi Tahap 1.
            </p>
            <Link
              href="/register"
              className="inline-flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-900 transition"
            >
              Buat akun baru
            </Link>
            <p className="text-[11px] text-zinc-500">
              Akun terdaftar belum masuk antrean FIFO sampai deposit disetujui.
            </p>
          </Card>
        </div>
      </div>
    </PublicShell>
  );
}
