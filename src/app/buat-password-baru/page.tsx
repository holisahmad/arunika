import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { getDefaultHomeForRole } from "@/lib/auth-helpers";
import { BuatPasswordBaruClient } from "@/components/BuatPasswordBaruClient";

export const dynamic = "force-dynamic";

export default async function BuatPasswordBaruPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  if (!session.mustChangePassword) {
    redirect(getDefaultHomeForRole(session.role));
  }

  return (
    <BuatPasswordBaruClient
      username={session.username}
      role={session.role}
    />
  );
}
