import { NextAuthOptions, getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import DiscordProvider from "next-auth/providers/discord";
import { compare } from "bcryptjs";
import { db } from "./db";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      tier: string;
      tierExpiresAt: string | null;
      holidayMode: boolean;
      examMode: boolean;
      classroomEnabled: boolean;
      credits: number;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId: string;
    email: string;
    tier: string;
    tierExpiresAt: string | null;
    holidayMode: boolean;
    examMode: boolean;
    classroomEnabled: boolean;
    credits: number;
  }
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    ...(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET
      ? [DiscordProvider({
          clientId: process.env.DISCORD_CLIENT_ID,
          clientSecret: process.env.DISCORD_CLIENT_SECRET,
          authorization: { params: { scope: "identify email" } },
        })]
      : []),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await db.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
        });
        if (!user) return null;

        const valid = await compare(credentials.password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "discord" && user.email) {
        const existing = await db.user.findUnique({ where: { email: user.email.toLowerCase() } });
        if (!existing) {
          const { randomBytes } = await import("crypto");
          const referralCode = randomBytes(4).toString("hex").toUpperCase();
          const trialEnds = new Date();
          trialEnds.setDate(trialEnds.getDate() + 7);
          await db.user.create({
            data: {
              email: user.email.toLowerCase(),
              passwordHash: "",
              name: user.name ?? null,
              discordId: account.providerAccountId,
              tier: "TRIAL",
              tierExpiresAt: trialEnds,
              trialUsed: true,
              referralCode,
            },
          });
        } else if (!existing.discordId) {
          await db.user.update({
            where: { id: existing.id },
            data: { discordId: account.providerAccountId },
          });
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        const dbUser = await db.user.findUnique({
          where: user.email ? { email: user.email.toLowerCase() } : { id: user.id },
        });
        if (dbUser) {
          token.userId = dbUser.id;
          token.email = dbUser.email;
          token.tier = dbUser.tier;
          token.tierExpiresAt = dbUser.tierExpiresAt?.toISOString() ?? null;
          token.holidayMode = dbUser.holidayMode;
          token.examMode = dbUser.examMode;
          token.classroomEnabled = dbUser.classroomEnabled;
          token.credits = dbUser.credits;
        }
      } else if (token.userId) {
        const dbUser = await db.user.findUnique({
          where: { id: token.userId },
        });
        if (dbUser) {
          token.tier = dbUser.tier;
          token.tierExpiresAt = dbUser.tierExpiresAt?.toISOString() ?? null;
          token.holidayMode = dbUser.holidayMode;
          token.examMode = dbUser.examMode;
          token.classroomEnabled = dbUser.classroomEnabled;
          token.credits = dbUser.credits;
        }
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: token.userId,
        email: token.email,
        name: session.user?.name,
        tier: token.tier,
        tierExpiresAt: token.tierExpiresAt,
        holidayMode: token.holidayMode,
        examMode: token.examMode,
        classroomEnabled: token.classroomEnabled,
        credits: token.credits,
      };
      return session;
    },
  },
};

export function getSession() {
  return getServerSession(authOptions);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function requireAuth(request?: Request) {
  const session = await getSession();
  if (!session?.user?.id) {
    throw new Response("Unauthorized", { status: 401 });
  }
  return session.user;
}

export async function requireAdmin() {
  const user = await requireAuth();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase());
  if (!adminEmails.includes(user.email.toLowerCase())) {
    throw new Response("Forbidden", { status: 403 });
  }
  return user;
}

export async function requireActiveTier() {
  const user = await requireAuth();
  const now = new Date();
  const expired =
    user.tierExpiresAt && new Date(user.tierExpiresAt) < now;
  if (user.tier === "EXPIRED" || expired) {
    throw new Response("Subscription expired", { status: 403 });
  }
  return user;
}
