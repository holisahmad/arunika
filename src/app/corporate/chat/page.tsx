"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  Clock,
  EyeOff,
  HelpCircle,
  ImagePlus,
  Inbox,
  Keyboard,
  Lock,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserCircle2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BottomSheet } from "@/components/BottomSheet";
import { normalizeUserErrorMessage } from "@/lib/error-messages";
import { ActionToast } from "@/components/ActionToast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import {
  buildQuickReplyTemplates,
  getTicketCategoryLabel,
  getTicketPriorityLabel,
  getTicketStatusLabel,
  TicketCategoryValue,
  TicketPriorityValue,
  TicketStatusValue,
} from "@/lib/ticket-helpers";
import {
  formatCycleStatusLabel,
  formatDepositStatusLabel,
  formatRoleLabel,
  formatWithdrawalSourceLabel,
  formatWithdrawalStatusLabel,
} from "@/lib/ui-labels";

interface AdminOption {
  id: string;
  username: string;
  fullName: string;
}

interface TicketItem {
  id: string;
  subject: string;
  category: TicketCategoryValue;
  priority: TicketPriorityValue;
  status: TicketStatusValue;
  pendingReason?: string | null;
  closeReason?: string | null;
  resolutionNote?: string | null;
  followUpAt?: string | null;
  lastMessageAt: string;
  lastMessagePreview?: string | null;
  lastSenderRole?: string | null;
  adminUnreadCount: number;
  memberUnreadCount: number;
  adminLastReadAt?: string | null;
  memberLastReadAt?: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    username: string;
    fullName: string;
    city: string;
  };
  assignedTo?: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  resolvedBy?: {
    username: string;
    fullName: string;
  } | null;
  _count?: { messages: number };
}

interface ChatMessage {
  id: string;
  message: string;
  imageUrlsJson?: string | null;
  isInternal: boolean;
  createdAt: string;
  sender: {
    username: string;
    role: string;
    fullName: string;
  };
}

interface MemberContextPayload {
  member: {
    id: string;
    username: string;
    fullName: string;
    waNumber: string;
    city: string;
    role: string;
    isSuspended: boolean;
    isWdFrozen: boolean;
    createdAt: string;
    referredBy?: { username: string; fullName: string } | null;
  } | null;
  cycle: {
    cycleNumber: number;
    status: string;
    currentStage: number;
    stage1RefCount: number;
    stage2RefCount: number;
    stage3RefCount: number;
    slots: Array<{ stage: number; childrenCount: number; isFull: boolean }>;
  } | null;
  bankAccount: {
    bankName: string;
    maskedNumber: string;
    accountHolderName: string;
    isLocked: boolean;
  } | null;
  deposits: Array<{
    id: string;
    totalAmount: number;
    status: string;
    rejectReason?: string | null;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    sourceType: string;
    grossAmount: number;
    netAmount: number;
    status: string;
    rejectReason?: string | null;
    createdAt: string;
  }>;
  ticketHistory: Array<{
    id: string;
    subject: string;
    category: TicketCategoryValue;
    status: TicketStatusValue;
    createdAt: string;
  }>;
}

type InboxTab = "new" | "mine" | "waiting" | "closed" | "all";

const TABS: Array<{ id: InboxTab; label: string }> = [
  { id: "new", label: "Baru" },
  { id: "mine", label: "Saya tangani" },
  { id: "waiting", label: "Menunggu" },
  { id: "closed", label: "Selesai/Ditutup" },
  { id: "all", label: "Semua" },
];

const CATEGORIES: TicketCategoryValue[] = [
  "DEPOSIT",
  "WITHDRAWAL",
  "BANK_LOCK",
  "EBOOK",
  "ACCOUNT",
  "OTHER",
];

const PRIORITIES: TicketPriorityValue[] = ["URGENT", "HIGH", "NORMAL", "LOW"];

