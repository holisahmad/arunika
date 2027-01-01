import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!defaultPassword || defaultPassword.length < 8) {
    throw new Error(
      "SEED_DEFAULT_PASSWORD wajib diset di environment (minimal 8 karakter) sebelum menjalankan seed."
    );
  }
  const passwordHash = await bcrypt.hash(defaultPassword, 12);

  const corporateUsers = [
    {
      username: "perusahaan",
      email: "utama@arunika.local",
      fullName: "Akun Utama Perusahaan",
      waNumber: "628110000001",
      city: "Jakarta",
      role: UserRole.COMPANY_MAIN,
      referralCode: "CORP-MAIN",
    },
    {
      username: "adminmember",
      email: "admin@arunika.local",
      fullName: "Admin Layanan Member",
      waNumber: "628110000002",
      city: "Jakarta",
      role: UserRole.ADMIN_MEMBER,
      referralCode: "CORP-ADMIN",
    },
    {
      username: "konsultan",
      email: "konsultan@arunika.local",
      fullName: "Konsultan Resmi",
      waNumber: "628110000003",
      city: "Bandung",
      role: UserRole.CONSULTANT,
      referralCode: "CORP-KONSULTAN",
    },
    {
      username: "developer",
      email: "dev@arunika.local",
      fullName: "Super Admin Developer",
      waNumber: "628110000004",
      city: "Surabaya",
      role: UserRole.DEVELOPER,
      referralCode: "CORP-DEV",
    },
  ];

  const forcePasswordChange =
    process.env.NODE_ENV === "production" ||
    process.env.SEED_FORCE_PASSWORD_CHANGE === "true";

  for (const u of corporateUsers) {
    const manualLoginId = `${u.username.toLowerCase()}@myfifoglobal.com`;
    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        ...u,
        manualLoginId,
        manualLoginCreatedAt: new Date(),
        passwordHash,
        mustChangePassword: forcePasswordChange,
        wallet: { create: {} },
      },
    });
    console.log(
      `Seeded ${user.role}: ${user.username} (${user.manualLoginId || manualLoginId})`
    );
  }

  const appName = (process.env.NEXT_PUBLIC_APP_NAME || "ARUNIKA").trim() || "ARUNIKA";
  const defaultSettings = [
    { key: "APP_NAME", value: appName },
    { key: "FREEZE_ALL", value: "false" },
    { key: "FREEZE_REGISTER", value: "false" },
    { key: "FREEZE_DEPOSIT", value: "false" },
    { key: "FREEZE_WD", value: "false" },
    { key: "WD_FEE_PERCENT", value: "10" },
    { key: "WD_COMPANY_SHARE_PERCENT", value: "80" },
    { key: "WD_DEVELOPER_SHARE_PERCENT", value: "20" },
  ];

  await prisma.systemSetting.deleteMany({
    where: { key: "DEVELOPER_FEE_PERCENT" },
  });

  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  console.log("Seeded default SystemSetting entries.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
