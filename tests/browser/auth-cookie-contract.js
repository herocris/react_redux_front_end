async (page) => {
    const base = 'http://localhost:5175';
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const report = { passed: [], pageErrors: [], unexpectedConsole: [], writes: [], refreshes: 0 };
    let signedIn = false, loginAttempt = 0, csrfCount = 0, logoutAttempt = 0;
    const response = { token_type: 'bearer', expires_in: 4,
        user: { name: 'Fixture', email: 'fixture@example.test' }, roles: [], permissions: ['dashboard.view'] };
    const cookie = async value => page.context().addCookies([{ name: 'XSRF-TOKEN', value: encodeURIComponent(value),
        domain: 'localhost', path: '/', sameSite: 'Strict' }]);
    const onError = error => report.pageErrors.push(error.message);
    const onConsole = message => {
        if (message.type() === 'error' && !/Failed to load resource: the server responded with a status of (401|419|422|429)/.test(message.text())) {
            report.unexpectedConsole.push(message.text().slice(0, 200));
        }
    };
    const handler = async route => {
        const request = route.request(), path = new URL(request.url()).pathname;
        const headers = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true',
            'access-control-expose-headers': 'Retry-After' };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...headers,
            'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type,x-xsrf-token' } });
        const send = (status, json, extra = {}) => route.fulfill({ status, json, headers: { ...headers, ...extra } });
        if (path === '/api/csrf-cookie') {
            csrfCount++; await cookie(`csrf/${csrfCount}=`);
            return route.fulfill({ status: 204, headers });
        }
        if (request.method() !== 'GET') {
            const token = request.headers()['x-xsrf-token'];
            check(token === `csrf/${csrfCount}=`, `${path}: cookie actual decodificada`);
            report.writes.push({ path, hasDecodedCsrf: true });
        }
        if (path === '/api/me') return signedIn ? send(200, response.user) : send(401, { code: 401 });
        if (path === '/api/login') {
            loginAttempt++;
            if (loginAttempt === 1) return send(419, { code: 419 });
            if (loginAttempt === 2) return send(422, { code: 422, error: { email: ['Correo de prueba rechazado.'] } });
            if (loginAttempt === 3) return send(429, { code: 429 }, { 'retry-after': '3' });
            signedIn = true; return send(200, response);
        }
        if (path === '/api/register') {
            check(Object.keys(request.postDataJSON()).sort().join(',') === 'email,name,password', 'registro: campos permitidos');
            signedIn = true; return send(200, response);
        }
        if (path === '/api/refresh') { report.refreshes++; return send(200, response); }
        if (path === '/api/logout') {
            logoutAttempt++;
            if (logoutAttempt === 1) return send(419, { code: 419 });
            signedIn = false; await cookie('retired'); return send(200, { message: 'Logout successful' });
        }
        return send(404, { code: 404 });
    };
    page.on('pageerror', onError);
    page.on('console', onConsole);
    await page.route('http://localhost/api/**', handler);
    page.setDefaultTimeout(10_000);
    try {
        await page.goto(`${base}/auth/login`);
        const email = page.locator('input[name="email"]'), password = page.locator('input[name="password"]');
        await email.fill(response.user.email); await password.fill('Fixture123!');
        const login = page.getByRole('button', { name: 'Iniciar sesión', exact: true });
        await login.click(); await page.getByText(/La protección CSRF ha caducado/).waitFor();
        check(loginAttempt === 1 && csrfCount === 2, '419 no repite login y recupera CSRF');
        check(await password.inputValue() === 'Fixture123!', '419 conserva contraseña');
        report.passed.push('419 recupera CSRF sin reenviar; conserva formulario');
        await login.click(); await page.getByText('Correo de prueba rechazado.', { exact: true }).waitFor();
        report.passed.push('422 presenta validación y conserva valores');
        await login.click(); await page.getByText(/Demasiadas solicitudes/).waitFor();
        await login.click(); await page.waitForTimeout(100);
        check(loginAttempt === 3, `Retry-After bloquea nuevo envío: ${loginAttempt} intentos`);
        await page.waitForTimeout(3100); await login.click();
        await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor();
        report.passed.push('429 respeta Retry-After; login posterior correcto');
        await page.waitForTimeout(3800);
        check(report.refreshes === 1, 'una renovación programada con TTL corto');
        report.passed.push('renovación automática antes de expires_in');
        await page.getByRole('button', { name: 'Actualizar permisos', exact: true }).click();
        await page.waitForFunction(() => !document.querySelector('[aria-label="Actualizar permisos"]')?.disabled);
        check(report.refreshes === 2, 'actualización explícita consulta permisos pese a /me sin ellos');
        report.passed.push('actualización explícita obtiene roles/permisos actuales');
        await page.reload(); await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor();
        report.passed.push('recarga restaura con /me y refresh');
        await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
        await page.getByRole('alert').filter({ hasText: 'La protección CSRF ha caducado' }).waitFor();
        check(logoutAttempt === 1, 'logout 419 no se repite automáticamente');
        await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
        await login.waitFor();
        report.passed.push('logout fallido muestra CSRF y permite reintento explícito');
        await page.goto(`${base}/auth/register`);
        await page.locator('input[name="name"]').fill('Fixture');
        await page.locator('input[name="email"]').fill(response.user.email);
        await page.locator('input[name="password"]').fill('Fixture123!');
        await page.locator('input[name="passwordConfirmation"]').fill('Fixture123!');
        await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
        await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor();
        await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click(); await login.waitFor();
        report.passed.push('logout y registro preparan cookies actuales; registro sin roles');
        check(report.pageErrors.length === 0, 'sin excepciones de página');
        check(report.unexpectedConsole.length === 0, `consola inesperada: ${report.unexpectedConsole.join('; ')}`);
        return report;
    } finally {
        page.off('pageerror', onError);
        page.off('console', onConsole);
        await page.unroute('http://localhost/api/**', handler);
    }
}
