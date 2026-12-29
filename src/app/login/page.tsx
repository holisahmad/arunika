import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { getDefaultHomeForRole, sanitizeNextPath } from "@/lib/auth-helpers";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [{ next }, session] = await Promise.all([
    searchParams,
    getServerSession(),
  ]);
  const safeNext = sanitizeNextPath(next);

  if (session) {
    if (session.mustChangePassword) {
      redirect("/buat-password-baru");
    }
    redirect(safeNext || getDefaultHomeForRole(session.role));
  }

  return <LoginClient nextPath={safeNext} />;
}
