import type { Dispatch } from '@reduxjs/toolkit';
import { getSessionSignal } from '../../../api/sessionScope';
import { getApiErrorKind, getApiErrorText } from '../../../api/apiErrors';
import { authService } from '../services/authService';
import { onAuthorizationFailure, onLogout, onSessionRefreshed } from '../slices/authSlice';
import type { AuthState } from '../types';

export const AUTHORIZATION_INTERVAL = 60_000;
export const FORBIDDEN_COOLDOWN = 30_000;
type Reason = 'passive' | 'interval' | 'forbidden' | 'manual' | 'renewal';
export const renewalDelay = (renewAt: number, now = Date.now()): number => Math.max(0, renewAt - now);
type GetState = () => { auth: AuthState };
// Coordination metadata only, scoped to the store. No identity or credentials.
const checks = new WeakMap<GetState, {
    pending?: { signal: AbortSignal; promise: Promise<void>; controller: AbortController };
    passiveAt: number; forbiddenAt: number; paused: number;
}>();

const coordination = (getState: GetState) => {
    let check = checks.get(getState);
    if (!check) {
        check = { passiveAt: -Infinity, forbiddenAt: -Infinity, paused: 0 };
        checks.set(getState, check);
    }
    return check;
};

export const resetAuthorizationRefresh = (getState: GetState) => {
    checks.get(getState)?.pending?.controller.abort();
    checks.delete(getState);
};

// A permission response must not supersede a logout already in progress.
export const pauseAuthorizationRefresh = (getState: GetState) => {
    const check = coordination(getState);
    check.paused++;
    check.pending?.controller.abort();
    check.pending = undefined;
    return () => { check.paused--; };
};

export const refreshAuthorization = (reason: Reason = 'manual') =>
    (dispatch: Dispatch, getState: GetState): Promise<void> => {
        if (getState().auth.status !== 'authenticated') return Promise.resolve();
        const signal = getSessionSignal();
        const check = coordination(getState);
        if (check.paused) return Promise.resolve();
        const expiry = getState().auth.user.expiresAt;
        if (expiry !== undefined && Date.now() >= expiry) {
            dispatch(onLogout('La sesión ha caducado. Inicia sesión de nuevo.'));
            return Promise.resolve();
        }
        if (check.pending?.signal === signal) {
            if (reason === 'forbidden') check.forbiddenAt = Date.now();
            if (reason === 'renewal') return check.pending.promise.then(() => {
                if (!signal.aborted) return refreshAuthorization('renewal')(dispatch, getState);
            });
            return check.pending.promise;
        }
        const now = Date.now();
        if (reason !== 'manual' && getState().auth.authorizationError !== null) return Promise.resolve();
        const rotate = reason !== 'forbidden' && expiry !== undefined &&
            renewalDelay(getState().auth.user.renewAt ?? expiry - 60_000, now) === 0;
        if (reason === 'renewal' && !rotate) return Promise.resolve();
        if (reason === 'passive' && now - check.passiveAt < AUTHORIZATION_INTERVAL) return Promise.resolve();
        if (reason === 'forbidden' && now - check.forbiddenAt < FORBIDDEN_COOLDOWN) return Promise.resolve();
        check.passiveAt = now;
        if (reason === 'forbidden') check.forbiddenAt = now;
        const record = check;
        const controller = new AbortController();
        const promise = (async () => {
            try {
                const requestSignal = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(10_000)]);
                let user = await authService[rotate ? 'refresh' : 'checkSession'](requestSignal);
                if (!signal.aborted && !controller.signal.aborted && user.correo !== getState().auth.user.correo &&
                    (user.roles === undefined || user.permisos === undefined)) {
                    dispatch(onLogout('La cuenta ha cambiado. Inicia sesión de nuevo.'));
                    return;
                }
                // The current /me only returns identity. An explicit permission
                // update may rotate; passive checks and a 403 never do so.
                if (reason === 'manual' && !rotate && (user.roles === undefined || user.permisos === undefined) && !requestSignal.aborted) {
                    user = await authService.refresh(requestSignal);
                }
                if (!signal.aborted && !controller.signal.aborted) dispatch(onSessionRefreshed({ ...getState().auth.user, ...user }));
            } catch (error) {
                if (signal.aborted || controller.signal.aborted) return;
                if (getApiErrorKind(error) === 'unauthenticated') dispatch(onLogout());
                else dispatch(onAuthorizationFailure(getApiErrorText(error)));
            }
        })().finally(() => {
            if (record.pending?.promise === promise) record.pending = undefined;
        });
        record.pending = { signal, promise, controller };
        return promise;
    };
