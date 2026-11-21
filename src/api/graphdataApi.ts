import axios from 'axios';
import { getEnvVariables } from '../helpers/getEnvVariables';
import { getSessionSignal } from './sessionScope';
import { rememberHttpFailure } from './apiErrors';
import { notifyForbidden, notifyUnauthenticated } from './authorizationEvents';

const { VITE_API_URL } = getEnvVariables()


const calendarApi = axios.create({
    baseURL: VITE_API_URL,
    withCredentials: true,
    withXSRFToken: true,
    xsrfCookieName: 'XSRF-TOKEN',
    xsrfHeaderName: 'X-XSRF-TOKEN',
});

let csrfRecovery: Promise<unknown> | undefined;
let retryAfterUntil = 0;
let quotaError: unknown;

calendarApi.interceptors.request.use(config => {
    if (Date.now() < retryAfterUntil) throw quotaError;
    // App callers use native AbortSignals; any preserves query/list cancellation
    // without retaining a listener for each completed request on the session.
    config.signal = config.signal
        ? AbortSignal.any([getSessionSignal(), config.signal as AbortSignal])
        : getSessionSignal();
    return config;
}, error => { throw error; }, { synchronous: true });

calendarApi.interceptors.response.use(
    (response) => {
        return response
    },
    async (error: unknown) => {
        const reason = axios.isAxiosError<unknown>(error)
            ? error.response?.data ?? error
            : error;
        if (axios.isAxiosError(error) && error.response) {
            rememberHttpFailure(reason, error.response.status, error);
            if (error.response.status === 429) {
                const value = error.response.headers['retry-after'];
                const seconds = Number(value);
                const until = value == null ? 0 : Number.isFinite(seconds)
                    ? Date.now() + Math.max(0, seconds) * 1000 : Date.parse(String(value));
                if (Number.isFinite(until)) retryAfterUntil = Math.max(retryAfterUntil, until);
                quotaError = reason;
            }
            if (error.response.status === 419 && error.config?.url !== '/csrf-cookie' && !error.config?.signal?.aborted) {
                // Recover cookies once, but never replay the failed operation.
                csrfRecovery ??= calendarApi.get('/csrf-cookie', { signal: error.config?.signal })
                    .finally(() => { csrfRecovery = undefined; });
                try { await csrfRecovery; } catch { /* Preserve the original failure. */ }
            }
            if (error.response.status === 401 && error.config?.signal &&
                !/^\/(login|register|csrf-cookie)$/.test(error.config.url ?? '')) {
                notifyUnauthenticated(error.config.signal as AbortSignal);
            }
            // Never react to auth endpoints or to a retired request/session.
            if (error.response.status === 403 && error.config?.signal &&
                !/^\/(login|register|refresh|logout|me|csrf-cookie)$/.test(error.config.url ?? '')) {
                notifyForbidden(error.config.signal as AbortSignal);
            }
        }
        return Promise.reject(reason);
    },
)


export default calendarApi;