function formatRp(amount: number) {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

function formatAge(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "Baru saja";
  if (mins < 60) return `${mins} mnt`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} jam`;
  const days = Math.floor(hrs / 24);
  return `${days} hr`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(iso: string) {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function parseImages(jsonStr?: string | null): string[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed)
      ? parsed.filter((u): u is string => typeof u === "string")
      : [];
  } catch {
    return [];
  }
}

function statusBadgeTone(
  status: TicketStatusValue
): "aktif" | "menunggu" | "ditolak" | "netral" | "info" {
  if (status === "RESOLVED") return "aktif";
  if (status === "CLOSED") return "ditolak";
  if (status === "IN_PROGRESS") return "info";
  if (status === "PENDING_MEMBER" || status === "PENDING_INTERNAL")
    return "menunggu";
  return "netral";
}

function priorityBadgeTone(
  priority: TicketPriorityValue
): "ditolak" | "menunggu" | "info" | "netral" {
  if (priority === "URGENT") return "ditolak";
  if (priority === "HIGH") return "menunggu";
  if (priority === "NORMAL") return "info";
  return "netral";
}

export default function CorporateChatWorkspacePage() {
  const router = useRouter();
  const [role, setRole] = useState<string>("");
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [authLoading, setAuthLoading] = useState(true);

  // Inbox state
  const [activeTab, setActiveTab] = useState<InboxTab>("new");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("");
  const [filterPriority, setFilterPriority] = useState<string>("");
  const [filterAssignee, setFilterAssignee] = useState<string>("");

  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [tabCounts, setTabCounts] = useState<Record<InboxTab, number>>({
    new: 0,
    mine: 0,
    waiting: 0,
    closed: 0,
    all: 0,
  });
  const [admins, setAdmins] = useState<AdminOption[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [latestUpdatedAt, setLatestUpdatedAt] = useState<string | null>(null);
  const [hasNewUpdates, setHasNewUpdates] = useState(false);

  const [inboxLoading, setInboxLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  // Active ticket & conversation state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<TicketItem | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Member context state
  const [memberContext, setMemberContext] =
    useState<MemberContextPayload | null>(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [mobileContextOpen, setMobileContextOpen] = useState(false);

  // Composer state
  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [attachFiles, setAttachFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  // Modals & Popovers
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [statusModal, setStatusModal] = useState<{
    mode: "PENDING_MEMBER" | "PENDING_INTERNAL" | "RESOLVED" | "CLOSED";
  } | null>(null);
  const [modalReason, setModalReason] = useState("");
  const [modalFollowUp, setModalFollowUp] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = (
    message: string,
    type: "success" | "error" = "success"
  ) => setToast({ message, type });

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchInput.trim()), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Verify session & admin role once
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/member/dashboard");
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        const r = data?.user?.role || "";
        if (r !== "ADMIN_MEMBER" && r !== "DEVELOPER") {
          router.replace("/dashboard");
          return;
        }
        if (active) {
          setRole(r);
          setCurrentUserId(data.user.id);
          setAuthLoading(false);
        }
      } catch {
        if (active) {
          setInboxError("Gagal memverifikasi sesi admin.");
          setAuthLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  // Fetch inbox list
  const fetchInbox = useCallback(
    async (cursorVal = 0, append = false) => {
      if (authLoading || !role) return;
      if (append) setLoadingMore(true);
      else setInboxLoading(true);
      setInboxError(null);

      try {
        const params = new URLSearchParams({
          tab: activeTab,
          limit: "20",
          cursor: String(cursorVal),
        });
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (filterCategory) params.set("category", filterCategory);
        if (filterPriority) params.set("priority", filterPriority);
        if (filterAssignee) params.set("assignee", filterAssignee);

        const res = await fetch(`/api/tickets?${params.toString()}`);
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Gagal memuat daftar tiket.");
        }
        const data = await res.json();
        setTickets((prev) =>
          append ? [...prev, ...(data.tickets || [])] : data.tickets || []
        );
        setNextCursor(data.nextCursor ?? null);
        if (data.tabCounts) setTabCounts(data.tabCounts);
        if (data.admins) setAdmins(data.admins);
        if (data.latestUpdatedAt) setLatestUpdatedAt(data.latestUpdatedAt);
        setHasNewUpdates(false);
      } catch (e) {
        setInboxError(
          e instanceof Error ? e.message : "Gagal memuat daftar tiket."
        );
      } finally {
        setInboxLoading(false);
        setLoadingMore(false);
      }
    },
    [
      authLoading,
      role,
      activeTab,
      debouncedQuery,
      filterCategory,
      filterPriority,
      filterAssignee,
    ]
  );

  useEffect(() => {
    void fetchInbox(0, false);
  }, [fetchInbox]);

  // Lightweight visibility-aware update check every 20s
  useEffect(() => {
    if (!role || !latestUpdatedAt) return;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(
          `/api/tickets?checkSince=${encodeURIComponent(latestUpdatedAt)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.hasUpdates) {
          setHasNewUpdates(true);
        }
      } catch {
        // Silent fail for background badge check
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [role, latestUpdatedAt]);

  // Load ticket conversation + member context when selectedId changes
  const loadTicketDetail = useCallback(async (ticketId: string) => {
    setChatLoading(true);
    setChatError(null);
    setContextLoading(true);
    setSendError(null);

    try {
      const [chatRes, ctxRes] = await Promise.all([
        fetch(`/api/chat?ticketId=${encodeURIComponent(ticketId)}`),
        fetch(`/api/corporate/chat/${encodeURIComponent(ticketId)}`),
      ]);

      if (!chatRes.ok) {
        const err = await chatRes.json().catch(() => ({}));
        throw new Error(err.error || "Gagal memuat percakapan.");
      }

      const chatData = await chatRes.json();
      setActiveTicket(chatData.ticket || null);
      setMessages(chatData.messages || []);

      // Clear unread badge in local inbox list immediately
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId ? { ...t, adminUnreadCount: 0 } : t
        )
      );

      if (ctxRes.ok) {
        const ctxData = await ctxRes.json();
        setMemberContext(ctxData);
      } else {
        setMemberContext(null);
      }
    } catch (e) {
      setChatError(
        e instanceof Error ? e.message : "Gagal memuat percakapan."
      );
    } finally {
      setChatLoading(false);
      setContextLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setActiveTicket(null);
      setMessages([]);
      setMemberContext(null);
      return;
    }

    // Restore per-ticket draft
    try {
      const savedDraft = localStorage.getItem(
        `arunika_admin_chat_draft_${selectedId}`
      );
      setReplyText(savedDraft || "");
    } catch {
      setReplyText("");
    }
    setAttachFiles([]);
    setIsInternalNote(false);
    setShowTemplates(false);

    void loadTicketDetail(selectedId);
  }, [selectedId, loadTicketDetail]);

  // Persist per-ticket draft
  useEffect(() => {
    if (!selectedId) return;
    try {
      const key = `arunika_admin_chat_draft_${selectedId}`;
      if (replyText) localStorage.setItem(key, replyText);
      else localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }, [selectedId, replyText]);

  // Safe auto-scroll to newest message
  useEffect(() => {
    if (messages.length > 0 && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length, selectedId]);

  const handlePatchTicket = useCallback(
    async (payload: Record<string, unknown>, successMsg?: string) => {
      try {
        const res = await fetch("/api/tickets", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal memperbarui tiket.");
        }
        if (successMsg) notify(successMsg);
        if (selectedId) {
          await loadTicketDetail(selectedId);
        }
        await fetchInbox(0, false);
        return true;
      } catch (e) {
        notify(
          normalizeUserErrorMessage(
            e instanceof Error ? e.message : null,
            "Gagal memperbarui status tiket. Muat ulang tiket lalu coba lagi."
          ),
          "error"
        );
        return false;
      }
    },
    [selectedId, loadTicketDetail, fetchInbox]
  );

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedId || sending) return;
    if (!replyText.trim() && attachFiles.length === 0) return;

    setSending(true);
    setSendError(null);

    try {
      let res: Response;
      if (attachFiles.length > 0) {
        const fd = new FormData();
        fd.append("ticketId", selectedId);
        fd.append("message", replyText.trim());
        fd.append("isInternal", String(isInternalNote));
        for (const f of attachFiles) {
          fd.append("images", f);
        }
        res = await fetch("/api/chat", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticketId: selectedId,
            message: replyText.trim(),
            isInternal: isInternalNote,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengirim pesan.");
      }

      setReplyText("");
      setAttachFiles([]);
      try {
        localStorage.removeItem(`arunika_admin_chat_draft_${selectedId}`);
      } catch {
        // ignore
      }

      await loadTicketDetail(selectedId);
      void fetchInbox(0, false);
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Gagal mengirim pesan."
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmitStatusModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !statusModal || statusSaving) return;

    setStatusSaving(true);
    const payload: Record<string, unknown> = {
      ticketId: selectedId,
      action: "SET_STATUS",
      status: statusModal.mode,
    };

    if (
      statusModal.mode === "PENDING_MEMBER" ||
      statusModal.mode === "PENDING_INTERNAL"
    ) {
      payload.pendingReason = modalReason.trim();
      if (modalFollowUp) {
        payload.followUpAt = new Date(modalFollowUp).toISOString();
      }
    } else if (statusModal.mode === "RESOLVED") {
      payload.resolutionNote = modalReason.trim();
    } else if (statusModal.mode === "CLOSED") {
      payload.closeReason = modalReason.trim();
    }

    const ok = await handlePatchTicket(
      payload,
      `Status tiket diubah ke ${getTicketStatusLabel(statusModal.mode)}.`
    );
    setStatusSaving(false);
    if (ok) {
      setStatusModal(null);
      setModalReason("");
      setModalFollowUp("");
    }
  };

  // Desktop keyboard shortcuts (non-conflicting when typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isTyping) return;
      if (statusModal || lightboxUrl || showShortcutsModal) {
        if (e.key === "Escape") {
          setStatusModal(null);
          setLightboxUrl(null);
          setShowShortcutsModal(false);
        }
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      } else if (e.key.toLowerCase() === "j" && tickets.length > 0) {
        e.preventDefault();
        const idx = tickets.findIndex((t) => t.id === selectedId);
        const next = tickets[Math.min(tickets.length - 1, idx + 1)];
        if (next) setSelectedId(next.id);
      } else if (e.key.toLowerCase() === "k" && tickets.length > 0) {
        e.preventDefault();
        const idx = tickets.findIndex((t) => t.id === selectedId);
        const prev =
          idx <= 0 ? tickets[0] : tickets[Math.max(0, idx - 1)];
        if (prev) setSelectedId(prev.id);
      } else if (e.key.toLowerCase() === "a" && activeTicket) {
        e.preventDefault();
        void handlePatchTicket(
          { ticketId: activeTicket.id, action: "CLAIM" },
          "Tiket diambil alih."
        );
      } else if (
        e.key.toLowerCase() === "p" &&
        activeTicket &&
        activeTicket.status !== "RESOLVED" &&
        activeTicket.status !== "CLOSED"
      ) {
        e.preventDefault();
        setModalReason(activeTicket.pendingReason || "");
        setStatusModal({ mode: "PENDING_MEMBER" });
      } else if (
        e.key.toLowerCase() === "e" &&
        activeTicket &&
        activeTicket.status !== "RESOLVED" &&
        activeTicket.status !== "CLOSED"
      ) {
        e.preventDefault();
        setModalReason("");
        setStatusModal({ mode: "RESOLVED" });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    tickets,
    selectedId,
    activeTicket,
    statusModal,
    lightboxUrl,
    showShortcutsModal,
    handlePatchTicket,
  ]);

  const templates = useMemo(() => {
    if (!activeTicket) return [];
    return buildQuickReplyTemplates({
      memberName: activeTicket.user.fullName,
      categoryLabel: getTicketCategoryLabel(activeTicket.category),
    });
  }, [activeTicket]);

  const isClosedOrResolved =
    activeTicket?.status === "RESOLVED" || activeTicket?.status === "CLOSED";

  const renderMemberContextBody = () => {
    if (contextLoading) {
      return (
        <div className="space-y-3">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={3} />
        </div>
      );
    }
    if (!memberContext?.member) {
      return (
        <EmptyState
          title="Konteks tidak tersedia"
          description="Pilih tiket untuk melihat profil member, siklus, deposit, WD, dan rekening."
        />
      );
    }
    const { member, cycle, bankAccount, deposits, withdrawals, ticketHistory } =
      memberContext;
    const activeSlot = cycle?.slots?.[0];

    return (
      <div className="space-y-4 text-xs">
        {/* Identitas Member */}
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-heading font-bold text-sm text-zinc-900">
                {member.fullName}
              </div>
              <div className="text-zinc-500">
                @{member.username} · {member.city}
              </div>
            </div>
            <Badge tone="netral">{formatRoleLabel(member.role)}</Badge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {member.isSuspended && (
              <Badge tone="ditolak">Akun Ditangguhkan</Badge>
            )}
            {member.isWdFrozen && <Badge tone="menunggu">WD Dibekukan</Badge>}
            {!member.isSuspended && !member.isWdFrozen && (
              <Badge tone="aktif">Akun Normal</Badge>
            )}
          </div>
          <div className="pt-1 border-t border-[#E5E7EB] space-y-1 text-[11px] text-zinc-600">
            <div>
              WhatsApp: <span className="font-mono font-semibold">{member.waNumber}</span>
            </div>
            <div>Gabung: {formatDateShort(member.createdAt)}</div>
            {member.referredBy && (
              <div>
                Pengajak: <strong>{member.referredBy.fullName}</strong> (@
                {member.referredBy.username})
              </div>
            )}
          </div>
          <div className="pt-1 flex flex-wrap gap-2">
            <Link
              href="/corporate#corp-direktori"
              className="text-[11px] font-semibold text-[#991B1B] hover:underline"
            >
              Direktori Member →
            </Link>
            <Link
              href="/corporate#corp-antrean"
              className="text-[11px] font-semibold text-[#991B1B] hover:underline"
            >
              Antrean Deposit/WD →
            </Link>
          </div>
        </div>

        {/* Siklus & Slot */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Siklus &amp; Jaringan
          </div>
          {cycle ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-900">
                  Siklus #{cycle.cycleNumber} · Tahap {cycle.currentStage}
                </span>
                <Badge tone={cycle.status === "ACTIVE" ? "aktif" : "menunggu"}>
                  {formatCycleStatusLabel(cycle.status)}
                </Badge>
              </div>
              {activeSlot && (
                <div className="text-zinc-600">
                  Mitra Tahap {activeSlot.stage}:{" "}
                  <strong className="font-mono">
                    {activeSlot.childrenCount}/5
                  </strong>{" "}
                  {activeSlot.isFull ? "(Penuh)" : ""}
                </div>
              )}
              <div className="text-[11px] text-zinc-500">
                Referral Tahap 1: {cycle.stage1RefCount} · T2: {cycle.stage2RefCount} · T3:{" "}
                {cycle.stage3RefCount}
              </div>
            </>
          ) : (
            <div className="text-zinc-500">Belum memiliki siklus aktif (Non-aktif).</div>
          )}
        </div>

        {/* Rekening Terkunci (Tersamar) */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Rekening Member
            </span>
            {bankAccount && (
              <Badge tone={bankAccount.isLocked ? "aktif" : "menunggu"}>
                {bankAccount.isLocked ? "Terkunci" : "Belum Dikunci"}
              </Badge>
            )}
          </div>
          {bankAccount ? (
            <div className="space-y-0.5 text-zinc-700">
              <div className="font-semibold">{bankAccount.bankName}</div>
              <div className="font-mono font-bold text-zinc-900">
                {bankAccount.maskedNumber}
              </div>
              <div className="text-[11px] text-zinc-500">
                a.n. {bankAccount.accountHolderName}
              </div>
            </div>
          ) : (
            <div className="text-zinc-500">Belum mengatur rekening.</div>
          )}
        </div>

        {/* Deposit Terakhir */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Deposit Terakhir
          </div>
          {deposits.length === 0 ? (
            <div className="text-zinc-500">Belum ada deposit.</div>
          ) : (
            <div className="space-y-1.5">
              {deposits.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 border-b border-[#F4F4F5] pb-1.5 last:border-0 last:pb-0"
                >
                  <div>
                    <div className="font-mono font-semibold text-zinc-900">
                      {formatRp(d.totalAmount)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatDateShort(d.createdAt)}
                    </div>
                  </div>
                  <Badge
                    tone={
                      d.status === "APPROVED"
                        ? "aktif"
                        : d.status === "REJECTED"
                          ? "ditolak"
                          : "menunggu"
                    }
                  >
                    {formatDepositStatusLabel(d.status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* WD Terakhir */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Penarikan (WD) Terakhir
          </div>
          {withdrawals.length === 0 ? (
            <div className="text-zinc-500">Belum ada riwayat WD.</div>
          ) : (
            <div className="space-y-1.5">
              {withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 border-b border-[#F4F4F5] pb-1.5 last:border-0 last:pb-0"
                >
                  <div>
                    <div className="font-mono font-semibold text-zinc-900">
                      {formatRp(w.netAmount)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatWithdrawalSourceLabel(w.sourceType)} ·{" "}
                      {formatDateShort(w.createdAt)}
                    </div>
                  </div>
                  <Badge
                    tone={
                      w.status === "PAID" || w.status === "APPROVED"
                        ? "aktif"
                        : w.status === "REJECTED"
                          ? "ditolak"
                          : "menunggu"
                    }
                  >
                    {formatWithdrawalStatusLabel(w.status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Riwayat Tiket Member */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Riwayat Tiket ({ticketHistory.length})
          </div>
          <div className="space-y-1.5">
            {ticketHistory.map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => {
                  setSelectedId(th.id);
                  setMobileContextOpen(false);
                }}
                className={`w-full text-left p-2 rounded-lg border transition ${
                  th.id === selectedId
                    ? "border-[#DC2626] bg-red-50/50"
                    : "border-[#E5E7EB] hover:bg-zinc-50"
                }`}
              >
                <div className="font-semibold text-zinc-900 truncate">
                  {th.subject}
                </div>
                <div className="flex items-center justify-between mt-1 text-[10px] text-zinc-500">
                  <span>{getTicketCategoryLabel(th.category)}</span>
                  <span>{getTicketStatusLabel(th.status)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  if (authLoading) {
    return (
      <AppShell
        role={role || "ADMIN_MEMBER"}
        activeSection="corporate"
        breadcrumb="Ruang Chat Admin"
      >
        <div className="space-y-4">
          <SkeletonCard rows={3} />
          <SkeletonCard rows={6} />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      role={role || "ADMIN_MEMBER"}
      activeSection="corporate"
      breadcrumb="Ruang Chat Admin"
    >
      {toast && (
        <ActionToast
          message={toast.message}
          type={toast.type}
          onDone={() => setToast(null)}
        />
      )}

      <div className="space-y-3">
        {/* TOP WORKSPACE BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/corporate"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <ArrowLeft className="w-4 h-4" />
              Panel Korporat
            </Link>
            <div>
              <h1 className="font-heading text-lg sm:text-xl font-extrabold text-zinc-900">
                Ruang Chat Admin
              </h1>
              <p className="text-xs text-zinc-500 hidden sm:block">
                Inbox terstruktur, catatan internal terisolasi, dan konteks member dalam satu layar.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasNewUpdates && (
              <Button
                size="sm"
                variant="soft"
                onClick={() => void fetchInbox(0, false)}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Ada pembaruan chat
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowShortcutsModal(true)}
              className="hidden lg:inline-flex"
            >
              <Keyboard className="w-4 h-4" />
              Shortcut (?)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void fetchInbox(0, false)}
              aria-label="Muat ulang inbox"
            >
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* 3-COLUMN WORKSPACE SHELL */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* COLUMN 1: INBOX */}
          <section
            aria-label="Daftar Inbox Tiket"
            className={`lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden flex flex-col lg:h-[calc(100dvh-165px)] ${
              selectedId ? "hidden lg:flex" : "flex"
            }`}
          >
            {/* Status Tabs */}
            <div className="p-2.5 border-b border-[#E5E7EB] flex flex-wrap gap-1.5">
              {TABS.map((t) => {
                const active = activeTab === t.id;
                const count = tabCounts[t.id] ?? 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`shrink-0 min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                      active
                        ? "bg-[#991B1B] text-white"
                        : "bg-[#FAFAFA] text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-zinc-200/80 text-zinc-700"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search & Filters */}
            <div className="p-2.5 border-b border-[#E5E7EB] space-y-2 bg-[#FAFAFA]">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  aria-label="Cari tiket berdasarkan nama, username, atau subjek"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari nama, @user, subjek... (/)"
                  className="w-full min-h-[44px] sm:min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-xs text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="Filter kategori"
                  className="min-h-[44px] sm:min-h-[36px] px-2 rounded-lg border border-[#E5E7EB] bg-white text-[11px] text-zinc-700"
                >
                  <option value="">Semua kat.</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {getTicketCategoryLabel(c)}
                    </option>
                  ))}
                </select>
                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  aria-label="Filter prioritas"
                  className="min-h-[44px] sm:min-h-[36px] px-2 rounded-lg border border-[#E5E7EB] bg-white text-[11px] text-zinc-700"
                >
                  <option value="">Prioritas</option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {getTicketPriorityLabel(p)}
                    </option>
                  ))}
                </select>
                <select
                  value={filterAssignee}
                  onChange={(e) => setFilterAssignee(e.target.value)}
                  aria-label="Filter penanggung jawab"
                  className="min-h-[44px] sm:min-h-[36px] px-2 rounded-lg border border-[#E5E7EB] bg-white text-[11px] text-zinc-700"
                >
                  <option value="">Semua PIC</option>
                  <option value="me">Saya</option>
                  <option value="unassigned">Belum ada</option>
                  {admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      @{a.username}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ticket List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#F4F4F5]">
              {inboxLoading ? (
                <div className="p-3 space-y-2.5">
                  <SkeletonCard rows={3} />
                  <SkeletonCard rows={3} />
                  <SkeletonCard rows={3} />
                </div>
              ) : inboxError ? (
                <div className="p-3">
                  <StatusBanner
                    tone="error"
                    title="Gagal memuat inbox"
                    description={inboxError}
                    action={
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void fetchInbox(0, false)}
                      >
                        Coba lagi
                      </Button>
                    }
                  />
                </div>
              ) : tickets.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<Inbox className="w-6 h-6" />}
                    title="Tidak ada tiket"
                    description="Belum ada tiket di tab atau filter ini."
                  />
                </div>
              ) : (
                <>
                  {tickets.map((t) => {
                    const selected = t.id === selectedId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedId(t.id)}
                        className={`w-full text-left p-3.5 transition hover:bg-zinc-50 space-y-1.5 ${
                          selected
                            ? "bg-red-50/60 border-l-4 border-l-[#DC2626]"
                            : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-zinc-900 truncate">
                                {t.user.fullName}
                              </span>
                              <span className="text-[11px] text-zinc-400 truncate">
                                @{t.user.username}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-zinc-800 truncate mt-0.5">
                              {t.subject}
                            </div>
                          </div>
                          <div className="shrink-0 flex flex-col items-end gap-1">
                            <span className="text-[10px] text-zinc-400 font-mono">
                              {formatAge(t.lastMessageAt)}
                            </span>
                            {t.adminUnreadCount > 0 && (
                              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold">
                                {t.adminUnreadCount}
                              </span>
                            )}
                          </div>
                        </div>

                        {t.lastMessagePreview && (
                          <p className="text-[11px] text-zinc-500 line-clamp-1">
                            {t.lastMessagePreview}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <Badge tone={priorityBadgeTone(t.priority)}>
                            {getTicketPriorityLabel(t.priority)}
                          </Badge>
                          <Badge tone={statusBadgeTone(t.status)}>
                            {getTicketStatusLabel(t.status)}
                          </Badge>
                          <Badge tone="netral">
                            {getTicketCategoryLabel(t.category)}
                          </Badge>
                          {t.assignedTo && (
                            <span className="text-[10px] text-zinc-500 ml-auto truncate">
                              PIC: @{t.assignedTo.username}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {nextCursor !== null && (
                    <div className="p-3 text-center">
                      <Button
                        size="sm"
                        variant="secondary"
                        fullWidth
                        loading={loadingMore}
                        onClick={() => void fetchInbox(nextCursor, true)}
                      >
                        Muat lebih banyak
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* COLUMN 2: CONVERSATION */}
          <section
            aria-label="Percakapan Tiket"
            className={`lg:col-span-5 xl:col-span-6 bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden flex flex-col lg:h-[calc(100dvh-165px)] ${
              selectedId ? "flex min-h-[75dvh]" : "hidden lg:flex"
            }`}
          >
            {!selectedId ? (
              <div className="m-auto p-6 max-w-sm">
                <EmptyState
                  icon={<MessageSquare className="w-7 h-7" />}
                  title="Pilih tiket dari Inbox"
                  description="Gunakan klik atau tombol J / K di keyboard untuk berpindah antar tiket."
                />
              </div>
            ) : chatLoading ? (
              <div className="p-4 space-y-3">
                <SkeletonCard rows={2} />
                <SkeletonCard rows={5} />
              </div>
            ) : chatError ? (
              <div className="p-4">
                <StatusBanner
                  tone="error"
                  title="Gagal memuat percakapan"
                  description={chatError}
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void loadTicketDetail(selectedId)}
                    >
                      Coba lagi
                    </Button>
                  }
                />
              </div>
            ) : activeTicket ? (
              <>
                {/* Ticket Header & Controls */}
                <div className="p-3.5 border-b border-[#E5E7EB] bg-[#FAFAFA] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedId(null)}
                        className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center rounded-xl hover:bg-zinc-200/70"
                        aria-label="Kembali ke inbox"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <div className="min-w-0">
                        <div className="font-heading font-bold text-sm text-zinc-900 truncate">
                          {activeTicket.subject}
                        </div>
                        <div className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>
                            {activeTicket.user.fullName} (@
                            {activeTicket.user.username})
                          </span>
                          <span>·</span>
                          <Badge tone={statusBadgeTone(activeTicket.status)}>
                            {getTicketStatusLabel(activeTicket.status)}
                          </Badge>
                          {activeTicket.memberLastReadAt && (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCheck className="w-3.5 h-3.5" />
                              Dibaca member{" "}
                              {formatTime(activeTicket.memberLastReadAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setMobileContextOpen(true)}
                      className="lg:hidden min-h-[40px] px-2.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <UserCircle2 className="w-4 h-4 text-[#991B1B]" />
                      Konteks
                    </button>
                  </div>

                  {/* Quick Actions Row */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeTicket.assignedTo?.id !== currentUserId && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void handlePatchTicket(
                            { ticketId: activeTicket.id, action: "CLAIM" },
                            "Tiket diambil alih."
                          )
                        }
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Ambil alih
                      </Button>
                    )}

                    <select
                      aria-label="Tugaskan ke admin"
                      value={activeTicket.assignedTo?.id || ""}
                      onChange={(e) =>
                        void handlePatchTicket(
                          {
                            ticketId: activeTicket.id,
                            action: "ASSIGN",
                            assignedToId: e.target.value || null,
                          },
                          "Penanggung jawab diperbarui."
                        )
                      }
                      className="min-h-[34px] px-2 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-semibold text-zinc-700"
                    >
                      <option value="">Belum ditugaskan</option>
                      {admins.map((a) => (
                        <option key={a.id} value={a.id}>
                          PIC: @{a.username}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Ubah prioritas"
                      value={activeTicket.priority}
                      onChange={(e) =>
                        void handlePatchTicket(
                          {
                            ticketId: activeTicket.id,
                            action: "UPDATE_META",
                            priority: e.target.value,
                          },
                          "Prioritas diperbarui."
                        )
                      }
                      className="min-h-[34px] px-2 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-semibold text-zinc-700"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          Prioritas: {getTicketPriorityLabel(p)}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Ubah kategori"
                      value={activeTicket.category}
                      onChange={(e) =>
                        void handlePatchTicket(
                          {
                            ticketId: activeTicket.id,
                            action: "UPDATE_META",
                            category: e.target.value,
                          },
                          "Kategori diperbarui."
                        )
                      }
                      className="min-h-[34px] px-2 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-semibold text-zinc-700"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {getTicketCategoryLabel(c)}
                        </option>
                      ))}
                    </select>

                    {!isClosedOrResolved ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setModalReason(activeTicket.pendingReason || "");
                            setStatusModal({ mode: "PENDING_MEMBER" });
                          }}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            setModalReason("");
                            setStatusModal({ mode: "RESOLVED" });
                          }}
                        >
                          Selesaikan
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setModalReason("");
                            setStatusModal({ mode: "CLOSED" });
                          }}
                        >
                          Tutup
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() =>
                          void handlePatchTicket(
                            {
                              ticketId: activeTicket.id,
                              action: "SET_STATUS",
                              status: activeTicket.assignedTo
                                ? "IN_PROGRESS"
                                : "OPEN",
                            },
                            "Tiket dibuka kembali."
                          )
                        }
                      >
                        Buka kembali
                      </Button>
                    )}
                  </div>

                  {/* Status Note Banners */}
                  {(activeTicket.status === "PENDING_MEMBER" ||
                    activeTicket.status === "PENDING_INTERNAL") &&
                    activeTicket.pendingReason && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                        <strong>Alasan Pending:</strong>{" "}
                        {activeTicket.pendingReason}
                        {activeTicket.followUpAt && (
                          <span className="ml-2 font-mono">
                            · Follow-up:{" "}
                            {formatDateShort(activeTicket.followUpAt)}
                          </span>
                        )}
                      </div>
                    )}
                  {activeTicket.status === "RESOLVED" &&
                    activeTicket.resolutionNote && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900">
                        <strong>Ringkasan Selesai:</strong>{" "}
                        {activeTicket.resolutionNote}
                      </div>
                    )}
                  {activeTicket.status === "CLOSED" &&
                    activeTicket.closeReason && (
                      <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-900">
                        <strong>Alasan Ditutup:</strong>{" "}
                        {activeTicket.closeReason}
                      </div>
                    )}
                </div>

                {/* Message Stream */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFAFA]">
                  {messages.map((m) => {
                    const isAdmin =
                      m.sender.role === "ADMIN_MEMBER" ||
                      m.sender.role === "DEVELOPER";
                    const imgs = parseImages(m.imageUrlsJson);

                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col max-w-[85%] ${
                          isAdmin ? "ml-auto items-end" : "mr-auto items-start"
                        }`}
                      >
                        <div className="text-[10px] text-zinc-500 mb-1 flex items-center gap-1.5 px-1">
                          <span className="font-semibold text-zinc-700">
                            {m.sender.fullName} (@{m.sender.username})
                          </span>
                          <span>· {formatTime(m.createdAt)}</span>
                          {m.isInternal && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                              <EyeOff className="w-3 h-3" />
                              Catatan Internal
                            </span>
                          )}
                        </div>

                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                            m.isInternal
                              ? "bg-amber-50 border-2 border-dashed border-amber-300 text-amber-950"
                              : isAdmin
                                ? "bg-[#991B1B] text-white"
                                : "bg-white border border-[#E5E7EB] text-zinc-900"
                          }`}
                        >
                          {m.message && <div>{m.message}</div>}
                          {imgs.length > 0 && (
                            <div
                              className={`grid gap-2 ${
                                imgs.length > 1 ? "grid-cols-2" : "grid-cols-1"
                              } ${m.message ? "mt-2" : ""}`}
                            >
                              {imgs.map((url, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setLightboxUrl(url)}
                                  className="block rounded-xl overflow-hidden border border-black/10 hover:opacity-90 transition"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={url}
                                    alt={`Lampiran ${idx + 1}`}
                                    className="max-h-48 w-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Composer */}
                <div className="p-3 border-t border-[#E5E7EB] bg-white space-y-2">
                  {isClosedOrResolved ? (
                    <div className="rounded-xl bg-zinc-100 border border-[#E5E7EB] p-3 text-xs text-zinc-600 flex items-center justify-between gap-2">
                      <span>
                        Tiket sudah {getTicketStatusLabel(activeTicket.status).toLowerCase()}. Buka kembali untuk mengirim balasan.
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void handlePatchTicket(
                            {
                              ticketId: activeTicket.id,
                              action: "SET_STATUS",
                              status: activeTicket.assignedTo
                                ? "IN_PROGRESS"
                                : "OPEN",
                            },
                            "Tiket dibuka kembali."
                          )
                        }
                      >
                        Buka kembali
                      </Button>
                    </div>
                  ) : (
                    <form onSubmit={handleSendMessage} className="space-y-2">
                      {/* Mode Switcher + Templates */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-xl bg-zinc-100 p-1">
                          <button
                            type="button"
                            onClick={() => setIsInternalNote(false)}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition ${
                              !isInternalNote
                                ? "bg-white text-[#991B1B] shadow-xs"
                                : "text-zinc-600"
                            }`}
                          >
                            Balasan member
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsInternalNote(true)}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1 ${
                              isInternalNote
                                ? "bg-amber-200 text-amber-950 shadow-xs"
                                : "text-zinc-600"
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            Catatan internal
                          </button>
                        </div>

                        <div className="relative">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setShowTemplates((v) => !v)}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Template cepat
                          </Button>
                          {showTemplates && (
                            <div className="absolute right-0 bottom-full mb-2 w-72 rounded-xl border border-[#E5E7EB] bg-white shadow-lg p-2 z-20 space-y-1">
                              {templates.map((tpl) => (
                                <button
                                  key={tpl.id}
                                  type="button"
                                  onClick={() => {
                                    setReplyText((prev) =>
                                      prev ? `${prev}\n${tpl.text}` : tpl.text
                                    );
                                    setShowTemplates(false);
                                  }}
                                  className="w-full text-left p-2 rounded-lg hover:bg-zinc-50 text-xs"
                                >
                                  <div className="font-bold text-zinc-900">
                                    {tpl.label}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 line-clamp-2">
                                    {tpl.text}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {isInternalNote && (
                        <div className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                          Mode Catatan Internal: pesan hanya terlihat oleh sesama Admin/Developer.
                        </div>
                      )}

                      {sendError && (
                        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
                          <span>{sendError}</span>
                          <button
                            type="button"
                            onClick={() => setSendError(null)}
                            className="font-bold"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      {attachFiles.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {attachFiles.map((f, idx) => (
                            <div
                              key={idx}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 border border-[#E5E7EB] text-[11px]"
                            >
                              <Paperclip className="w-3 h-3 text-zinc-500" />
                              <span className="max-w-[140px] truncate">
                                {f.name}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setAttachFiles((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                aria-label="Hapus lampiran"
                                className="text-zinc-500 hover:text-red-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-end gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            setAttachFiles((prev) =>
                              [...prev, ...files].slice(0, 3)
                            );
                            e.target.value = "";
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={attachFiles.length >= 3}
                          title="Lampirkan gambar (maks 3)"
                          className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] hover:bg-zinc-100 flex items-center justify-center text-zinc-700 disabled:opacity-40"
                        >
                          <ImagePlus className="w-4 h-4" />
                        </button>

                        <textarea
                          rows={2}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              (e.ctrlKey || e.metaKey) &&
                              e.key === "Enter"
                            ) {
                              e.preventDefault();
                              void handleSendMessage();
                            }
                          }}
                          placeholder={
                            isInternalNote
                              ? "Tulis catatan internal untuk tim admin... (Ctrl+Enter)"
                              : "Tulis balasan ke member... (Ctrl+Enter)"
                          }
                          className={`flex-1 min-h-[44px] max-h-32 px-3 py-2.5 rounded-xl border text-xs resize-y focus:outline-none focus:ring-2 ${
                            isInternalNote
                              ? "border-amber-300 bg-amber-50/40 focus:ring-amber-300/30"
                              : "border-[#E5E7EB] bg-[#FAFAFA] focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                          }`}
                        />

                        <Button
                          type="submit"
                          loading={sending}
                          disabled={
                            sending ||
                            (!replyText.trim() && attachFiles.length === 0)
                          }
                        >
                          <Send className="w-4 h-4" />
                          <span className="hidden sm:inline">Kirim</span>
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : null}
          </section>

          {/* COLUMN 3: MEMBER CONTEXT (DESKTOP) */}
          <aside
            aria-label="Konteks Member"
            className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-[#E5E7EB] p-3.5 lg:h-[calc(100dvh-165px)] overflow-y-auto"
          >
            <div className="text-xs font-heading font-bold text-zinc-900 mb-3 flex items-center gap-1.5">
              <UserCircle2 className="w-4 h-4 text-[#991B1B]" />
              Konteks Member
            </div>
            {renderMemberContextBody()}
          </aside>
        </div>
      </div>

      {/* MOBILE MEMBER CONTEXT SHEET */}
      <BottomSheet
        open={mobileContextOpen}
        onClose={() => setMobileContextOpen(false)}
        title="Konteks Member"
        eyebrow="Data Ringkas & Riwayat"
      >
        {renderMemberContextBody()}
      </BottomSheet>

      {/* STATUS MODAL (PENDING / RESOLVED / CLOSED) */}
      {statusModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-bold text-zinc-900">
                  {statusModal.mode === "RESOLVED"
                    ? "Selesaikan Tiket"
                    : statusModal.mode === "CLOSED"
                      ? "Tutup / Tolak Tiket"
                      : "Tandai Menunggu (Pending)"}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {statusModal.mode === "RESOLVED"
                    ? "Ringkasan akan dikirim sebagai pesan penutup ke member."
                    : statusModal.mode === "CLOSED"
                      ? "Wajib sertakan alasan penutupan/penolakan tiket."
                      : "Catat alasan pending dan jadwal tindak lanjut bila perlu."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatusModal(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitStatusModal} className="space-y-3">
              {(statusModal.mode === "PENDING_MEMBER" ||
                statusModal.mode === "PENDING_INTERNAL") && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatusModal({ mode: "PENDING_MEMBER" })}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                        statusModal.mode === "PENDING_MEMBER"
                          ? "border-[#DC2626] bg-red-50 text-[#991B1B]"
                          : "border-[#E5E7EB] text-zinc-700"
                      }`}
                    >
                      Menunggu member
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStatusModal({ mode: "PENDING_INTERNAL" })
                      }
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                        statusModal.mode === "PENDING_INTERNAL"
                          ? "border-[#DC2626] bg-red-50 text-[#991B1B]"
                          : "border-[#E5E7EB] text-zinc-700"
                      }`}
                    >
                      Menunggu internal
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Jadwal tindak lanjut (opsional)
                    </label>
                    <input
                      type="datetime-local"
                      value={modalFollowUp}
                      onChange={(e) => setModalFollowUp(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#E5E7EB] text-xs"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  {statusModal.mode === "RESOLVED"
                    ? "Ringkasan penyelesaian (wajib)"
                    : "Alasan (wajib)"}
                </label>
                <textarea
                  rows={3}
                  required
                  value={modalReason}
                  onChange={(e) => setModalReason(e.target.value)}
                  placeholder={
                    statusModal.mode === "RESOLVED"
                      ? "Misal: Deposit telah diverifikasi dan akun sudah aktif."
                      : "Tuliskan alasan yang jelas..."
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStatusModal(null)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant={statusModal.mode === "CLOSED" ? "danger" : "primary"}
                  loading={statusSaving}
                  disabled={statusSaving || !modalReason.trim()}
                >
                  Simpan Status
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHORTCUTS HELP MODAL */}
      {showShortcutsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E5E7EB] max-w-sm w-full p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold text-zinc-900 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#991B1B]" />
                Shortcut Keyboard Desktop
              </h2>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="p-1 rounded-lg hover:bg-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-700">
              {[
                ["/", "Fokus ke kotak pencarian inbox"],
                ["J / K", "Pilih tiket berikutnya / sebelumnya"],
                ["A", "Ambil alih tiket aktif"],
                ["P", "Ubah status ke Pending"],
                ["E", "Selesaikan tiket aktif"],
                ["Ctrl + Enter", "Kirim pesan / catatan internal"],
                ["?", "Tampilkan bantuan shortcut ini"],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-1 border-b border-[#F4F4F5] last:border-0"
                >
                  <span>{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-zinc-100 border border-[#E5E7EB] font-mono text-[11px] font-bold">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX */}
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
    </AppShell>
  );
}
