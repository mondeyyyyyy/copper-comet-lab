import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const BUILT_IN_THEMES = [
  { id: "dark", name: "Dark", primary: "#6366f1", bg: "#09090b", text: "#ffffff" },
  { id: "light", name: "Light", primary: "#6366f1", bg: "#ffffff", text: "#09090b" },
  { id: "midnight", name: "Midnight", primary: "#818cf8", bg: "#020617", text: "#e2e8f0" },
  { id: "forest", name: "Forest", primary: "#22c55e", bg: "#052e16", text: "#dcfce7" },
  { id: "ocean", name: "Ocean", primary: "#06b6d4", bg: "#042f2e", text: "#ccfbf1" },
  { id: "sunset", name: "Sunset", primary: "#f97316", bg: "#1c1917", text: "#fef3c7" },
  { id: "rose", name: "Rose", primary: "#f43f5e", bg: "#1c1917", text: "#ffe4e6" },
  { id: "purple", name: "Purple", primary: "#a855f7", bg: "#0c0a1a", text: "#e9d5ff" },
];

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { theme: true, tier: true },
  });

  const themeData = (user?.theme as Record<string, unknown>) ?? {};
  const activeTheme = (themeData.activeTheme as string) ?? "dark";
  const customThemes = (themeData.customThemes as Array<Record<string, string>>) ?? [];

  return NextResponse.json({
    builtIn: BUILT_IN_THEMES,
    custom: user?.tier === "PLUS" ? customThemes : [],
    active: activeTheme,
    canCustomize: user?.tier === "PLUS",
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { action, themeId, theme } = await req.json();

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { theme: true, tier: true },
  });

  const themeData = (user?.theme as Record<string, unknown>) ?? {};

  if (action === "set") {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { theme: { ...themeData, activeTheme: themeId } },
    });
    return NextResponse.json({ active: themeId });
  }

  if (action === "create") {
    if (user?.tier !== "PLUS") return NextResponse.json({ error: "Plus tier required for custom themes" }, { status: 403 });
    if (!theme?.name || !theme?.primary || !theme?.bg || !theme?.text) {
      return NextResponse.json({ error: "name, primary, bg, text required" }, { status: 400 });
    }

    const customThemes = (themeData.customThemes as Array<Record<string, string>>) ?? [];
    if (customThemes.length >= 5) return NextResponse.json({ error: "Max 5 custom themes" }, { status: 400 });

    const newTheme = {
      id: `custom-${Date.now()}`,
      name: theme.name,
      primary: theme.primary,
      bg: theme.bg,
      text: theme.text,
    };

    customThemes.push(newTheme);
    await prisma.user.update({
      where: { id: session.user.id },
      data: { theme: { ...themeData, customThemes } },
    });

    return NextResponse.json(newTheme, { status: 201 });
  }

  if (action === "delete") {
    const customThemes = (themeData.customThemes as Array<Record<string, string>>) ?? [];
    const filtered = customThemes.filter((t) => t.id !== themeId);
    const active = themeData.activeTheme === themeId ? "dark" : (themeData.activeTheme as string ?? "dark");
    await prisma.user.update({
      where: { id: session.user.id },
      data: { theme: JSON.parse(JSON.stringify({ ...themeData, customThemes: filtered, activeTheme: active })) },
    });
    return NextResponse.json({ deleted: themeId });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
