// Dashboard regression against production preview, synthetic API; no backend writes.
async (page) => {
    const context = await page.context().browser().newContext();
    const view = await context.newPage();
    view.setDefaultTimeout(10000);
    const base = 'http://localhost:4176', passed = [], errors = [], warnings = [], reads = [];
    let permissions = ['dashboard.view'], failOverview = false, failMap = false, empty = false, holdOverview = false;
    let releaseOld, finishOld, oldReply;
    const check = (value, message) => { if (!value) throw new Error(message); };
    const session = () => ({ user: { name: 'Demo sintética', email: 'dashboard@example.test' }, roles: [], permissions });
    const parents = [
        { identificador: 8, fecha: '2026-11-10', municipalidad: 'Municipio A', departamento: 'Norte', observacion: 'Registro ficticio A', direccion: 'Ejemplo', latitud: 14, longitud: -86 },
        { identificador: 7, fecha: '2026-10-12', municipalidad: 'Municipio A', departamento: 'Sur', observacion: 'Registro ficticio B', direccion: 'Ejemplo', latitud: 14.5, longitud: -86.2 },
    ];
    const mapItems = parents.map((row, index) => ({ id: row.identificador, observacion: row.observacion, latitud: row.latitud, longitud: row.longitud,
        drug_confiscations: [{ peso: index ? 7.5 : 12.5, cantidad: 90 }], weapon_confiscations: [{ cantidad: index ? 1 : 2 }], ammunition_confiscations: [{ cantidad: index ? 20 : 30 }] }));
    view.on('pageerror', error => errors.push(error.stack ?? error.message));
    view.on('console', message => { if (['warning', 'error'].includes(message.type()) && !/Failed to load resource/.test(message.text())) warnings.push(message.text().slice(0, 180)); });
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url()), path = url.pathname;
        if (/tile.openstreetmap.org/.test(url.hostname)) return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e3ece8"/><path d="M0 120 Q80 20 256 150 M130 0 Q90 170 256 220" fill="none" stroke="#fff" stroke-width="9"/><text x="12" y="245" font-family="sans-serif" font-size="12" fill="#485c52">Tesela simulada</text></svg>' });
        if (!path.startsWith('/api/')) return route.fallback();
        if (path === '/api/me') return route.fulfill({ json: session() });
        if (path === '/api/csrf-cookie') return route.fulfill({ status: 204 });
        if (path === '/api/refresh') return route.fulfill({ json: { ...session(), expires_in: 3600, token_type: 'bearer' } });
        if (path === '/api/logout') return route.fulfill({ json: {} });
        reads.push({ path, query: url.search });
        if (path === '/api/confiscation') {
            const shouldFail = failOverview, wasEmpty = empty, wasHeld = holdOverview;
            if (wasHeld) {
                holdOverview = false;
                oldReply = new Promise(resolve => { finishOld = resolve; });
                await new Promise(resolve => { releaseOld = resolve; });
            }
            if (shouldFail) return route.fulfill({ status: 500, json: { message: 'Fallo simulado' } });
            const rows = wasEmpty ? [] : wasHeld ? [...parents, { ...parents[0], identificador: 6, fecha: '2026-08-01' }] : parents;
            try { return await route.fulfill({ json: { data: rows, total: rows.length, current_page: 1, last_page: 1, per_page: 100 } }); }
            finally { if (wasHeld) finishOld(); }
        }
        if (path === '/api/confiscation/map') {
            if (failMap) return route.fulfill({ status: 500, json: { message: 'Fallo simulado de mapa' } });
            return route.fulfill({ json: { mapItems: empty ? [] : mapItems.filter(item => {
                const parent = parents.find(row => row.identificador === item.id);
                return parent.fecha >= url.searchParams.get('start_date') && parent.fecha <= url.searchParams.get('end_date');
            }) } });
        }
        if (['/api/drug', '/api/weapon', '/api/ammunition'].includes(path)) return route.fulfill({ json: { data: [{ identificador: 1, descripcion: 'Catálogo ficticio' }], total: 1, current_page: 1, last_page: 1, per_page: 100 } });
        if (path === '/api/activity') return route.fulfill({ json: { data: [{ identificador: 1, tipo_de_evento: 'Alta', usuario: 'Demo', id_usuario: 1, cambios: {}, fecha: '2026-11-10T10:00:00Z', descripcion: 'Registro ficticio' }], total: 1, current_page: 1, last_page: 1, per_page: 5 } });
        throw new Error(`Unexpected API ${path}`);
    });
    const go = async () => { reads.length = 0; await view.goto(base + '/dashboard'); await view.getByRole('heading', { name: 'Panel de inicio', exact: true }).waitFor(); };
    const noOverflow = async () => check(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow');
    const total = count => view.getByText(`${count} decomisos en el período`, { exact: true });
    try {
        await view.setViewportSize({ width: 1440, height: 1000 });
        await go();
        await view.getByText('No tienes herramientas habilitadas.', { exact: false }).waitFor();
        check(reads.length === 0, 'Dashboard-only permission started queries');
        passed.push('dashboard.view alone: no domain queries');

        permissions = ['dashboard.view', 'graph.view', 'drug.view'];
        await go();
        await view.getByRole('link', { name: 'Abrir drogas', exact: true }).waitFor();
        check(reads.length === 0, 'Missing map/analysis dependencies started queries');
        passed.push('partial permissions: no unauthorized blocks/catalogs');

        permissions = ['dashboard', 'confiscation', 'map', 'drug', 'weapon', 'ammunition', 'activity'].map(domain => domain + '.view');
        await go(); await total(2).waitFor();
        await view.getByText('2 decomisos con coincidencias · 2 ubicados', { exact: true }).waitFor();
        check(await view.getByText('20', { exact: true }).count() > 0, 'Drug grams not summed');
        await view.getByText('Ver datos mensuales', { exact: true }).click();
        check(await view.getByRole('table', { name: 'Decomisos por mes', exact: true }).locator('tbody tr').count() === 12, 'Not twelve months');
        check(await view.getByRole('table', { name: 'Decomisos recientes', exact: true }).locator('tbody tr').count() === 2, 'Recent rows wrong');
        check(await view.locator('section').filter({ has: view.getByRole('heading', { name: 'Municipios con más decomisos', exact: true }) }).locator('li').count() === 2, 'Homonymous municipalities merged');
        await view.getByText('Ver datos mensuales', { exact: true }).click();
        await view.locator('.leaflet-container').waitFor();
        await view.locator('.leaflet-marker-icon').first().focus();
        await view.locator('.leaflet-marker-icon').first().press('Enter');
        const mapDetail = view.locator('.leaflet-popup').getByRole('link', { name: 'Ver decomiso 8', exact: true });
        await mapDetail.waitFor();
        check(await mapDetail.getAttribute('href') === '/confiscation/detail/8', 'Map detail link incorrect');
        await view.keyboard.press('Escape');
        await view.locator('.recharts-bar-rectangle path').first().waitFor();
        await noOverflow();
        await view.evaluate(() => scrollTo(0, 0));
        await view.screenshot({ path: 'docs/screenshots/dashboard-desktop-2026-11-21.png', fullPage: true });
        passed.push('metrics/units, twelve monthly buckets, two municipalities, map, distribution, recent rows and activity');

        await view.getByRole('button', { name: 'Activar tema oscuro', exact: true }).click();
        await view.evaluate(() => scrollTo(0, 0));
        await view.screenshot({ path: 'docs/screenshots/dashboard-dark-2026-11-21.png', fullPage: true });
        await view.getByRole('button', { name: 'Activar tema claro', exact: true }).click();
        for (const width of [390, 320]) { await view.setViewportSize({ width, height: 844 }); await noOverflow();
            check(await view.getByRole('button', { name: 'Cerrar sesión', exact: true }).evaluate(el => el.getBoundingClientRect().right <= innerWidth), 'Logout clipped on mobile'); }
        await view.evaluate(() => scrollTo(0, 0));
        await view.screenshot({ path: 'docs/screenshots/dashboard-mobile-2026-11-21.png', fullPage: true });
        passed.push('desktop light/dark and mobile 390/320 without page overflow');

        await view.locator('input[type="month"]').fill('2026-10');
        await view.getByRole('button', { name: 'Aplicar período', exact: true }).click();
        await total(1).waitFor();
        await view.getByText('1 decomisos con coincidencias · 1 ubicados', { exact: true }).waitFor();
        check(reads.some(row => row.path.endsWith('/confiscation/map') && row.query.includes('start_date=2025-11-01') && row.query.includes('end_date=2026-10-31')), 'Map period not applied');
        passed.push('shared period applies to cards/map/monthly/ranking/recent data');

        failOverview = true; failMap = true;
        await view.locator('input[type="month"]').fill('2026-09');
        await view.getByRole('button', { name: 'Aplicar período', exact: true }).click();
        await view.getByRole('button', { name: 'Reintentar', exact: true }).first().waitFor();
        check(await view.getByText(/decomisos en el período/).count() === 0, 'Failure shows partial total');
        failOverview = false; failMap = false; empty = true;
        for (const button of await view.getByRole('button', { name: 'Reintentar', exact: true }).all()) await button.click();
        await total(0).waitFor();
        await view.getByText('No hay ubicaciones que mostrar en este período.', { exact: true }).waitFor();
        passed.push('independent errors, retry and empty states without stale totals');

        empty = false; holdOverview = true; releaseOld = undefined;
        await view.locator('input[type="month"]').fill('2026-08');
        const changedMap = view.waitForResponse(response => response.url().includes('/confiscation/map') && response.url().includes('end_date=2026-08-31'));
        await view.getByRole('button', { name: 'Aplicar período', exact: true }).click();
        await changedMap;
        check(!!releaseOld, 'Old request was not held');
        await view.locator('input[type="month"]').fill('2026-07');
        await view.getByRole('button', { name: 'Aplicar período', exact: true }).click();
        await total(0).waitFor();
        releaseOld(); releaseOld = undefined;
        await oldReply;
        check(await total(0).count() === 1, 'Late result replaced current period');
        passed.push('rapid period change: late response cannot replace current data');

        permissions = ['dashboard.view'];
        await go();
        await view.getByText('No tienes herramientas habilitadas.', { exact: false }).waitFor();
        check(reads.length === 0, 'Changed session reused protected consumers');
        passed.push('session permissions change removes protected blocks');
        check(errors.length === 0, JSON.stringify(errors));
        return { passed, pageErrors: errors, warnings, screenshots: ['dashboard-desktop-2026-11-21.png', 'dashboard-dark-2026-11-21.png', 'dashboard-mobile-2026-11-21.png'] };
    } finally {
        if (releaseOld) releaseOld();
        await context.close();
    }
}
