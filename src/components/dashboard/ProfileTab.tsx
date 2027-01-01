"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Eye, EyeOff, Lock, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { CopyButton } from "@/components/ui/CopyButton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { GoogleLinkSection } from "@/components/GoogleLinkSection";
import { maskAccountNumber } from "@/lib/dashboard-helpers";
import { formatRoleLabel } from "@/lib/ui-labels";
import {
  SUPPORTED_BANK_OPTIONS,
  validateBankAccountInput,
} from "@/lib/bank-helpers";
import {
  getWaVerificationLabel,
  hasFinalReferralUsername,
  normalizeWhatsappId,
} from "@/lib/auth-helpers";
import { DashboardData, formatCycleStatusId } from "./types";
import {
  formatCooldownEndId,
  isBankCooldownActive,
} from "@/lib/admin-assistance";

interface ProfileTabProps {
  data: DashboardData;
  landingUrl: string;
  isOnboarding?: boolean;
  onSkipOnboarding?: () => void;
  onRefreshDashboard?: () => Promise<void> | void;
  onUpdateProfile: (payload: {
    fullName?: string;
    city: string;
    waNumber: string;
    currentPassword?: string;
    confirmWaChange?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onLockBank: (form: {
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword: (
    oldPw: string | undefined,
    newPw: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenChat: (category?: string) => void;
}

function getPasswordStrength(pw: string): {
  label: string;
  color: string;
} {
  if (!pw) return { label: "", color: "" };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: "Lemah", color: "text-[#DC2626]" };
  if (score === 2) return { label: "Sedang", color: "text-amber-700" };
  return { label: "Kuat", color: "text-emerald-700" };
}

export function ProfileTab({
  data,
  landingUrl,
  isOnboarding = false,
  onSkipOnboarding,
  onRefreshDashboard,
  onUpdateProfile,
  onLockBank,
  onChangePassword,
  onOpenChat,
}: ProfileTabProps) {
  const router = useRouter();
  const isImpersonating = Boolean(data.impersonatorId);
  const hasPassword = data.user.hasPassword !== false;
  const hasFinalUsername =
    typeof data.user.hasFinalUsername === "boolean"
      ? data.user.hasFinalUsername
      : hasFinalReferralUsername({
          manualLoginId: data.user.manualLoginId,
          hasPassword,
          hasGoogle: Boolean(data.user.hasGoogle),
        });
  const waVerificationLabel = getWaVerificationLabel(
    data.user.waNumber,
    data.user.waVerifiedAt
  );
  const profileChecklist = [
    {
      label: "Nama lengkap",
      done: (data.user.fullName || "").trim().length >= 2,
      detail: data.user.fullName || "Belum terisi",
    },
    {
      label: "Nomor WhatsApp",
      done: normalizeWhatsappId(data.user.waNumber || "").valid,
      detail: waVerificationLabel,
    },
    {
      label: "Kota domisili",
      done: (data.user.city || "").trim().length >= 2,
      detail: data.user.city || "Belum terisi",
    },
    {
      label: "Persetujuan ketentuan",
      done: Boolean(data.user.termsVersion || data.user.termsAcceptedAt),
      detail: data.user.termsVersion
        ? `Versi ${data.user.termsVersion}`
        : data.user.termsAcceptedAt
        ? "Sudah disetujui"
        : "Belum tercatat",
    },
    {
      label: "Metode login manual (@myfifoglobal.com)",
      done: Boolean(data.user.manualLoginId),
      detail: data.user.manualLoginId
        ? `Aktif (${data.user.manualLoginId})`
        : "Belum dibuat (opsional)",
    },
    {
      label: "Login Google",
      done: Boolean(data.user.hasGoogle),
      detail: data.user.hasGoogle
        ? data.user.googleEmail
          ? `Terhubung (${data.user.googleEmail})`
          : "Terhubung"
        : "Belum terhubung (opsional)",
    },
  ];

  // Editable personal fields (Full name, City & WA)
  const [fullName, setFullName] = useState(data.user.fullName);
  const [city, setCity] = useState(data.user.city);
  const [waNumber, setWaNumber] = useState(data.user.waNumber);
  const [waPassword, setWaPassword] = useState("");
  const [showWaPw, setShowWaPw] = useState(false);
  const [confirmWaGoogle, setConfirmWaGoogle] = useState(false);
  const [profileErr, setProfileErr] = useState("");
  const [profileOk, setProfileOk] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    setFullName(data.user.fullName);
    setCity(data.user.city);
    setWaNumber(data.user.waNumber);
  }, [data.user.fullName, data.user.city, data.user.waNumber]);

  const waChanged =
    waNumber.replace(/[^0-9]/g, "") !==
    data.user.waNumber.replace(/[^0-9]/g, "");

  // Bank lock form (never pre-fill masked accountNumber!)
  const [bankForm, setBankForm] = useState({
    bankName: data.bankAccount?.bankName || "BCA",
    accountNumber: "",
    accountHolderName:
      data.bankAccount?.accountHolderName || data.user.fullName,
  });
  const [bankErr, setBankErr] = useState("");
  const [bankSaving, setBankSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Password form
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [pwErr, setPwErr] = useState("");
  const [pwOk, setPwOk] = useState("");
  const [pwLoading, setPwLoading] = useState(false);

  // Logout & Privacy
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [logoutErr, setLogoutErr] = useState("");
  const [exportingData, setExportingData] = useState(false);
  const [anonOpen, setAnonOpen] = useState(false);
  const [anonConfirmWord, setAnonConfirmWord] = useState("");
  const [anonPassword, setAnonPassword] = useState("");
  const [anonReason, setAnonReason] = useState("");
  const [anonSubmitting, setAnonSubmitting] = useState(false);
  const [liveToastOptOut, setLiveToastOptOut] = useState(
    Boolean(data.user.notifLiveToastOptOut)
  );
  const [starterOptOut, setStarterOptOut] = useState(
    Boolean(data.user.notifStarterOptOut)
  );
  const [savingNotifPref, setSavingNotifPref] = useState(false);
  const [privacyMsg, setPrivacyMsg] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);

  const isLocked = Boolean(data.bankAccount?.isLocked);
  const cycleStatus = data.activeCycle?.status || "REGISTERED_UNPAID";
  const isCycleActive =
    (data.activeCycle?.currentStage ?? 0) >= 1 &&
    cycleStatus !== "RESET_AWAITING_DEPOSIT";
  const pwStrength = getPasswordStrength(newPassword);

  const loginMethodLabel =
    hasPassword && data.user.hasGoogle
      ? "Password & Google"
      : data.user.hasGoogle
      ? "Google (belum ada password)"
      : "Password";

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isImpersonating || profileSaving) return;
    setProfileErr("");
    setProfileOk("");

    const waCheck = normalizeWhatsappId(waNumber);
    if (!waCheck.valid) {
      setProfileErr(waCheck.error || "Nomor WhatsApp tidak valid.");
      return;
    }
    if (city.trim().length < 2) {
      setProfileErr("Kota domisili minimal 2 karakter.");
      return;
    }
    if (waChanged && hasPassword && !waPassword) {
      setProfileErr("Masukkan password saat ini untuk mengubah nomor WhatsApp.");
      return;
    }
    if (waChanged && !hasPassword && !confirmWaGoogle) {
      setProfileErr("Centang konfirmasi perubahan nomor WhatsApp.");
      return;
    }

    const cleanName = fullName.replace(/\s+/g, " ").trim();
    if (cleanName.length < 2) {
      setProfileErr("Nama lengkap minimal 2 karakter.");
      return;
    }

    setProfileSaving(true);
    const res = await onUpdateProfile({
      fullName: cleanName,
      city: city.trim(),
      waNumber: waCheck.normalized,
      currentPassword: waChanged && hasPassword ? waPassword : undefined,
      confirmWaChange: waChanged && !hasPassword ? confirmWaGoogle : undefined,
    });
    setProfileSaving(false);

    if (!res.ok) {
      setProfileErr(res.error || "Gagal memperbarui profil.");
    } else {
      setProfileOk("Data profil berhasil diperbarui.");
      setWaPassword("");
      setConfirmWaGoogle(false);
    }
  }

