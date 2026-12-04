import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';
import { QueryObserver } from '@tanstack/react-query';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('dashboard: resumen íntegro, unidades, caché y cancelación', async t => {
    const server = await createServer({ configFile: false, cacheDir: join(tmpdir(), `dashboard-${process.pid}`),
        optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
    t.after(() => server.close());
    const load = path => server.ssrLoadModule(path);
    const { default: api } = await load('/src/api/graphdataApi.ts');
    const { getConfiscationOverview, overviewPeriod } = await load('/src/modules/confiscation/services/confiscationOverviewService.ts');
    const { confiscationOverviewOptions } = await load('/src/modules/confiscation/queries/confiscationOverviewQueries.ts');
    const { confiscationKeys } = await load('/src/modules/confiscation/queries/confiscationQueries.ts');
    const { summarizeMap } = await load('/src/modules/map/services/mapOverview.ts');
    const { getApiErrorText } = await load('/src/api/apiErrors.ts');
    const { createAppQueryClient } = await load('/src/queries/queryClient.ts');
    const client = createAppQueryClient();
    const adapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = adapter; client.clear(); });
    const period = overviewPeriod('2026-11', '2026-11-21');
    const reply = (config, data) => ({ config, data, status: 200, statusText: 'OK', headers: {} });
    const row = (identificador, fecha, municipalidad = 'Centro', departamento = 'Norte') => ({ identificador, fecha, municipalidad, departamento, observacion: 'Ejemplo', direccion: '', latitud: 14, longitud: -86 });
    const pageResponse = (rows, total, current_page, last_page) => ({
        data: rows, success: true, message: 'OK',
        links: { first: '/confiscation?page=1', last: `/confiscation?page=${last_page}`, prev: null, next: null },
        meta: { total, current_page, last_page, per_page: 100, from: null, to: null, path: '/confiscation', links: [] },
    });

    await t.test('doce meses con año, mes en curso y febrero bisiesto', () => {
        assert.deepEqual(period, { start_date: '2025-12-01', end_date: '2026-11-21' });
        assert.deepEqual(overviewPeriod('2024-02', '2026-11-21'), { start_date: '2023-03-01', end_date: '2024-02-29' });
        for (const month of ['2026-12', '2026-00', '2026-13', 'noviembre']) assert.throws(() => overviewPeriod(month, '2026-11-21'));
    });
    await t.test('cuenta hechos, rellena meses vacíos, distingue municipios homónimos y corta al salir del intervalo', async () => {
        const calls = [];
        api.defaults.adapter = async config => {
            calls.push(config);
            const page = Number(new URL(config.url, 'http://example.test').searchParams.get('page'));
            return reply(config, pageResponse(page === 1 ? [row(5, '2026-11-25'), row(4, '2026-11-21'), row(3, '2026-11-01', 'Centro', 'Sur')] :
                [row(2, '2025-12-01'), row(1, '2025-11-30')], 8, page, 3));
        };
        const result = await getConfiscationOverview(period);
        assert.equal(calls.length, 2);
        assert.equal(result.total, 3);
        assert.equal(result.monthly.length, 12);
        assert.equal(result.monthly[0].count, 1);
        assert.equal(result.monthly[1].count, 0);
        assert.equal(result.monthly.at(-1).count, 2);
        assert.equal(result.municipalities.length, 2);
        assert.deepEqual(result.recent.map(row => row.id), [4, 3, 2]);
        assert.ok(calls.every(call => call.url.includes('sort_by=fecha&type=desc&per_page=100')));
    });
    await t.test('vacío completo y orden secundario de los cinco recientes', async () => {
        api.defaults.adapter = async config => reply(config, pageResponse([], 0, 1, 1));
        const empty = await getConfiscationOverview(period);
        assert.equal(empty.total, 0); assert.equal(empty.monthly.length, 12); assert.deepEqual(empty.recent, []);
        api.defaults.adapter = async config => reply(config, pageResponse(Array.from({ length: 7 }, (_, index) => row(7 - index, '2026-11-01')), 7, 1, 1));
        assert.deepEqual((await getConfiscationOverview(period)).recent.map(row => row.id), [7, 6, 5, 4, 3]);
    });
    await t.test('no publica agregados parciales ante repetición, desorden, fechas inválidas o fallo de otra página', async () => {
        for (const rows of [[row(1, '2026-11-01'), row(1, '2026-11-01')], [row(1, '2026-10-01'), row(2, '2026-11-01')], [row(1, '2026-02-30')]]) {
            api.defaults.adapter = async config => reply(config, pageResponse(rows, 2, 1, 1));
            await assert.rejects(getConfiscationOverview(period));
        }
        let calls = 0;
        api.defaults.adapter = async config => { if (++calls === 2) throw new Error('fallo de segunda página'); return reply(config, pageResponse([row(1, '2026-11-01')], 2, 1, 2)); };
        await assert.rejects(getConfiscationOverview(period), /segunda página/);
        calls = 0;
        api.defaults.adapter = async config => reply(config, pageResponse([row(++calls, '2026-11-01')], calls === 1 ? 2 : 3, calls, 2));
        await assert.rejects(getConfiscationOverview(period), /cambió/);
    });
    await t.test('límite de veinte peticiones y señal de cancelación en cada página', async () => {
        let calls = 0;
        api.defaults.adapter = async config => reply(config, pageResponse([row(++calls, '2026-11-01')], 2100, calls, 21));
        await assert.rejects(getConfiscationOverview(period), error => /límite/.test(getApiErrorText(error))); assert.equal(calls, 20);
        const controller = new AbortController(); calls = 0;
        api.defaults.adapter = async config => { calls++; controller.abort(); return reply(config, pageResponse([row(1, '2026-11-01')], 2, 1, 2)); };
        await assert.rejects(getConfiscationOverview(period, controller.signal)); assert.equal(calls, 1);
    });
    await t.test('peso decimal en gramos, unidades y proporciones por registros; coordenadas inválidas y duplicados', () => {
        const item = { id: 1, latitud: 14, longitud: -86, drug_confiscations: [{ peso: '12.10', cantidad: 100 }, { peso: 0.2, cantidad: 80 }],
            weapon_confiscations: [{ cantidad: 2 }], ammunition_confiscations: [{ cantidad: 300 }] };
        const result = summarizeMap([item]);
        assert.equal(result.drugGrams, 12.3); assert.equal(result.weapons, 2); assert.equal(result.ammunitions, 300);
        assert.equal(result.drugRecords, 2); assert.equal(result.weaponRecords, 1); assert.equal(result.ammunitionRecords, 1);
        assert.equal(summarizeMap([{ ...item, latitud: 91 }]).unlocated, 1);
        assert.throws(() => summarizeMap([item, item]), /repetidos/);
        assert.throws(() => summarizeMap([{ ...item, drug_confiscations: [{ peso: null }] }]), /inválida/);
        assert.equal(summarizeMap([]).total, 0);
    });
    await t.test('claves por período, invalidación del dominio y cancelación al desmontar', async () => {
        api.defaults.adapter = async config => reply(config, pageResponse([], 0, 1, 1));
        const options = confiscationOverviewOptions(period);
        await client.fetchQuery(options);
        const other = confiscationOverviewOptions(overviewPeriod('2026-10', '2026-11-21'));
        await client.fetchQuery(other);
        assert.notDeepEqual(options.queryKey, other.queryKey);
        await client.invalidateQueries({ queryKey: confiscationKeys.all });
        assert.ok(client.getQueryState(options.queryKey).isInvalidated);
        assert.ok(client.getQueryState(other.queryKey).isInvalidated);
        let cancelled = false;
        api.defaults.adapter = config => new Promise((resolve, reject) => config.signal.addEventListener('abort', () => { cancelled = true; reject(new Error('cancelado')); }, { once: true }));
        const observer = new QueryObserver(client, options);
        const unsubscribe = observer.subscribe(() => {});
        await new Promise(resolve => setImmediate(resolve)); unsubscribe();
        assert.ok(cancelled);
        assert.equal(client.getQueryState(options.queryKey).fetchStatus, 'idle');
    });
});
