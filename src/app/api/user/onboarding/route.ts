import { requireAuth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  try {
    await requireAuth();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { subjects, yearGroup, examBoard, spagLevel, autoSubmit, onboardingComplete } = body;

  await db.user.update({
    where: { id: session.user.id },
    data: {
      onboardingStep: onboardingComplete ? 99 : undefined,
      onboardingComplete: onboardingComplete ?? false,
    },
  });

  const profileData = {
    ...(subjects && { subjects }),
    ...(yearGroup && { yearGroup }),
    ...(examBoard && { examBoard }),
    ...(spagLevel && { spagLevel }),
    ...(autoSubmit !== undefined && { autoSubmit }),
  };

  if (Object.keys(profileData).length > 0) {
    await db.platformSettings.upsert({
      where: {
        userId_platform_scope_scopeId: {
          userId: session.user.id,
          platform: "__profile",
          scope: "GLOBAL",
          scopeId: null as unknown as string,
        },
      },
      update: { data: profileData },
      create: {
        userId: session.user.id,
        platform: "__profile",
        scope: "GLOBAL",
        data: profileData,
      },
    });
  }

  return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
