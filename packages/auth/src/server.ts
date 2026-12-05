import NextAuth, { type NextAuthConfig } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@riocut/db';
import { createAuthConfig, type AuthFactoryOptions } from './config';

const ROLE_RECHECK_MS = 60_000;

export function createAuth(opts: AuthFactoryOptions = {}) {
    const baseConfig = createAuthConfig(opts);
    const config: NextAuthConfig = {
        ...baseConfig,
        trustHost: true,
        providers: [
            Credentials({
                async authorize(credentials) {
                    const email = credentials?.email as string;
                    const password = credentials?.password as string;
                    if (!email || !password) return null;

                    const user = await prisma.user.findUnique({ where: { email } });
                    if (!user || user.isBanned || !user.isActive) return null;

                    const passwordsMatch = await bcrypt.compare(password, user.password);
                    if (!passwordsMatch) return null;

                    return { id: user.id, email: user.email, name: user.name, role: user.role };
                },
            }),
        ],
        session: { strategy: 'jwt' },
        callbacks: {
            ...baseConfig.callbacks,
            // Re-read role and ban state from the database at most once a minute, so a ban or a role
            // change applies within a minute instead of when the login expires. Returning null ends
            // the session (banned, deactivated or deleted users are signed out).
            async jwt(params) {
                const token = (await baseConfig.callbacks!.jwt!(params)) as Record<string, unknown> | null;
                if (!token?.id) return token;
                const now = Date.now();
                if (!params.user && typeof token.checkedAt === 'number' && now - token.checkedAt < ROLE_RECHECK_MS) return token;
                const fresh = await prisma.user
                    .findUnique({ where: { id: String(token.id) }, select: { role: true, isBanned: true, isActive: true } })
                    .catch(() => undefined); // DB hiccup: keep the current token rather than signing everyone out
                if (fresh === undefined) return token;
                if (!fresh || fresh.isBanned || !fresh.isActive) return null;
                return { ...token, role: fresh.role, checkedAt: now };
            },
        },
    };

    return NextAuth(config);
}

export async function registerUser(email: string, password: string, name: string) {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) throw new Error('User already exists');

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await prisma.user.create({
        data: { email, password: hashedPassword, name },
    });
    return { id: newUser.id, email: newUser.email, name: newUser.name };
}

export async function getUserByEmail(email: string) {
    return prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true },
    });
}

export async function getUserAccount(email: string) {
    return prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true, role: true, createdAt: true, updatedAt: true },
    });
}

export async function updateUserName(email: string, name: string) {
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 60) {
        throw new Error('Name must be 1-60 characters');
    }
    return prisma.user.update({
        where: { email },
        data: { name: trimmed },
        select: { id: true, email: true, name: true },
    });
}

export async function changeUserPassword(email: string, currentPassword: string, newPassword: string) {
    if (newPassword.length < 6) throw new Error('New password must be at least 6 characters');
    if (currentPassword === newPassword) throw new Error('New password must differ from current');

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error('User not found');

    const ok = await bcrypt.compare(currentPassword, user.password);
    if (!ok) throw new Error('Current password is incorrect');

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { email }, data: { password: hashed } });
    return { ok: true };
}
