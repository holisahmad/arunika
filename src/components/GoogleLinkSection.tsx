"use client";

import React, { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { formatDateTimeId } from "@/lib/ui-labels";

interface GoogleLinkSectionProps {
  username: string;
  manualLoginId?: string | null;
  hasPassword: boolean;
  hasGoogle: boolean;
  googleEmail?: string | null;
  googleLinkedAt?: string | null;
  role: string;
  isImpersonating: boolean;
  onRefresh?: () => Promise<void> | void;
}

export function GoogleLinkSection({
  username,
  manualLoginId,
  hasPassword,
  hasGoogle,
  googleEmail,
  googleLinkedAt,
  role,
  isImpersonating,
  onRefresh,
}: GoogleLinkSectionProps) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const btnRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef("");

  // Google linking state
  const [currentPassword, setCurrentPassword] = useState("");
  const [linkedEmail, setLinkedEmail] = useState<string | null>(
    googleEmail || null
  );
  const [linkedAt, setLinkedAt] = useState<string | null>(
    googleLinkedAt || null
  );
  const [isGoogleLinked, setIsGoogleLinked] = useState(hasGoogle);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  // Create manual account state (for Google-only users)
  const [manualUsername, setManualUsername] = useState("");
  const [manualPassword, setManualPassword] = useState("");
  const [manualConfirmPw, setManualConfirmPw] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [manualErr, setManualErr] = useState("");
  const [manualOk, setManualOk] = useState("");
  const [createdManualId, setCreatedManualId] = useState<string | null>(
    manualLoginId || null
  );

  // Unlink Google state
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [unlinkPw, setUnlinkPw] = useState("");
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const [unlinkErr, setUnlinkErr] = useState("");
  const unlinkDialogRef = useDialogA11y(
    unlinkOpen,
    () => {
      if (!unlinkBusy) setUnlinkOpen(false);
    },
    unlinkBusy
  );

  useEffect(() => {
    setCreatedManualId(manualLoginId || null);
  }, [manualLoginId]);

  useEffect(() => {
    setLinkedEmail(googleEmail || null);
    setLinkedAt(googleLinkedAt || null);
    setIsGoogleLinked(hasGoogle);
  }, [googleEmail, googleLinkedAt, hasGoogle]);

  useEffect(() => {
    passwordRef.current = currentPassword;
  }, [currentPassword]);

  const hasManualActive = Boolean(createdManualId) && hasPassword;
  const canCreateManual =
    role === "MEMBER" && !createdManualId && !hasPassword;

  useEffect(() => {
    if (!clientId || isGoogleLinked || isImpersonating || !hasPassword) return;

    const initButton = () => {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      btnRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          setErr("");
          setOk("");
          if (!response.credential) {
            setErr("Token Google tidak diterima.");
            return;
          }
          if (!passwordRef.current.trim()) {
            setErr(
              "Isi password saat ini terlebih dahulu sebelum menekan tombol Hubungkan Google."
            );
            return;
          }
          setBusy(true);
          try {
            const res = await fetch("/api/auth/google/link", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                idToken: response.credential,
                currentPassword: passwordRef.current,
              }),
            });
            const data = await res.json();
            if (!res.ok) {
              setErr(data.error || "Gagal menghubungkan akun Google.");
              return;
            }
            setIsGoogleLinked(true);
            setLinkedEmail(data.googleEmail || null);
            setLinkedAt(data.googleLinkedAt || null);
            setCurrentPassword("");
            setOk(data.message || "Akun Google berhasil dihubungkan.");
            await onRefresh?.();
          } catch {
            setErr("Koneksi bermasalah saat menghubungkan Google.");
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: "outline",
        size: "large",
        width: "100%",
        text: "continue_with",
        shape: "pill",
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener("load", initButton, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initButton;
    document.head.appendChild(script);
  }, [clientId, isGoogleLinked, isImpersonating, hasPassword, onRefresh]);

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    if (isImpersonating || manualBusy) return;
    setManualErr("");
    setManualOk("");

    if (!manualUsername.trim()) {
      setManualErr("Username wajib diisi.");
      return;
    }
    if (manualPassword.length < 8) {
      setManualErr("Password minimal 8 karakter.");
      return;
    }
    if (manualPassword !== manualConfirmPw) {
      setManualErr("Konfirmasi password tidak sama.");
      return;
    }

    setManualBusy(true);
    try {
      const res = await fetch("/api/auth/manual-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: manualUsername.trim().toLowerCase(),
          password: manualPassword,
          confirmPassword: manualConfirmPw,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setManualErr(data.error || "Gagal membuat akun manual.");
        return;
      }
      setCreatedManualId(data.manualLoginId || null);
      setManualOk(
        data.message ||
          "Akun manual berhasil dibuat. Sekarang Anda bisa login manual dan Google ke akun yang sama."
      );
      setManualUsername("");
      setManualPassword("");
      setManualConfirmPw("");
      await onRefresh?.();
    } catch {
      setManualErr("Koneksi bermasalah saat membuat akun manual.");
    } finally {
      setManualBusy(false);
    }
  }

  async function handleConfirmUnlink() {
    if (isImpersonating || unlinkBusy) return;
    setUnlinkErr("");
    if (!unlinkPw.trim()) {
      setUnlinkErr("Masukkan password saat ini untuk memutuskan Google.");
      return;
    }
    setUnlinkBusy(true);
    try {
      const res = await fetch("/api/auth/google/unlink", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: unlinkPw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUnlinkErr(data.error || "Gagal memutuskan tautan Google.");
        setUnlinkBusy(false);
        return;
      }
      setUnlinkOpen(false);
      setUnlinkPw("");
      window.location.href = "/login";
    } catch {
      setUnlinkErr("Koneksi bermasalah saat memutuskan Google.");
      setUnlinkBusy(false);
    }
  }

  return (
    <Card padding="lg" className="space-y-4">
      <div>
        <h2 className="font-heading text-lg font-bold text-zinc-900">
          Metode login
        </h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Satu akun mendukung identitas manual (@myfifoglobal.com) dan Google yang dihubungkan secara eksplisit.
        </p>
      </div>

      <div className="divide-y divide-zinc-100 text-xs">
        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-zinc-900">Akun Manual FIFO</div>
            <div className="font-mono text-zinc-600 mt-0.5">
              {createdManualId
                ? createdManualId
                : hasPassword
                ? `${username}@myfifoglobal.com`
                : "Belum dibuat (opsional)"}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {createdManualId
                ? "Username terkunci permanen (bukan kotak masuk email sungguhan)."
                : "Opsional bagi pendaftar Google; username terkunci setelah dibuat."}
            </div>
          </div>
          <Badge tone={hasManualActive ? "aktif" : "menunggu"}>
            {hasManualActive ? "Aktif & Terkunci" : "Belum dibuat"}
          </Badge>
        </div>

        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-zinc-900">Google / Gmail</div>
            <div className="text-zinc-600 mt-0.5">
              {isGoogleLinked
                ? linkedEmail || "Terhubung"
                : "Belum dihubungkan"}
            </div>
            {isGoogleLinked && linkedAt && (
              <div className="text-[11px] text-zinc-500 mt-0.5">
                Terhubung sejak {formatDateTimeId(linkedAt)}
              </div>
            )}
          </div>
          <Badge tone={isGoogleLinked ? "aktif" : "menunggu"}>
            {isGoogleLinked ? "Terhubung" : "Belum terhubung"}
          </Badge>
        </div>
      </div>

      {err && <StatusBanner tone="error" description={err} />}
      {ok && <StatusBanner tone="success" description={ok} />}

      {/* OPSIONAL: BUAT AKUN MANUAL DARI AKUN GOOGLE */}
      {canCreateManual && (
        <div className="pt-3 border-t border-zinc-100 space-y-3">
          <div>
            <div className="font-heading text-sm font-bold text-zinc-900">
              Buat akun manual (opsional)
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Username yang dipilih akan menjadi identitas login, link referral, dan landing page Anda secara permanen. Anda tetap boleh melewati langkah ini dan login Google saja.
            </p>
          </div>

          {manualErr && <StatusBanner tone="error" description={manualErr} />}
          {manualOk && <StatusBanner tone="success" description={manualOk} />}

          <form onSubmit={handleCreateManual} className="space-y-3">
            <FormField
              label="Username pilihan (terkunci setelah disimpan)"
              htmlFor="manual-username"
              hint="3–24 karakter: huruf kecil, angka, garis bawah. Tidak dapat diubah setelah disimpan."
            >
              <div className="flex items-stretch rounded-xl border border-[#E5E7EB] bg-white overflow-hidden focus-within:ring-2 focus-within:ring-[#DC2626]/20 focus-within:border-[#DC2626]">
                <input
                  id="manual-username"
                  type="text"
                  autoComplete="username"
                  required
                  disabled={isImpersonating || manualBusy}
                  placeholder="contoh: sariw"
                  value={manualUsername}
                  onChange={(e) => setManualUsername(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm text-zinc-900 bg-transparent focus:outline-none"
                />
                <span className="inline-flex items-center px-2.5 bg-zinc-50 border-l border-[#E5E7EB] text-[11px] font-mono font-semibold text-zinc-600 whitespace-nowrap select-none">
                  @myfifoglobal.com
                </span>
              </div>
            </FormField>

            <div className="grid sm:grid-cols-2 gap-3">
              <FormField label="Password baru" htmlFor="manual-pw">
                <input
                  id="manual-pw"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={isImpersonating || manualBusy}
                  value={manualPassword}
                  onChange={(e) => setManualPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Konfirmasi password" htmlFor="manual-pw-confirm">
                <input
                  id="manual-pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={isImpersonating || manualBusy}
                  value={manualConfirmPw}
                  onChange={(e) => setManualConfirmPw(e.target.value)}
                  placeholder="Ulangi password"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <Button
              type="submit"
              variant="secondary"
              fullWidth
              loading={manualBusy}
              disabled={isImpersonating}
            >
              Simpan Akun Manual &amp; Kunci Username
            </Button>
          </form>
        </div>
      )}

      {/* PUTUSKAN GOOGLE */}
      {isGoogleLinked && (
        <div className="pt-3 border-t border-zinc-100 space-y-2">
          {!hasManualActive ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Anda belum memiliki akun manual aktif. Buat username @myfifoglobal.com dan password terlebih dahulu sebelum memutuskan tautan Google agar Anda tidak terkunci dari akun.
            </p>
          ) : isImpersonating ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Pemutusan akun Google dinonaktifkan saat Mode Bantuan Admin aktif.
            </p>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] text-zinc-500">
                Setelah diputuskan, sesi saat ini akan berakhir dan Anda harus masuk ulang memakai akun manual.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setUnlinkErr("");
                  setUnlinkPw("");
                  setUnlinkOpen(true);
                }}
              >
                Putuskan Google
              </Button>
            </div>
          )}
        </div>
      )}

      {/* HUBUNGKAN GOOGLE */}
      {!isGoogleLinked && (
        <div className="pt-2 border-t border-zinc-100 space-y-3">
          {isImpersonating ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Penghubungan akun Google dinonaktifkan saat Mode Bantuan Admin aktif.
            </p>
          ) : !hasPassword ? (
            <p className="text-xs text-zinc-600">
              Buat akun manual terlebih dahulu sebelum menghubungkan akun Google.
            </p>
          ) : !clientId ? (
            <p className="text-xs text-zinc-600">
              Login Google belum dikonfigurasi di server (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`).
            </p>
          ) : (
            <>
              <FormField
                label="Konfirmasi password saat ini untuk menghubungkan Google"
                htmlFor="link-google-pw"
              >
                <input
                  id="link-google-pw"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password akun saat ini"
                  className={inputBaseClass}
                />
              </FormField>
              <div className="space-y-1.5">
                <div
                  ref={btnRef}
                  className={busy ? "opacity-60 pointer-events-none" : ""}
                />
                <p className="text-[11px] text-zinc-500">
                  Isi password di atas, lalu pilih akun Google Anda untuk menautkan kedua metode login ke satu akun ini.
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {unlinkOpen && (
        <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 md:p-4">
          <div
            ref={unlinkDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="unlink-google-title"
            className="w-full md:max-w-md rounded-t-2xl md:rounded-2xl bg-white border border-zinc-200 p-5 space-y-4 shadow-xl"
          >
            <div className="space-y-1">
              <h3
                id="unlink-google-title"
                className="font-heading text-lg font-bold text-zinc-900"
              >
                Putuskan tautan Google?
              </h3>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Tautan Google{" "}
                <strong className="text-zinc-900">{linkedEmail || ""}</strong>{" "}
                akan dilepas dari akun ini. Sesi Anda saat ini akan langsung diakhiri dan Anda perlu masuk kembali memakai akun manual{" "}
                <span className="font-mono font-semibold text-zinc-900">
                  {createdManualId || `${username}@myfifoglobal.com`}
                </span>
                .
              </p>
            </div>

            {unlinkErr && <StatusBanner tone="error" description={unlinkErr} />}

            <FormField
              label="Masukkan password saat ini untuk konfirmasi"
              htmlFor="unlink-google-pw"
            >
              <input
                id="unlink-google-pw"
                type="password"
                autoComplete="current-password"
                value={unlinkPw}
                onChange={(e) => setUnlinkPw(e.target.value)}
                placeholder="Password saat ini"
                className={inputBaseClass}
              />
            </FormField>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                disabled={unlinkBusy}
                onClick={() => setUnlinkOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                loading={unlinkBusy}
                className="bg-[#DC2626] hover:bg-[#991B1B] text-white"
                onClick={() => void handleConfirmUnlink()}
              >
                {unlinkBusy ? "Memutuskan..." : "Ya, Putuskan Google"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