  async function handlePwSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isImpersonating || pwLoading) return;
    setPwErr("");
    setPwOk("");
    if (newPassword.length < 8 || newPassword.length > 100) {
      setPwErr("Password baru wajib 8–100 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr("Konfirmasi password baru tidak sama.");
      return;
    }
    if (hasPassword && oldPassword === newPassword) {
      setPwErr("Password baru tidak boleh sama dengan password saat ini.");
      return;
    }
    setPwLoading(true);
    const res = await onChangePassword(
      hasPassword ? oldPassword : undefined,
      newPassword
    );
    setPwLoading(false);
    if (!res.ok) {
      setPwErr(res.error || "Gagal memperbarui password.");
    } else {
      setPwOk(
        hasPassword
          ? "Password diperbarui. Sesi di perangkat lain otomatis dinonaktifkan."
          : "Password pertama berhasil dibuat. Sesi lain dinonaktifkan."
      );
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  }

  function handleRequestLock(e: React.FormEvent) {
    e.preventDefault();
    if (isImpersonating || bankSaving) return;
    setBankErr("");

    const check = validateBankAccountInput(bankForm);
    if (!check.valid) {
      setBankErr(check.error || "Data rekening tidak valid.");
      return;
    }

    setBankForm({
      bankName: check.bankName,
      accountNumber: check.accountNumber,
      accountHolderName: check.accountHolderName,
    });
    setConfirmOpen(true);
  }

  async function executeLock() {
    setConfirmOpen(false);
    setBankSaving(true);
    const res = await onLockBank(bankForm);
    setBankSaving(false);
    if (!res.ok && res.error) {
      setBankErr(res.error);
    }
  }

  async function executeLogout() {
    setLogoutErr("");
    setLogoutLoading(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setLogoutErr("Gagal keluar dari sesi. Silakan coba lagi.");
        setLogoutLoading(false);
        return;
      }
      router.refresh();
      window.location.href = "/login";
    } catch {
      setLogoutErr("Koneksi bermasalah saat keluar.");
      setLogoutLoading(false);
    }
  }

  const waShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Pelajari komunitas 3-tahap ${landingUrl ? "di tautan berikut:" : ""} ${landingUrl}`
  )}`;

  const selectedBankMeta = SUPPORTED_BANK_OPTIONS.find(
    (b) => b.value === bankForm.bankName
  );

  async function handleExportData() {
    setExportingData(true);
    setPrivacyMsg(null);
    try {
      const res = await fetch("/api/profile/export");
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setPrivacyMsg({
          text: j?.error || "Gagal mengekspor salinan data pribadi.",
          tone: "err",
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `data-pribadi-${data.user.username}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setPrivacyMsg({
        text: "Salinan data pribadi (JSON) berhasil diunduh.",
        tone: "ok",
      });
    } catch {
      setPrivacyMsg({
        text: "Gagal terhubung ke server saat mengekspor data.",
        tone: "err",
      });
    } finally {
      setExportingData(false);
    }
  }

  async function handleRequestAnonymize(e: React.FormEvent) {
    e.preventDefault();
    setAnonSubmitting(true);
    setPrivacyMsg(null);
    try {
      const res = await fetch("/api/profile/anonymize-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmWord: anonConfirmWord.trim(),
          currentPassword: anonPassword || undefined,
          reason: anonReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setPrivacyMsg({
          text: json?.error || "Permintaan anonimisasi akun gagal diajukan.",
          tone: "err",
        });
        return;
      }
      setPrivacyMsg({
        text:
          json?.message ||
          "Permintaan anonimisasi akun berhasil dikirim ke admin.",
        tone: "ok",
      });
      setAnonOpen(false);
      setAnonConfirmWord("");
      setAnonPassword("");
      setAnonReason("");
    } catch {
      setPrivacyMsg({ text: "Gagal terhubung ke server.", tone: "err" });
    } finally {
      setAnonSubmitting(false);
    }
  }

  async function handleToggleNotifPref(
    field: "notifLiveToastOptOut" | "notifStarterOptOut",
    nextVal: boolean
  ) {
    if (isImpersonating || savingNotifPref) return;
    setSavingNotifPref(true);
    setPrivacyMsg(null);
    if (field === "notifLiveToastOptOut") setLiveToastOptOut(nextVal);
    else setStarterOptOut(nextVal);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextVal }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        if (field === "notifLiveToastOptOut") setLiveToastOptOut(!nextVal);
        else setStarterOptOut(!nextVal);
        setPrivacyMsg({
          text: json?.error || "Gagal menyimpan preferensi notifikasi.",
          tone: "err",
        });
        return;
      }
      setPrivacyMsg({
        text: "Preferensi notifikasi berhasil diperbarui.",
        tone: "ok",
      });
    } catch {
      if (field === "notifLiveToastOptOut") setLiveToastOptOut(!nextVal);
      else setStarterOptOut(!nextVal);
      setPrivacyMsg({ text: "Gagal terhubung ke server.", tone: "err" });
    } finally {
      setSavingNotifPref(false);
    }
  }

  return (
    <div className="space-y-5 animate-bottom-up">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            PENGATURAN AKUN
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Profil &amp; rekening
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Kelola kontak WhatsApp, domisili, keamanan password, dan rekening tujuan WD.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setLogoutConfirmOpen(true)}
        >
          <LogOut className="w-4 h-4" />
          Keluar Akun
        </Button>
      </div>

      {isOnboarding && !data.user.profileCompletedAt && (
        <Card padding="lg" className="border-[#DC2626]/30 bg-red-50/40 space-y-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
              SELAMAT DATANG
            </div>
            <h2 className="font-heading text-lg font-bold text-zinc-900 mt-0.5">
              Lengkapi data profil Anda
            </h2>
            <p className="text-xs text-zinc-600 mt-1">
              Periksa nama, nomor WhatsApp, kota domisili, dan opsional atur metode login Anda. Anda juga boleh melewati langkah ini untuk melihat Beranda terlebih dahulu.
            </p>
          </div>
          {onSkipOnboarding && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onSkipOnboarding}
              >
                Lewati dulu, lihat Home
              </Button>
            </div>
          )}
        </Card>
      )}

      {isImpersonating && (
        <StatusBanner
          tone="warning"
          title="Mode Bantuan Admin Aktif (Hanya Baca)"
          description="Demi keamanan, aksi sensitif (ubah WhatsApp, buat/ubah password, kunci rekening, deposit, dan penarikan dana) dinonaktifkan selama Mode Bantuan."
        />
      )}

      {logoutErr && <StatusBanner tone="error" description={logoutErr} />}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="min-w-0 md:col-span-7 space-y-5">
          {/* IDENTITAS AKUN (READ-ONLY) */}
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Identitas akun
              </h2>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={isCycleActive ? "aktif" : "menunggu"}>
                  {formatCycleStatusId(cycleStatus)}
                </Badge>
                {data.user.isWdFrozen && (
                  <Badge tone="ditolak">WD Dibekukan</Badge>
                )}
              </div>
            </div>

            <dl className="divide-y divide-zinc-100 text-sm">
              {[
                { label: "Nama lengkap", value: data.user.fullName },
                {
                  label: "Username (terkunci)",
                  value: `@${data.user.username}`,
                  mono: true,
                },
                {
                  label: "Identitas Login Manual",
                  value: data.user.manualLoginId || "Belum dibuat (opsional)",
                  mono: Boolean(data.user.manualLoginId),
                },
                { label: "Email kontak", value: data.user.contactEmail || data.user.email },
                { label: "Status WhatsApp", value: waVerificationLabel },
                { label: "Peran Akun", value: formatRoleLabel(data.user.role) },
                {
                  label: "Pengajak",
                  value: data.user.referredBy
                    ? `${data.user.referredBy.fullName} (@${data.user.referredBy.username})`
                    : "Mandiri",
                },
                {
                  label: "Tanggal gabung",
                  value: data.user.createdAt
                    ? new Date(data.user.createdAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "—",
                },
                {
                  label: "Persetujuan ketentuan",
                  value: data.user.termsVersion
                    ? `Versi ${data.user.termsVersion}`
                    : "Tercatat saat aktivasi/daftar",
                },
                { label: "Metode login", value: loginMethodLabel },
              ].map((row) => (
                <div
                  key={row.label}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                >
                  <dt className="text-xs font-medium text-zinc-500">
                    {row.label}
                  </dt>
                  <dd
                    className={`font-semibold text-zinc-900 ${
                      row.mono ? "font-mono text-xs sm:text-sm" : ""
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-zinc-100">
              <span className="text-[11px] text-zinc-500">
                Username &amp; identitas @myfifoglobal.com terkunci setelah dibuat karena dipakai login dan link referral. Nama lengkap boleh diubah dan tercatat di audit log.
              </span>
              <Button
                size="sm"
                variant="soft"
                onClick={() => onOpenChat("ACCOUNT")}
              >
                Minta Bantuan Akun
              </Button>
            </div>
          </Card>

          {/* CHECKLIST KELENGKAPAN PROFIL (NON-BLOCKING) */}
          <Card padding="lg" className="space-y-3.5">
            <div>
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Checklist kelengkapan profil
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Informasi jujur status akun Anda. Checklist ini tidak mengunci Beranda maupun halaman informasi.
              </p>
            </div>
            <ul className="divide-y divide-zinc-100 text-xs">
              {profileChecklist.map((item) => (
                <li
                  key={item.label}
                  className="py-2.5 flex items-start gap-2.5"
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-900">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-zinc-600 mt-0.5 break-all">
                      {item.detail}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          {/* KELOLA NAMA, KOTA & WHATSAPP */}
          <Card padding="lg" className="space-y-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Data profil, WhatsApp &amp; kota
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Perubahan nama tercatat di audit log dan tampil pada halaman referral Anda. Username tetap terkunci.
              </p>
            </div>

            {profileErr && <StatusBanner tone="error" description={profileErr} />}
            {profileOk && <StatusBanner tone="success" description={profileOk} />}

            <form onSubmit={handleProfileSubmit} className="space-y-3.5">
              <FormField
                label="Nama lengkap (boleh diubah)"
                htmlFor="prof-fullname"
                hint="Perubahan nama dicatat pada audit keamanan akun."
              >
                <input
                  id="prof-fullname"
                  type="text"
                  required
                  disabled={isImpersonating}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <FormField
                  label="Nomor WhatsApp aktif"
                  htmlFor="prof-wa"
                  hint="Format 08xxxx atau 628xxxx"
                >
                  <input
                    id="prof-wa"
                    type="tel"
                    inputMode="tel"
                    required
                    disabled={isImpersonating}
                    value={waNumber}
                    onChange={(e) => setWaNumber(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>

                <FormField label="Kota domisili" htmlFor="prof-city">
                  <input
                    id="prof-city"
                    type="text"
                    required
                    disabled={isImpersonating}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className={inputBaseClass}
                  />
                </FormField>
              </div>

              {waChanged && hasPassword && (
                <FormField
                  label="Konfirmasi password saat ini (wajib karena nomor WA diubah)"
                  htmlFor="prof-wa-pw"
                >
                  <div className="relative">
                    <input
                      id="prof-wa-pw"
                      type={showWaPw ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      disabled={isImpersonating}
                      value={waPassword}
                      onChange={(e) => setWaPassword(e.target.value)}
                      placeholder="Masukkan password saat ini"
                      className={`${inputBaseClass} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowWaPw((v) => !v)}
                      aria-label={showWaPw ? "Sembunyikan password" : "Lihat password"}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-800"
                    >
                      {showWaPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </FormField>
              )}

              {waChanged && !hasPassword && (
                <label className="flex items-start gap-2.5 text-xs text-zinc-700 cursor-pointer min-h-[44px] py-1">
                  <input
                    type="checkbox"
                    checked={confirmWaGoogle}
                    disabled={isImpersonating}
                    onChange={(e) => setConfirmWaGoogle(e.target.checked)}
                    className="mt-0.5 w-5 h-5 rounded border-zinc-300 text-[#DC2626] focus:ring-[#DC2626]"
                  />
                  <span>
                    Saya memastikan nomor WhatsApp baru aktif dan milik saya (akun Google).
                  </span>
                </label>
              )}

              <Button
                type="submit"
                variant="secondary"
                fullWidth
                loading={profileSaving}
                disabled={isImpersonating}
              >
                Simpan Data Profil
              </Button>
            </form>
          </Card>

          {/* METODE LOGIN (MANUAL FIFO & GOOGLE) */}
          <div id="metode-login">
            <GoogleLinkSection
              username={data.user.username}
              manualLoginId={data.user.manualLoginId}
              hasPassword={hasPassword}
              hasGoogle={Boolean(data.user.hasGoogle)}
              googleEmail={data.user.googleEmail}
              googleLinkedAt={data.user.googleLinkedAt}
              role={data.user.role}
              isImpersonating={isImpersonating}
              onRefresh={onRefreshDashboard}
            />
          </div>

          {/* UBAH / BUAT PASSWORD */}
          <Card padding="lg" className="space-y-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                {hasPassword ? "Ubah password" : "Buat password pertama"}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {hasPassword
                  ? "Setelah password diubah, sesi login di perangkat lain otomatis dinonaktifkan."
                  : "Akun Anda masuk lewat Google. Buat password agar juga bisa masuk memakai username/email."}
              </p>
            </div>

            {pwErr && <StatusBanner tone="error" description={pwErr} />}
            {pwOk && <StatusBanner tone="success" description={pwOk} />}

            <form onSubmit={handlePwSubmit} className="space-y-3.5">
              {hasPassword && (
                <FormField label="Password saat ini" htmlFor="old-pw">
                  <div className="relative">
                    <input
                      id="old-pw"
                      type={showOldPw ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      disabled={isImpersonating}
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`${inputBaseClass} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPw((v) => !v)}
                      aria-label={
                        showOldPw ? "Sembunyikan password saat ini" : "Lihat password saat ini"
                      }
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-800"
                    >
                      {showOldPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </FormField>
              )}

              <FormField label="Password baru" htmlFor="new-pw">
                <div className="relative">
                  <input
                    id="new-pw"
                    type={showNewPw ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={100}
                    disabled={isImpersonating}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    onKeyUp={(e) =>
                      setCapsLockOn(e.getModifierState("CapsLock"))
                    }
                    onKeyDown={(e) =>
                      setCapsLockOn(e.getModifierState("CapsLock"))
                    }
                    placeholder="Minimal 8 karakter"
                    className={`${inputBaseClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={
                      showNewPw ? "Sembunyikan password baru" : "Lihat password baru"
                    }
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-800"
                  >
                    {showNewPw ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {pwStrength.label && (
                  <p className={`mt-1 text-[11px] font-semibold ${pwStrength.color}`}>
                    Kekuatan password: {pwStrength.label}
                  </p>
                )}
                {capsLockOn && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">
                    Caps Lock aktif.
                  </p>
                )}
              </FormField>

              <FormField label="Konfirmasi password baru" htmlFor="confirm-pw">
                <div className="relative">
                  <input
                    id="confirm-pw"
                    type={showConfirmPw ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={100}
                    disabled={isImpersonating}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password baru"
                    className={`${inputBaseClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    aria-label={
                      showConfirmPw
                        ? "Sembunyikan konfirmasi password"
                        : "Lihat konfirmasi password"
                    }
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-800"
                  >
                    {showConfirmPw ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                variant="secondary"
                fullWidth
                loading={pwLoading}
                disabled={isImpersonating}
              >
                {hasPassword ? "Perbarui password" : "Simpan password pertama"}
              </Button>
            </form>
          </Card>

          {/* LINK REFERRAL PRIBADI */}
          <DarkCard padding="lg" className="space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
              LINK REFERRAL PRIBADI
            </div>
            {hasFinalUsername ? (
              <>
                <div className="font-mono text-2xl font-bold text-white break-all">
                  /r/{data.user.username}
                </div>
                <p className="text-xs text-zinc-400">
                  Kode referral terisi otomatis bila calon member membuka tautan
                  ini. Perubahan nama tidak mengubah URL username.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <CopyButton
                    value={landingUrl}
                    label="Salin link"
                    variant="light"
                    size="md"
                  />
                  <a
                    href={waShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition"
                  >
                    Bagikan WA
                  </a>
                </div>
              </>
            ) : (
              <>
                <div className="font-heading text-lg font-bold text-white">
                  Link referral username belum dibuat
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Akun Google Anda belum memiliki username pilihan final, jadi
                  username internal tidak ditampilkan sebagai link referral.
                  Buat akun manual opsional{" "}
                  <span className="font-mono text-white">
                    username@myfifoglobal.com
                  </span>{" "}
                  di bagian Metode Login agar link{" "}
                  <span className="font-mono text-white">/r/username</span>{" "}
                  aktif. Kode referral lama Anda tetap bekerja:{" "}
                  <span className="font-mono text-white">
                    {data.user.referralCode}
                  </span>
                  .
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    document
                      .getElementById("metode-login")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  Buat Username di Metode Login
                </Button>
              </>
            )}
          </DarkCard>
        </div>

        {/* RIGHT COLUMN: BANK LOCK */}
        <div className="md:col-span-5 space-y-4">
          {isLocked && data.bankAccount ? (
            <Card padding="lg" className="space-y-3.5">
              <div className="flex items-center gap-2 font-heading text-lg font-bold text-zinc-900">
                <Lock className="w-5 h-5 text-[#991B1B]" />
                <span>Rekening terkunci</span>
              </div>
              <div className="text-sm font-semibold text-zinc-900">
                {data.bankAccount.accountHolderName} ·{" "}
                {data.bankAccount.bankName}
              </div>
              <div className="font-mono text-xl font-bold text-[#991B1B] tracking-wider">
                {maskAccountNumber(data.bankAccount.accountNumber)}
              </div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Nama pemilik dan nomor rekening bersifat mengikat. Perubahan
                rekening hanya dapat diproses melalui verifikasi ketat Admin
                Member dengan melampirkan bukti kepemilikan.
              </p>
              {isBankCooldownActive(data.bankAccount.wdCooldownUntil) && (
                <StatusBanner
                  tone="warning"
                  title="Masa Tunggu Keamanan WD (24 Jam)"
                  description={`Karena rekening baru saja dibuka atau diperbarui, pengajuan WD sementara ditahan hingga ${formatCooldownEndId(
                    data.bankAccount.wdCooldownUntil
                  )}.`}
                />
              )}
              <Button
                variant="soft"
                fullWidth
                onClick={() => onOpenChat("BANK_LOCK")}
              >
                Ajukan Verifikasi Ubah Rekening
              </Button>
            </Card>
          ) : (
            <Card padding="lg" className="space-y-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  KEAMANAN PENARIKAN
                </div>
                <h2 className="font-heading text-xl font-bold text-zinc-900 mt-0.5">
                  Kunci rekening
                </h2>
              </div>

              {bankErr && <StatusBanner tone="error" description={bankErr} />}

              <form onSubmit={handleRequestLock} className="space-y-3.5">
                <FormField
                  label="Nama pemilik rekening"
                  htmlFor="bank-holder"
                  hint="Gunakan nama asli sesuai buku tabungan / akun e-wallet"
                >
                  <input
                    id="bank-holder"
                    type="text"
                    required
                    disabled={isImpersonating}
                    value={bankForm.accountHolderName}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        accountHolderName: e.target.value,
                      })
                    }
                    className={inputBaseClass}
                  />
                </FormField>

                <FormField label="Bank atau e-wallet" htmlFor="bank-name">
                  <select
                    id="bank-name"
                    disabled={isImpersonating}
                    value={bankForm.bankName}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, bankName: e.target.value })
                    }
                    className={inputBaseClass}
                  >
                    {SUPPORTED_BANK_OPTIONS.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.value} ({b.kind === "EWALLET" ? "E-Wallet" : "Bank"})
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label={
                    selectedBankMeta?.kind === "EWALLET"
                      ? "Nomor HP e-wallet"
                      : "Nomor rekening"
                  }
                  htmlFor="bank-number"
                  hint={
                    selectedBankMeta?.kind === "EWALLET"
                      ? "Nomor HP terdaftar (diawali 08, 10–15 digit)"
                      : selectedBankMeta
                      ? `${selectedBankMeta.minDigits}–${selectedBankMeta.maxDigits} digit angka`
                      : undefined
                  }
                >
                  <input
                    id="bank-number"
                    type="text"
                    inputMode="numeric"
                    required
                    disabled={isImpersonating}
                    placeholder={
                      selectedBankMeta?.kind === "EWALLET"
                        ? "Contoh: 081234567890"
                        : "Contoh: 8290123456"
                    }
                    value={bankForm.accountNumber}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        accountNumber: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>

                <StatusBanner
                  tone="error"
                  title="Periksa data sebelum mengunci."
                  description="Setelah dikunci, data rekening tidak bisa diubah sendiri dan hanya dapat dibuka oleh Admin setelah verifikasi bukti."
                />

                <Button
                  type="submit"
                  fullWidth
                  loading={bankSaving}
                  disabled={isImpersonating}
                >
                  Kunci Rekening
                </Button>
              </form>
            </Card>
          )}

          {/* HAK PRIVASI & DATA PRIBADI */}
          <Card padding="md" className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
              <ShieldCheck className="w-4 h-4 text-[#991B1B]" />
              <span>Privasi &amp; Salinan Data Pribadi</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Anda berhak mengunduh salinan data pribadi Anda (JSON) atau
              mengajukan anonimisasi akun bila saldo sudah Rp0 dan tidak ada
              transaksi menunggu.
            </p>
            {privacyMsg && (
              <StatusBanner
                tone={privacyMsg.tone === "ok" ? "success" : "error"}
                description={privacyMsg.text}
              />
            )}
            <Button
              variant="secondary"
              fullWidth
              loading={exportingData}
              disabled={isImpersonating || exportingData}
              onClick={handleExportData}
            >
              Unduh Data Pribadi (JSON)
            </Button>
            <div className="pt-2 border-t border-zinc-200 space-y-2">
              <div className="text-[11px] font-semibold text-zinc-700">
                Preferensi Notifikasi
              </div>
              <label className="flex items-start gap-2.5 text-[11px] text-zinc-600 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={liveToastOptOut}
                  disabled={isImpersonating || savingNotifPref}
                  onChange={(e) =>
                    void handleToggleNotifPref(
                      "notifLiveToastOptOut",
                      e.target.checked
                    )
                  }
                  className="mt-0.5 rounded border-zinc-300"
                />
                <span>Sembunyikan toast aktivitas komunitas di pojok layar</span>
              </label>
              <label className="flex items-start gap-2.5 text-[11px] text-zinc-600 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={starterOptOut}
                  disabled={isImpersonating || savingNotifPref}
                  onChange={(e) =>
                    void handleToggleNotifPref(
                      "notifStarterOptOut",
                      e.target.checked
                    )
                  }
                  className="mt-0.5 rounded border-zinc-300"
                />
                <span>Nonaktifkan pengingat masa akses eBook Starter</span>
              </label>
            </div>
            {data.user.role === "MEMBER" && (
              <Button
                variant="secondary"
                fullWidth
                disabled={isImpersonating}
                onClick={() => setAnonOpen((v) => !v)}
              >
                {anonOpen ? "Tutup Form Anonimisasi" : "Ajukan Anonimisasi Akun"}
              </Button>
            )}
            {anonOpen && data.user.role === "MEMBER" && (
              <form
                onSubmit={handleRequestAnonymize}
                className="pt-2 border-t border-zinc-200 space-y-2.5"
              >
                <p className="text-[11px] text-zinc-600">
                  Anonimisasi menghapus nama, email, WhatsApp, kota, dan rekening
                  secara permanen tanpa mengubah jejak ledger atau antrean FIFO.
                  Ketik <span className="font-mono font-bold">ANONIMKAN</span> untuk
                  melanjutkan.
                </p>
                <input
                  type="text"
                  aria-label="Kata konfirmasi anonimisasi"
                  placeholder="Ketik ANONIMKAN"
                  required
                  value={anonConfirmWord}
                  onChange={(e) => setAnonConfirmWord(e.target.value)}
                  className={inputBaseClass}
                />
                {hasPassword && (
                  <input
                    type="password"
                    aria-label="Password saat ini untuk konfirmasi anonimisasi"
                    placeholder="Password saat ini"
                    required
                    value={anonPassword}
                    onChange={(e) => setAnonPassword(e.target.value)}
                    className={inputBaseClass}
                  />
                )}
                <input
                  type="text"
                  aria-label="Alasan pengajuan anonimisasi (opsional)"
                  placeholder="Alasan (opsional)"
                  value={anonReason}
                  onChange={(e) => setAnonReason(e.target.value)}
                  className={inputBaseClass}
                />
                <Button
                  type="submit"
                  variant="danger"
                  fullWidth
                  loading={anonSubmitting}
                >
                  Kirim Permintaan Anonimisasi
                </Button>
              </form>
            )}
          </Card>

          {/* KEAMANAN SESI MOBILE/DESKTOP */}
          <Card padding="md" className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
              <ShieldAlert className="w-4 h-4 text-[#991B1B]" />
              <span>Sesi &amp; Keluar Akun</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Gunakan tombol keluar bila mengakses {data.user.username} dari
              perangkat bersama.
            </p>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setLogoutConfirmOpen(true)}
            >
              <LogOut className="w-4 h-4" />
              Keluar dari Akun
            </Button>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Kunci Rekening Permanen"
        description={`Periksa kembali sebelum dikunci: ${bankForm.bankName} · ${bankForm.accountNumber} a.n. ${bankForm.accountHolderName}. Setelah dikunci, Anda tidak dapat mengubahnya sendiri.`}
        confirmLabel="Ya, Kunci Rekening"
        variant="danger"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={executeLock}
      />

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Keluar dari akun?"
        description="Sesi di browser ini akan diakhiri dan Anda perlu masuk kembali untuk mengakses dashboard."
        confirmLabel={logoutLoading ? "Memproses..." : "Keluar"}
        variant="danger"
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={executeLogout}
      />
    </div>
  );
}
