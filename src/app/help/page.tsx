"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, RefreshCw, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { inputBaseClass } from "@/components/ui/FormField";
import {
  getTicketCategoryLabel,
  getTicketStatusLabel,
  TicketCategoryValue,
} from "@/lib/ticket-helpers";
import { normalizeUserErrorMessage } from "@/lib/error-messages";

const FAQ_CATEGORIES = [
  {
    id: "siklus",
    title: "Siklus & Tahapan",
    keywords: "siklus tahap fifo antrean mitra reset",
    answer:
      "Tahap 1 memerlukan 5 mitra dan minimal 1 referral langsung aktif untuk naik ke Tahap 2. Tahap 2 memerlukan 5 mitra dan minimal 2 referral langsung aktif pada siklus berjalan. Tahap 3 memerlukan 5 mitra dan minimal 5 referral sebelum Auto-Reset ke siklus baru dengan saldo & eBook tetap aman.",
  },
  {
    id: "deposit",
    title: "Deposit & Kode Unik",
    keywords: "deposit bayar transfer qris va virtual account bukti kode unik 555",
    answer:
      "Bayar sesuai total tagihan (Rp500.000 pendaftaran + Rp50.000 aktivasi + biaya layanan/bank bawaan Rp5.000 sesuai pengaturan aktif + kode unik 3 digit, contoh total Rp555.666) melalui kanal QRIS/Virtual Account otomatis atau transfer manual dengan unggah bukti transfer agar akun Anda masuk ke antrean FIFO.",
  },
  {
    id: "wd",
    title: "Penarikan (WD) & Biaya",
    keywords: "wd penarikan tarik biaya admin 10% bank 5000 maker checker bersih saldo",
    answer:
      "Setiap pengajuan WD dikenakan biaya admin 10% ditambah biaya bank transfer (bawaan Rp5.000 sesuai pengaturan aktif) yang ditampilkan sebelum konfirmasi. Penarikan minimal Rp2.000.000 memerlukan verifikasi dua tahap (maker-checker). Saldo Referral dapat ditarik kapan saja, sedangkan Saldo Siklus mengikuti syarat referral tiap tahap.",
  },
  {
    id: "referral",
    title: "Bonus Referral",
    keywords: "referral ajak link bonus 100rb komisi",
    answer:
      "Bonus referral langsung Rp100.000 dikreditkan saat member yang Anda ajak menyelesaikan deposit Tahap 1 terverifikasi. Referral langsung tidak otomatis mengisi mitra FIFO Anda.",
  },
  {
    id: "rekening",
    title: "Lock Rekening",
    keywords: "rekening bank lock kunci gembok e-wallet",
    answer:
      "Nama pemilik rekening mengikat untuk tujuan WD. Perubahan rekening setelah dikunci memerlukan verifikasi ketat Admin Member melalui tiket bantuan; Anda tidak dapat mengubahnya sendiri.",
  },
  {
    id: "ebook",
    title: "Perpustakaan eBook & Starter",
    keywords: "ebook buku baca starter watermark download",
    answer:
      "Baca langsung di browser tanpa tombol unduhan, dilengkapi watermark akun. Akun non-aktif mendapat akses 2 eBook Starter selama 30 hari; setelah aktivasi Tahap 1 kuota fase 1/2/3 adalah 20 / 30 / 50 judul dan tetap aktif setelah reset.",
  },
  {
    id: "keamanan",
    title: "Keamanan Akun, Lupa Password & Anti-Penipuan",
    keywords: "keamanan aman password lupa reset freeze suspend penipuan admin leader",
    answer:
      "Jika lupa password dan tidak bisa login, hubungi Admin Member melalui WhatsApp resmi atau Leader terverifikasi untuk verifikasi identitas. Admin akan menerbitkan password sementara (berlaku 24 jam, tampil satu kali), dan Anda wajib langsung membuat password baru setelah login. Jangan pernah membagikan password kepada siapa pun.",
  },
];

const TOPIC_PILLS = [
  { label: "Semua", q: "" },
  { label: "Deposit", q: "deposit" },
  { label: "WD", q: "wd" },
  { label: "Referral", q: "referral" },
  { label: "eBook", q: "ebook" },
  { label: "Rekening", q: "rekening" },
  { label: "Siklus", q: "siklus" },
  { label: "Keamanan", q: "keamanan" },
];

