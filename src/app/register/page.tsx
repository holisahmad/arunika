import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { getDefaultHomeForRole } from "@/lib/auth-helpers";
import { RegisterClient } from "@/components/RegisterClient";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await getServerSession();
  if (session) {
    redirect(getDefaultHomeForRole(session.role));
  }

  return <RegisterClient />;
}
