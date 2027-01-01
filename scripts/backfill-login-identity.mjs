import { PrismaClient, UserRole } from "@prisma/client";

/**
 * Fase 1 Identitas Login FIFO Global — Script Backfill Idempoten (Dry-Run Default)
 *
 * Aturan keamanan:
 * - Mode default adalah DRY-RUN (hanya baca, tidak mengubah database).
 * - Gunakan flag `--apply` hanya pada database uji terisolasi atau saat migrasi resmi.
 * - Fokus hanya pada akun manajemen (`role != MEMBER`) yang akan dipertahankan.
 * - Data simulasi (member organik/promo) hanya dilaporkan jumlah/kategorinya dan TIDAK diubah/dihapus.
 * - Tidak pernah menebak `googleId` dari `email`.
 * - Tidak pernah menghapus atau menimpa kolom `email` maupun `username` lama pada Fase 1.
 * - Tidak pernah mencetak password, hash, token, atau secret.
 */

const LOGIN_DOMAIN = "myfifoglobal.com";
const APPLY = process.argv.includes("--apply");

function buildManualLoginId(username) {
  const clean = String(username || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  if (!clean) return null;
  return `${clean}@${LOGIN_DOMAIN}`;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const [totalUsers, byRoleAccountType, managementUsers] = await Promise.all([
      prisma.user.count(),
      prisma.user.groupBy({
        by: ["role", "accountType"],
        _count: { _all: true },
      }),
      prisma.user.findMany({
        where: { role: { not: UserRole.MEMBER } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          username: true,
          email: true,
          manualLoginId: true,
          manualLoginCreatedAt: true,
          googleId: true,
          role: true,
          createdAt: true,
          isSuspended: true,
        },
      }),
    ]);

    const summary = {
      mode: APPLY ? "APPLY" : "DRY_RUN",
      loginDomain: LOGIN_DOMAIN,
      totalUsers,
      categories: byRoleAccountType.map((g) => ({
        role: g.role,
        accountType: g.accountType,
        count: g._count._all,
      })),
      managementCount: managementUsers.length,
      conflicts: [],
      plannedUpdates: [],
      appliedUpdates: [],
    };

    const usedLoginIds = new Set();

    for (const u of managementUsers) {
      const targetLoginId = u.manualLoginId || buildManualLoginId(u.username);
      if (!targetLoginId) {
        summary.conflicts.push({
          id: u.id,
          username: u.username,
          role: u.role,
          reason: "Username kosong/tidak valid untuk membentuk manualLoginId.",
        });
        continue;
      }

      if (usedLoginIds.has(targetLoginId)) {
        summary.conflicts.push({
          id: u.id,
          username: u.username,
          role: u.role,
          targetLoginId,
          reason: "Duplikasi manualLoginId antar akun manajemen.",
        });
        continue;
      }
      usedLoginIds.add(targetLoginId);

      if (u.googleId) {
        summary.conflicts.push({
          id: u.id,
          username: u.username,
          role: u.role,
          reason:
            "Akun manajemen memiliki googleId. Sesuai aturan, manajemen harus login manual tanpa Google.",
        });
      }

      const needsLoginId = !u.manualLoginId;
      const needsCreatedAt = !u.manualLoginCreatedAt;

      if (needsLoginId || needsCreatedAt) {
        const updateData = {};
        if (needsLoginId) updateData.manualLoginId = targetLoginId;
        if (needsCreatedAt) updateData.manualLoginCreatedAt = u.createdAt;

        summary.plannedUpdates.push({
          id: u.id,
          username: u.username,
          role: u.role,
          currentEmail: u.email,
          setManualLoginId: updateData.manualLoginId ?? "(tetap)",
          setManualLoginCreatedAt: updateData.manualLoginCreatedAt
            ? updateData.manualLoginCreatedAt.toISOString()
            : "(tetap)",
        });

        if (APPLY) {
          await prisma.user.update({
            where: { id: u.id },
            data: updateData,
          });
          summary.appliedUpdates.push(u.username);
        }
      }
    }

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Backfill Fase 1 gagal:", err.message);
  process.exit(1);
});