const TICKET_CATEGORIES: Array<{ value: TicketCategoryValue; label: string }> = [
  { value: "DEPOSIT", label: "Deposit" },
  { value: "WITHDRAWAL", label: "Penarikan (WD)" },
  { value: "BANK_LOCK", label: "Lock Rekening" },
  { value: "EBOOK", label: "eBook" },
  { value: "ACCOUNT", label: "Akun & Keamanan" },
  { value: "OTHER", label: "Lainnya" },
];

function parseChatImages(jsonStr?: string | null): string[] {
  if (!jsonStr) return [];
  try {
    const arr = JSON.parse(jsonStr);
    return Array.isArray(arr)
      ? arr.filter((u): u is string => typeof u === "string")
      : [];
  } catch {
    return [];
  }
}

export default function HelpCenterPage() {
  const [authChecking, setAuthChecking] = useState(true);
  const [userInfo, setUserInfo] = useState<{
    username?: string;
    fullName?: string;
    role?: string;
    city?: string;
  } | null>(null);

  const [faqQuery, setFaqQuery] = useState("");
  const [openFaqId, setOpenFaqId] = useState<string | null>("siklus");
  const [simNominal, setSimNominal] = useState("1000000");

  // Ticket & chat state
  const [tickets, setTickets] = useState<
    Array<{
      id: string;
      subject: string;
      category?: string;
      status: string;
      memberUnreadCount?: number;
      pendingReason?: string | null;
      closeReason?: string | null;
      resolutionNote?: string | null;
    }>
  >([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [ticketCategory, setTicketCategory] =
    useState<TicketCategoryValue>("DEPOSIT");
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      message: string;
      imageUrlsJson?: string | null;
      createdAt?: string;
      sender: { username: string; role: string };
    }>
  >([]);
  const [chatInput, setChatInput] = useState("");
  const [chatImages, setChatImages] = useState<File[]>([]);
  const [chatErr, setChatErr] = useState("");
  const [chatLoadError, setChatLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [refreshingChat, setRefreshingChat] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const lastMsgTimeRef = useRef<string | null>(null);

  // Baca query ?q= dan ?category= dari URL tanpa request tambahan
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get("q") || "";
    const catParam = (params.get("category") || "").toUpperCase();
    if (
      catParam === "BANK_LOCK" ||
      catParam === "ACCOUNT" ||
      catParam === "DEPOSIT" ||
      catParam === "WITHDRAWAL" ||
      catParam === "EBOOK" ||
      catParam === "OTHER"
    ) {
      setTicketCategory(catParam as TicketCategoryValue);
      setCreatingNew(true);
    }
    if (qParam.trim()) {
      const clean = qParam.trim();
      setFaqQuery(clean);
      const qLow = clean.toLowerCase();
      const firstMatch = FAQ_CATEGORIES.find(
        (f) =>
          f.title.toLowerCase().includes(qLow) ||
          f.keywords.includes(qLow) ||
          f.answer.toLowerCase().includes(qLow)
      );
      if (firstMatch) setOpenFaqId(firstMatch.id);
    }
  }, []);

  const loadChat = useCallback(async (ticketId?: string, incremental = false) => {
    if (!incremental) setChatLoadError(null);
    try {
      if (incremental && ticketId && lastMsgTimeRef.current) {
        const cRes = await fetch(
          `/api/chat?ticketId=${encodeURIComponent(ticketId)}&after=${encodeURIComponent(lastMsgTimeRef.current)}`
        );
        if (cRes.ok) {
          const cd = await cRes.json();
          const newMsgs = cd.messages || [];
          if (newMsgs.length > 0) {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const merged = [
                ...prev,
                ...newMsgs.filter((m: { id: string }) => !seen.has(m.id)),
              ];
              const last = merged[merged.length - 1];
              if (last?.createdAt) lastMsgTimeRef.current = last.createdAt;
              return merged;
            });
          }
          if (cd.ticket) {
            setTickets((prev) =>
              prev.map((t) =>
                t.id === cd.ticket.id
                  ? { ...t, ...cd.ticket, memberUnreadCount: 0 }
                  : t
              )
            );
          }
        }
        return;
      }

      const tRes = await fetch("/api/tickets");
      if (!tRes.ok) {
        setChatLoadError("Gagal memuat daftar tiket bantuan.");
        return;
      }
      const td = await tRes.json();
      const list = td.tickets || [];
      setTickets(list);
      const targetId = ticketId || list[0]?.id;
      if (targetId) {
        setActiveTicketId(targetId);
        setCreatingNew(false);
        const cRes = await fetch(
          `/api/chat?ticketId=${encodeURIComponent(targetId)}`
        );
        if (cRes.ok) {
          const cd = await cRes.json();
          const loaded = cd.messages || [];
          setMessages(loaded);
          const last = loaded[loaded.length - 1];
          lastMsgTimeRef.current = last?.createdAt || null;
          setTickets((prev) =>
            prev.map((t) =>
              t.id === targetId ? { ...t, memberUnreadCount: 0 } : t
            )
          );
        }
      } else {
        setActiveTicketId(null);
        setMessages([]);
        lastMsgTimeRef.current = null;
      }
    } catch {
      if (!incremental) {
        setChatLoadError("Koneksi bermasalah saat memuat percakapan.");
      }
    }
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.authenticated && d?.user) {
          setUserInfo({
            username: d.user.username,
            fullName: d.user.fullName,
            role: d.user.role,
            city: d.user.city,
          });
          void loadChat();
        }
      })
      .catch(() => null)
      .finally(() => setAuthChecking(false));
  }, [loadChat]);

  // Light incremental refresh only when page is visible and an active ticket is open
  useEffect(() => {
    if (!userInfo || !activeTicketId || creatingNew) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadChat(activeTicketId, true);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [userInfo, activeTicketId, creatingNew, loadChat]);

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setChatErr("");
    if (!chatInput.trim() && chatImages.length === 0) return;

    setSending(true);
    try {
      const targetTicketId = creatingNew ? null : activeTicketId;
      if (!targetTicketId) {
        const fd = new FormData();
        fd.append(
          "subject",
          newSubject.trim() ||
            `[${getTicketCategoryLabel(ticketCategory)}] Bantuan Member`
        );
        fd.append("category", ticketCategory);
        fd.append("message", chatInput.trim() || "Lampiran gambar");
        chatImages.slice(0, 3).forEach((f) => fd.append("images", f));

        const tRes = await fetch("/api/tickets", {
          method: "POST",
          body: fd,
        });
        const td = await tRes.json();
        if (!tRes.ok) {
          setChatErr(
            normalizeUserErrorMessage(
              td.error,
              "Gagal membuat tiket bantuan. Periksa isi pesan dan lampiran lalu coba lagi."
            )
          );
          return;
        }
        setChatInput("");
        setNewSubject("");
        setChatImages([]);
        setCreatingNew(false);
        await loadChat(td.ticket.id);
        return;
      }

      const fd = new FormData();
      fd.append("ticketId", targetTicketId);
      fd.append("message", chatInput);
      chatImages.slice(0, 3).forEach((f) => fd.append("images", f));

      const res = await fetch("/api/chat", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) {
        setChatErr(
          normalizeUserErrorMessage(
            d.error,
            "Gagal mengirim pesan bantuan. Periksa koneksi lalu coba lagi."
          )
        );
        return;
      }
      setChatInput("");
      setChatImages([]);
      await loadChat(targetTicketId);
    } catch {
      setChatErr("Koneksi terganggu saat mengirim pesan.");
    } finally {
      setSending(false);
    }
  }

  const qLow = faqQuery.trim().toLowerCase();
  const filteredFaqs = FAQ_CATEGORIES.filter(
    (f) =>
      !qLow ||
      f.title.toLowerCase().includes(qLow) ||
      f.keywords.includes(qLow) ||
      f.answer.toLowerCase().includes(qLow)
  );

  const gross = Math.max(0, Number(simNominal) || 0);
  const fee = Math.round(gross * 0.1);
  const net = Math.max(0, gross - fee);

  const content = (
    <div className="space-y-5 animate-bottom-up">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
          BANTUAN MEMBER
        </div>
        <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
          Chat &amp; Pusat Bantuan
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Tanyakan status akun atau cari aturan tahap dan transaksi.
        </p>
      </div>

      {/* TOP BENTO: CHAT ADMIN + PUSAT BANTUAN FAQ */}
      <div className="grid md:grid-cols-12 gap-5 items-start">
        <Card padding="lg" className="md:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-bold text-zinc-900">
              Chat Admin Member
            </h2>
            <div className="flex items-center gap-2">
              <Badge tone="netral">Tiket Bantuan</Badge>
              {userInfo && (
                <button
                  type="button"
                  onClick={async () => {
                    setRefreshingChat(true);
                    await loadChat(activeTicketId || undefined);
                    setRefreshingChat(false);
                  }}
                  aria-label="Muat ulang percakapan"
                  className="p-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-600 transition"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      refreshingChat ? "animate-spin" : ""
                    }`}
                  />
                </button>
              )}
            </div>
          </div>

          {authChecking ? (
            <SkeletonCard title="Memuat layanan bantuan" rows={3} />
          ) : !userInfo ? (
            <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-4 text-xs text-zinc-600 space-y-3">
              <p>
                Masuk ke akun Anda untuk membuka tiket dan chat langsung dengan
                Admin Member.
              </p>
              <a
                href="/login"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold transition"
              >
                Masuk untuk Chat Admin
              </a>
            </div>
          ) : chatLoadError ? (
            <div className="space-y-3">
              <StatusBanner tone="error" description={chatLoadError} />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void loadChat(activeTicketId || undefined)}
              >
                Coba lagi
              </Button>
            </div>
          ) : (
            <>
              {tickets.length > 0 && !creatingNew ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={activeTicketId || ""}
                      onChange={(e) => void loadChat(e.target.value)}
                      aria-label="Pilih tiket bantuan"
                      className={`${inputBaseClass} flex-1`}
                    >
                      {tickets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.subject} ({getTicketStatusLabel(t.status)})
                          {(t.memberUnreadCount || 0) > 0
                            ? ` • ${t.memberUnreadCount} baru`
                            : ""}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setCreatingNew(true);
                        setMessages([]);
                        setChatErr("");
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tiket Baru
                    </Button>
                  </div>
                  {(() => {
                    const activeT = tickets.find(
                      (t) => t.id === activeTicketId
                    );
                    if (!activeT) return null;
                    return (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Badge
                            tone={
                              activeT.status === "RESOLVED"
                                ? "aktif"
                                : activeT.status === "CLOSED"
                                  ? "ditolak"
                                  : "menunggu"
                            }
                          >
                            {getTicketStatusLabel(activeT.status)}
                          </Badge>
                          {activeT.category && (
                            <Badge tone="netral">
                              {getTicketCategoryLabel(activeT.category)}
                            </Badge>
                          )}
                        </div>
                        {activeT.pendingReason &&
                          (activeT.status === "PENDING_MEMBER" ||
                            activeT.status === "PENDING_INTERNAL") && (
                            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                              <strong>Info Antrean:</strong>{" "}
                              {activeT.pendingReason}
                            </div>
                          )}
                        {activeT.resolutionNote &&
                          activeT.status === "RESOLVED" && (
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900">
                              <strong>Ringkasan Penyelesaian:</strong>{" "}
                              {activeT.resolutionNote}
                            </div>
                          )}
                        {activeT.closeReason && activeT.status === "CLOSED" && (
                          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-900">
                            <strong>Alasan Penutupan:</strong>{" "}
                            {activeT.closeReason}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-800">
                      Buat Tiket Bantuan Baru
                    </span>
                    {tickets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingNew(false);
                          if (activeTicketId) void loadChat(activeTicketId);
                        }}
                        className="text-xs font-semibold text-[#991B1B] hover:underline"
                      >
                        Kembali ke riwayat
                      </button>
                    )}
                  </div>
                  <select
                    value={ticketCategory}
                    onChange={(e) =>
                      setTicketCategory(e.target.value as TicketCategoryValue)
                    }
                    aria-label="Kategori tiket baru"
                    className={inputBaseClass}
                  >
                    {TICKET_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        Kategori: {cat.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="Judul singkat kendala (opsional)"
                    className={inputBaseClass}
                  />
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    {ticketCategory === "BANK_LOCK"
                      ? "Sertakan alasan perubahan rekening & lampirkan bukti kepemilikan. Jangan tulis password atau OTP."
                      : ticketCategory === "DEPOSIT"
                      ? "Sertakan tanggal transfer & kode unik, lalu lampirkan foto bukti transfer."
                      : ticketCategory === "WITHDRAWAL"
                      ? "Sebutkan sumber saldo WD & tanggal pengajuan. Jangan kirim password/PIN."
                      : "Jelaskan kendala Anda secara singkat tanpa menyertakan password atau kode rahasia."}
                  </p>
                </div>
              )}

              <div className="h-64 overflow-y-auto space-y-2.5 p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB]">
                {creatingNew || messages.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-10">
                    Kirim pesan (dan lampiran jika perlu) untuk membuka tiket ke
                    Admin Member.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMe = m.sender.username === userInfo.username;
                    const imgs = parseChatImages(m.imageUrlsJson);
                    return (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl text-xs max-w-[85%] ${
                          isMe
                            ? "ml-auto bg-red-50 border border-red-100 text-zinc-900"
                            : "bg-zinc-100 text-zinc-900"
                        }`}
                      >
                        <div
                          className={`text-[10px] font-semibold mb-0.5 ${
                            isMe ? "text-[#991B1B]" : "text-zinc-500"
                          }`}
                        >
                          {isMe ? userInfo.fullName : "Admin Member"}
                        </div>
                        {m.message && (
                          <div className="leading-relaxed whitespace-pre-wrap">
                            {m.message}
                          </div>
                        )}
                        {imgs.length > 0 && (
                          <div
                            className={`grid gap-1.5 mt-1.5 ${
                              imgs.length > 1 ? "grid-cols-2" : "grid-cols-1"
                            }`}
                          >
                            {imgs.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setLightboxUrl(url)}
                                className="rounded-lg overflow-hidden border border-black/10"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={url}
                                  alt={`Lampiran ${idx + 1}`}
                                  className="max-h-36 w-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {chatImages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {chatImages.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 border border-[#E5E7EB] text-[11px] text-zinc-700"
                    >
                      <span className="truncate max-w-[140px]">
                        {file.name}
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus lampiran ${file.name}`}
                        onClick={() =>
                          setChatImages((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-zinc-500 hover:text-[#DC2626]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {chatErr && (
                <p className="text-xs text-[#DC2626] font-medium">{chatErr}</p>
              )}

              {!creatingNew &&
              ["RESOLVED", "CLOSED"].includes(
                tickets.find((t) => t.id === activeTicketId)?.status || ""
              ) ? (
                <div className="rounded-xl bg-zinc-100 border border-[#E5E7EB] p-3 text-xs text-zinc-600 flex items-center justify-between gap-2">
                  <span>
                    Tiket ini sudah{" "}
                    {getTicketStatusLabel(
                      tickets.find((t) => t.id === activeTicketId)?.status || ""
                    ).toLowerCase()}
                    .
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setCreatingNew(true);
                      setMessages([]);
                    }}
                  >
                    Buat Tiket Baru
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSendChat} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <label
                      className="cursor-pointer inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-700 font-bold shrink-0"
                      aria-label="Tambah lampiran gambar"
                    >
                      +
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          setChatErr("");
                          const picked = Array.from(e.target.files || []).slice(
                            0,
                            3
                          );
                          const invalidType = picked.find(
                            (f) =>
                              !["image/png", "image/jpeg", "image/webp"].includes(
                                f.type
                              )
                          );
                          if (invalidType) {
                            setChatErr("Lampiran wajib berformat JPG, PNG, atau WebP.");
                            e.target.value = "";
                            return;
                          }
                          const tooBig = picked.find(
                            (f) => f.size > 5 * 1024 * 1024
                          );
                          if (tooBig) {
                            setChatErr("Ukuran tiap lampiran gambar maksimal 5 MB.");
                            e.target.value = "";
                            return;
                          }
                          setChatImages(picked);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Tulis pesan..."
                      className={inputBaseClass}
                    />
                    <Button type="submit" size="md" loading={sending}>
                      Kirim
                    </Button>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Maksimal 3 lampiran gambar (otomatis dikonversi WebP).
                  </div>
                </form>
              )}
            </>
          )}
        </Card>

        <Card padding="lg" className="md:col-span-6 space-y-4">
          <h2 className="font-heading text-lg font-bold text-zinc-900">
            Pusat Bantuan
          </h2>

          <div className="space-y-2.5">
            <label
              htmlFor="faq-search"
              className="block text-xs font-semibold text-zinc-700"
            >
              Pencarian FAQ
            </label>
            <input
              id="faq-search"
              type="text"
              value={faqQuery}
              onChange={(e) => {
                const val = e.target.value;
                setFaqQuery(val);
                const low = val.trim().toLowerCase();
                if (low) {
                  const hit = FAQ_CATEGORIES.find(
                    (f) =>
                      f.title.toLowerCase().includes(low) ||
                      f.keywords.includes(low) ||
                      f.answer.toLowerCase().includes(low)
                  );
                  if (hit) setOpenFaqId(hit.id);
                }
              }}
              placeholder="Cari topik, misalnya biaya WD"
              className={inputBaseClass}
            />

            <div className="flex flex-wrap gap-1.5">
              {TOPIC_PILLS.map((pill) => {
                const active = qLow === pill.q;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() => {
                      setFaqQuery(pill.q);
                      if (pill.q) setOpenFaqId(pill.q);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                      active
                        ? "bg-[#991B1B] text-white border-[#991B1B]"
                        : "bg-[#FAFAFA] text-zinc-600 border-[#E5E7EB] hover:bg-zinc-100"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-zinc-100">
            {filteredFaqs.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">
                Tidak ada topik yang cocok dengan &ldquo;{faqQuery}&rdquo;.
              </p>
            ) : (
              filteredFaqs.map((item) => {
                const isOpen = openFaqId === item.id;
                const isHighlighted = Boolean(qLow);
                return (
                  <div
                    key={item.id}
                    className={`py-2.5 ${
                      isHighlighted ? "bg-red-50/40 -mx-2 px-2 rounded-xl" : ""
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full min-h-[44px] flex items-center justify-between text-left text-sm font-semibold text-zinc-900 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 rounded-lg"
                    >
                      <span>{item.title}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-400 transition-transform ${
                          isOpen ? "rotate-180 text-[#DC2626]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="text-xs text-zinc-600 leading-relaxed pt-1 pb-1">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* SIMULASI PENERIMAAN WD */}
      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="font-heading text-lg font-bold text-zinc-900">
            Simulasi penerimaan WD
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Ubah nominal pengajuan untuk melihat potongan. Contoh berikut bukan
            pengajuan transaksi.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-4 space-y-2">
            <label
              htmlFor="sim-wd"
              className="block text-xs font-medium text-zinc-500"
            >
              Nominal pengajuan
            </label>
            <input
              id="sim-wd"
              type="number"
              inputMode="numeric"
              min={10000}
              step={10000}
              value={simNominal}
              onChange={(e) => setSimNominal(e.target.value)}
              className="w-full bg-transparent font-mono text-2xl font-extrabold text-zinc-900 tabular-nums focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-red-50/70 border border-red-100 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-600">Biaya admin 10%</span>
              <MoneyText amount={fee} className="font-bold text-zinc-900" />
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-900">
                Diterima bersih
              </span>
              <MoneyText
                amount={net}
                className="text-xl font-extrabold text-[#991B1B]"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* MASIH PERLU BANTUAN */}
      <Card padding="lg" className="space-y-2">
        <h3 className="font-heading text-base font-bold text-zinc-900">
          Masih perlu bantuan?
        </h3>
        <p className="text-xs text-zinc-500">
          Hubungi Admin Member lewat chat. Jangan berikan password atau kode
          masuk kepada siapa pun.
        </p>
      </Card>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
            aria-label="Tutup pratinjau gambar"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Pratinjau lampiran"
            className="max-h-[90dvh] max-w-[95vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );

  if (userInfo) {
    return (
      <AppShell
        role={userInfo.role}
        username={userInfo.username}
        fullName={userInfo.fullName}
        city={userInfo.city}
        activeSection="help"
      >
        {content}
      </AppShell>
    );
  }

  return (
    <PublicShell activeKey="help" breadcrumb="Pusat bantuan">
      {content}
    </PublicShell>
  );
}
