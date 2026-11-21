import { z } from 'zod';
import api from '../../../api/graphdataApi';
import type { LoginData, RegisterData, RegisterResponse, SessionResponse, SessionUser } from '../types';

const sessionSchema = z.object({
    user: z.object({ name: z.string(), email: z.string() }),
    roles: z.array(z.string()), permissions: z.array(z.string()),
    expires_in: z.number().positive().finite().optional(),
});

const toSessionUser = ({ user, roles, permissions, expires_in }: SessionResponse, startedAt: number): SessionUser => ({
    nombre: user.name,
    correo: user.email,
    roles,
    permisos: permissions,
    ...(expires_in !== undefined ? {
        expiresAt: startedAt + expires_in * 1000,
        renewAt: startedAt + expires_in * 1000 - Math.min(60_000, expires_in * 100),
    } : {}),
});

const tokenSessionSchema = sessionSchema.extend({ expires_in: z.number().positive().finite(), token_type: z.literal('bearer') });
const currentUserSchema = z.object({ name: z.string(), email: z.string() });
const meSchema = z.union([
    z.object({ user: currentUserSchema, roles: z.array(z.string()).optional(), permissions: z.array(z.string()).optional() }),
    currentUserSchema.transform(user => ({ user, roles: undefined, permissions: undefined })),
]);

export const authService = {
    async login({ email, password }: LoginData, signal?: AbortSignal): Promise<SessionUser> {
        await api.get('/csrf-cookie', { signal });
        const startedAt = Date.now();
        const { data } = await api.post<SessionResponse>('/login', { email, password }, { signal });
        return toSessionUser(tokenSessionSchema.parse(data), startedAt);
    },
    async register({ name, email, password }: RegisterData, signal?: AbortSignal): Promise<SessionUser> {
        await api.get('/csrf-cookie', { signal });
        const startedAt = Date.now();
        const { data } = await api.post<RegisterResponse>('/register', { name, email, password }, { signal });
        return toSessionUser(tokenSessionSchema.parse(data), startedAt);
    },
    async checkSession(signal?: AbortSignal): Promise<SessionUser> {
        const { data } = await api.get<SessionResponse>('/me', { signal });
        const { user, roles, permissions } = meSchema.parse(data);
        return { nombre: user.name, correo: user.email,
            ...(roles !== undefined ? { roles } : {}),
            ...(permissions !== undefined ? { permisos: permissions } : {}) };
    },
    async refresh(signal?: AbortSignal): Promise<SessionUser> {
        const startedAt = Date.now();
        const { data } = await api.post<SessionResponse>('/refresh', undefined, { signal });
        return toSessionUser(tokenSessionSchema.parse(data), startedAt);
    },
    async logout(signal?: AbortSignal): Promise<void> {
        await api.post('/logout', undefined, { signal });
    },
};
