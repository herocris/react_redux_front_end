import { getEnvVariables } from './getEnvVariables';

// Resolve only for display. Keep the stored reference unchanged in forms/services.
export const getMediaUrl = (reference: unknown, base: unknown = getEnvVariables().VITE_LOCAL_PHOTOS_URL): string | undefined => {
    if (typeof reference !== 'string' || !reference.trim()) return undefined;
    try {
        const value = reference.trim();
        if (/^https?:\/\//i.test(value)) return new URL(value).href;
        if (typeof base !== 'string' || !base.trim()) return undefined;

        const mediaBase = new URL(base.trim().replace(/\/+$/, '') + '/');
        const basePath = mediaBase.pathname.slice(1);
        const relative = value.replace(/^\.\//, '');
        // A stored path may already include the public media directory.
        const path = basePath && relative.startsWith(basePath) ? '/' + relative : value;
        const url = new URL(path, mediaBase);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
    } catch {
        return undefined;
    }
};
