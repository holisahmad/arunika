"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";
import { normalizeWhatsappId } from "@/lib/auth-helpers";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { StatusBanner } from "@/components/ui/StatusBanner";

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

type FieldErrors = Partial<
  Record<
    | "fullName"
    | "username"
    | "email"
    | "password"
    | "confirmPassword"
    | "waNumber"
    | "city"
    | "referralCode"
    | "agreed",
    string
  >
>;

export function RegisterClient() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    waNumber: "",
    city: "",
    password: "",
    confirmPassword: "",
    referralCode: "",
    website: "",
  });

  const [referrerInfo, setReferrerInfo] = useState<{
    username: string;
    fullName: string;
  } | null>(null);
  const [referrerInvalid, setReferrerInvalid] = useState(false);

  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available?: boolean;
    message?: string;
  }>({ checking: false });

  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewToken, setPreviewToken] = useState("");

  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});

  // Initial ref code from URL ?ref= or cookie
  useEffect(() => {
    let previewToken = "";
    const params = new URLSearchParams(window.location.search);
    const urlRef = params.get("ref");
    let code = urlRef || "";
    if (!code) {
      const match = document.cookie.match(/(?:^|;\s*)arunika_ref=([^;]+)/);
      if (match) code = decodeURIComponent(match[1]);
    }
    const urlPl = params.get("pl")?.trim();
    if (urlPl) {
      previewToken = urlPl;
    } else {
      const plMatch = document.cookie.match(/(?:^|;\s*)arunika_pl=([^;]+)/);
      if (plMatch) previewToken = decodeURIComponent(plMatch[1]);
    }
    if (code || previewToken) {
      setForm((f) => ({
        ...f,
        referralCode: code ? code.trim() : f.referralCode,
      }));
    }
    if (previewToken) {
      setPreviewToken(previewToken);
    }
  }, []);

  // Debounced referrer lookup whenever referralCode changes
  useEffect(() => {
    const code = form.referralCode.trim();
    if (!code) {
      setReferrerInfo(null);
      setReferrerInvalid(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          `/api/public/referrer?ref=${encodeURIComponent(code)}`
        );
        if (!r.ok) return;
        const d = await r.json();
        if (d?.referrer) {
          setReferrerInfo(d.referrer);
          setReferrerInvalid(false);
        } else {
          setReferrerInfo(null);
          setReferrerInvalid(true);
        }
      } catch {
        // ignore network glitch during preview
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [form.referralCode]);

  // Debounced username availability check
  useEffect(() => {
    const clean = form.username.trim().toLowerCase();
    if (!clean) {
      setUsernameStatus({ checking: false });
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) {
      setUsernameStatus({
        checking: false,
        available: false,
        message: "3–24 karakter: huruf kecil, angka, atau garis bawah.",
      });
      return;
    }

    setUsernameStatus({ checking: true });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/check-username?username=${encodeURIComponent(clean)}`
        );
        if (!res.ok) {
          setUsernameStatus({ checking: false });
          return;
        }
        const data = await res.json();
        setUsernameStatus({
          checking: false,
          available: Boolean(data.available),
          message: data.message,
        });
      } catch {
        setUsernameStatus({ checking: false });
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [form.username]);

  function focusFirstError(errs: FieldErrors) {
    const order: Array<keyof FieldErrors> = [
      "fullName",
      "username",
      "email",
      "password",
      "confirmPassword",
      "waNumber",
      "city",
      "referralCode",
      "agreed",
    ];
    for (const key of order) {
      if (errs[key] && fieldRefs.current[key]) {
        fieldRefs.current[key]?.focus();
        break;
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const errs: FieldErrors = {};

    const cleanFullName = form.fullName.trim();
    const cleanUsername = form.username.trim().toLowerCase();
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanCity = form.city.trim();
    const waCheck = normalizeWhatsappId(form.waNumber);

    if (cleanFullName.length < 2) {
      errs.fullName = "Nama lengkap minimal 2 karakter.";
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      errs.username =
        "Username wajib 3–24 karakter (huruf kecil, angka, atau garis bawah).";
    } else if (usernameStatus.available === false) {
      errs.username = usernameStatus.message || "Username sudah digunakan.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errs.email = "Format email tidak valid.";
    }
    if (form.password.length < 8) {
      errs.password = "Password minimal 8 karakter.";
    }
    if (form.confirmPassword !== form.password) {
      errs.confirmPassword = "Konfirmasi password tidak cocok.";
    }
    if (!waCheck.valid) {
      errs.waNumber = waCheck.error || "Nomor WhatsApp tidak valid.";
    }
    if (cleanCity.length < 2) {
      errs.city = "Kota domisili wajib diisi.";
    }
    if (form.referralCode.trim() && referrerInvalid) {
      errs.referralCode =
        "Kode referral atau username pengajak tidak ditemukan / tidak aktif.";
    }
    if (!agreed) {
      errs.agreed =
        "Centang persetujuan ketentuan penggunaan dan kebijakan privasi terlebih dahulu.";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setError(Object.values(errs)[0] || "Periksa kembali isian formulir.");
      focusFirstError(errs);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: cleanFullName,
          username: cleanUsername,
          email: cleanEmail,
          password: form.password,
          waNumber: waCheck.normalized,
          city: cleanCity,
          referralCode: form.referralCode.trim() || undefined,
          previewToken: previewToken || undefined,
          agreed: true,
          website: form.website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Pendaftaran gagal.");
      } else {
        router.push("/dashboard?tab=profile&onboarding=1");
        router.refresh();
      }
    } catch {
      setError("Koneksi bermasalah.");
    } finally {
      setLoading(false);
    }
  }

  const pwStrength = getPasswordStrength(form.password);

  return (
    <PublicShell activeKey="auth" breadcrumb="Buat akun">
      <div className="space-y-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            AKSES {BRAND_CONFIG.name}
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Buat akun baru
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Daftar gratis dan akses eBook Starter selama 30 hari sebelum aktivasi
            Tahap 1.
          </p>
        </div>

        <Card padding="lg" className="max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-xl font-bold text-zinc-900">
              Buat akun
            </h2>
            {referrerInfo ? (
              <Badge tone="tahap">
                Undangan dari {referrerInfo.fullName} (@{referrerInfo.username})
              </Badge>
            ) : form.referralCode.trim() && referrerInvalid ? (
              <Badge tone="ditolak">
                Pengajak &ldquo;{form.referralCode.trim()}&rdquo; tidak ditemukan
              </Badge>
            ) : form.referralCode.trim() ? (
              <Badge tone="netral">Mengecek undangan...</Badge>
            ) : null}
          </div>

          {error && (
            <div role="alert" aria-live="polite">
              <StatusBanner
                tone="error"
                title="Pendaftaran belum berhasil"
                description={error}
              />
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              className="hidden"
            />

            <FormField
              label="Nama lengkap (sesuai KTP / rekening)"
              htmlFor="reg-fullname"
              error={fieldErrors.fullName}
            >
              <input
                ref={(el) => {
                  fieldRefs.current.fullName = el;
                }}
                id="reg-fullname"
                type="text"
                autoComplete="name"
                required
                placeholder="Contoh: Sari Wulandari"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className={inputBaseClass}
              />
            </FormField>

            <div className="grid sm:grid-cols-2 gap-4">
              <FormField
                label="Username (identitas login)"
                htmlFor="reg-username"
                hint="Terkunci setelah daftar karena dipakai untuk login & link referral. @myfifoglobal.com bukan email aktif."
                error={fieldErrors.username}
              >
                <div className="flex items-stretch rounded-xl border border-[#E5E7EB] bg-white overflow-hidden focus-within:ring-2 focus-within:ring-[#DC2626]/20 focus-within:border-[#DC2626]">
                  <input
                    ref={(el) => {
                      fieldRefs.current.username = el;
                    }}
                    id="reg-username"
                    type="text"
                    autoComplete="username"
                    required
                    placeholder="contoh: sariw"
                    value={form.username}
                    onChange={(e) =>
                      setForm({ ...form, username: e.target.value })
                    }
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm text-zinc-900 bg-transparent focus:outline-none"
                  />
                  <span className="inline-flex items-center px-2.5 bg-zinc-50 border-l border-[#E5E7EB] text-[11px] font-mono font-semibold text-zinc-600 whitespace-nowrap select-none">
                    @myfifoglobal.com
                  </span>
                </div>
                {usernameStatus.checking ? (
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Memeriksa ketersediaan username...
                  </p>
                ) : usernameStatus.message ? (
                  <p
                    className={`mt-1 text-[11px] font-semibold ${
                      usernameStatus.available
                        ? "text-emerald-700"
                        : "text-[#DC2626]"
                    }`}
                  >
                    {usernameStatus.message}
                  </p>
                ) : null}
              </FormField>

              <FormField
                label="Email kontak"
                htmlFor="reg-email"
                hint="Digunakan sebagai kontak akun; login manual tetap memakai username@myfifoglobal.com."
                error={fieldErrors.email}
              >
                <input
                  ref={(el) => {
                    fieldRefs.current.email = el;
                  }}
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="sari@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <FormField
                label="Password"
                htmlFor="reg-pw"
                error={fieldErrors.password}
              >
                <div className="relative">
                  <input
                    ref={(el) => {
                      fieldRefs.current.password = el;
                    }}
                    id="reg-pw"
                    type={showPw ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Minimal 8 karakter"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    onKeyUp={(e) =>
                      setCapsLockOn(e.getModifierState("CapsLock"))
                    }
                    onKeyDown={(e) =>
                      setCapsLockOn(e.getModifierState("CapsLock"))
                    }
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

              <FormField
                label="Konfirmasi password"
                htmlFor="reg-pw-confirm"
                error={fieldErrors.confirmPassword}
              >
                <div className="relative">
                  <input
                    ref={(el) => {
                      fieldRefs.current.confirmPassword = el;
                    }}
                    id="reg-pw-confirm"
                    type={showConfirmPw ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Ulangi password"
                    value={form.confirmPassword}
                    onChange={(e) =>
                      setForm({ ...form, confirmPassword: e.target.value })
                    }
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
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <FormField
                label="Nomor WhatsApp aktif"
                htmlFor="reg-wa"
                hint="Format 08xxxx atau 628xxxx (disimpan sebagai 628...)"
                error={fieldErrors.waNumber}
              >
                <input
                  ref={(el) => {
                    fieldRefs.current.waNumber = el;
                  }}
                  id="reg-wa"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  placeholder="0812xxxxxxxx atau 62812xxxxxxxx"
                  value={form.waNumber}
                  onChange={(e) =>
                    setForm({ ...form, waNumber: e.target.value })
                  }
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                label="Kota domisili"
                htmlFor="reg-city"
                error={fieldErrors.city}
              >
                <input
                  ref={(el) => {
                    fieldRefs.current.city = el;
                  }}
                  id="reg-city"
                  type="text"
                  autoComplete="address-level2"
                  required
                  placeholder="Surabaya / Malang"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <FormField
              label="Kode referral / username pengajak"
              htmlFor="reg-ref"
              hint={
                referrerInfo
                  ? `Pengajak terverifikasi: ${referrerInfo.fullName} (@${referrerInfo.username})`
                  : "Opsional jika mendaftar mandiri. Kosongkan jika tidak memiliki pengajak."
              }
              error={fieldErrors.referralCode}
            >
              <input
                ref={(el) => {
                  fieldRefs.current.referralCode = el;
                }}
                id="reg-ref"
                type="text"
                value={form.referralCode}
                onChange={(e) =>
                  setForm({ ...form, referralCode: e.target.value })
                }
                placeholder="Kode referral atau username pengajak"
                className={inputBaseClass}
              />
            </FormField>

            <div>
              <label className="flex items-center gap-3 text-xs text-zinc-700 cursor-pointer select-none min-h-[44px] py-1">
                <input
                  ref={(el) => {
                    fieldRefs.current.agreed = el;
                  }}
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="w-5 h-5 shrink-0 rounded border-zinc-300 text-[#DC2626] focus:ring-[#DC2626]"
                />
                <span className="leading-relaxed">
                  Saya menyetujui{" "}
                  <Link
                    href="/ketentuan"
                    target="_blank"
                    className="font-semibold text-[#991B1B] underline inline-flex items-center min-h-[44px]"
                  >
                    ketentuan penggunaan dan kebijakan privasi
                  </Link>{" "}
                  {BRAND_CONFIG.name}.
                </span>
              </label>
              {fieldErrors.agreed && (
                <p className="text-[11px] font-medium text-[#DC2626]">
                  {fieldErrors.agreed}
                </p>
              )}
            </div>

            <Button type="submit" fullWidth loading={loading}>
              {loading ? "Mendaftarkan..." : "Daftar"}
            </Button>
          </form>

          <GoogleSignInButton
            onError={setError}
            initialReferralCode={form.referralCode}
          />

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-zinc-500 border-t border-zinc-100">
            <span>
              Akses eBook Starter aktif 30 hari setelah daftar; antrean FIFO
              aktif setelah deposit disetujui.
            </span>
            <Link
              href="/login"
              className="inline-flex items-center min-h-[44px] font-semibold text-[#991B1B] hover:underline shrink-0"
            >
              Sudah punya akun? Masuk
            </Link>
          </div>
        </Card>
      </div>
    </PublicShell>
  );
}
