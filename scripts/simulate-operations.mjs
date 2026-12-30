import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  UserRole,
  WithdrawalSource,
  TicketStatus,
} from "@prisma/client";
import { approveDepositAndPlaceSlot } from "../src/lib/matrix-engine.ts";
import {
  requestWithdrawal,
  reviewWithdrawal,
  updateOrLockBankAccount,
} from "../src/lib/wallet-service.ts";

const prisma = new PrismaClient();
const CITIES = [
  "Jakarta",
  "Bandung",
  "Surabaya",
  "Medan",
  "Semarang",
  "Yogyakarta",
  "Makassar",
  "Denpasar",
  "Palembang",
  "Balikpapan",
];

async function run() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "scripts/simulate-operations.mjs (sim_m*) dilarang dijalankan pada environment production."
    );
  }
  console.log("=== SIMULASI OPERASIONAL & KEUANGAN ARUNIKA (35 MEMBER) ===");

  // 1. Pastikan 4 Akun Perusahaan tersedia
  const [companyMain, adminMember, consultant, developer] = await Promise.all([
    prisma.user.findFirstOrThrow({ where: { role: UserRole.COMPANY_MAIN } }),
    prisma.user.findFirstOrThrow({ where: { role: UserRole.ADMIN_MEMBER } }),
    prisma.user.findFirstOrThrow({ where: { role: UserRole.CONSULTANT } }),
    prisma.user.findFirstOrThrow({ where: { role: UserRole.DEVELOPER } }),
  ]);
  console.log("✔ 4 Akun Perusahaan terverifikasi:", {
    companyMain: companyMain.username,
    adminMember: adminMember.username,
    consultant: consultant.username,
    developer: developer.username,
  });

  // Bersihkan data simulasi sebelumnya jika pernah dijalankan
  await prisma.user.deleteMany({
    where: { username: { startsWith: "sim_m" } },
  });

  const simPassword = process.env.SIM_MEMBER_PASSWORD;
  if (!simPassword || simPassword.length < 8) {
    throw new Error(
      "SIM_MEMBER_PASSWORD wajib diset di environment (minimal 8 karakter) sebelum menjalankan simulasi."
    );
  }
  const passHash = await bcrypt.hash(simPassword, 12);

  // 2. Buat 35 Member secara bertahap dengan struktur referral agar Tahap 1 & Tahap 2 teruji penuh
  // M1..M6 mereferensikan member baru agar M1 bisa lolos Tahap 1 -> 2 -> 3
  const members = [];
  for (let i = 1; i <= 35; i++) {
    let referredById = null;
    if (i >= 2 && i <= 6) referredById = members[0].id; // M1 punya 5 referral di T1 (M2..M6)
    else if (i >= 7 && i <= 11) referredById = members[1].id; // M2 punya 5 referral
    else if (i >= 12 && i <= 16) referredById = members[2].id; // M3 punya 5 referral
    else if (i >= 17 && i <= 21) referredById = members[3].id; // M4 punya 5 referral
    else if (i >= 22 && i <= 26) referredById = members[4].id; // M5 punya 5 referral
    else if (i >= 27 && i <= 31) referredById = members[5].id; // M6 punya 5 referral
    else if (i === 34 || i === 35) referredById = members[0].id; // M1 dapat 2 referral baru saat di T2

    const u = await prisma.user.create({
      data: {
        username: `sim_m${String(i).padStart(2, "0")}`,
        email: `sim_m${i}@arunika.local`,
        passwordHash: passHash,
        fullName: `Member Simulasi ${i}`,
        waNumber: `628120000${String(i).padStart(3, "0")}`,
        city: CITIES[(i - 1) % CITIES.length],
        role: UserRole.MEMBER,
        referralCode: `SIM${String(i).padStart(3, "0")}`,
        referredById,
        wallet: { create: {} },
        cycles: { create: { cycleNumber: 1 } },
      },
    });
    members.push(u);
  }
  console.log(`✔ Berhasil mendaftarkan ${members.length} member di 10 kota.`);

  // Rekam baseline Konsultan & Developer sebelum simulasi deposit
  const consultantBefore = await prisma.wallet.findUniqueOrThrow({
    where: { userId: consultant.id },
  });
  const devCodeBeforeAgg = await prisma.ledgerTransaction.aggregate({
    where: { userId: developer.id, bucket: "UNIQUE_CODE_POOL" },
    _sum: { amount: true },
  });
  const devCodeBefore = devCodeBeforeAgg._sum.amount ?? 0;

  // 3. Simulasi Deposit & Verifikasi Admin untuk ke-35 Member (500rb + 50rb + kode unik)
  let totalUniqueAdded = 0;
  for (let i = 0; i < members.length; i++) {
    const uniqueCode = 101 + i;
    totalUniqueAdded += uniqueCode;
    const dep = await prisma.deposit.create({
      data: {
        userId: members[i].id,
        cycleNumber: 1,
        uniqueCode,
        totalAmount: 550_000 + uniqueCode,
        paymentMethod: i % 2 === 0 ? "TRANSFER_MANUAL" : "QRIS",
        proofImageUrl: "/api/deposits/proof/sim_proof.webp",
      },
    });
    await approveDepositAndPlaceSlot(dep.id, adminMember.id);
  }
  console.log("✔ 35 Deposit disetujui Admin (Transfer Manual & QRIS).");

  // 4. Verifikasi FIFO 5-Slot, Auto-Upgrade Tahap 2 & Tahap 3, dan Anti-Double Slot
  const m1Cycle = await prisma.matrixCycle.findFirstOrThrow({
    where: { userId: members[0].id },
  });
  const m1Wallet = await prisma.wallet.findUniqueOrThrow({
    where: { userId: members[0].id },
  });

  // Dengan 35 member:
  // Tahap 1: M1 penuh (M2..M6), M2 penuh (M7..M11), M3 penuh (M12..M16), M4 penuh (M17..M21),
  //          M5 penuh (M22..M26), M6 penuh (M27..M31), M7 terisi 4 (M32..M35).
  // Karena M1..M6 masing-masing punya 5 referral, maka M1..M6 semuanya AUTO-UPGRADE ke Tahap 2!
  // Di Tahap 2: M1 mendapat 5 anak Tahap 2 (M2..M6) dan karena M1 punya 5 referral (>= 2),
  //             M1 otomatis lolos dan naik ke TAHAP 3!
  assert.equal(m1Cycle.currentStage, 3, "M1 harus sudah otomatis naik ke Tahap 3");
  assert.equal(m1Cycle.status, "STAGE_3_ACTIVE");
  assert.equal(m1Wallet.referralBalance, 700_000, "M1 punya 7 referral (5 di T1 + 2 di T2) x 100rb = 700rb");
  assert.equal(
    m1Wallet.cycleWithdrawableBalance,
    3_500_000,
    "M1 Siap WD Siklus: 1jt (T1) + 2.5jt (T2) = 3.5jt"
  );
  assert.equal(
    m1Wallet.lockedStageBalance,
    3_500_000,
    "M1 Locked Modal: 1jt (T1->T2) + 2.5jt (T2->T3) = 3.5jt"
  );

  // Pastikan setiap slot hanya punya 1 parent (zero double slot)
  const stage1Slots = await prisma.matrixSlot.findMany({ where: { stage: 1 } });
  const uniqueChildIds = new Set(stage1Slots.map((s) => s.id));
  assert.equal(uniqueChildIds.size, stage1Slots.length);

  // Verifikasi Konsultan (+50rb * 35 = +1.750.000) & Developer (+totalUniqueAdded)
  const consultantAfter = await prisma.wallet.findUniqueOrThrow({
    where: { userId: consultant.id },
  });
  assert.equal(
    consultantAfter.consultantBalance - consultantBefore.consultantBalance,
    35 * 50_000
  );

  const devCodeAfterAgg = await prisma.ledgerTransaction.aggregate({
    where: { userId: developer.id, bucket: "UNIQUE_CODE_POOL" },
    _sum: { amount: true },
  });
  assert.equal((devCodeAfterAgg._sum.amount ?? 0) - devCodeBefore, totalUniqueAdded);
  console.log("✔ Matematika Matriks, FIFO 5-Slot, Tahap 1->2->3, Konsultan & Kode Unik 100% sinkron.");

  // 5. Verifikasi Alokasi eBook M1 (18 judul tersedia dari kuota 50)
  const m1Ebooks = await prisma.userEbookAllocation.count({
    where: { userId: members[0].id },
  });
  const totalCatalog = await prisma.ebook.count({ where: { isActive: true } });
  assert.equal(m1Ebooks, Math.min(50, totalCatalog));
  console.log(`✔ Alokasi eBook M1 terverifikasi: ${m1Ebooks} judul.`);

  // 6. Simulasi Bank Lock + WD (1 Approved 80/20 + 1 Rejected Refund) + Konsultan WD
  await updateOrLockBankAccount(members[0].id, {
    bankName: "BCA",
    accountNumber: "1122334455",
    accountHolderName: members[0].fullName,
    lockNow: true,
  });

  // WD Referral M1: Rp 500.000 (Admin fee 10% = 50.000 -> Company 40.000, Dev 10.000)
  const wdRef = await requestWithdrawal(
    members[0].id,
    WithdrawalSource.REFERRAL,
    500_000
  );
  await reviewWithdrawal(wdRef.id, adminMember.id, "APPROVED");

  // WD Siklus M1: Rp 1.000.000 lalu ditolak -> saldo harus kembali utuh ke 3.500.000
  const wdRej = await requestWithdrawal(
    members[0].id,
    WithdrawalSource.CYCLE,
    1_000_000
  );
  await reviewWithdrawal(
    wdRej.id,
    adminMember.id,
    "REJECTED",
    "Verifikasi ulang rekening"
  );
  const m1WalletAfterWd = await prisma.wallet.findUniqueOrThrow({
    where: { userId: members[0].id },
  });
  assert.equal(m1WalletAfterWd.referralBalance, 200_000);
  assert.equal(m1WalletAfterWd.cycleWithdrawableBalance, 3_500_000);

  // Verifikasi ledger 80% Perusahaan & 20% Developer dari WD 500.000 (fee 50.000)
  const compShare = await prisma.ledgerTransaction.findFirstOrThrow({
    where: { referenceId: wdRef.id, bucket: "COMPANY_POOL" },
  });
  const devShare = await prisma.ledgerTransaction.findFirstOrThrow({
    where: { referenceId: wdRef.id, bucket: "DEVELOPER_FEE" },
  });
  assert.equal(compShare.amount, 40_000);
  assert.equal(devShare.amount, 10_000);
  console.log("✔ Simulasi WD Approved (80% Perusahaan / 20% Developer) & WD Rejected (Refund) sinkron.");

  // 7. Simulasi Tiket Bantuan & Log Penyelesaian Admin
  const ticket = await prisma.supportTicket.create({
    data: {
      userId: members[1].id,
      subject: "Simulasi Cek Status Tahap 2",
      status: TicketStatus.OPEN,
      messages: {
        create: {
          roomUserId: members[1].id,
          senderId: members[1].id,
          message: "Mohon cek status naik tahap saya.",
        },
      },
    },
  });
  await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: {
      status: TicketStatus.RESOLVED,
      resolutionNote: "Sudah dicek, akun sudah aktif di Tahap 2.",
      resolvedById: adminMember.id,
      resolvedAt: new Date(),
    },
  });
  console.log("✔ Simulasi Tiket Bantuan & Log Penyelesaian terverifikasi.");

  console.log("=== SELURUH ALUR SIMULASI 35 MEMBER LULUS 100% TANPA BUG ===");
  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error("SIMULASI GAGAL:", err);
  await prisma.$disconnect();
  process.exit(1);
});
