import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession, requireRole } from "@/lib/auth";
import { maskAccountNumber } from "@/lib/dashboard-helpers";
import { sanitizeAndCompressToWebp } from "@/lib/file-security";
import { recordAuditLog } from "@/lib/audit";
import { getFromCache, invalidateCache, setIntoCache } from "@/lib/cache";

const QRIS_DIR = path.resolve("storage/qris");

const KEYS = [
  "COMPANY_BANK_NAME",
  "COMPANY_BANK_ACCOUNT",
  "COMPANY_BANK_HOLDER",
  "COMPANY_QRIS_MERCHANT",
  "COMPANY_QRIS_IMAGE_URL",
  "COMPANY_PAYMENT_LOCKED",
] as const;

interface CompanyPaymentConfig {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qrisMerchant: string;
  qrisImageUrl: string | null;
  isLocked: boolean;
  configured: boolean;
}

async function getCompanyPaymentConfig(): Promise<CompanyPaymentConfig> {
  const cached = getFromCache<CompanyPaymentConfig>("company_payment");
  if (cached) return cached;

  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [...KEYS] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const bankName = (map.get("COMPANY_BANK_NAME") || "").trim();
  const accountNumber = (map.get("COMPANY_BANK_ACCOUNT") || "").trim();
  const accountHolder = (map.get("COMPANY_BANK_HOLDER") || "").trim();
  const qrisMerchant = (map.get("COMPANY_QRIS_MERCHANT") || "").trim();
  const configured = Boolean(bankName && accountNumber && accountHolder);

  const result: CompanyPaymentConfig = {
    bankName,
    accountNumber,
    accountHolder,
    qrisMerchant: qrisMerchant || "QRIS Resmi",
    qrisImageUrl: map.get("COMPANY_QRIS_IMAGE_URL") || null,
    isLocked: map.get("COMPANY_PAYMENT_LOCKED") === "true",
    configured,
  };
  setIntoCache("company_payment", result, 60_000);
  return result;
}

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }
  const config = await getCompanyPaymentConfig();
  if (!config.configured) {
    return NextResponse.json({
      configured: false,
      payment: null,
    });
  }
  return NextResponse.json({ configured: true, payment: config });
}

export async function PUT(request: Request) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const current = await getCompanyPaymentConfig();
  if (current.isLocked) {
    return NextResponse.json(
      {
        error:
          "Rekening perusahaan & QRIS sedang terkunci. Hubungi Developer untuk membuka kunci.",
      },
      { status: 403 }
    );
  }

  try {
    let bankName = "";
    let accountNumber = "";
    let accountHolder = "";
    let qrisMerchant = "";
    let lockNow = false;
    let qrisImageUrl = current.qrisImageUrl;

    const ct = request.headers.get("content-type") || "";
    if (ct.includes("multipart/form-data")) {
      const fd = await request.formData();
      bankName = String(fd.get("bankName") || "").trim();
      accountNumber = String(fd.get("accountNumber") || "").trim();
      accountHolder = String(fd.get("accountHolder") || "").trim();
      qrisMerchant = String(fd.get("qrisMerchant") || "").trim();
      lockNow = String(fd.get("lockNow") || "") === "true";

      const qrisFile = fd.get("qrisImage") as File | null;
      if (qrisFile && qrisFile.size > 0) {
        const buf = Buffer.from(await qrisFile.arrayBuffer());
        const webpBuf = await sanitizeAndCompressToWebp(buf);
        fs.mkdirSync(QRIS_DIR, { recursive: true });
        const fileName = `qris-${Date.now()}.webp`;
        fs.writeFileSync(path.join(QRIS_DIR, fileName), webpBuf);
        qrisImageUrl = `/api/company-payment/qris/${fileName}`;
      }
    } else {
      const body = await request.json();
      bankName = String(body.bankName || "").trim();
      accountNumber = String(body.accountNumber || "").trim();
      accountHolder = String(body.accountHolder || "").trim();
      qrisMerchant = String(body.qrisMerchant || "").trim();
      lockNow = Boolean(body.lockNow);
    }

    if (!bankName || !accountNumber || !accountHolder || !qrisMerchant) {
      return NextResponse.json(
        { error: "Bank, nomor rekening, atas nama, dan nama merchant QRIS wajib diisi." },
        { status: 400 }
      );
    }

    const updates: Array<{ key: string; value: string }> = [
      { key: "COMPANY_BANK_NAME", value: bankName },
      { key: "COMPANY_BANK_ACCOUNT", value: accountNumber },
      { key: "COMPANY_BANK_HOLDER", value: accountHolder },
      { key: "COMPANY_QRIS_MERCHANT", value: qrisMerchant },
      { key: "COMPANY_PAYMENT_LOCKED", value: lockNow ? "true" : "false" },
    ];
    if (qrisImageUrl) {
      updates.push({ key: "COMPANY_QRIS_IMAGE_URL", value: qrisImageUrl });
    }

    await prisma.$transaction(
      updates.map((u) =>
        prisma.systemSetting.upsert({
          where: { key: u.key },
          update: { value: u.value },
          create: { key: u.key, value: u.value },
        })
      )
    );

    await recordAuditLog({
      actorId: auth.session.userId,
      action: lockNow ? "LOCK_COMPANY_PAYMENT" : "UPDATE_COMPANY_PAYMENT",
      metadata: {
        bankName,
        maskedAccountNumber: maskAccountNumber(accountNumber),
        qrisMerchant,
      },
    });

    invalidateCache("company_payment");
    return NextResponse.json({
      ok: true,
      payment: await getCompanyPaymentConfig(),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal menyimpan rekening perusahaan.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  // Hanya DEVELOPER yang berhak membuka kunci (unlock) demi keamanan ekstra
  const auth = await requireRole([UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const locked = Boolean(body.locked);

  await prisma.systemSetting.upsert({
    where: { key: "COMPANY_PAYMENT_LOCKED" },
    update: { value: locked ? "true" : "false" },
    create: { key: "COMPANY_PAYMENT_LOCKED", value: locked ? "true" : "false" },
  });

  await recordAuditLog({
    actorId: auth.session.userId,
    action: locked ? "LOCK_COMPANY_PAYMENT" : "UNLOCK_COMPANY_PAYMENT",
  });

  invalidateCache("company_payment");
  return NextResponse.json({
    ok: true,
    payment: await getCompanyPaymentConfig(),
  });
}
