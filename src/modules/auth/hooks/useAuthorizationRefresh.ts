import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../../../hooks/hooks';
import { subscribeForbidden, subscribeUnauthenticated } from '../../../api/authorizationEvents';
import { AUTHORIZATION_INTERVAL, refreshAuthorization, renewalDelay } from '../thunks/refreshAuthorization';
import { onLogout } from '../slices/authSlice';

// Mounted once, outside the protected subtree and its authorization revision.
export const useAuthorizationRefresh = (authenticated: boolean) => {
    const dispatch = useAppDispatch();
    const expiresAt = useAppSelector(state => state.auth.user.expiresAt);
    const renewAt = useAppSelector(state => state.auth.user.renewAt);
    const authorizationError = useAppSelector(state => state.auth.authorizationError);
    useEffect(() => {
        if (!authenticated || expiresAt === undefined) return;
        // Keep an expiry alarm even when a failed refresh needs manual recovery.
        const delay = authorizationError === null ? renewalDelay(renewAt ?? expiresAt - 60_000) : Math.max(0, expiresAt - Date.now());
        const timer = window.setTimeout(() => void dispatch(refreshAuthorization('renewal')), Math.min(delay, 2_147_483_647));
        return () => window.clearTimeout(timer);
    }, [authenticated, expiresAt, renewAt, authorizationError, dispatch]);
    useEffect(() => {
        if (!authenticated) return;
        const refresh = (reason: 'passive' | 'interval') => {
            if (document.visibilityState === 'visible') void dispatch(refreshAuthorization(reason));
        };
        const resume = () => refresh('passive');
        const unsubscribe = subscribeForbidden(signal => {
            if (!signal.aborted) void dispatch(refreshAuthorization('forbidden'));
        });
        const unsubscribeExpired = subscribeUnauthenticated(signal => {
            if (!signal.aborted) dispatch(onLogout('La sesión ha caducado. Inicia sesión de nuevo.'));
        });
        const timer = window.setInterval(() => refresh('interval'), AUTHORIZATION_INTERVAL);
        window.addEventListener('focus', resume);
        window.addEventListener('online', resume);
        document.addEventListener('visibilitychange', resume);
        return () => {
            unsubscribe();
            unsubscribeExpired();
            window.clearInterval(timer);
            window.removeEventListener('focus', resume);
            window.removeEventListener('online', resume);
            document.removeEventListener('visibilitychange', resume);
        };
    }, [authenticated, dispatch]);
};
