import { PrismaClient } from "@prisma/client";
import { execSync } from "node:child_process";

const baseUrl = new URL(process.env.DATABASE_URL);
const auditUrl = new URL(baseUrl.toString());
auditUrl.pathname = "/arunika_audit_e2e";

const prisma = new PrismaClient();
try {
  await prisma.$executeRawUnsafe("DROP DATABASE IF EXISTS arunika_audit_e2e");
  await prisma.$executeRawUnsafe("CREATE DATABASE arunika_audit_e2e");
  console.log("Created isolated DB: arunika_audit_e2e");
} finally {
  await prisma.$disconnect();
}

execSync("npx prisma db push --skip-generate", {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: auditUrl.toString() },
});
console.log("Schema pushed to arunika_audit_e2e.");
