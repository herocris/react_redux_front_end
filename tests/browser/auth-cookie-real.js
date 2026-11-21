// Uses the existing, intentional demo fields. Never exports credentials or cookies.
async (page) => {
    const report = { origin: 'http://localhost:5174', passed: [], responses: [], writes: [], pageErrors: [] };
    const meChecks = [];
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const onResponse = response => {
        if (/http:\/\/localhost\/api\/(me|csrf-cookie|login|refresh|logout)$/.test(response.url())) {
            report.responses.push({ path: new URL(response.url()).pathname, status: response.status() });
            if (new URL(response.url()).pathname === '/api/me' && response.status() === 200) {
                meChecks.push(response.json().then(data => {
                    check(typeof data.user?.name === 'string' && typeof data.user?.email === 'string', '/me entrega usuario');
                    for (const field of ['roles', 'permissions']) {
                        check(Array.isArray(data[field]) && data[field].every(value => typeof value === 'string'), `/me entrega ${field} como nombres`);
                        check(new Set(data[field]).size === data[field].length, `/me no duplica ${field}`);
                    }
                    check(!('access_token' in data) && !('token' in data), '/me no expone JWT');
                    check(!response.headers()['set-cookie']?.includes('token='), '/me no emite cookie JWT');
                    return { rolesCount: data.roles.length, permissionsCount: data.permissions.length };
                }));
            }
        }
    };
    const onRequest = request => {
        if (request.method() === 'POST' && /http:\/\/localhost\/api\/(login|refresh|logout)$/.test(request.url())) {
            report.writes.push({ path: new URL(request.url()).pathname, csrfHeader: !!request.headers()['x-xsrf-token'] });
        }
    };
    const onError = error => report.pageErrors.push(error.message);
    page.on('response', onResponse); page.on('request', onRequest); page.on('pageerror', onError);
    try {
        await page.goto(`${report.origin}/auth/login`);
        await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
        const logout = page.getByRole('button', { name: 'Cerrar sesión', exact: true });
        await logout.waitFor({ timeout: 15_000 });
        report.passed.push('CSRF y login real');
        const cookies = await page.context().cookies('http://localhost/');
        report.cookies = cookies.map(({ name, domain, path, httpOnly, secure, sameSite }) => ({ name, domain, path, httpOnly, secure, sameSite }));
        check(cookies.some(cookie => cookie.name === 'token' && cookie.httpOnly), 'JWT en cookie HttpOnly');
        check(await page.evaluate(() => !document.cookie.split(';').some(value => value.trim().startsWith('token='))), 'JWT inaccesible a JavaScript');
        const refreshCount = report.responses.filter(response => response.path === '/api/refresh').length;
        await page.getByRole('button', { name: 'Actualizar permisos', exact: true }).click();
        await page.waitForFunction(() => !document.querySelector('[aria-label="Actualizar permisos"]')?.disabled);
        check(report.responses.filter(response => response.path === '/api/refresh').length === refreshCount, 'actualizar permisos no rota JWT');
        report.passed.push('actualización de permisos con /me sin rotación');
        await page.reload(); await logout.waitFor({ timeout: 15_000 });
        check(report.responses.some(response => response.path === '/api/me' && response.status === 200), '/me recupera sesión');
        report.passed.push('recarga con /me y refresh real');
        await logout.click(); await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).waitFor({ timeout: 15_000 });
        check(!(await page.context().cookies('http://localhost/')).some(cookie => cookie.name === 'token'), 'logout retira cookie JWT');
        check(report.writes.every(request => request.csrfHeader), 'CSRF en cada escritura');
        check(report.pageErrors.length === 0, 'sin excepciones');
        report.me = await Promise.all(meChecks);
        check(report.me.length >= 2, 'contrato /me comprobado en actualización y recarga');
        report.passed.push('logout real y cookie JWT eliminada');
        return report;
    } finally {
        page.off('response', onResponse); page.off('request', onRequest); page.off('pageerror', onError);
    }
}
