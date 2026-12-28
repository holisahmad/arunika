import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ref = (url.searchParams.get("ref") || "").trim();
  if (!ref) {
    return NextResponse.json({ referrer: null });
  }

  const user = await prisma.user.findFirst({
    where: {
      isSuspended: false,
      OR: [
        { referralCode: ref.toUpperCase() },
        { username: ref.toLowerCase() },
      ],
    },
    select: { username: true, fullName: true },
  });

  return NextResponse.json({ referrer: user || null });
}
