"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell, AppSection } from "@/components/AppShell";
import { ActionToast } from "@/components/ActionToast";
import { normalizeUserErrorMessage } from "@/lib/error-messages";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { DashboardData } from "@/components/dashboard/types";
import { DepositInvoice } from "@/lib/deposit-invoice";
import { OverviewTab } from "@/components/dashboard/OverviewTab";
import { NetworkTab } from "@/components/dashboard/NetworkTab";
import { WalletTab } from "@/components/dashboard/WalletTab";
import { DepositTab } from "@/components/dashboard/DepositTab";
import { ProfileTab } from "@/components/dashboard/ProfileTab";

type DashboardTab = "overview" | "network" | "wallet" | "deposit" | "profile";

function resolveTab(raw: string | null): DashboardTab {
  if (
    raw === "network" ||
    raw === "wallet" ||
    raw === "deposit" ||
    raw === "profile"
  ) {
    return raw;
  }
  return "overview";
}

function MemberDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const isOnboarding = searchParams.get("onboarding") === "1";
  const activeTab = resolveTab(tabParam);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [copiedRef, setCopiedRef] = useState(false);

  const [depositInvoice, setDepositInvoice] = useState<DepositInvoice | null>(
    null
  );
  const [gatewayConfig, setGatewayConfig] = useState<{
    qrisEnabled: boolean;
    vaEnabled: boolean;
    vaBanks: string[];
    isMockMode: boolean;
    depositBankFee: number;
    wdBankFee: number;
  } | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [companyPayment, setCompanyPayment] = useState<{
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    qrisMerchant: string;
    qrisImageUrl: string | null;
  } | null>(null);
  const [companyPaymentError, setCompanyPaymentError] = useState<string | null>(
    null
  );
  const abortRef = useRef<AbortController | null>(null);

  const loadDashboard = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoadError(null);
    try {
      const res = await fetch("/api/member/dashboard", {
        signal: controller.signal,
      });
      if (res.status === 401) {
        const nextUrl =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : "/dashboard";
        window.location.href = `/login?next=${encodeURIComponent(nextUrl)}`;
        return;
      }
      if (res.status === 403) {
        const errJson = await res.json().catch(() => null);
        if (errJson?.mustChangePassword) {
          window.location.href = "/buat-password-baru";
          return;
        }
        setLoadError(
          errJson?.error ||
            "Akun Anda sedang ditangguhkan sementara. Hubungi Admin melalui Pusat Bantuan."
        );
        return;
      }
      if (!res.ok) {
        setLoadError("Gagal memuat data dashboard. Silakan coba lagi.");
        return;
      }
      const json = await res.json().catch(() => null);
      if (!json || !json.user) {
        setLoadError("Respons server tidak valid. Silakan coba lagi.");
        return;
      }
      setData(json);
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") return;
      setLoadError(
        "Koneksi ke server bermasalah. Periksa internet Anda lalu coba lagi."
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  const loadDepositResources = useCallback(async () => {
    setCompanyPaymentError(null);
    setInvoiceError(null);
    try {
      const [payRes, invRes] = await Promise.all([
        fetch("/api/company-payment"),
        fetch("/api/deposits/invoice"),
      ]);

      if (!payRes.ok) {
        setCompanyPayment(null);
        setCompanyPaymentError(
          "Rekening tujuan perusahaan gagal dimuat. Silakan coba lagi sebelum transfer."
        );
      } else {
        const pJson = await payRes.json().catch(() => null);
        if (!pJson?.configured || !pJson?.payment?.accountNumber) {
          setCompanyPayment(null);
          setCompanyPaymentError(
            "Rekening tujuan resmi perusahaan belum dikonfigurasi Admin."
          );
        } else {
          setCompanyPayment(pJson.payment);
        }
      }

      if (!invRes.ok) {
        setDepositInvoice(null);
        setInvoiceError("Gagal menerbitkan tagihan kode unik resmi.");
      } else {
        const iJson = await invRes.json().catch(() => null);
        setDepositInvoice(iJson?.invoice || null);
        if (iJson?.gateway) {
          setGatewayConfig(iJson.gateway);
        }
      }
    } catch {
      setCompanyPayment(null);
      setCompanyPaymentError(
        "Koneksi bermasalah saat memuat tujuan transfer perusahaan."
      );
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadDashboard]);

  useEffect(() => {
    if (activeTab === "deposit") {
      void loadDepositResources();
    }
  }, [activeTab, loadDepositResources]);

  useEffect(() => {
    if (tabParam === "chat") {
      router.replace("/help");
    }
  }, [tabParam, router]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab]);

  function navigateTab(tab: DashboardTab) {
    if (tab === "overview") {
      router.push("/dashboard");
    } else {
      router.push(`/dashboard?tab=${tab}`);
    }
  }

  async function handleSubmitDeposit(
    proofFile: File,
    method: "TRANSFER_MANUAL" | "QRIS"
  ): Promise<boolean> {
    setErr("");
    setMsg("");
    if (!depositInvoice) {
      setErr("Tagihan deposit belum siap. Muat ulang halaman Deposit.");
      return false;
    }
    const fd = new FormData();
    fd.append("proof", proofFile);
    fd.append("uniqueCode", String(depositInvoice.uniqueCode));
    fd.append("paymentMethod", method);
    const res = await fetch("/api/deposits", { method: "POST", body: fd });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setErr(
        normalizeUserErrorMessage(
          d.error,
          "Gagal mengirim bukti deposit. Periksa ukuran/format gambar lalu coba lagi."
        )
      );
      return false;
    }
    setMsg("Bukti deposit berhasil dikirim! Menunggu verifikasi Admin.");
    setDepositInvoice(null);
    await loadDashboard();
    return true;
  }

  async function handleCreateGatewayDeposit(
    method: "QRIS_AUTO" | "VA_AUTO",
    bankCode?: string
  ): Promise<boolean> {
    setErr("");
    setMsg("");
    const res = await fetch("/api/deposits/gateway", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method,
        bankCode,
        uniqueCode: depositInvoice?.uniqueCode,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setErr(
        normalizeUserErrorMessage(
          d.error,
          "Gagal membuat tagihan pembayaran otomatis. Silakan coba lagi atau pilih Transfer Manual."
        )
      );
      return false;
    }
    setMsg(
      method === "QRIS_AUTO"
        ? "Tagihan QRIS Otomatis berhasil dibuat. Selesaikan pembayaran sesuai nominal persis."
        : "Nomor Virtual Account Otomatis berhasil dibuat. Selesaikan transfer sesuai nominal persis."
    );
    setDepositInvoice(null);
    await loadDashboard();
    return true;
  }

  async function handleCheckGatewayStatus(depositId: string): Promise<void> {
    const res = await fetch(`/api/deposits/${depositId}/status`);
    if (res.ok) {
      const d = (await res.json().catch(() => ({}))) as { status?: string };
      if (d.status === "APPROVED") {
        setMsg("Pembayaran berhasil terkonfirmasi otomatis! Siklus Anda kini aktif.");
      }
    }
    await loadDashboard();
  }

  async function handleSubmitWd(
    source: "REFERRAL" | "CYCLE" | "CONSULTANT" | "DEVELOPER",
    amount: number
  ): Promise<{ ok: boolean; error?: string }> {
    setErr("");
    setMsg("");
    const res = await fetch("/api/withdrawals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceType: source,
        grossAmount: amount,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errorMsg = normalizeUserErrorMessage(
        d.error,
        "Gagal mengajukan penarikan dana. Periksa saldo dan status rekening lalu coba lagi."
      );
      setErr(errorMsg);
      return { ok: false, error: errorMsg };
    }
    setMsg("Pengajuan WD berhasil dikirim!");
    await loadDashboard();
    return { ok: true };
  }

  async function handleUpdateProfile(payload: {
    fullName?: string;
    city: string;
    waNumber: string;
    currentPassword?: string;
    confirmWaChange?: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    setErr("");
    setMsg("");
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errorMsg = normalizeUserErrorMessage(
        d.error,
        "Gagal memperbarui profil. Periksa data yang diisi lalu coba lagi."
      );
      setErr(errorMsg);
      return { ok: false, error: errorMsg };
    }
    setMsg(d.message || "Profil berhasil diperbarui.");
    await loadDashboard();
    return { ok: true };
  }

  async function handleLockBank(form: {
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
  }): Promise<{ ok: boolean; error?: string }> {
    setErr("");
    setMsg("");
    const res = await fetch("/api/bank-account", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, lockNow: true }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errorMsg = normalizeUserErrorMessage(
        d.error,
        "Gagal menyimpan dan mengunci rekening. Periksa data bank lalu coba lagi."
      );
      setErr(errorMsg);
      return { ok: false, error: errorMsg };
    }
    setMsg("Rekening berhasil disimpan dan dikunci permanen.");
    await loadDashboard();
    return { ok: true };
  }

  async function handleChangePassword(
    oldPassword: string | undefined,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> {
    setErr("");
    setMsg("");
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oldPassword, newPassword }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errorMsg = normalizeUserErrorMessage(
        d.error,
        "Gagal memperbarui password. Pastikan password saat ini benar lalu coba lagi."
      );
      setErr(errorMsg);
      return { ok: false, error: errorMsg };
    }
    setMsg(d.message || "Password berhasil diperbarui.");
    await loadDashboard();
    return { ok: true };
  }

  if (loading) {
    return (
      <AppShell activeSection={activeTab as AppSection}>
        <div className="space-y-4">
          <SkeletonCard title="Memuat ruang member" subtitle="Mengambil data akun dan saldo..." rows={4} />
          <SkeletonCard title="Memuat ringkasan jaringan" rows={3} />
        </div>
      </AppShell>
    );
  }

  if (loadError || !data) {
    return (
      <AppShell activeSection={activeTab as AppSection}>
        <Card padding="lg" className="max-w-md mx-auto my-8 space-y-4">
          <StatusBanner
            tone="error"
            title="Gagal memuat ruang member"
            description={loadError || "Data akun tidak tersedia saat ini."}
          />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button
              fullWidth
              onClick={() => {
                setLoading(true);
                void loadDashboard();
              }}
            >
              Coba lagi
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => router.push("/help")}
            >
              Pusat Bantuan
            </Button>
          </div>
        </Card>
      </AppShell>
    );
  }

  const isUnpaidMember = (data.activeCycle?.currentStage ?? 0) === 0;

  const hasFinalUsername = data.user.hasFinalUsername !== false;
  const landingUrl = hasFinalUsername
    ? typeof window !== "undefined"
      ? `${window.location.origin}/r/${data.user.username}`
      : `/r/${data.user.username}`
    : "";

  async function handleCopyReferral() {
    if (!hasFinalUsername || !landingUrl) {
      setErr(
        "Link referral username belum dibuat. Buat akun manual opsional di Profil → Metode Login."
      );
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(landingUrl);
      } else {
        const ta = document.createElement("textarea");
        ta.value = landingUrl;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy failed");
      }
      setCopiedRef(true);
      setMsg("Tautan referral disalin.");
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      setErr("Gagal menyalin otomatis. Salin tautan dari menu Profil.");
    }
  }

  function handleOpenHelpChat(category?: string) {
    router.push(category ? `/help?category=${encodeURIComponent(category)}` : "/help");
  }

  return (
    <AppShell
      role={data.user.role}
      username={data.user.username}
      fullName={data.user.fullName}
      city={data.user.city}
      impersonatorId={data.impersonatorId}
      activeSection={activeTab as AppSection}
      preferDepositNav={isUnpaidMember}
      onOpenChat={handleOpenHelpChat}
    >
      <ActionToast
        message={err || msg || null}
        type={err ? "error" : "success"}
        onDone={() => {
          setMsg("");
          setErr("");
        }}
      />

      {activeTab === "overview" && (
        <OverviewTab
          data={data}
          landingUrl={landingUrl}
          onGoDeposit={() => navigateTab("deposit")}
          onGoNetwork={() => navigateTab("network")}
          onGoWd={() => navigateTab("wallet")}
          onGoProfile={() => navigateTab("profile")}
          onOpenChat={handleOpenHelpChat}
          onCopyReferral={handleCopyReferral}
          copiedReferral={copiedRef}
        />
      )}

      {activeTab === "network" && (
        <NetworkTab data={data} landingUrl={landingUrl} />
      )}

      {activeTab === "wallet" && (
        <WalletTab data={data} onSubmitWd={handleSubmitWd} />
      )}

      {activeTab === "deposit" &&
        (companyPaymentError && !companyPayment ? (
          <Card padding="lg" className="max-w-lg mx-auto space-y-4">
            <StatusBanner
              tone="error"
              title="Rekening Tujuan Belum Tersedia"
              description={companyPaymentError}
            />
            <div className="flex gap-2">
              <Button onClick={() => void loadDepositResources()}>
                Muat Ulang Rekening
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleOpenHelpChat("DEPOSIT")}
              >
                Hubungi Admin
              </Button>
            </div>
          </Card>
        ) : (
          <DepositTab
            data={data}
            invoice={depositInvoice}
            invoiceError={invoiceError}
            gatewayConfig={gatewayConfig}
            companyPayment={companyPayment}
            onSubmitDeposit={handleSubmitDeposit}
            onCreateGatewayDeposit={handleCreateGatewayDeposit}
            onCheckGatewayStatus={handleCheckGatewayStatus}
            onRefreshStatus={async () => {
              await loadDashboard();
              await loadDepositResources();
            }}
            onOpenChat={handleOpenHelpChat}
          />
        ))}

      {activeTab === "profile" && (
        <ProfileTab
          data={data}
          landingUrl={landingUrl}
          isOnboarding={isOnboarding}
          onSkipOnboarding={() => navigateTab("overview")}
          onRefreshDashboard={loadDashboard}
          onUpdateProfile={handleUpdateProfile}
          onLockBank={handleLockBank}
          onChangePassword={handleChangePassword}
          onOpenChat={handleOpenHelpChat}
        />
      )}
    </AppShell>
  );
}

export default function MemberDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center text-sm text-zinc-500">
          Memuat ruang member...
        </div>
      }
    >
      <MemberDashboardInner />
    </Suspense>
  );
}
