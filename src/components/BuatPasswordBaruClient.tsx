"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { ActionToast } from "@/components/ActionToast";
import { getDefaultHomeForRole } from "@/lib/auth-helpers";
import { normalizeUserErrorMessage } from "@/lib/error-messages";

export function BuatPasswordBaruClient({
  username,
  role,
}: {
  username: string;
  role: string;
}) {
  const router = useRouter();
  const [tempPassword, setTempPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showTemp, setShowTemp] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!tempPassword.trim()) {
      setError("Masukkan password sementara dari Admin.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword === tempPassword.trim()) {
      setError("Password baru harus berbeda dari password sementara.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password baru tidak sama.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldPassword: tempPassword.trim(),
          newPassword,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          normalizeUserErrorMessage(
            d.error,
            "Gagal menyimpan password baru. Periksa password sementara lalu coba lagi."
          )
        );
        return;
      }

      setToast(
        "Password baru berhasil disimpan! Anda akan diarahkan ke ruang kerja..."
      );
      setTimeout(() => {
        router.push(getDefaultHomeForRole(role));
        router.refresh();
      }, 700);
    } catch {
      setError("Koneksi terputus. Silakan coba beberapa saat lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicShell activeKey="auth" breadcrumb="Buat Password Baru">
      <ActionToast
        message={toast || null}
        type="success"
        onDone={() => setToast("")}
      />

      <div className="max-w-lg mx-auto space-y-5">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            KEAMANAN AKUN
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900">
            Buat Password Baru
          </h1>
          <p className="text-sm text-zinc-500">
            Akun <strong className="text-zinc-800">@{username}</strong> masuk
            menggunakan password sementara. Buat password baru pilihan Anda
            sebelum melanjutkan.
          </p>
        </div>

        <StatusBanner
          tone="warning"
          title="Wajib Ganti Password"
          description="Demi keamanan, akses ke beranda, dompet, deposit, penarikan dana, dan perpustakaan terkunci sampai Anda menetapkan password baru."
        />

        <Card padding="lg" className="space-y-4">
          {error && (
            <div role="alert" aria-live="polite">
              <StatusBanner tone="error" description={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField
              label="Password sementara dari Admin"
              htmlFor="temp-password"
            >
              <div className="relative">
                <input
                  id="temp-password"
                  type={showTemp ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Contoh: ARN-XXXX-XXXX"
                  className={`${inputBaseClass} pr-11 font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setShowTemp((v) => !v)}
                  aria-label={
                    showTemp
                      ? "Sembunyikan password sementara"
                      : "Lihat password sementara"
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-800"
                >
                  {showTemp ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </FormField>

            <FormField
              label="Password baru"
              htmlFor="new-password"
              hint="Minimal 8 karakter dan berbeda dari password sementara."
            >
              <div className="relative">
                <input
                  id="new-password"
                  type={showNew ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className={`${inputBaseClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={
                    showNew
                      ? "Sembunyikan password baru"
                      : "Lihat password baru"
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-800"
                >
                  {showNew ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </FormField>

            <FormField
              label="Konfirmasi password baru"
              htmlFor="confirm-new-password"
            >
              <input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang password baru"
                className={inputBaseClass}
              />
            </FormField>

            <Button type="submit" fullWidth loading={submitting}>
              <KeyRound className="w-4 h-4" />
              Simpan Password Baru &amp; Masuk
            </Button>
          </form>

          <div className="pt-2 border-t border-zinc-100 flex items-center gap-2 text-[11px] text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-[#991B1B] shrink-0" />
            <span>
              Jangan pernah membagikan password Anda kepada siapa pun, termasuk
              pihak yang mengaku sebagai Admin.
            </span>
          </div>
        </Card>
      </div>
    </PublicShell>
  );
}
