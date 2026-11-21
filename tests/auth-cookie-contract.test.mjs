import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import { createServer } from 'vite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('JWT HttpOnly: CSRF, renovación y límites', async t => {
    const server = await createServer({ configFile: false,
        cacheDir: join(tmpdir(), 'graphdata-tests', `cookie-auth-${process.pid}`),
        optimizeDeps: { noDiscovery: true, include: [] },
        server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
    t.after(() => server.close());
    const load = path => server.ssrLoadModule(path);
    const { default: api } = await load('/src/api/graphdataApi.ts');
    const { authService } = await load('/src/modules/auth/services/authService.ts');
    const { store } = await load('/src/store/store.ts');
    const { authSlice: { actions: auth } } = await load('/src/modules/auth/slices/authSlice.ts');
    const { refreshAuthorization } = await load('/src/modules/auth/thunks/refreshAuthorization.ts');
    const { getApiErrorText } = await load('/src/api/apiErrors.ts');
    const { subscribeUnauthenticated } = await load('/src/api/authorizationEvents.ts');
    const original = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = original; });
    let now = 100_000;
    t.mock.method(Date, 'now', () => now);
    const response = { token_type: 'bearer', expires_in: 20,
        user: { name: 'Fixture', email: 'fixture@example.test' }, roles: [], permissions: ['dashboard.view'] };
    const reply = (config, data = response) => ({ config, data, status: 200, statusText: 'OK', headers: {} });
    const fail = (config, status, headers = {}) => new axios.AxiosError('HTTP', 'ERR_BAD_RESPONSE', config,
        undefined, { ...reply(config, { code: status, error: 'backend detail' }), status, headers });
    const session = { nombre: response.user.name, correo: response.user.email, roles: [], permisos: response.permissions,
        expiresAt: 120_000, renewAt: 118_000 };

    await t.test('login/registro inicializan CSRF y solo envían campos permitidos; TTL variable sin JWT JSON', async () => {
        for (const method of ['login', 'register']) {
            const calls = [];
            api.defaults.adapter = async config => { calls.push(config); return reply(config); };
            const result = await authService[method]({ name: 'Fixture', email: response.user.email, password: 'fixture', roles: ['admin'] });
            assert.deepEqual(calls.map(c => [c.method, c.url]), [['get', '/csrf-cookie'], ['post', `/${method}`]]);
            assert.equal(calls[1].withCredentials, true);
            assert.equal(calls[1].withXSRFToken, true);
            assert.equal(calls[1].xsrfCookieName, 'XSRF-TOKEN');
            assert.equal(calls[1].xsrfHeaderName, 'X-XSRF-TOKEN');
            assert.equal('roles' in JSON.parse(calls[1].data), false);
            assert.deepEqual(result, session);
        }
        api.defaults.adapter = async config => reply(config, { ...response, expires_in: undefined });
        await assert.rejects(authService.login({ email: 'fixture@example.test', password: 'fixture' }));
    });

    await t.test('/me admite usuario directo; no inventa roles ni duración', async () => {
        api.defaults.adapter = async config => { assert.equal(config.method, 'get'); assert.equal(config.url, '/me'); return reply(config, response.user); };
        assert.deepEqual(await authService.checkSession(), { nombre: session.nombre, correo: session.correo });
    });

    await t.test('renueva una vez antes del vencimiento; 403 consulta /me y conserva el plazo', async () => {
        store.dispatch(auth.onLogin(session));
        now = 118_000;
        let finish; const calls = [];
        api.defaults.adapter = config => { calls.push(config.url); return new Promise(resolve => { finish = () => resolve(reply(config)); }); };
        const first = store.dispatch(refreshAuthorization('renewal'));
        const second = store.dispatch(refreshAuthorization('renewal'));
        assert.deepEqual(calls, ['/refresh']);
        finish(); await Promise.all([first, second]);
        assert.equal(store.getState().auth.user.expiresAt, 138_000);
        api.defaults.adapter = async config => { calls.push(config.url); return reply(config); };
        await store.dispatch(refreshAuthorization('forbidden'));
        assert.deepEqual(calls, ['/refresh', '/me']);
        assert.equal(store.getState().auth.user.expiresAt, 138_000);
    });

    await t.test('suspensión más allá de expires_in cierra sesión sin llamar refresh', async () => {
        store.dispatch(auth.onLogin(session)); now = 120_001;
        api.defaults.adapter = async () => { assert.fail('No debe intentar renovar un JWT expirado'); };
        await store.dispatch(refreshAuthorization('passive'));
        assert.equal(store.getState().auth.status, 'not-authenticated');
    });

    await t.test('/me sin permisos para otra identidad no hereda la autorización anterior', async () => {
        now = 100_000; store.dispatch(auth.onLogin(session));
        api.defaults.adapter = async config => reply(config, { name: 'Otra cuenta', email: 'other@example.test' });
        await store.dispatch(refreshAuthorization('manual'));
        assert.equal(store.getState().auth.status, 'not-authenticated');
        assert.equal(store.getState().auth.user.permisos.length, 0);
    });

    await t.test('actualización manual obtiene permisos con refresh si /me solo entrega identidad; 403 no rota', async () => {
        now = 100_000; store.dispatch(auth.onLogin(session)); const calls = [];
        api.defaults.adapter = async config => { calls.push(config.url); return reply(config, config.url === '/me' ? response.user : response); };
        await store.dispatch(refreshAuthorization('forbidden'));
        assert.deepEqual(calls, ['/me']);
        await store.dispatch(refreshAuthorization('manual'));
        assert.deepEqual(calls, ['/me', '/me', '/refresh']);
    });

    await t.test('fallo de renovación no produce bucle; recuperación manual y respuesta tardía quedan protegidas', async () => {
        now = 118_000; store.dispatch(auth.onLogin(session)); let calls = 0;
        api.defaults.adapter = async config => { calls++; throw fail(config, 419); };
        await store.dispatch(refreshAuthorization('renewal'));
        const afterFailure = calls;
        await store.dispatch(refreshAuthorization('renewal'));
        assert.equal(calls, afterFailure);
        let finish;
        api.defaults.adapter = config => new Promise(resolve => { finish = () => resolve(reply(config)); });
        const pending = store.dispatch(refreshAuthorization());
        store.dispatch(auth.onLogout()); finish(); await pending;
        assert.equal(store.getState().auth.status, 'not-authenticated');
    });

    await t.test('419 recupera cookie una vez, rechaza ambas escrituras y permite repetición explícita', async () => {
        const calls = []; let failWrites = true;
        api.defaults.adapter = async config => {
            calls.push(config.url);
            if (config.url === '/csrf-cookie') return reply(config, '');
            if (failWrites) throw fail(config, 419);
            return reply(config);
        };
        await Promise.all([assert.rejects(api.post('/drug'), error => /CSRF/.test(getApiErrorText(error))), assert.rejects(api.post('/weapon'))]);
        assert.equal(calls.filter(path => path === '/csrf-cookie').length, 1);
        assert.equal(calls.filter(path => path === '/drug').length, 1);
        failWrites = false; await api.post('/drug');
        assert.equal(calls.filter(path => path === '/drug').length, 2);
    });

    await t.test('401 notifica retiro de sesión sin intentar refresh', async () => {
        const calls = []; let notified = 0;
        const unsubscribe = subscribeUnauthenticated(() => { notified++; });
        try {
            api.defaults.adapter = async config => { calls.push(config.url); throw fail(config, 401); };
            await assert.rejects(api.get('/drug'));
            assert.equal(notified, 1); assert.deepEqual(calls, ['/drug']);
        } finally { unsubscribe(); }
    });

    await t.test('429 respeta segundos y fecha HTTP de Retry-After, sin reenvíos automáticos', async () => {
        for (const format of ['seconds', 'date']) {
            const header = format === 'seconds' ? '3' : new Date(now + 5000).toUTCString();
            let calls = 0; let limited = true;
            api.defaults.adapter = async config => { calls++; if (limited) throw fail(config, 429, { 'retry-after': header }); return reply(config); };
            await assert.rejects(api.post('/drug'), error => /Demasiadas solicitudes/.test(getApiErrorText(error)));
            limited = false;
            await assert.rejects(api.post('/drug'));
            assert.equal(calls, 1);
            now += 6000; await api.post('/drug'); assert.equal(calls, 2);
        }
    });
});
